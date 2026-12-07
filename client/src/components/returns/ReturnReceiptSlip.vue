<script setup>
/**
 * ReturnReceiptSlip.vue
 *
 * Printable return credit slip rendered inside Vuetify outlined surfaces without raw HTML tables.
 */
import { toReturnMoneyCents, formatRefundMethodLabel } from '../../composables/returns/useReturns.js';
import { formatDateTime, formatMoney } from '../../utils/format.js';

const props = defineProps({
  returnRecord: {
    type: Object,
    required: true,
  },
});
</script>

<template>
  <v-card id="microledger-printable-receipt" rounded="xl" variant="outlined" class="bg-surface pa-5 receipt-slip-card">
    <div class="text-center mb-4">
      <div class="text-overline text-medium-emphasis">RETURN CREDIT SLIP</div>
      <div class="text-h6 font-weight-bold">{{ props.returnRecord.returnNo }}</div>
      <div class="text-caption text-medium-emphasis">
        Against sale {{ props.returnRecord.saleNo }}
      </div>
    </div>

    <v-divider class="my-3" />

    <div class="d-flex justify-space-between text-caption mb-1">
      <span class="text-medium-emphasis">Returned at</span>
      <span>{{ formatDateTime(props.returnRecord.returnedAt) }}</span>
    </div>
    <div class="d-flex justify-space-between text-caption mb-1">
      <span class="text-medium-emphasis">Processed by</span>
      <span>{{ props.returnRecord.staffName }}</span>
    </div>
    <div class="d-flex justify-space-between text-caption mb-1">
      <span class="text-medium-emphasis">Customer</span>
      <span>{{ props.returnRecord.customerName }}</span>
    </div>
    <div class="d-flex justify-space-between text-caption mb-1">
      <span class="text-medium-emphasis">Refund method</span>
      <span>{{ formatRefundMethodLabel(props.returnRecord.refundMethod) }}</span>
    </div>
    <div v-if="props.returnRecord.refundReference" class="d-flex justify-space-between text-caption mb-1">
      <span class="text-medium-emphasis">Reference</span>
      <span>{{ props.returnRecord.refundReference }}</span>
    </div>
    <div class="d-flex justify-space-between text-caption mb-1">
      <span class="text-medium-emphasis">Reason</span>
      <span class="text-right">{{ props.returnRecord.reason }}</span>
    </div>

    <v-divider class="my-3" />

    <div class="text-overline text-medium-emphasis mb-2">RETURNED ITEMS</div>

    <div
      v-for="item in props.returnRecord.items || []"
      :key="item.id"
      class="py-2 border-b"
    >
      <div class="d-flex justify-space-between align-start ga-2">
        <div>
          <div class="text-body-2 font-weight-medium">{{ item.name }}</div>
          <div class="text-caption text-medium-emphasis">
            SKU: {{ item.sku }} · Qty: {{ item.quantity }}
          </div>
          <div v-if="item.serialNumbers?.length" class="text-caption text-medium-emphasis">
            S/N: {{ item.serialNumbers.join(', ') }}
          </div>
        </div>
        <div class="text-right">
          <div class="text-body-2 font-weight-bold">
            {{ formatMoney(toReturnMoneyCents(item.refundAmount)) }}
          </div>
          <v-chip
            size="x-small"
            variant="tonal"
            :color="item.disposition === 'restock' ? 'success' : 'warning'"
            class="mt-1"
          >
            {{ item.disposition === 'restock' ? 'Restocked' : 'Damaged' }}
          </v-chip>
        </div>
      </div>
    </div>

    <div class="d-flex justify-space-between align-center pt-4">
      <span class="text-body-2 font-weight-bold">Total Refunded</span>
      <span class="text-h6 font-weight-bold text-primary">
        {{ formatMoney(toReturnMoneyCents(props.returnRecord.refundAmount)) }}
      </span>
    </div>
  </v-card>
</template>
