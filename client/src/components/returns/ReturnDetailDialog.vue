<script setup>
/**
 * ReturnDetailDialog.vue
 *
 * Modal dialog displaying a printable return & refund slip.
 */
import ReturnReceiptSlip from './ReturnReceiptSlip.vue';

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  returnRecord: {
    type: Object,
    default: null,
  },
  loading: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:modelValue']);

/**
 * Prints the displayed return credit slip using browser print mode.
 *
 * @returns {void}
 */
function handlePrint() {
  window.print();
}

/**
 * Closes the return detail modal.
 *
 * @returns {void}
 */
function handleClose() {
  emit('update:modelValue', false);
}
</script>

<template>
  <v-dialog
    :model-value="props.modelValue"
    max-width="480"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card rounded="xl" variant="outlined" class="bg-surface overflow-hidden">
      <div class="pa-4 bg-surface d-flex align-center justify-space-between border-b no-print">
        <div class="d-flex align-center ga-2">
          <v-icon color="primary" icon="mdi-keyboard-return" size="22" />
          <span class="text-h6 font-weight-bold">Return details</span>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Close return details"
          @click="handleClose"
        />
      </div>

      <div class="pa-5">
        <div v-if="props.loading" class="d-flex justify-center py-8">
          <v-progress-circular indeterminate color="primary" />
        </div>
        <ReturnReceiptSlip
          v-else-if="props.returnRecord"
          :return-record="props.returnRecord"
        />
      </div>

      <div class="pa-4 bg-surface border-t d-flex align-center justify-end ga-2 no-print">
        <v-btn
          variant="outlined"
          color="secondary"
          rounded="lg"
          min-height="44"
          @click="handleClose"
        >
          Close
        </v-btn>
        <v-btn
          v-if="props.returnRecord"
          color="primary"
          prepend-icon="mdi-printer"
          rounded="lg"
          elevation="0"
          min-height="44"
          @click="handlePrint"
        >
          Print slip
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>
