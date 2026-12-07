import { computed, ref, watch } from 'vue';
import { apiRequest } from '../../api/client.js';

/**
 * Payment method choices for manual offline return refunds.
 */
export const REFUND_METHOD_OPTIONS = [
  { title: 'Cash', value: 'cash' },
  { title: 'Card', value: 'card' },
  { title: 'Bank transfer', value: 'bank_transfer' },
  { title: 'Other', value: 'other' },
];

/**
 * Returned item stock disposition options (Admin only may choose 'damaged').
 */
export const DISPOSITION_OPTIONS = [
  { title: 'Restock into inventory', value: 'restock' },
  { title: 'Damaged / Defective (do not restock)', value: 'damaged' },
];

/**
 * Converts a decimal monetary string into integer minor units (cents) without JS floats.
 *
 * @param {string|number|null} amount - Decimal monetary string.
 * @returns {number} Integer amount in minor units.
 */
export function toReturnCents(amount) {
  if (amount === null || amount === undefined || amount === '') {
    return 0;
  }

  const normalized = String(amount).trim();
  const isNegative = normalized.startsWith('-');
  const unsigned = isNegative ? normalized.slice(1) : normalized;
  const parts = unsigned.split('.');
  const wholePart = Number.parseInt(parts[0] || '0', 10);
  const fracPart = (parts[1] || '').padEnd(2, '0').slice(0, 2);
  const centsPart = Number.parseInt(fracPart || '0', 10);
  const total = wholePart * 100 + centsPart;

  return isNegative ? -total : total;
}

/**
 * Computes an estimated prorated refund in integer cents for a single sale item return line,
 * mirroring the backend server-authoritative cap and final-unit reconciliation rule.
 *
 * @param {Object} line - Reactive line entry bound to a sale item.
 * @returns {number} Estimated refund amount in minor units.
 */
export function estimateLineRefundCents(line) {
  if (!line || !line.selected || !line.originalQty) {
    return 0;
  }

  const returnQty = Number(line.quantity || 0);
  if (returnQty <= 0 || returnQty > line.remainingQty) {
    return 0;
  }

  if (returnQty >= line.remainingQty) {
    return line.remainingRefundableCents;
  }

  const step = 100n;
  const rawProportional =
    (BigInt(line.netLineTotalCents) * BigInt(returnQty)) / BigInt(line.originalQty);
  const flooredVndCents = (rawProportional / step) * step;
  const computedCents = Number(flooredVndCents);

  if (computedCents > line.remainingRefundableCents) {
    return line.remainingRefundableCents;
  }

  return computedCents;
}

/**
 * Composable managing partial return line selection, serial picking, integer minor-unit
 * refund estimation, role-aware disposition locking, and idempotent API submission.
 *
 * @param {Object} options - Reactive dialog options.
 * @param {import('vue').Ref<Object|null>} options.sale - Sale detail object.
 * @param {import('vue').Ref<boolean>} options.isAdmin - Whether current user is Admin.
 * @param {import('vue').Ref<boolean>} options.open - Dialog visibility ref.
 * @returns {Object} Form state, computed totals, and submission handlers.
 */
export function useSaleReturnForm({ sale, isAdmin, open }) {
  const lineEntries = ref([]);
  const refundMethod = ref('cash');
  const refundReference = ref('');
  const reason = ref('');
  const notes = ref('');
  const confirmRefundRecorded = ref(false);
  const submitting = ref(false);
  const formError = ref('');
  const fieldErrors = ref({});
  const idempotencyKey = ref('');

  /**
   * Builds initial editable return line entries from a sale's items.
   *
   * @param {Object|null} saleValue - Current sale record.
   * @returns {void}
   */
  function initializeFormFromSale(saleValue) {
    formError.value = '';
    fieldErrors.value = {};
    confirmRefundRecorded.value = false;
    reason.value = '';
    notes.value = '';
    refundReference.value = '';
    refundMethod.value = saleValue?.paymentMethod || 'cash';
    idempotencyKey.value =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ret_${Date.now()}_${Math.floor(Math.random() * 100000)}`;

    const items = Array.isArray(saleValue?.items) ? saleValue.items : [];
    const nextEntries = [];

    for (const item of items) {
      const remainingQty = Number(item.remainingQty ?? item.quantity ?? 0);
      const originalQty = Number(item.quantity ?? 0);
      const returnedQty = Number(item.returnedQty ?? 0);
      const availableSerials = Array.isArray(item.serials)
        ? item.serials.filter((s) => !s.returned && !s.released)
        : [];

      nextEntries.push({
        saleItemId: String(item.id),
        sku: item.sku,
        name: item.name,
        originalQty,
        returnedQty,
        remainingQty,
        netLineTotalCents: toReturnCents(item.netLineTotal ?? item.lineTotal),
        remainingRefundableCents: toReturnCents(
          item.remainingRefundable ?? item.netLineTotal ?? item.lineTotal
        ),
        tracksSerial: Boolean(item.tracksSerial),
        availableSerials,
        selected: false,
        quantity: remainingQty > 0 ? 1 : 0,
        disposition: 'restock',
        selectedSerialNumbers: [],
      });
    }

    lineEntries.value = nextEntries;
  }

  watch(
    () => [open.value, sale.value?.id],
    ([isOpen]) => {
      if (isOpen) {
        initializeFormFromSale(sale.value);
      }
    },
    { immediate: true }
  );

  /**
   * Toggles whether a sale line item is included in the return request.
   *
   * @param {string} saleItemId - Target sale item ID.
   * @param {boolean} checked - Selection state.
   * @returns {void}
   */
  function setLineSelected(saleItemId, checked) {
    for (const entry of lineEntries.value) {
      if (entry.saleItemId === saleItemId) {
        if (entry.remainingQty <= 0) {
          return;
        }
        entry.selected = Boolean(checked);
        if (entry.selected && entry.quantity < 1) {
          entry.quantity = 1;
        }
        if (!entry.selected) {
          entry.selectedSerialNumbers = [];
        }
        break;
      }
    }
  }

  /**
   * Updates returned quantity for a specific line item within remaining bounds.
   *
   * @param {string} saleItemId - Target sale item ID.
   * @param {number|string} rawQty - Input quantity value.
   * @returns {void}
   */
  function setLineQuantity(saleItemId, rawQty) {
    const parsed = Number.parseInt(String(rawQty ?? '0'), 10);

    for (const entry of lineEntries.value) {
      if (entry.saleItemId === saleItemId) {
        if (Number.isNaN(parsed) || parsed < 1) {
          entry.quantity = 1;
        } else if (parsed > entry.remainingQty) {
          entry.quantity = entry.remainingQty;
        } else {
          entry.quantity = parsed;
        }
        break;
      }
    }
  }

  /**
   * Updates stock disposition for a line item, locking Staff strictly to 'restock'.
   *
   * @param {string} saleItemId - Target sale item ID.
   * @param {string} value - Requested disposition ('restock' or 'damaged').
   * @returns {void}
   */
  function setLineDisposition(saleItemId, value) {
    const allowedValue = isAdmin.value && value === 'damaged' ? 'damaged' : 'restock';

    for (const entry of lineEntries.value) {
      if (entry.saleItemId === saleItemId) {
        entry.disposition = allowedValue;
        break;
      }
    }
  }

  /**
   * Updates selected serial numbers for a serialized line item and syncs quantity.
   *
   * @param {string} saleItemId - Target sale item ID.
   * @param {Array<string>} serialNumbers - Chosen serial strings.
   * @returns {void}
   */
  function setLineSerials(saleItemId, serialNumbers) {
    const cleanList = Array.isArray(serialNumbers) ? [...serialNumbers] : [];

    for (const entry of lineEntries.value) {
      if (entry.saleItemId === saleItemId) {
        entry.selectedSerialNumbers = cleanList;
        if (cleanList.length > 0) {
          entry.selected = true;
          entry.quantity = cleanList.length;
        } else {
          entry.quantity = 1;
        }
        break;
      }
    }
  }

  /**
   * Filters only line items checked for inclusion in this return.
   */
  const selectedLines = computed(() => {
    const list = [];
    for (const entry of lineEntries.value) {
      if (entry.selected) {
        list.push(entry);
      }
    }
    return list;
  });

  /**
   * Total estimated refund amount across all selected return lines in integer cents.
   */
  const estimatedRefundCents = computed(() => {
    let total = 0;
    for (const entry of selectedLines.value) {
      total += estimateLineRefundCents(entry);
    }
    return total;
  });

  /**
   * Total number of units being returned across selected lines.
   */
  const totalSelectedUnits = computed(() => {
    let total = 0;
    for (const entry of selectedLines.value) {
      total += Number(entry.quantity || 0);
    }
    return total;
  });

  /**
   * Validates inputs and submits the partial return request to the API.
   *
   * @returns {Promise<Object|null>} Created return detail payload or null if validation/API fails.
   */
  async function submitReturn() {
    formError.value = '';
    fieldErrors.value = {};

    if (!sale.value?.id) {
      return null;
    }

    if (selectedLines.value.length === 0) {
      formError.value = 'Select at least one item to return.';
      return null;
    }

    const payloadItems = [];
    for (const entry of selectedLines.value) {
      const qty = Number(entry.quantity || 0);
      if (qty < 1 || qty > entry.remainingQty) {
        formError.value = `Return quantity for ${entry.name} must be between 1 and ${entry.remainingQty}.`;
        return null;
      }

      if (entry.tracksSerial) {
        if (entry.selectedSerialNumbers.length !== qty) {
          formError.value = `Select exactly ${qty} serial number(s) for ${entry.name}.`;
          return null;
        }
      }

      const itemPayload = {
        saleItemId: entry.saleItemId,
        quantity: qty,
        disposition: isAdmin.value ? entry.disposition : 'restock',
      };

      if (entry.tracksSerial) {
        itemPayload.serialNumbers = [...entry.selectedSerialNumbers];
      }

      payloadItems.push(itemPayload);
    }

    const trimmedReason = reason.value.trim();
    if (!trimmedReason) {
      fieldErrors.value = { reason: 'Reason is required for a return.' };
      formError.value = 'Enter a reason for this return.';
      return null;
    }

    if (!confirmRefundRecorded.value) {
      fieldErrors.value = {
        confirmRefundRecorded:
          'Confirm that the refund was recorded manually outside the app.',
      };
      formError.value =
        'Confirm that the refund was recorded manually outside the app.';
      return null;
    }

    submitting.value = true;
    try {
      const created = await apiRequest(`/sales/${sale.value.id}/returns`, {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey.value,
        },
        body: {
          items: payloadItems,
          refundMethod: refundMethod.value,
          refundReference: refundReference.value.trim() || null,
          reason: trimmedReason,
          notes: notes.value.trim() || null,
          confirmRefundRecorded: true,
        },
      });
      return created;
    } catch (error) {
      if (Array.isArray(error.details)) {
        const mapped = {};
        for (const issue of error.details) {
          const pathKey = Array.isArray(issue.path) ? issue.path.join('.') : String(issue.path || '');
          if (pathKey && !mapped[pathKey]) {
            mapped[pathKey] = issue.message;
          }
        }
        fieldErrors.value = mapped;
      }
      formError.value = error.message || 'Could not process return.';
      return null;
    } finally {
      submitting.value = false;
    }
  }

  return {
    lineEntries,
    refundMethod,
    refundReference,
    reason,
    notes,
    confirmRefundRecorded,
    submitting,
    formError,
    fieldErrors,
    selectedLines,
    totalSelectedUnits,
    estimatedRefundCents,
    refundMethodOptions: REFUND_METHOD_OPTIONS,
    dispositionOptions: DISPOSITION_OPTIONS,
    setLineSelected,
    setLineQuantity,
    setLineDisposition,
    setLineSerials,
    submitReturn,
  };
}
