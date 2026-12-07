<script setup>
/**
 * StoreCurrencyCard.vue
 *
 * Displays the store's fixed domestic currency (VND, 0 decimal places) as a read-only
 * configuration card with live formatting preview and save actions.
 */
const props = defineProps({
  form: {
    type: Object,
    required: true,
  },
  busy: {
    type: Boolean,
    default: false,
  },
  previewAmount: {
    type: Function,
    required: true,
  },
});

const emit = defineEmits(['save', 'revert']);
</script>

<template>
  <v-card
    rounded="xl"
    variant="outlined"
    class="settings-card mb-6"
  >
    <v-card-item class="border-b pa-4">
      <v-card-title class="text-h6 font-weight-bold">
        Domestic currency
      </v-card-title>
      <v-card-subtitle class="text-caption text-medium-emphasis">
        Fixed single domestic currency enforced across catalog pricing, POS, returns, and reports
      </v-card-subtitle>
    </v-card-item>

    <v-card-text class="pa-6">
      <v-row dense>
        <v-col cols="12" sm="6">
          <v-text-field
            :model-value="props.form.currency_code"
            label="Currency code"
            variant="outlined"
            density="compact"
            readonly
            hint="Fixed domestic currency (VND)"
            persistent-hint
          />
        </v-col>

        <v-col cols="12" sm="6">
          <v-text-field
            :model-value="`${props.form.currency_decimals} decimal places`"
            label="Precision"
            variant="outlined"
            density="compact"
            readonly
            hint="Whole-number VND amounts only"
            persistent-hint
          />
        </v-col>
      </v-row>

      <v-card
        variant="outlined"
        rounded="lg"
        class="pa-4 mt-4 mb-6"
      >
        <div class="text-overline text-medium-emphasis mb-2">FORMATTING PREVIEW</div>
        <v-row dense>
          <v-col cols="12" sm="6">
            <div class="text-caption text-medium-emphasis">Catalog Product (3,190,000):</div>
            <div class="text-h6 font-weight-bold text-primary">
              {{ props.previewAmount(319000000) }}
            </div>
          </v-col>
          <v-col cols="12" sm="6">
            <div class="text-caption text-medium-emphasis">Standard Item (150,000):</div>
            <div class="text-h6 font-weight-bold text-primary">
              {{ props.previewAmount(15000000) }}
            </div>
          </v-col>
        </v-row>
      </v-card>

      <div class="d-flex flex-wrap ga-2">
        <v-btn
          color="primary"
          rounded="lg"
          class="w-100 w-sm-auto"
          :loading="props.busy"
          :disabled="props.busy"
          @click="emit('save')"
        >
          Save store settings
        </v-btn>

        <v-btn
          variant="outlined"
          color="secondary"
          rounded="lg"
          class="w-100 w-sm-auto"
          :disabled="props.busy"
          @click="emit('revert')"
        >
          Revert changes
        </v-btn>
      </div>
    </v-card-text>
  </v-card>
</template>
