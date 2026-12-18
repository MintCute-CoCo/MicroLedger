<script setup>
/**
 * StoreCurrencyCard.vue
 *
 * Displays the store's fixed domestic currency (VND, 0 decimal places) as a read-only
 * configuration card with live formatting preview.
 */
const props = defineProps({
  form: {
    type: Object,
    required: true,
  },
  previewAmount: {
    type: Function,
    required: true,
  },
});
</script>

<template>
  <v-card
    rounded="xl"
    variant="outlined"
    class="settings-card"
  >
    <v-card-item class="border-b pa-4">
      <v-card-title class="text-h6 font-weight-bold">
        Currency &amp; formatting
      </v-card-title>
      <v-card-subtitle class="text-caption text-medium-emphasis">
        Whole-number VND formatting enforced across pricing, POS, returns, and reports
      </v-card-subtitle>
    </v-card-item>

    <v-card-text class="pa-5">
      <v-row dense>
        <v-col cols="12" sm="6">
          <v-text-field
            :model-value="props.form.currency_code"
            label="Currency code"
            variant="outlined"
            density="compact"
            readonly
            hide-details
          />
        </v-col>

        <v-col cols="12" sm="6">
          <v-text-field
            :model-value="`${props.form.currency_decimals} decimal places`"
            label="Precision"
            variant="outlined"
            density="compact"
            readonly
            hide-details
          />
        </v-col>
      </v-row>

      <v-sheet
        color="grey-lighten-5"
        rounded="lg"
        border
        class="pa-4 mt-4"
      >
        <div class="text-overline text-medium-emphasis mb-2">FORMATTING PREVIEW</div>
        <v-row dense>
          <v-col cols="12" sm="6">
            <div class="text-caption text-medium-emphasis">Catalog item</div>
            <div class="text-h6 font-weight-bold text-primary">
              {{ props.previewAmount(319000000) }}
            </div>
          </v-col>
          <v-col cols="12" sm="6">
            <div class="text-caption text-medium-emphasis">Standard item</div>
            <div class="text-h6 font-weight-bold text-primary">
              {{ props.previewAmount(15000000) }}
            </div>
          </v-col>
        </v-row>
      </v-sheet>

      <p class="text-caption text-medium-emphasis mt-3 mb-0">
        Currency and decimal precision are locked to VND (0 decimals) and cannot be changed.
      </p>
    </v-card-text>
  </v-card>
</template>
