import { computed, onMounted, ref } from 'vue';
import { apiDownload, apiRequest } from '../../api/client.js';
import { useAuthStore } from '../../stores/auth.js';

/**
 * Available refund method filter options for returns history.
 */
export const RETURN_REFUND_METHOD_OPTIONS = [
  { title: 'All refund methods', value: '' },
  { title: 'Cash', value: 'cash' },
  { title: 'Card', value: 'card' },
  { title: 'Bank transfer', value: 'bank_transfer' },
  { title: 'Other', value: 'other' },
];

/**
 * Table headers for the Returns & Refunds register table.
 */
export const RETURNS_TABLE_HEADERS = [
  { title: 'RETURN #', key: 'returnNo', sortable: false },
  { title: 'SALE #', key: 'saleNo', sortable: false },
  { title: 'CUSTOMER', key: 'customerName', sortable: false },
  { title: 'DATE & TIME', key: 'returnedAt', sortable: false },
  { title: 'PROCESSED BY', key: 'staffName', sortable: false },
  { title: 'METHOD', key: 'refundMethod', sortable: false },
  { title: 'REFUND', key: 'refundAmount', align: 'end', sortable: false },
  { title: 'REASON', key: 'reason', sortable: false },
  { title: '', key: 'actions', sortable: false, align: 'end' },
];

/**
 * Maps a refund method enum to a clean display label.
 *
 * @param {string} method - Database refund method key.
 * @returns {string} Display label.
 */
export function formatRefundMethodLabel(method) {
  const labels = {
    cash: 'Cash',
    card: 'Card',
    bank_transfer: 'Bank transfer',
    other: 'Other',
  };
  return labels[method] || method || 'Cash';
}

/**
 * Converts a monetary amount string into integer cents for safe display formatting.
 *
 * @param {string|number|null} amount - Decimal amount.
 * @returns {number} Integer minor units.
 */
export function toReturnMoneyCents(amount) {
  if (amount === null || amount === undefined || amount === '') {
    return 0;
  }
  const normalized = String(amount).trim();
  const isNegative = normalized.startsWith('-');
  const unsigned = isNegative ? normalized.slice(1) : normalized;
  const parts = unsigned.split('.');
  const whole = Number.parseInt(parts[0] || '0', 10);
  const frac = (parts[1] || '').padEnd(2, '0').slice(0, 2);
  const cents = whole * 100 + Number.parseInt(frac || '0', 10);
  return isNegative ? -cents : cents;
}

/**
 * Composable managing paginated returns & refunds register state, detail slip viewing,
 * and Admin CSV/XLSX dataset export.
 *
 * @returns {Object} Reactive returns register state and handlers.
 */
export function useReturns() {
  const auth = useAuthStore();
  const isAdmin = computed(() => auth.isAdmin);

  const items = ref([]);
  const total = ref(0);
  const page = ref(1);
  const pageSize = ref(20);
  const loading = ref(false);
  const errorMessage = ref('');

  const search = ref('');
  const refundMethod = ref('');
  const fromDate = ref('');
  const toDate = ref('');

  const selectedReturn = ref(null);
  const detailOpen = ref(false);
  const detailLoading = ref(false);
  const exporting = ref(false);

  /**
   * Builds shared query parameters from current filters.
   *
   * @returns {URLSearchParams} Encoded filter parameters.
   */
  function buildFilterParams() {
    const params = new URLSearchParams();
    const trimmedSearch = search.value.trim();

    if (trimmedSearch) {
      params.set('q', trimmedSearch);
    }
    if (refundMethod.value) {
      params.set('refund_method', refundMethod.value);
    }
    if (fromDate.value) {
      params.set('from_date', fromDate.value);
    }
    if (toDate.value) {
      params.set('to_date', toDate.value);
    }

    return params;
  }

  /**
   * Loads paginated return & refund history from `/api/v1/returns`.
   *
   * @returns {Promise<void>} Resolves once list state updates.
   */
  async function loadReturns() {
    if (fromDate.value && toDate.value && fromDate.value > toDate.value) {
      errorMessage.value = 'The end date must not be before the start date.';
      items.value = [];
      total.value = 0;
      return;
    }

    const params = buildFilterParams();
    params.set('page', String(page.value));
    params.set('page_size', String(pageSize.value));

    loading.value = true;
    errorMessage.value = '';
    try {
      const response = await apiRequest(`/returns?${params.toString()}`);
      items.value = Array.isArray(response?.items) ? response.items : [];
      total.value = Number(response?.total ?? 0);
    } catch (error) {
      errorMessage.value = error.message || 'Could not load returns history.';
      items.value = [];
      total.value = 0;
    } finally {
      loading.value = false;
    }
  }

  /**
   * Applies updated search filter values and reloads from page 1.
   *
   * @param {Object} nextFilters - Updated filter fields.
   * @returns {void}
   */
  function applyFilters(nextFilters = {}) {
    if (nextFilters.search !== undefined) {
      search.value = nextFilters.search;
    }
    if (nextFilters.refundMethod !== undefined) {
      refundMethod.value = nextFilters.refundMethod;
    }
    if (nextFilters.fromDate !== undefined) {
      fromDate.value = nextFilters.fromDate;
    }
    if (nextFilters.toDate !== undefined) {
      toDate.value = nextFilters.toDate;
    }

    page.value = 1;
    loadReturns();
  }

  /**
   * Clears all return filters back to defaults and refreshes the register.
   *
   * @returns {void}
   */
  function resetFilters() {
    search.value = '';
    refundMethod.value = '';
    fromDate.value = '';
    toDate.value = '';
    page.value = 1;
    loadReturns();
  }

  /**
   * Handles table pagination changes from ResponsiveTable.
   *
   * @param {Object} options - Table options object.
   * @returns {void}
   */
  function onTableOptions(options) {
    const nextPage = options.page || 1;
    const nextSize = options.itemsPerPage || pageSize.value;

    if (nextPage === page.value && nextSize === pageSize.value) {
      return;
    }

    page.value = nextPage;
    pageSize.value = nextSize;
    loadReturns();
  }

  /**
   * Fetches full line-item and serial details for a return and opens the return receipt dialog.
   *
   * @param {string} returnId - Return primary key ID.
   * @returns {Promise<void>} Resolves when dialog details finish loading.
   */
  async function openReturnDetail(returnId) {
    detailOpen.value = true;
    detailLoading.value = true;
    selectedReturn.value = null;

    try {
      const detail = await apiRequest(`/returns/${returnId}`);
      selectedReturn.value = detail;
    } catch (error) {
      errorMessage.value = error.message || 'Could not load return details.';
      detailOpen.value = false;
    } finally {
      detailLoading.value = false;
    }
  }

  /**
   * Downloads filtered returns dataset as XLSX or CSV (Admin only).
   *
   * @param {string} format - 'xlsx' or 'csv'.
   * @returns {Promise<void>} Resolves when download starts.
   */
  async function exportReturns(format = 'xlsx') {
    if (!isAdmin.value) {
      return;
    }

    const params = buildFilterParams();
    params.set('format', format);

    exporting.value = true;
    errorMessage.value = '';
    try {
      await apiDownload(`/exports/returns?${params.toString()}`, `returns.${format}`);
    } catch (error) {
      errorMessage.value = error.message || 'Could not export returns.';
    } finally {
      exporting.value = false;
    }
  }

  onMounted(() => {
    loadReturns();
  });

  return {
    isAdmin,
    items,
    total,
    page,
    pageSize,
    loading,
    errorMessage,
    search,
    refundMethod,
    fromDate,
    toDate,
    selectedReturn,
    detailOpen,
    detailLoading,
    exporting,
    headers: RETURNS_TABLE_HEADERS,
    refundMethodOptions: RETURN_REFUND_METHOD_OPTIONS,
    loadReturns,
    applyFilters,
    resetFilters,
    onTableOptions,
    openReturnDetail,
    exportReturns,
  };
}
