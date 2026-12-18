<script setup>
import { computed, ref } from 'vue';

/**
 * ============================================================================
 * Component: ReportFilterBar.vue
 * ============================================================================
 *
 * PURPOSE:
 * Provides interactive query filter controls for the Sales Report, including
 * calendar date interval bounds (From / To), grouping dimension selectors,
 * payment method filters, and category/staff dropdowns.
 *
 * PROPS:
 * - from: Current start boundary date string (YYYY-MM-DD).
 * - to: Current end boundary date string (YYYY-MM-DD).
 * - group: Active grouping dimension ('day', 'product', 'category', 'user', 'payment').
 * - paymentMethod: Selected payment method filter.
 * - categoryId: Selected category filter ID.
 * - userId: Selected user/staff filter ID.
 * - categories: Available store product categories for filtering.
 * - users: Available store team users for cashier filtering.
 * - busy: Whether an active report fetch request is in flight.
 */
const props = defineProps({
  from: {
    type: String,
    required: true,
  },
  to: {
    type: String,
    required: true,
  },
  group: {
    type: String,
    default: 'day',
  },
  paymentMethod: {
    type: String,
    default: '',
  },
  categoryId: {
    type: String,
    default: '',
  },
  userId: {
    type: String,
    default: '',
  },
  categories: {
    type: Array,
    default: () => [],
  },
  users: {
    type: Array,
    default: () => [],
  },
  groupCount: {
    type: Number,
    default: 0,
  },
  busy: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits([
  'update:from',
  'update:to',
  'update:group',
  'update:paymentMethod',
  'update:categoryId',
  'update:userId',
  'submit',
  'reset',
  'preset',
]);

/**
 * Grouping dimension options for the aggregation dropdown.
 */
const groupingOptions = [
  { title: 'Day', value: 'day' },
  { title: 'Product', value: 'product' },
  { title: 'Category', value: 'category' },
  { title: 'Staff', value: 'user' },
  { title: 'Payment', value: 'payment' },
];

/**
 * Payment method filtering options.
 */
const paymentOptions = [
  { title: 'All payments', value: '' },
  { title: 'Cash', value: 'cash' },
  { title: 'Card', value: 'card' },
  { title: 'Bank transfer', value: 'bank_transfer' },
];

/**
 * Quick date presets options for inline dropdown.
 */
const presetOptions = [
  { title: 'Today', value: 'today' },
  { title: 'Last 7 Days', value: '7days' },
  { title: 'This Month', value: 'month' },
  { title: 'Last 30 Days', value: '30days' },
];

/**
 * Formats the categories list for the dropdown selector.
 */
const categoryDropdownOptions = computed(() => {
  const defaultOption = { title: 'All categories', value: '' };

  const mappedCategories = props.categories.map((cat) => {
    return {
      title: cat.name,
      value: String(cat.id),
    };
  });

  return [defaultOption, ...mappedCategories];
});

/**
 * Formats the user list for the cashier dropdown selector.
 */
const userDropdownOptions = computed(() => {
  const defaultOption = { title: 'All staff', value: '' };

  const mappedUsers = props.users.map((u) => {
    return {
      title: u.full_name || u.fullName,
      value: String(u.id),
    };
  });

  return [defaultOption, ...mappedUsers];
});

const showAdvancedFilters = ref(false);

/**
 * Counts active secondary filters inside the collapsible Advanced filters area.
 *
 * @returns {number} Count of active advanced filters.
 */
const activeAdvancedCount = computed(() => {
  let count = 0;
  if (props.paymentMethod) count += 1;
  if (props.categoryId) count += 1;
  if (props.userId) count += 1;
  return count;
});

/**
 * Builds active secondary filter chips for quick visibility and clearing.
 *
 * @returns {Array<{ key: string, label: string, emitEvent: string }>} Active filter chips.
 */
const activeFilterChips = computed(() => {
  const chips = [];
  if (props.paymentMethod) {
    const match = paymentOptions.find((o) => o.value === props.paymentMethod);
    chips.push({ key: 'paymentMethod', label: `Payment: ${match?.title || props.paymentMethod}`, emitEvent: 'update:paymentMethod' });
  }
  if (props.categoryId) {
    const match = categoryDropdownOptions.value.find((o) => o.value === String(props.categoryId));
    chips.push({ key: 'categoryId', label: `Category: ${match?.title || props.categoryId}`, emitEvent: 'update:categoryId' });
  }
  if (props.userId) {
    const match = userDropdownOptions.value.find((o) => o.value === String(props.userId));
    chips.push({ key: 'userId', label: `Staff: ${match?.title || props.userId}`, emitEvent: 'update:userId' });
  }
  return chips;
});

/**
 * Emits submission event to trigger API report fetch.
 */
function handleApply() {
  emit('submit');
}

/**
 * Emits reset event to restore default filters.
 */
function handleReset() {
  emit('reset');
}

/**
 * Emits preset range selection (e.g., 'today', '7days', '30days', 'month').
 *
 * @param {string} presetCode - Preset identifier.
 */
function handlePreset(presetCode) {
  if (presetCode) {
    emit('preset', presetCode);
  }
}
</script>

<template>
  <div class="pa-4 pb-3 border-b">
    <div class="d-flex flex-column flex-sm-row align-sm-center justify-space-between ga-2 mb-3">
      <div>
        <h2 class="text-h6 font-weight-bold mb-1">Grouped sales breakdown</h2>
        <p class="text-caption text-medium-emphasis mb-0">{{ groupCount }} groups match filters · Aggregated by {{ group }}</p>
      </div>
      <v-btn
        variant="outlined"
        size="small"
        rounded="lg"
        :prepend-icon="showAdvancedFilters ? 'mdi-chevron-up' : 'mdi-tune-variant'"
        :aria-expanded="showAdvancedFilters"
        aria-controls="sales-report-advanced-filters"
        @click="showAdvancedFilters = !showAdvancedFilters"
      >
        Advanced filters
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
    </div>

    <v-row dense align="center">
      <v-col cols="12" sm="6" md="2">
        <v-select
          :items="presetOptions"
          placeholder="Preset"
          label="Preset"
          variant="outlined"
          density="compact"
          hide-details
          @update:model-value="handlePreset"
        />
      </v-col>

      <v-col cols="12" sm="6" md="3">
        <v-text-field
          :model-value="from"
          type="date"
          label="From date"
          variant="outlined"
          density="compact"
          hide-details
          :max="to || undefined"
          @update:model-value="emit('update:from', $event)"
        />
      </v-col>

      <v-col cols="12" sm="6" md="3">
        <v-text-field
          :model-value="to"
          type="date"
          label="To date"
          variant="outlined"
          density="compact"
          hide-details
          :min="from || undefined"
          @update:model-value="emit('update:to', $event)"
        />
      </v-col>

      <v-col cols="12" sm="6" md="2">
        <v-select
          :model-value="group"
          :items="groupingOptions"
          label="Group by"
          variant="outlined"
          density="compact"
          hide-details
          @update:model-value="emit('update:group', $event)"
        />
      </v-col>

      <v-col cols="12" md="2" class="d-flex align-center justify-end">
        <div class="d-flex ga-2 w-100 justify-md-end">
          <v-btn
            variant="outlined"
            rounded="lg"
            class="flex-grow-1 flex-md-grow-0"
            :disabled="busy"
            @click="handleReset"
          >
            Reset
          </v-btn>

          <v-btn
            color="primary"
            rounded="lg"
            class="flex-grow-1 flex-md-grow-0"
            :loading="busy"
            @click="handleApply"
          >
            Run
          </v-btn>
        </div>
      </v-col>
    </v-row>

    <v-expand-transition>
      <div
        v-show="showAdvancedFilters"
        id="sales-report-advanced-filters"
        class="mt-3 pt-3 border-t"
      >
        <v-row dense>
          <v-col cols="12" sm="4">
            <v-select
              :model-value="paymentMethod"
              :items="paymentOptions"
              label="Payment"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:paymentMethod', $event)"
            />
          </v-col>

          <v-col cols="12" sm="4">
            <v-select
              :model-value="categoryId"
              :items="categoryDropdownOptions"
              label="Category"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:categoryId', $event)"
            />
          </v-col>

          <v-col cols="12" sm="4">
            <v-select
              :model-value="userId"
              :items="userDropdownOptions"
              label="Staff"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="emit('update:userId', $event)"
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
        @click:close="emit(chip.emitEvent, '')"
      >
        {{ chip.label }}
      </v-chip>
      <v-btn
        variant="text"
        size="small"
        color="primary"
        @click="handleReset"
      >
        Clear filters
      </v-btn>
    </div>
  </div>
</template>

