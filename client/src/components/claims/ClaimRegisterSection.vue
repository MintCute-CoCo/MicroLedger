<script setup>
/**
 * Warranty Claim Registry Data Table & Filter Panel
 *
 * PURPOSE:
 * Displays active and historical warranty claims, highlighting overdue status
 * with color-coded warning chips, supplier tracking links, and workflow action buttons.
 */
import { computed, ref } from 'vue';
import ResponsiveTable from '../ResponsiveTable.vue';
import { formatDate } from '../../utils/format.js';
import { formatResolution, getResolutionColor } from '../../composables/claims/index.js';

const props = defineProps({
  rows: {
    type: Array,
    default: () => [],
  },
  total: {
    type: Number,
    default: 0,
  },
  activeCount: {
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
  busy: Boolean,
  filters: {
    type: Object,
    required: true,
  },
  statuses: {
    type: Array,
    default: () => [],
  },
  suppliers: {
    type: Array,
    default: () => [],
  },
  headers: {
    type: Array,
    default: () => [],
  },
  availableTransitions: {
    type: Function,
    required: true,
  },
});

const emit = defineEmits([
  'options',
  'show-detail',
  'start-transition',
  'update:filters',
]);

const showAdvancedFilters = ref(false);

/**
 * Counts active secondary filters inside the collapsible Advanced filters panel.
 *
 * @returns {number} Active advanced filter count.
 */
const activeAdvancedCount = computed(() => {
  let count = 0;
  if (props.filters.supplierId) count += 1;
  if (props.filters.from) count += 1;
  if (props.filters.to) count += 1;
  return count;
});

/**
 * Builds active filter chip descriptors for clearable display.
 *
 * @returns {Array<{ key: string, label: string, resetValue: * }>} Active filter chips.
 */
const activeFilterChips = computed(() => {
  const chips = [];
  if (props.filters.status && props.filters.status !== 'all') {
    chips.push({ key: 'status', label: `Status: ${props.filters.status}`, resetValue: 'all' });
  }
  if (props.filters.phone) {
    chips.push({ key: 'phone', label: `Phone: ${props.filters.phone}`, resetValue: '' });
  }
  if (props.filters.overdue) {
    chips.push({ key: 'overdue', label: 'Overdue only', resetValue: false });
  }
  if (props.filters.supplierId) {
    const match = props.suppliers.find((s) => s.id === props.filters.supplierId);
    chips.push({ key: 'supplierId', label: `Supplier: ${match?.name || props.filters.supplierId}`, resetValue: null });
  }
  if (props.filters.from) {
    chips.push({ key: 'from', label: `From: ${props.filters.from}`, resetValue: '' });
  }
  if (props.filters.to) {
    chips.push({ key: 'to', label: `To: ${props.filters.to}`, resetValue: '' });
  }
  return chips;
});

/**
 * Clears all active claim filters in one action.
 *
 * @returns {void}
 */
function clearAllFilters() {
  emit('update:filters', {
    status: 'all',
    supplierId: null,
    phone: '',
    from: '',
    to: '',
    overdue: false,
  });
}

/**
 * Emits a partial filter update to parent composable state without mutating props directly.
 *
 * @param {string} key - Filter field name.
 * @param {*} value - Updated filter value.
 * @returns {void}
 */
function updateFilterField(key, value) {
  emit('update:filters', {
    ...props.filters,
    [key]: value,
  });
}
</script>

<template>
  <v-row>
    <v-col cols="12" sm="6">
      <v-card rounded="xl" variant="outlined" class="pa-4">
        <div class="d-flex align-center ga-3">
          <v-avatar color="primary" variant="tonal" rounded="lg">
            <v-icon icon="mdi-clipboard-text-outline" />
          </v-avatar>
          <div>
            <div class="text-caption text-medium-emphasis">Total claims</div>
            <div class="text-h6 font-weight-bold">{{ props.total }}</div>
          </div>
        </div>
      </v-card>
    </v-col>
    <v-col cols="12" sm="6">
      <v-card rounded="xl" variant="outlined" class="pa-4">
        <div class="d-flex align-center ga-3">
          <v-avatar color="warning" variant="tonal" rounded="lg">
            <v-icon icon="mdi-clock-alert-outline" />
          </v-avatar>
          <div>
            <div class="text-caption text-medium-emphasis">Active cases</div>
            <div class="text-h6 font-weight-bold">{{ props.activeCount }}</div>
          </div>
        </div>
      </v-card>
    </v-col>

    <v-col cols="12">
      <v-card rounded="xl" variant="outlined">
        <v-card-title class="d-flex flex-wrap align-center justify-space-between ga-2">
          <div>
            <div class="text-h6 font-weight-bold">Warranty claims</div>
            <div class="text-caption text-medium-emphasis">
              {{ props.total }} recorded claims · track lifecycle through collection
            </div>
          </div>
          <v-chip color="primary" variant="tonal" size="small">
            {{ props.total }} Claims
          </v-chip>
        </v-card-title>

        <v-card-text class="pt-3">
          <v-row dense align="center">
            <v-col cols="12" sm="6" md="3">
              <v-select
                :model-value="props.filters.status"
                :items="[
                  { title: 'All statuses', value: 'all' },
                  ...props.statuses.map((status) => ({ title: status, value: status }))
                ]"
                label="Status"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="updateFilterField('status', $event)"
              />
            </v-col>
            <v-col cols="12" sm="6" md="4">
              <v-text-field
                :model-value="props.filters.phone"
                label="Customer phone"
                placeholder="Search phone"
                prepend-inner-icon="mdi-magnify"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="updateFilterField('phone', $event)"
              />
            </v-col>
            <v-col cols="12" sm="6" md="2">
              <v-checkbox
                :model-value="props.filters.overdue"
                label="Overdue only"
                density="compact"
                hide-details
                @update:model-value="updateFilterField('overdue', Boolean($event))"
              />
            </v-col>
            <v-col cols="12" sm="6" md="3" class="d-flex justify-end ga-2">
              <v-btn
                variant="outlined"
                rounded="lg"
                :prepend-icon="showAdvancedFilters ? 'mdi-chevron-up' : 'mdi-tune-variant'"
                :aria-expanded="showAdvancedFilters"
                aria-controls="claims-advanced-filters"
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
            </v-col>
          </v-row>

          <v-expand-transition>
            <div v-show="showAdvancedFilters" id="claims-advanced-filters" class="mt-3 pt-3 border-t">
              <v-row dense>
                <v-col cols="12" sm="4">
                  <v-select
                    :model-value="props.filters.supplierId"
                    :items="[
                      { title: 'All suppliers', value: null },
                      ...props.suppliers.map((supplier) => ({
                        title: supplier.name,
                        value: supplier.id
                      }))
                    ]"
                    label="Supplier"
                    variant="outlined"
                    density="compact"
                    hide-details
                    clearable
                    @update:model-value="updateFilterField('supplierId', $event)"
                  />
                </v-col>
                <v-col cols="12" sm="4">
                  <v-text-field
                    :model-value="props.filters.from"
                    type="date"
                    label="From claim date"
                    :max="props.filters.to || undefined"
                    variant="outlined"
                    density="compact"
                    hide-details
                    @update:model-value="updateFilterField('from', $event)"
                  />
                </v-col>
                <v-col cols="12" sm="4">
                  <v-text-field
                    :model-value="props.filters.to"
                    type="date"
                    label="To claim date"
                    :min="props.filters.from || undefined"
                    variant="outlined"
                    density="compact"
                    hide-details
                    @update:model-value="updateFilterField('to', $event)"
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
              @click:close="updateFilterField(chip.key, chip.resetValue)"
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
          :items="props.rows"
          :server="true"
          :items-length="props.total"
          :page="props.page"
          :items-per-page="props.pageSize"
          :loading="props.busy"
          @update:options="emit('options', $event)"
        >
          <template #item.claim_no="{ item }">
            <v-btn
              variant="text"
              color="primary"
              class="text-none"
              @click="emit('show-detail', item)"
            >
              {{ item.claim_no }}
            </v-btn>
          </template>
          <template #item.claim_date="{ item }">
            <span class="text-body-2">{{ formatDate(item.claim_date) }}</span>
          </template>
          <template #item.resolution="{ item }">
            <v-chip
              v-if="item.resolution"
              :color="getResolutionColor(item.resolution)"
              variant="tonal"
              size="small"
            >
              {{ formatResolution(item.resolution) }}
            </v-chip>
            <span v-else class="text-medium-emphasis">—</span>
          </template>
          <template #item.due="{ item }">
            <v-chip
              v-if="item.overdue"
              color="error"
              variant="tonal"
              size="small"
            >
              Overdue · {{ item.daysOverdue }}d
            </v-chip>
            <span
              v-else-if="item.status === 'With Supplier' && item.sent_date && !item.actual_return_date"
              class="text-body-2 text-medium-emphasis"
            >
              {{ item.daysAway }}d away
            </span>
          </template>
          <template #item.actions="{ item }">
            <v-btn
              icon="mdi-eye-outline"
              variant="text"
              aria-label="View claim history"
              @click="emit('show-detail', item)"
            />
            <v-btn
              v-if="props.availableTransitions(item).length"
              icon="mdi-arrow-right-circle-outline"
              variant="text"
              aria-label="Update claim status"
              @click="emit('start-transition', item)"
            />
          </template>
          <template #no-data>
            <div class="py-4 text-center">
              <v-icon
                icon="mdi-clipboard-text-search-outline"
                size="32"
                color="medium-emphasis"
                class="mb-2"
              />
              <div class="text-body-2 font-weight-medium">No claims match these filters</div>
              <div
                v-if="activeFilterChips.length"
                class="mt-2"
              >
                <v-btn
                  variant="outlined"
                  size="small"
                  rounded="lg"
                  @click="clearAllFilters"
                >
                  Clear filters
                </v-btn>
              </div>
            </div>
          </template>
        </ResponsiveTable>
      </v-card>
    </v-col>
  </v-row>
</template>
