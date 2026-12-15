<script setup>
/**
 * ReturnsView.vue
 *
 * View displaying counter returns and manual offline refunds history.
 */
import ReturnDetailDialog from '../components/returns/ReturnDetailDialog.vue';
import ReturnRegisterSection from '../components/returns/ReturnRegisterSection.vue';
import { useReturns } from '../composables/returns/useReturns.js';

const {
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
  headers,
  refundMethodOptions,
  applyFilters,
  resetFilters,
  onTableOptions,
  openReturnDetail,
  exportReturns,
} = useReturns();
</script>

<template>
  <v-container fluid class="pa-4 pa-md-6 returns-page">
    <div class="page-heading d-flex align-center justify-space-between flex-wrap ga-3 mb-4">
      <div>
        <div class="text-overline text-medium-emphasis">TRANSACTIONS</div>
        <h1 class="text-h5 font-weight-bold">Returns and refunds</h1>
        <p class="text-body-2 text-medium-emphasis">
          Review partial returns, stock dispositions, and manually recorded customer refunds.
        </p>
      </div>
    </div>

    <v-alert
      v-if="errorMessage"
      type="error"
      variant="tonal"
      closable
      class="mb-4"
      @click:close="errorMessage = ''"
    >
      {{ errorMessage }}
    </v-alert>

    <ReturnRegisterSection
      v-model:search="search"
      v-model:refund-method="refundMethod"
      v-model:from-date="fromDate"
      v-model:to-date="toDate"
      :headers="headers"
      :items="items"
      :total="total"
      :page="page"
      :page-size="pageSize"
      :loading="loading"
      :exporting="exporting"
      :is-admin="isAdmin"
      :refund-method-options="refundMethodOptions"
      @apply="applyFilters"
      @reset="resetFilters"
      @options="onTableOptions"
      @view="openReturnDetail"
      @export="exportReturns"
    />

    <ReturnDetailDialog
      v-model="detailOpen"
      :return-record="selectedReturn"
      :loading="detailLoading"
    />
  </v-container>
</template>
