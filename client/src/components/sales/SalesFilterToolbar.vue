<script setup>
/**
 * SalesFilterToolbar.vue
 *
 * Multidimensional filter toolbar for sales history:
 * primary row (search, status, payment method, Advanced filters toggle)
 * and collapsible advanced row (staff, customer, date range, monetary range),
 * plus active filter chips and one-click clear.
 */
import { computed, ref } from 'vue';
import {
  SALE_PAYMENT_ITEMS,
  SALE_STATUS_ITEMS,
  UNFILTERED_SALE_VALUE,
  toPaymentMethodParam,
  toStatusParam,
} from '../../composables/sales/useSalesFilters.js';

const props = defineProps({
  search: {
    type: String,
    default: '',
  },
  selectedUserId: {
    type: [String, Number],
    default: null,
  },
  users: {
    type: Array,
    default: () => [],
  },
  selectedCustomerId: {
    type: [String, Number],
    default: null,
  },
  customerSearch: {
    type: String,
    default: '',
  },
  customerOptions: {
    type: Array,
    default: () => [],
  },
  payment: {
    type: String,
    default: '',
  },
  payments: {
    type: Array,
    default: () => [],
  },
  status: {
    type: String,
    default: '',
  },
  statuses: {
    type: Array,
    default: () => [],
  },
  fromDate: {
    type: String,
    default: '',
  },
  toDate: {
    type: String,
    default: '',
  },
  minTotal: {
    type: [String, Number],
    default: '',
  },
  maxTotal: {
    type: [String, Number],
    default: '',
  },
});

const emit = defineEmits([
  'update:search',
  'update:selectedUserId',
  'update:selectedCustomerId',
  'update:customerSearch',
  'update:payment',
  'update:status',
  'update:fromDate',
  'update:toDate',
  'update:minTotal',
  'update:maxTotal',
]);

const showAdvancedFilters = ref(false);

/**
 * Counts active secondary filters inside the collapsible Advanced filters panel.
 *
 * @returns {number} Active advanced filter count.
 */
const activeAdvancedCount = computed(() => {
  let count = 0;
  if (props.selectedUserId) count += 1;
  if (props.selectedCustomerId) count += 1;
  if (props.fromDate) count += 1;
  if (props.toDate) count += 1;
  if (props.minTotal !== '' && props.minTotal !== null) count += 1;
  if (props.maxTotal !== '' && props.maxTotal !== null) count += 1;
  return count;
});

const statusItems = computed(() => {
  if (!props.statuses.length) {
    return SALE_STATUS_ITEMS;
  }
  return props.statuses.map((item) => {
    if (typeof item === 'string') {
      return {
        title: item,
        value: toStatusParam(item) || UNFILTERED_SALE_VALUE,
      };
    }
    return item;
  });
});

const paymentItems = computed(() => {
  if (!props.payments.length) {
    return SALE_PAYMENT_ITEMS;
  }
  return props.payments.map((item) => {
    if (typeof item === 'string') {
      return {
        title: item,
        value: toPaymentMethodParam(item) || UNFILTERED_SALE_VALUE,
      };
    }
    return item;
  });
});

/**
 * Builds active filter chip descriptors for clearable display.
 *
 * @returns {Array<{ key: string, label: string, clear: Function }>} Active filter chips.
 */
const activeFilterChips = computed(() => {
  const chips = [];
  if (props.search) {
    chips.push({ key: 'search', label: `Search: ${props.search}`, clear: () => emit('update:search', '') });
  }
  const activeStatus = toStatusParam(props.status);
  if (activeStatus) {
    const match = statusItems.value.find((s) => s.value === activeStatus);
    chips.push({ key: 'status', label: `Status: ${match?.title || activeStatus}`, clear: () => emit('update:status', UNFILTERED_SALE_VALUE) });
  }
  const activePayment = toPaymentMethodParam(props.payment);
  if (activePayment) {
    const match = paymentItems.value.find((p) => p.value === activePayment);
    chips.push({ key: 'payment', label: `Payment: ${match?.title || activePayment}`, clear: () => emit('update:payment', UNFILTERED_SALE_VALUE) });
  }
  if (props.selectedUserId) {
    const match = props.users.find((u) => u.id === props.selectedUserId);
    chips.push({ key: 'user', label: `Staff: ${match?.fullName || props.selectedUserId}`, clear: () => emit('update:selectedUserId', null) });
  }
  if (props.selectedCustomerId) {
    const match = props.customerOptions.find((c) => c.id === props.selectedCustomerId);
    chips.push({ key: 'customer', label: `Customer: ${match?.name || props.selectedCustomerId}`, clear: () => emit('update:selectedCustomerId', null) });
  }
  if (props.fromDate) {
    chips.push({ key: 'fromDate', label: `From: ${props.fromDate}`, clear: () => emit('update:fromDate', '') });
  }
  if (props.toDate) {
    chips.push({ key: 'toDate', label: `To: ${props.toDate}`, clear: () => emit('update:toDate', '') });
  }
  if (props.minTotal !== '' && props.minTotal !== null) {
    chips.push({ key: 'minTotal', label: `Min: ${props.minTotal}`, clear: () => emit('update:minTotal', '') });
  }
  if (props.maxTotal !== '' && props.maxTotal !== null) {
    chips.push({ key: 'maxTotal', label: `Max: ${props.maxTotal}`, clear: () => emit('update:maxTotal', '') });
  }
  return chips;
});

/**
 * Clears all active sales filters in one action.
 *
 * @returns {void}
 */
function clearAllFilters() {
  emit('update:search', '');
  emit('update:selectedUserId', null);
  emit('update:selectedCustomerId', null);
  emit('update:customerSearch', '');
  emit('update:payment', '');
  emit('update:status', '');
  emit('update:fromDate', '');
  emit('update:toDate', '');
  emit('update:minTotal', '');
  emit('update:maxTotal', '');
}
</script>

<template>
  <div class="sales-filter-toolbar">
    <v-row dense align="center">
      <v-col cols="12" sm="6" md="4">
        <v-text-field
          :model-value="props.search"
          placeholder="Search sale, customer or staff"
          label="Search"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="compact"
          hide-details
          @update:model-value="emit('update:search', $event)"
        />
      </v-col>
      <v-col cols="12" sm="6" md="3">
        <v-select
          :model-value="props.status"
          :items="statusItems"
          label="Status"
          variant="outlined"
          density="compact"
          hide-details
          @update:model-value="emit('update:status', $event)"
        />
      </v-col>
      <v-col cols="12" sm="6" md="3">
        <v-select
          :model-value="props.payment"
          :items="paymentItems"
          label="Payment method"
          variant="outlined"
          density="compact"
          hide-details
          @update:model-value="emit('update:payment', $event)"
        />
      </v-col>
      <v-col cols="12" sm="6" md="2" class="d-flex justify-end">
        <v-btn
          variant="outlined"
          rounded="lg"
          class="w-100 w-md-auto"
          :prepend-icon="showAdvancedFilters ? 'mdi-chevron-up' : 'mdi-tune-variant'"
          :aria-expanded="showAdvancedFilters"
          aria-controls="sales-advanced-filters"
          @click="showAdvancedFilters = !showAdvancedFilters"
        >
          Advanced
          <v-chip
            v-if="activeAdvancedCount"
            size="x-small"
            color="primary"
            variant="tonal"
            class="ml-2"
          >
            {{ activeAdvancedCount }}
          </v-chip>
        </v-btn>
      </v-col>
    </v-row>

    <v-expand-transition>
      <div
        v-show="showAdvancedFilters"
        id="sales-advanced-filters"
        class="mt-3 pt-3 border-t"
      >
        <v-row dense>
          <v-col cols="12" sm="6" md="4">
            <v-select
              :model-value="props.selectedUserId"
              :items="[
                { title: 'All staff', value: null },
                ...props.users.map((user) => ({ title: user.fullName, value: user.id }))
              ]"
              label="Staff"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:selectedUserId', $event)"
            />
          </v-col>
          <v-col cols="12" sm="6" md="4">
            <v-autocomplete
              :model-value="props.selectedCustomerId"
              :search="props.customerSearch"
              :items="[
                { id: null, name: 'All customers' },
                ...props.customerOptions
              ]"
              item-title="name"
              item-value="id"
              label="Customer"
              no-filter
              clearable
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:selectedCustomerId', $event)"
              @update:search="emit('update:customerSearch', $event)"
            />
          </v-col>
          <v-col cols="6" sm="6" md="2">
            <v-text-field
              :model-value="props.fromDate"
              type="date"
              label="From date"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:fromDate', $event)"
            />
          </v-col>
          <v-col cols="6" sm="6" md="2">
            <v-text-field
              :model-value="props.toDate"
              type="date"
              label="To date"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:toDate', $event)"
            />
          </v-col>
          <v-col cols="6" sm="6" md="2">
            <v-text-field
              :model-value="props.minTotal"
              type="number"
              label="Min total"
              placeholder="0"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:minTotal', $event)"
            />
          </v-col>
          <v-col cols="6" sm="6" md="2">
            <v-text-field
              :model-value="props.maxTotal"
              type="number"
              label="Max total"
              placeholder="No max"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:maxTotal', $event)"
            />
          </v-col>
        </v-row>
      </div>
    </v-expand-transition>

    <div
      v-if="activeFilterChips.length"
      class="d-flex flex-wrap align-center ga-2 mt-3"
    >
      <span class="text-caption text-medium-emphasis">Active filters:</span>
      <v-chip
        v-for="chip in activeFilterChips"
        :key="chip.key"
        size="small"
        variant="tonal"
        color="primary"
        closable
        @click:close="chip.clear()"
      >
        {{ chip.label }}
      </v-chip>
      <v-btn
        variant="text"
        size="small"
        color="primary"
        @click="clearAllFilters"
      >
        Clear all
      </v-btn>
    </div>
  </div>
</template>
