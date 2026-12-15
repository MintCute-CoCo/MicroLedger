/**
 * ============================================================================
 * MicroLedger Store Timezone Helper
 * ============================================================================
 *
 * PURPOSE:
 * Centralizes read-only access to the store's infrastructure-level IANA time zone
 * (`process.env.TZ`, defaulting to `'UTC'`) per SRS-SET-01 and BSR D-16.
 * Time zone is never editable from the database or API settings.
 */

/**
 * Returns the configured store IANA time zone identifier from the container `TZ`
 * environment variable, falling back to `'UTC'` when unset or blank.
 *
 * @returns {string} Store IANA time zone (e.g. `'Asia/Ho_Chi_Minh'` or `'UTC'`).
 */
export function getStoreTimeZone() {
  const configured = typeof process.env.TZ === 'string' ? process.env.TZ.trim() : '';
  return configured || 'UTC';
}
