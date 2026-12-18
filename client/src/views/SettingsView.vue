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
    <div class="page-heading d-flex align-center justify-space-between flex-wrap ga-3 mb-4">
      <div>
        <div class="text-overline text-medium-emphasis">ADMINISTRATION</div>
        <h1 class="text-h5 font-weight-bold">Store settings</h1>
        <p class="text-body-2 text-medium-emphasis">
          Configure store identity and receipt header details. Pricing and receipts use VND (0 decimals).
        </p>
      </div>
    </div>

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

    <v-row>
      <v-col cols="12" lg="7">
        <StoreProfileCard
          :form="form"
          :field-errors="fieldErrors"
          :busy="busy"
          @update:form="updateForm"
          @clear-error="clearFieldError"
          @save="executeSave"
          @revert="revertSettings"
        />
      </v-col>

      <v-col cols="12" lg="5">
        <StoreCurrencyCard
          :form="form"
          :preview-amount="previewAmount"
        />
      </v-col>
    </v-row>
  </v-container>
</template>
