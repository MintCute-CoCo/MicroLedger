<script setup>
/**
 * Store Configuration & Domestic Currency Settings View (Admin Role Only)
 *
 * Manages customizable store profile / receipt branding (name, tagline, address, phone, footer)
 * while displaying the fixed single domestic currency (VND, 0 decimal places).
 */
import StoreProfileCard from '../components/settings/StoreProfileCard.vue';
import StoreCurrencyCard from '../components/settings/StoreCurrencyCard.vue';
import { useSettings } from '../composables/settings/useSettings.js';

const {
  form,
  busy,
  message,
  error,
  fieldErrors,
  previewAmount,
  updateForm,
  clearFieldError,
  revertSettings,
  executeSave,
} = useSettings();
</script>

<template>
  <v-container fluid class="pa-4 pa-md-6 settings-page">
    <div class="page-heading d-flex align-center justify-space-between flex-wrap ga-3 mb-6">
      <div>
        <div class="text-overline text-medium-emphasis">ADMINISTRATION</div>
        <h1 class="text-h5 font-weight-bold">Store settings</h1>
        <p class="text-body-2 text-medium-emphasis">
          Configure store identity and receipt header metadata. Domestic currency is locked to VND (0 decimals).
        </p>
      </div>
    </div>

    <v-row v-if="message || error">
      <v-col cols="12" md="10" lg="8">
        <v-alert
          v-if="message"
          type="success"
          variant="tonal"
          rounded="lg"
          class="mb-4"
          icon="mdi-check-circle-outline"
        >
          {{ message }}
        </v-alert>

        <v-alert
          v-if="error"
          type="error"
          variant="tonal"
          rounded="lg"
          class="mb-4"
          icon="mdi-alert-circle-outline"
        >
          {{ error }}
        </v-alert>
      </v-col>
    </v-row>

    <v-row>
      <v-col cols="12" md="10" lg="8">
        <StoreProfileCard
          :form="form"
          :field-errors="fieldErrors"
          @update:form="updateForm"
          @clear-error="clearFieldError"
        />

        <v-alert
          type="info"
          variant="outlined"
          rounded="lg"
          class="mb-6 bg-surface"
          icon="mdi-information-outline"
        >
          <div class="text-body-2 font-weight-bold mb-1">
            Single Domestic Currency Policy (BSR §4.6)
          </div>
          <div class="text-body-2 text-medium-emphasis">
            MicroLedger operates strictly in VND with 0 decimal places across product pricing, POS,
            returns, receipts, reports, and exports. Currency and decimal settings are read-only.
          </div>
        </v-alert>

        <StoreCurrencyCard
          :form="form"
          :busy="busy"
          :preview-amount="previewAmount"
          @save="executeSave"
          @revert="revertSettings"
        />
      </v-col>
    </v-row>
  </v-container>
</template>
