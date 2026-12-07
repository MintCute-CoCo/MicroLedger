/**
 * Migration: Lock store currency settings to VND (0 decimal places).
 *
 * Updates the read-only store currency metadata in `settings` without modifying
 * or silently converting existing monetary rows.
 *
 * @param {import('knex').Knex} knex - Knex instance.
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex('settings')
    .insert([
      { key: 'currency_code', value: JSON.stringify('VND') },
      { key: 'currency_decimals', value: JSON.stringify(0) },
    ])
    .onConflict('key')
    .merge();
}

/**
 * Reverts currency settings rows back to the initial USD 2-decimal seed defaults.
 *
 * @param {import('knex').Knex} knex - Knex instance.
 * @returns {Promise<void>}
 */
export async function down(knex) {
  await knex('settings')
    .insert([
      { key: 'currency_code', value: JSON.stringify('USD') },
      { key: 'currency_decimals', value: JSON.stringify(2) },
    ])
    .onConflict('key')
    .merge();
}
