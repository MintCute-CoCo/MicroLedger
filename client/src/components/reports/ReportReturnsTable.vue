<script setup>
/**
 * ReportReturnsTable.vue
 *
 * Renders the partial returns & refunds breakdown table card inside the analytical sales report.
 */
import { toCents } from '../../composables/reports/useSalesReport.js';
import { formatRefundMethodLabel } from '../../composables/returns/useReturns.js';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import ResponsiveTable from '../ResponsiveTable.vue';

const props = defineProps({
  returns: {
    type: Array,
    default: () => [],
  },
  returnsSummary: {
    type: Object,
    required: true,
  },
  headers: {
    type: Array,
    required: true,
  },
  busy: {
    type: Boolean,
    default: false,
  },
});
</script>

<template>
  <v-card
    rounded="xl"
    variant="outlined"
    class="sales-card mb-4"
  >
    <div class="d-flex flex-column flex-sm-row align-start align-sm-center justify-space-between ga-3 pa-4 border-b">
      <div>
        <div class="d-flex align-center">
          <v-icon
            icon="mdi-keyboard-return"
            size="18"
            color="warning"
            class="mr-2"
          />
          <h2 class="text-h6 font-weight-bold mb-1">Returns and refunds</h2>
        </div>

        <p class="text-caption text-medium-emphasis mb-0">
          Refunds attributed to return date · {{ props.returnsSummary.count }} returns
        </p>
      </div>

      <v-chip
        :color="props.returns.length > 0 ? 'warning' : 'default'"
        variant="tonal"
        size="small"
      >
        {{ props.returnsSummary.count }} Returns · {{ formatMoney(props.returnsSummary.totalCents) }}
      </v-chip>
    </div>

    <ResponsiveTable
      v-if="props.returns.length > 0"
      :headers="props.headers"
      :items="props.returns"
      :loading="props.busy"
      :items-per-page="5"
      :items-per-page-options="[5, 10, 25]"
      item-key="return_no"
      density="compact"
      hover
    >
      <template #item.returned_at="{ item }">
        <span>{{ formatDateTime(item.returned_at) }}</span>
      </template>

      <template #item.customer="{ item }">
        <span>{{ item.customer || 'Walk-in Customer' }}</span>
      </template>

      <template #item.refund_method="{ item }">
        <v-chip size="x-small" variant="tonal">
          {{ formatRefundMethodLabel(item.refund_method) }}
        </v-chip>
      </template>

      <template #item.refund_amount="{ item }">
        <span class="font-weight-bold text-warning">
          {{ formatMoney(toCents(item.refund_amount)) }}
        </span>
      </template>
    </ResponsiveTable>

    <div v-else class="pa-6 text-center text-caption text-medium-emphasis">
      No partial returns or refunds recorded in the selected range.
    </div>
  </v-card>
</template>
