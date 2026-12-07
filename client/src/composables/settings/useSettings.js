import { onMounted, reactive, ref } from 'vue';
import { apiRequest } from '../../api/client.js';
import { applyDisplaySettings, formatMoney } from '../../utils/format.js';
import { fieldErrorsFrom } from '../../utils/fieldErrors.js';

/**
 * Composable managing store branding/receipt metadata and read-only VND (0-decimal)
 * domestic currency display.
 *
 * @returns {Object} Reactive state, error maps, and settings save handler.
 */
export function useSettings() {
  const form = reactive({
    currency_code: 'VND',
    currency_decimals: 0,
    store_name: 'MicroLedger Store',
    store_tagline: 'Retail POS & Inventory Solutions',
    store_address: '70000 Ho Chi Minh City, Vietnam',
    store_phone: '+84 (028) 3822-9999',
    receipt_footer: 'Please retain this physical receipt for customer service and warranty claims.',
  });

  const initialStoreName = ref('MicroLedger Store');
  const initialStoreTagline = ref('Retail POS & Inventory Solutions');
  const initialStoreAddress = ref('70000 Ho Chi Minh City, Vietnam');
  const initialStorePhone = ref('+84 (028) 3822-9999');
  const initialReceiptFooter = ref(
    'Please retain this physical receipt for customer service and warranty claims.'
  );

  const busy = ref(false);
  const message = ref('');
  const error = ref('');
  const fieldErrors = ref({});

  /**
   * Generates a live formatted preview of a sample monetary amount (in minor units)
   * using the fixed domestic VND currency (0 decimal places).
   *
   * @param {number} cents - Minor-unit amount to preview.
   * @returns {string} Formatted VND preview string.
   */
  function previewAmount(cents) {
    return formatMoney(cents, 'VND', 0);
  }

  /**
   * Updates editable store branding form state.
   *
   * @param {Object} nextForm - Updated store profile fields.
   * @returns {void}
   */
  function updateForm(nextForm) {
    Object.assign(form, {
      ...nextForm,
      currency_code: 'VND',
      currency_decimals: 0,
    });
  }

  /**
   * Clears validation error for a specific field.
   *
   * @param {string} fieldName - Field key to clear error for.
   * @returns {void}
   */
  function clearFieldError(fieldName) {
    if (fieldErrors.value[fieldName] !== undefined) {
      fieldErrors.value = {
        ...fieldErrors.value,
        [fieldName]: undefined,
      };
    }
  }

  /**
   * Reverts editable store branding fields back to the saved server values.
   *
   * @returns {void}
   */
  function revertSettings() {
    form.currency_code = 'VND';
    form.currency_decimals = 0;
    form.store_name = initialStoreName.value;
    form.store_tagline = initialStoreTagline.value;
    form.store_address = initialStoreAddress.value;
    form.store_phone = initialStorePhone.value;
    form.receipt_footer = initialReceiptFooter.value;
    fieldErrors.value = {};
  }

  /**
   * Fetches active store settings from the server.
   *
   * @returns {Promise<void>}
   */
  async function loadSettings() {
    try {
      const data = await apiRequest('/settings');
      form.currency_code = 'VND';
      form.currency_decimals = 0;

      if (data.store_name) form.store_name = data.store_name;
      if (data.store_tagline) form.store_tagline = data.store_tagline;
      if (data.store_address) form.store_address = data.store_address;
      if (data.store_phone) form.store_phone = data.store_phone;
      if (data.receipt_footer) form.receipt_footer = data.receipt_footer;

      initialStoreName.value = form.store_name;
      initialStoreTagline.value = form.store_tagline;
      initialStoreAddress.value = form.store_address;
      initialStorePhone.value = form.store_phone;
      initialReceiptFooter.value = form.receipt_footer;
    } catch (e) {
      error.value = e.message;
    }
  }

  /**
   * Persists editable store profile and receipt branding fields to the backend.
   * Currency and precision remain locked on the server as VND (0 decimals).
   *
   * @returns {Promise<void>}
   */
  async function executeSave() {
    busy.value = true;
    error.value = '';
    message.value = '';
    fieldErrors.value = {};

    try {
      const payload = {
        store_name: form.store_name.trim(),
        store_tagline: form.store_tagline.trim(),
        store_address: form.store_address.trim(),
        store_phone: form.store_phone.trim(),
        receipt_footer: (form.receipt_footer || '').trim(),
      };

      const updated = await apiRequest('/settings', {
        method: 'PATCH',
        body: payload,
      });

      form.currency_code = 'VND';
      form.currency_decimals = 0;

      if (updated.store_name) form.store_name = updated.store_name;
      if (updated.store_tagline) form.store_tagline = updated.store_tagline;
      if (updated.store_address) form.store_address = updated.store_address;
      if (updated.store_phone) form.store_phone = updated.store_phone;
      if (updated.receipt_footer) form.receipt_footer = updated.receipt_footer;

      initialStoreName.value = form.store_name;
      initialStoreTagline.value = form.store_tagline;
      initialStoreAddress.value = form.store_address;
      initialStorePhone.value = form.store_phone;
      initialReceiptFooter.value = form.receipt_footer;

      applyDisplaySettings(updated);
      message.value = 'Store settings saved successfully.';
    } catch (e) {
      const mapped = fieldErrorsFrom(e);
      fieldErrors.value = mapped.fields;
      error.value = mapped.globalMessage;
    } finally {
      busy.value = false;
    }
  }

  onMounted(loadSettings);

  return {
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
    save: executeSave,
  };
}
