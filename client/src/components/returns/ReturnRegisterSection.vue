<script setup>
/**
 * ReturnRegisterSection.vue
 *
 * Filter bar and paginated returns register card using Vuetify 3 components and ResponsiveTable.
 */
import ResponsiveTable from '../ResponsiveTable.vue';
import {
  formatRefundMethodLabel,
  toReturnMoneyCents,
} from '../../composables/returns/useReturns.js';
import { formatDateTime, formatMoney } from '../../utils/format.js';

const props = defineProps({
  headers: {
    type: Array,
    default: () => [],
  },
  items: {
    type: Array,
    default: () => [],
  },
  total: {
    type: Number,
    default: 0,
  },
  page: {
    type: Number,
    default: 1,
  },
  pageSize: {
    type: Number,
    default: 20,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  exporting: {
    type: Boolean,
    default: false,
  },
  isAdmin: {
    type: Boolean,
    default: false,
  },
  search: {
    type: String,
    default: '',
  },
  refundMethod: {
    type: String,
    default: '',
  },
  fromDate: {
    type: String,
    default: '',
  },
  toDate: {
    type: String,
    default: '',
  },
  refundMethodOptions: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits([
  'update:search',
  'update:refundMethod',
  'update:fromDate',
  'update:toDate',
  'apply',
  'reset',
  'options',
  'view',
  'export',
]);
</script>

<template>
  <v-card rounded="xl" variant="outlined">
    <div class="pa-4 border-b">
      <v-row dense align="center">
        <v-col cols="12" md="4">
          <v-text-field
            :model-value="props.search"
            label="Search return #, sale #, customer, reason"
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
            density="compact"
            clearable
            hide-details
            @update:model-value="emit('update:search', $event || '')"
            @keyup.enter="emit('apply')"
          />
        </v-col>

        <v-col cols="12" sm="4" md="2">
          <v-select
            :model-value="props.refundMethod"
            :items="props.refundMethodOptions"
            label="Refund method"
            variant="outlined"
            density="compact"
            hide-details
            @update:model-value="emit('update:refundMethod', $event)"
          />
        </v-col>

        <v-col cols="12" sm="4" md="2">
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

        <v-col cols="12" sm="4" md="2">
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

        <v-col cols="12" md="2" class="d-flex ga-2 justify-end">
          <v-btn
            color="primary"
            rounded="lg"
            elevation="0"
            min-height="44"
            @click="emit('apply')"
          >
            Apply
          </v-btn>
          <v-btn
            variant="outlined"
            color="secondary"
            rounded="lg"
            min-height="44"
            @click="emit('reset')"
          >
            Reset
          </v-btn>
        </v-col>
      </v-row>

      <div v-if="props.isAdmin" class="d-flex justify-end ga-2 mt-3">
        <v-btn
          variant="outlined"
          color="secondary"
          size="small"
          rounded="lg"
          prepend-icon="mdi-microsoft-excel"
          :loading="props.exporting"
          @click="emit('export', 'xlsx')"
        >
          Export XLSX
        </v-btn>
        <v-btn
          variant="outlined"
          color="secondary"
          size="small"
          rounded="lg"
          prepend-icon="mdi-file-delimited-outline"
          :loading="props.exporting"
          @click="emit('export', 'csv')"
        >
          Export CSV
        </v-btn>
      </div>
    </div>

    <ResponsiveTable
      :headers="props.headers"
      :items="props.items"
      :items-length="props.total"
      :loading="props.loading"
      :page="props.page"
      :items-per-page="props.pageSize"
      item-key="id"
      hover
      density="comfortable"
      @update:options="emit('options', $event)"
    >
      <template #item.returnNo="{ item }">
        <span class="font-weight-bold text-primary cursor-pointer" @click="emit('view', item.id)">
          {{ item.returnNo }}
        </span>
      </template>

      <template #item.returnedAt="{ item }">
        <span class="text-caption text-medium-emphasis">
          {{ formatDateTime(item.returnedAt) }}
        </span>
      </template>

      <template #item.refundMethod="{ item }">
        <v-chip size="small" variant="tonal" class="text-caption">
          {{ formatRefundMethodLabel(item.refundMethod) }}
        </v-chip>
      </template>

      <template #item.refundAmount="{ item }">
        <span class="text-body-2 font-weight-bold">
          {{ formatMoney(toReturnMoneyCents(item.refundAmount)) }}
        </span>
      </template>

      <template #item.reason="{ item }">
        <span class="text-caption">{{ item.reason }}</span>
      </template>

      <template #item.actions="{ item }">
        <v-btn
          icon="mdi-eye-outline"
          variant="text"
          size="small"
          aria-label="View return slip"
          @click="emit('view', item.id)"
        />
      </template>
    </ResponsiveTable>
  </v-card>
</template>
