/**
 * format.js
 *
 * Global localization formatting utilities for monetary currency, standard calendar
 * dates, ISO timestamps, and system display configurations.
 */
import { reactive } from 'vue';

export const displaySettings = reactive({
  currency_code: 'VND',
  currency_decimals: 0,
  time_zone: 'UTC',
  store_name: 'MicroLedger Store',
  store_tagline: 'Retail POS & Inventory Solutions',
  store_address: '70000 Ho Chi Minh City, Vietnam',
  store_phone: '+84 (028) 3822-9999',
  receipt_footer: 'Please retain this physical receipt for customer service and warranty claims.',
});

/**
 * Updates global reactive display settings (store time zone and profile; currency is locked to VND / 0 decimals).
 *
 * @param {Object} settings - Configuration payload containing time zone and store metadata.
 * @returns {void}
 */
export function applyDisplaySettings(settings = {}) {
  displaySettings.currency_code = 'VND';
  displaySettings.currency_decimals = 0;

  if (settings.time_zone) {
    displaySettings.time_zone = String(settings.time_zone).trim();
  }

  if (settings.store_name !== undefined && settings.store_name !== null) {
    displaySettings.store_name = String(settings.store_name).trim();
  }
  if (settings.store_tagline !== undefined && settings.store_tagline !== null) {
    displaySettings.store_tagline = String(settings.store_tagline).trim();
  }
  if (settings.store_address !== undefined && settings.store_address !== null) {
    displaySettings.store_address = String(settings.store_address).trim();
  }
  if (settings.store_phone !== undefined && settings.store_phone !== null) {
    displaySettings.store_phone = String(settings.store_phone).trim();
  }
  if (settings.receipt_footer !== undefined && settings.receipt_footer !== null) {
    displaySettings.receipt_footer = String(settings.receipt_footer).trim();
  }
}

/**
 * Converts a decimal monetary string or number into signed integer minor units (1/100ths)
 * using pure string digit parsing without JS floating-point multiplication.
 *
 * @param {string|number|null|undefined} amount - Monetary value (e.g. "4890000" or "4890000.00").
 * @returns {number} Signed integer minor units.
 */
export function toMinorUnits(amount) {
  if (amount === null || amount === undefined || amount === '') {
    return 0;
  }

  const raw = String(amount).trim();
  if (!raw) {
    return 0;
  }

  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const parts = unsigned.split('.');
  const wholePart = Number.parseInt(parts[0] || '0', 10);
  const fractionPart = (parts[1] || '').padEnd(2, '0').slice(0, 2);
  const fractionCents = Number.parseInt(fractionPart || '0', 10);

  if (Number.isNaN(wholePart) || Number.isNaN(fractionCents)) {
    return 0;
  }

  const total = wholePart * 100 + fractionCents;
  return isNegative ? -total : total;
}

/**
 * Formats integer minor units (1/100ths) into a plain numeric string without JS float division.
 *
 * @param {number} cents - Integer minor units.
 * @param {number} [decimals=0] - Decimal places to render (0 for VND, 2 for fixed 2-decimal API strings).
 * @returns {string} Formatted numeric string (e.g. "4890000" or "4890000.00").
 */
export function fromMinorUnits(cents, decimals = 0) {
  const safeCents = Math.trunc(Number(cents || 0));
  const isNegative = safeCents < 0;
  const absCents = Math.abs(safeCents);
  const wholeUnits = Math.floor(absCents / 100);
  const remainderCents = absCents % 100;
  const sign = isNegative && absCents > 0 ? '-' : '';

  if (decimals <= 0) {
    return `${sign}${wholeUnits}`;
  }

  const paddedFraction = String(remainderCents).padStart(2, '0').slice(0, decimals);
  return `${sign}${wholeUnits}.${paddedFraction}`;
}

/**
 * Formats an integer minor-unit amount into a localized VND currency string (0 decimals).
 *
 * @param {number} cents - Monetary value represented in minor units (1/100ths of 1 VND).
 * @param {string|null} [currency=null] - Optional override ISO 4217 currency code.
 * @param {number|null} [overrideDecimals=null] - Optional override decimal places.
 * @returns {string} Formatted currency representation (e.g., "₫4,890,000").
 */
export function formatMoney(cents, currency = null, overrideDecimals = null) {
  const code = currency || displaySettings.currency_code || 'VND';
  const decimals = Number.isInteger(overrideDecimals)
    ? overrideDecimals
    : displaySettings.currency_decimals;
  const safeCents = Math.trunc(Number(cents || 0));
  const wholeValue = Math.trunc(safeCents / 100);

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(wholeValue);
  } catch {
    return `${code} ${fromMinorUnits(safeCents, decimals)}`;
  }
}

/**
 * Formats a calendar date without time components in the configured store time zone (e.g., "Oct 17, 2031").
 * Conforms to SRS-UI-07: dates display in the store time zone.
 *
 * @param {string|Date} value - Raw date string, ISO timestamp, or Date object.
 * @param {string|null} [overrideTimeZone=null] - Optional override time zone identifier.
 * @returns {string} Human-readable date string (e.g., "Oct 17, 2031") or fallback dash.
 */
export function formatDate(value, overrideTimeZone = null) {
  if (!value) {
    return '—';
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return String(value);
  }

  const targetTimeZone = overrideTimeZone || displaySettings.time_zone || 'UTC';
  const formatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  };

  try {
    if (targetTimeZone) {
      formatOptions.timeZone = targetTimeZone;
    }
    return new Intl.DateTimeFormat('en-US', formatOptions).format(parsedDate);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(parsedDate);
  }
}

/**
 * Formats a date and timestamp in the configured store time zone.
 * Conforms to SRS-UI-07: dates and times display in the store time zone.
 *
 * @param {string|Date} value - Raw timestamp string or Date object.
 * @param {string|null} [overrideTimeZone=null] - Optional override time zone identifier.
 * @returns {string} Human-readable date and time string.
 */
export function formatDateTime(value, overrideTimeZone = null) {
  if (!value) {
    return '';
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return String(value);
  }

  const targetTimeZone = overrideTimeZone || displaySettings.time_zone || 'UTC';
  const formatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  };

  try {
    if (targetTimeZone) {
      formatOptions.timeZone = targetTimeZone;
    }
    return new Intl.DateTimeFormat('en-US', formatOptions).format(parsedDate);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(parsedDate);
  }
}
