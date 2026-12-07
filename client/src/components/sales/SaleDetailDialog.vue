<script setup>
/**
 * SaleDetailDialog.vue
 *
 * Detailed receipt breakdown modal displaying customer info, line items with individual
 * serial numbers, payment breakdown, warranty coverage periods, receipt printing, and admin void controls.
 */
import { computed } from 'vue';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import { toReturnMoneyCents } from '../../composables/returns/useReturns.js';

const props = defineProps({
  open: Boolean,
  sale: {
    type: Object,
    default: null,
  },
  isAdmin: Boolean,
  voidReason: {
    type: String,
    default: '',
  },
});

const emit = defineEmits([
  'update:open',
  'update:voidReason',
  'void',
  'print',
  'process-return',
  'view-return',
  'close',
]);

/**
 * Checks whether any line item still has unreturned units available for a return.
 */
const canProcessReturn = computed(() => {
  if (!props.sale || props.sale.status !== 'Completed') {
    return false;
  }

  const lines = Array.isArray(props.sale.items) ? props.sale.items : [];
  for (const line of lines) {
    if (Number(line.remainingQty ?? line.quantity ?? 0) > 0) {
      return true;
    }
  }
  return false;
});

/**
 * Closes the dialog and informs the parent that the selected sale should clear.
 *
 * @returns {void} Emits the close state and clear-selection event.
 */
function closeDialog() {
  emit('update:open', false);
  emit('close');
}

/**
 * Synchronizes Vuetify's dialog state and clears the selected sale on dismissal.
 *
 * @param {boolean} isOpen - Whether the dialog should remain open.
 * @returns {void} Emits state changes to the parent.
 */
function updateOpen(isOpen) {
  emit('update:open', isOpen);

  if (!isOpen) {
    emit('close');
  }
}

/**
 * Updates the void reason through the parent-owned composable state.
 *
 * @param {string} value - New void reason.
 * @returns {void} Emits the updated reason.
 */
function updateVoidReason(value) {
  emit('update:voidReason', value);
}
</script>

<template>
  <v-dialog
    :model-value="props.open"
    max-width="490"
    @update:model-value="updateOpen"
  >
    <v-card
      v-if="props.sale"
      rounded="xl"
      class="pa-5"
    >
      <div class="dialog-heading">
        <div>
          <span class="text-overline text-medium-emphasis">TRANSACTION DETAIL</span>
          <h2 class="text-h6 font-weight-bold">{{ props.sale.number }}</h2>
        </div>

        <v-btn
          icon="mdi-close"
          variant="text"
          aria-label="Close details"
          @click="closeDialog"
        />
      </div>

      <div class="d-flex flex-wrap ga-2 my-3">
        <v-chip
          :color="props.sale.status === 'Voided' ? 'error' : 'success'"
          variant="tonal"
          size="small"
        >
          {{ props.sale.status }}
        </v-chip>

        <v-chip
          v-if="props.sale.returnStatus && props.sale.returnStatus !== 'none'"
          color="warning"
          variant="tonal"
          size="small"
        >
          {{ props.sale.returnStatus === 'fully_returned' ? 'Fully returned' : 'Partially returned' }}
        </v-chip>
      </div>

      <v-row class="py-2">
        <v-col cols="12" sm="6">
          <div class="text-caption text-medium-emphasis">Customer</div>
          <div class="text-body-2">{{ props.sale.customer }}</div>
        </v-col>
        <v-col cols="12" sm="6">
          <div class="text-caption text-medium-emphasis">Date & time</div>
          <div class="text-body-2">{{ formatDateTime(props.sale.createdAt) }}</div>
        </v-col>
        <v-col cols="12" sm="6">
          <div class="text-caption text-medium-emphasis">Cashier</div>
          <div class="text-body-2">{{ props.sale.staff }}</div>
        </v-col>
        <v-col cols="12" sm="6">
          <div class="text-caption text-medium-emphasis">Payment method</div>
          <div class="text-body-2">{{ props.sale.payment }}</div>
        </v-col>
      </v-row>

      <div class="d-flex align-center justify-space-between py-2">
        <span class="text-body-2 text-medium-emphasis">Original total</span>
        <strong class="text-h6">{{ formatMoney(props.sale.total) }}</strong>
      </div>

      <div
        v-if="props.sale.returnedTotal > 0"
        class="d-flex align-center justify-space-between py-1"
      >
        <span class="text-body-2 text-warning">Refunded</span>
        <strong class="text-body-2 text-warning">-{{ formatMoney(props.sale.returnedTotal) }}</strong>
      </div>

      <div
        v-if="props.sale.returnedTotal > 0"
        class="d-flex align-center justify-space-between pb-3 border-b"
      >
        <span class="text-body-2 font-weight-bold">Net retained</span>
        <strong class="text-h6 text-primary">{{ formatMoney(props.sale.netTotal) }}</strong>
      </div>

      <div
        v-if="props.sale.items?.length"
        class="sale-items mt-2"
      >
        <v-list
          density="compact"
          class="py-0"
        >
          <v-list-item
            v-for="line in props.sale.items"
            :key="line.id"
            :title="`${line.quantity} × ${line.name}`"
            :subtitle="line.returnedQty > 0 ? `${formatMoney(line.lineTotal)} · Returned ${line.returnedQty} of ${line.quantity}` : formatMoney(line.lineTotal)"
          />
        </v-list>
      </div>

      <div v-if="props.sale.returns?.length" class="mt-3 pt-3 border-t">
        <div class="text-overline text-medium-emphasis mb-1">RECORDED RETURNS</div>
        <v-list density="compact" class="py-0">
          <v-list-item
            v-for="ret in props.sale.returns"
            :key="ret.id"
            class="px-0"
            @click="emit('view-return', ret)"
          >
            <template #title>
              <span class="text-body-2 font-weight-bold text-primary cursor-pointer">
                {{ ret.returnNo }}
              </span>
              <span class="text-caption text-medium-emphasis ml-2">
                {{ formatDateTime(ret.returnedAt) }}
              </span>
            </template>
            <template #subtitle>
              <span class="text-caption">{{ ret.reason }}</span>
            </template>
            <template #append>
              <span class="text-body-2 font-weight-bold text-warning">
                -{{ formatMoney(toReturnMoneyCents(ret.refundAmount)) }}
              </span>
            </template>
          </v-list-item>
        </v-list>
      </div>

      <v-alert
        v-if="props.isAdmin && props.sale.status === 'Completed' && props.sale.returnCount > 0"
        type="info"
        variant="tonal"
        density="compact"
        class="mt-3"
      >
        Sales with partial returns cannot be voided cleanly; return any remaining items instead.
      </v-alert>

      <div
        v-else-if="props.isAdmin && props.sale.status === 'Completed'"
        class="mt-3"
      >
        <v-text-field
          :model-value="props.voidReason"
          label="Reason for voiding"
          maxlength="255"
          variant="outlined"
          density="compact"
          @update:model-value="updateVoidReason"
        />
        <v-btn
          color="error"
          variant="outlined"
          :disabled="!props.voidReason.trim()"
          @click="emit('void')"
        >
          Void sale and restore stock
        </v-btn>
      </div>

      <div class="d-flex flex-wrap justify-end ga-2 mt-4">
        <v-btn
          v-if="canProcessReturn"
          variant="outlined"
          color="warning"
          rounded="lg"
          prepend-icon="mdi-keyboard-return"
          @click="emit('process-return')"
        >
          Process return
        </v-btn>
        <v-btn
          variant="outlined"
          prepend-icon="mdi-printer"
          rounded="lg"
          @click="emit('print')"
        >
          Print receipt
        </v-btn>
        <v-btn
          color="primary"
          rounded="lg"
          @click="closeDialog"
        >
          Done
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>
