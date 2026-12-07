<script setup>
/**
 * SaleReturnDialog.vue
 *
 * Modal workflow for processing a partial or full return against a completed sale.
 * Enforces role-aware stock disposition (Staff restock only; Admin restock or damaged),
 * serial number selection for serialized products, and offline refund confirmation.
 */
import { toRef } from 'vue';
import {
  estimateLineRefundCents,
  useSaleReturnForm,
} from '../../composables/returns/useSaleReturnForm.js';
import { formatMoney } from '../../utils/format.js';

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  sale: {
    type: Object,
    default: null,
  },
  isAdmin: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:modelValue', 'submitted']);

const {
  lineEntries,
  refundMethod,
  refundReference,
  reason,
  notes,
  confirmRefundRecorded,
  submitting,
  formError,
  fieldErrors,
  totalSelectedUnits,
  estimatedRefundCents,
  refundMethodOptions,
  dispositionOptions,
  setLineSelected,
  setLineQuantity,
  setLineDisposition,
  setLineSerials,
  submitReturn,
} = useSaleReturnForm({
  sale: toRef(props, 'sale'),
  isAdmin: toRef(props, 'isAdmin'),
  open: toRef(props, 'modelValue'),
});

/**
 * Closes the return dialog cleanly without mutating parent state directly.
 *
 * @returns {void}
 */
function handleClose() {
  emit('update:modelValue', false);
}

/**
 * Validates and submits the partial return request, emitting the created return record.
 *
 * @returns {Promise<void>} Resolves once submission completes.
 */
async function handleSubmit() {
  const created = await submitReturn();
  if (created) {
    emit('submitted', created);
    emit('update:modelValue', false);
  }
}
</script>

<template>
  <v-dialog
    :model-value="props.modelValue"
    max-width="760"
    persistent
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card v-if="props.sale" rounded="xl" variant="outlined" class="bg-surface">
      <div class="d-flex align-center justify-space-between pa-5 border-b">
        <div>
          <div class="text-overline text-medium-emphasis">PROCESS RETURN & REFUND</div>
          <h2 class="text-h6 font-weight-bold">{{ props.sale.saleNo }}</h2>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Close return dialog"
          @click="handleClose"
        />
      </div>

      <v-card-text class="pa-5">
        <v-alert
          v-if="formError"
          type="error"
          variant="tonal"
          class="mb-4"
          closable
          @click:close="formError = ''"
        >
          {{ formError }}
        </v-alert>

        <v-alert
          v-if="!props.isAdmin"
          type="info"
          variant="tonal"
          density="compact"
          class="mb-4"
        >
          Counter returns return stock to active inventory. Damaged or defective write-offs require an Administrator.
        </v-alert>

        <div class="text-overline text-medium-emphasis mb-2">SELECT ITEMS TO RETURN</div>

        <v-card
          v-for="entry in lineEntries"
          :key="entry.saleItemId"
          rounded="xl"
          variant="outlined"
          class="pa-4 mb-3"
        >
          <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-2">
            <div class="d-flex align-center ga-2">
              <v-checkbox-btn
                :model-value="entry.selected"
                :disabled="entry.remainingQty <= 0"
                color="primary"
                @update:model-value="setLineSelected(entry.saleItemId, $event)"
              />
              <div>
                <div class="text-body-2 font-weight-bold">{{ entry.name }}</div>
                <div class="text-caption text-medium-emphasis">
                  SKU: {{ entry.sku }} · Remaining: {{ entry.remainingQty }} of {{ entry.originalQty }}
                </div>
              </div>
            </div>

            <div class="text-right">
              <div class="text-caption text-medium-emphasis">Max refundable</div>
              <div class="text-body-2 font-weight-bold">
                {{ formatMoney(entry.remainingRefundableCents) }}
              </div>
            </div>
          </div>

          <v-row v-if="entry.selected" dense class="mt-2">
            <v-col cols="12" sm="4">
              <v-text-field
                :model-value="entry.quantity"
                type="number"
                min="1"
                :max="entry.remainingQty"
                :disabled="entry.tracksSerial"
                label="Return quantity"
                variant="outlined"
                density="compact"
                hide-details="auto"
                @update:model-value="setLineQuantity(entry.saleItemId, $event)"
              />
            </v-col>

            <v-col cols="12" sm="5">
              <v-select
                v-if="props.isAdmin"
                :model-value="entry.disposition"
                :items="dispositionOptions"
                label="Stock condition"
                variant="outlined"
                density="compact"
                hide-details="auto"
                @update:model-value="setLineDisposition(entry.saleItemId, $event)"
              />
              <v-text-field
                v-else
                model-value="Restock into inventory"
                label="Stock condition"
                variant="outlined"
                density="compact"
                readonly
                hide-details
              />
            </v-col>

            <v-col cols="12" sm="3" class="d-flex flex-column justify-center text-sm-right">
              <span class="text-caption text-medium-emphasis">Est. line refund</span>
              <span class="text-body-2 font-weight-bold text-primary">
                {{ formatMoney(estimateLineRefundCents(entry)) }}
              </span>
            </v-col>

            <v-col v-if="entry.tracksSerial" cols="12" class="mt-2">
              <v-select
                :model-value="entry.selectedSerialNumbers"
                :items="entry.availableSerials"
                item-title="serialNo"
                item-value="serialNo"
                label="Select returned serial number(s)"
                variant="outlined"
                density="compact"
                multiple
                chips
                closable-chips
                hide-details="auto"
                @update:model-value="setLineSerials(entry.saleItemId, $event)"
              />
            </v-col>
          </v-row>
        </v-card>

        <v-divider class="my-4" />

        <div class="text-overline text-medium-emphasis mb-2">OFFLINE REFUND & REASON</div>

        <v-row dense>
          <v-col cols="12" sm="6">
            <v-select
              v-model="refundMethod"
              :items="refundMethodOptions"
              label="Refund method"
              variant="outlined"
              density="compact"
              hide-details="auto"
            />
          </v-col>

          <v-col cols="12" sm="6">
            <v-text-field
              v-model="refundReference"
              label="Offline refund reference (optional)"
              variant="outlined"
              density="compact"
              placeholder="Transfer ref or register slip"
              hide-details="auto"
            />
          </v-col>

          <v-col cols="12" class="mt-2">
            <v-text-field
              v-model="reason"
              label="Reason for return *"
              variant="outlined"
              density="compact"
              :error-messages="fieldErrors.reason"
              placeholder="Explain why the item is being returned"
              hide-details="auto"
            />
          </v-col>

          <v-col cols="12" class="mt-2">
            <v-textarea
              v-model="notes"
              label="Internal notes (optional)"
              variant="outlined"
              density="compact"
              rows="2"
              hide-details="auto"
            />
          </v-col>
        </v-row>

        <v-card rounded="xl" variant="outlined" class="pa-4 mt-4">
          <div class="d-flex align-center justify-space-between mb-2">
            <span class="text-body-2 text-medium-emphasis">
              Selected units: {{ totalSelectedUnits }}
            </span>
            <div class="text-right">
              <div class="text-caption text-medium-emphasis">Estimated refund</div>
              <div class="text-h6 font-weight-bold text-primary">
                {{ formatMoney(estimatedRefundCents) }}
              </div>
            </div>
          </div>

          <v-checkbox
            v-model="confirmRefundRecorded"
            color="primary"
            density="compact"
            :error-messages="fieldErrors.confirmRefundRecorded"
            label="I confirm this manual offline refund was paid or recorded outside the app."
            hide-details="auto"
          />
        </v-card>
      </v-card-text>

      <v-divider />

      <v-card-actions class="pa-4 justify-end ga-2">
        <v-btn
          variant="outlined"
          color="secondary"
          rounded="lg"
          min-height="44"
          :disabled="submitting"
          @click="handleClose"
        >
          Cancel
        </v-btn>
        <v-btn
          color="primary"
          rounded="lg"
          elevation="0"
          min-height="44"
          prepend-icon="mdi-keyboard-return"
          :loading="submitting"
          :disabled="totalSelectedUnits <= 0"
          @click="handleSubmit"
        >
          Confirm return & refund
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
