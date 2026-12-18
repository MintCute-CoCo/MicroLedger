<script setup>
/**
 * Inventory Transaction Ledger Historical Records Section
 *
 * PURPOSE:
 * Displays the immutable, append-only history of physical stock changes
 * (sales, stock-ins, initial opening seeds, void reversals, and adjustments).
 */
import { computed } from 'vue';
import ResponsiveTable from '../ResponsiveTable.vue';
import { formatDateTime } from '../../utils/format.js';

const props = defineProps({
  items: {
    type: Array,
    default: () => [],
  },
  itemsLength: {
    type: Number,
    default: 0,
  },
  page: {
    type: Number,
    default: 1,
  },
  pageSize: {
    type: Number,
    default: 25,
  },
  loading: Boolean,
  headers: {
    type: Array,
    default: () => [],
  },
  type: {
    type: String,
    default: 'all',
  },
  from: {
    type: String,
    default: '',
  },
  to: {
    type: String,
    default: '',
  },
});

const emit = defineEmits([
  'update:type',
  'update:from',
  'update:to',
  'options',
]);

const movementTypes = [
  { title: 'All movements', value: 'all' },
  { title: 'Stock in', value: 'stock_in' },
  { title: 'Adjustment', value: 'adjustment' },
  { title: 'Sale', value: 'sale' },
  { title: 'Opening stock', value: 'opening' },
  { title: 'Void reversal', value: 'void_reversal' },
];

/**
 * Adds a plus sign to positive stock changes for clear ledger display.
 *
 * @param {number} value - Signed stock quantity change.
 * @returns {string} Quantity change with a sign when positive.
 */
function formatChange(value) {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value}`;
}

/**
 * Active filter chip descriptors for inventory movement history.
 *
 * @returns {Array<{ key: string, label: string, clear: Function }>} Active filter chips.
 */
const activeFilterChips = computed(() => {
  const chips = [];
  if (props.type && props.type !== 'all') {
    const match = movementTypes.find((t) => t.value === props.type);
    chips.push({ key: 'type', label: `Type: ${match?.title || props.type}`, clear: () => emit('update:type', 'all') });
  }
  if (props.from) {
    chips.push({ key: 'from', label: `From: ${props.from}`, clear: () => emit('update:from', '') });
  }
  if (props.to) {
    chips.push({ key: 'to', label: `To: ${props.to}`, clear: () => emit('update:to', '') });
  }
  return chips;
});

/**
 * Clears all active movement filters in one click.
 *
 * @returns {void}
 */
function clearAllFilters() {
  emit('update:type', 'all');
  emit('update:from', '');
  emit('update:to', '');
}
</script>

<template>
  <v-card id="movement-history" rounded="xl" variant="outlined">
    <v-card-text>
      <div class="mb-3">
        <h2 class="text-h6 font-weight-bold">Movement history</h2>
        <p class="text-caption text-medium-emphasis mb-0">
          {{ props.itemsLength }} movements match these filters
        </p>
      </div>

      <v-row dense>
        <v-col cols="12" sm="6" md="4">
          <v-select
            :model-value="props.type"
            :items="movementTypes"
            label="Movement type"
            variant="outlined"
            density="compact"
            hide-details
            @update:model-value="emit('update:type', $event)"
          />
        </v-col>
        <v-col cols="12" sm="6" md="4">
          <v-text-field
            :model-value="props.from"
            type="date"
            label="From date"
            variant="outlined"
            density="compact"
            hide-details
            @update:model-value="emit('update:from', $event)"
          />
        </v-col>
        <v-col cols="12" sm="6" md="4">
          <v-text-field
            :model-value="props.to"
            type="date"
            label="To date"
            variant="outlined"
            density="compact"
            hide-details
            @update:model-value="emit('update:to', $event)"
          />
        </v-col>
      </v-row>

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
    </v-card-text>

    <ResponsiveTable
      :headers="props.headers"
      :items="props.items"
      :server="true"
      :items-length="props.itemsLength"
      :page="props.page"
      :items-per-page="props.pageSize"
      :items-per-page-options="[5, 10, 25]"
      :loading="props.loading"
      @update:options="emit('options', $event)"
    >
      <template #item.time="{ item }">
        <span class="text-body-2 text-medium-emphasis">{{ formatDateTime(item.time) }}</span>
      </template>
      <template #item.product="{ item }">
        <div>
          <div class="text-body-2 font-weight-medium">{{ item.product }}</div>
          <div class="text-caption text-medium-emphasis">{{ item.sku }}</div>
        </div>
      </template>
      <template #item.change="{ item }">
        <strong
          class="text-body-2"
          :class="item.change > 0 ? 'text-success' : 'text-error'"
        >
          {{ formatChange(item.change) }}
        </strong>
      </template>
      <template #item.balance="{ item }">
        <strong class="text-body-2">{{ item.balance }}</strong>
      </template>
      <template #item.reason="{ item }">
        <span class="text-body-2 text-medium-emphasis">{{ item.reason || '—' }}</span>
      </template>
      <template #no-data>
        <v-empty-state
          icon="mdi-history"
          title="No movements match this filter"
        />
      </template>
    </ResponsiveTable>
  </v-card>
</template>
