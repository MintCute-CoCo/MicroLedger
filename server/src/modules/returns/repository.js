import { getStoreTimeZone } from '../../config/timezone.js';
import { requireDatabase } from '../../db/knex.js';

/**
 * Executes a callback inside an ACID PostgreSQL transaction.
 *
 * @param {Function} callback - Async function receiving the active transaction client.
 * @returns {Promise<any>} Result returned by callback.
 */
export async function runInTransaction(callback) {
  const db = requireDatabase();
  return await db.transaction(callback);
}

/**
 * Acquires a PostgreSQL transaction-scoped advisory lock on an idempotency key string.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {string} key - Client-supplied idempotency key.
 * @returns {Promise<any>} Advisory lock query result.
 */
export function lockIdempotencyKey(trx, key) {
  return trx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?, 0))', [
    `return:${key}`,
  ]);
}

/**
 * Looks up an existing return record matching the supplied idempotency key.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {string} key - Client-supplied idempotency key.
 * @returns {Promise<{ id: string|number, sale_id: string|number }|undefined>}
 */
export function findReturnByIdempotencyKey(trxOrDb, key) {
  const db = trxOrDb || requireDatabase();
  return db('sale_returns')
    .where({ idempotency_key: key })
    .first(['id', 'sale_id']);
}

/**
 * Locks a sale row using SELECT ... FOR UPDATE to serialize concurrent return operations.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {number|string} saleId - Sale primary key ID.
 * @returns {Promise<Object|undefined>} Locked sale record.
 */
export function findSaleForUpdate(trx, saleId) {
  return trx('sales').where({ id: saleId }).forUpdate().first();
}

/**
 * Retrieves all sale line items joined with current product serial-tracking metadata.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {number|string} saleId - Sale primary key ID.
 * @returns {Promise<Array<Object>>} Sale items ordered by ID.
 */
export function findSaleItemsWithProductMeta(trxOrDb, saleId) {
  const db = trxOrDb || requireDatabase();
  return db('sale_items as si')
    .join('products as p', 'p.id', 'si.product_id')
    .select(
      'si.id',
      'si.sale_id',
      'si.product_id',
      'si.sku_snapshot',
      'si.name_snapshot',
      'si.quantity',
      'si.unit_price',
      'si.line_total',
      'p.tracks_serial',
      'p.unit'
    )
    .where('si.sale_id', saleId)
    .orderBy('si.id', 'asc');
}

/**
 * Retrieves all serial records recorded for a list of sale item IDs.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {Array<number|string>} saleItemIds - Array of sale_item primary keys.
 * @returns {Promise<Array<Object>>} Sold serial records.
 */
export function findSaleItemSerials(trxOrDb, saleItemIds) {
  if (!saleItemIds.length) {
    return Promise.resolve([]);
  }
  const db = trxOrDb || requireDatabase();
  return db('sale_item_serials')
    .whereIn('sale_item_id', saleItemIds)
    .orderBy('id', 'asc');
}

/**
 * Fetches prior return items associated with a given sale to compute remaining quantities and amounts.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {number|string} saleId - Sale primary key ID.
 * @returns {Promise<Array<Object>>} Historical return line rows for the sale.
 */
export function findPriorReturnItemsForSale(trxOrDb, saleId) {
  const db = trxOrDb || requireDatabase();
  return db('sale_return_items as sri')
    .join('sale_returns as sr', 'sr.id', 'sri.sale_return_id')
    .where('sr.sale_id', saleId)
    .select('sri.sale_item_id', 'sri.quantity', 'sri.refund_amount');
}

/**
 * Retrieves IDs of sold serials already marked returned across prior returns for a sale.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {Array<number|string>} saleItemIds - Sale item IDs belonging to the sale.
 * @returns {Promise<Array<{ sale_item_serial_id: string|number }>>}
 */
export function findPriorReturnedSerialIds(trxOrDb, saleItemIds) {
  if (!saleItemIds.length) {
    return Promise.resolve([]);
  }
  const db = trxOrDb || requireDatabase();
  return db('sale_return_item_serials as sris')
    .join('sale_return_items as sri', 'sri.id', 'sris.sale_return_item_id')
    .whereIn('sri.sale_item_id', saleItemIds)
    .select('sris.sale_item_serial_id');
}

/**
 * Checks for active (non-Cancelled) warranty claims linked to a set of sale item IDs.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {Array<number|string>} saleItemIds - Target sale item IDs.
 * @returns {Promise<Array<{ sale_item_id: string|number, serial_no: string|null, claim_no: string }>>}
 */
export function findActiveClaimsForSaleItems(trxOrDb, saleItemIds) {
  if (!saleItemIds.length) {
    return Promise.resolve([]);
  }
  const db = trxOrDb || requireDatabase();
  return db('warranty_claims as wc')
    .join('warranties as w', 'w.id', 'wc.warranty_id')
    .whereIn('w.sale_item_id', saleItemIds)
    .whereNot('wc.status', 'Cancelled')
    .select('w.sale_item_id', 'w.serial_no', 'wc.claim_no');
}

/**
 * Locks target product rows in ascending primary key order to prevent deadlocks.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {Array<number|string>} productIds - Unique sorted product IDs.
 * @returns {Promise<Array<Object>>} Locked product rows.
 */
export function lockProductsAscending(trx, productIds) {
  if (!productIds.length) {
    return Promise.resolve([]);
  }
  return trx('products')
    .whereIn('id', productIds)
    .orderBy('id', 'asc')
    .forUpdate();
}

/**
 * Updates product stock balance inside a transaction during restock.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {number|string} productId - Product primary key ID.
 * @param {number} stockQty - Computed new stock balance.
 * @returns {Promise<number>} Updated row count.
 */
export function updateProductStock(trx, productId, stockQty) {
  return trx('products')
    .where({ id: productId })
    .update({
      stock_qty: stockQty,
      updated_at: trx.fn.now(),
    });
}

/**
 * Inserts an immutable inventory ledger row for restocked returned goods.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {Object} entry - Ledger row payload.
 * @returns {Promise<void>}
 */
export function insertReturnInventoryTransaction(trx, entry) {
  return trx('inventory_transactions').insert(entry);
}

/**
 * Releases specific returned serial numbers (`released_at = now()`) when restocked
 * so only good restocked serials become available for future POS sales.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {Array<number|string>} saleItemSerialIds - Specific serial row IDs to release.
 * @returns {Promise<number>} Number of released serial records.
 */
export function releaseSelectedSerials(trx, saleItemSerialIds) {
  if (!saleItemSerialIds.length) {
    return Promise.resolve(0);
  }
  return trx('sale_item_serials')
    .whereIn('id', saleItemSerialIds)
    .whereNull('released_at')
    .update({
      released_at: trx.fn.now(),
    });
}

/**
 * Inserts the parent `sale_returns` record.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {Object} returnHeader - Return header row data.
 * @returns {Promise<Array<Object>>} Inserted return header.
 */
export function insertSaleReturn(trx, returnHeader) {
  return trx('sale_returns').insert(returnHeader).returning('*');
}

/**
 * Inserts child `sale_return_items` rows for a return.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {Array<Object>} items - Array of return line item payloads.
 * @returns {Promise<Array<Object>>} Inserted return items.
 */
export function insertSaleReturnItems(trx, items) {
  return trx('sale_return_items').insert(items).returning('*');
}

/**
 * Inserts `sale_return_item_serials` records pinning exact returned serials.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {Array<Object>} serialRows - Serial return link records.
 * @returns {Promise<void>}
 */
export function insertSaleReturnSerials(trx, serialRows) {
  if (!serialRows.length) {
    return Promise.resolve();
  }
  return trx('sale_return_item_serials').insert(serialRows);
}

/**
 * Writes an append-only audit log entry documenting the return/refund event.
 *
 * @param {import('knex').Knex.Transaction} trx - Active database transaction.
 * @param {number|string} actorId - Authenticated user ID recording the return.
 * @param {number|string} returnId - Created sale_return ID.
 * @param {Object} details - Non-PII summary details for audit trail.
 * @returns {Promise<void>}
 */
export function writeReturnAudit(trx, actorId, returnId, details) {
  return trx('audit_logs').insert({
    user_id: actorId,
    action: 'sale.return_created',
    entity_type: 'sale_return',
    entity_id: returnId,
    details,
  });
}

/**
 * Returns the fixed store currency decimal precision (0 decimal places for VND).
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} [_trxOrDb] - DB client or transaction.
 * @returns {Promise<number>} Fixed integer 0 for VND.
 */
export async function findStoreCurrencyDecimals(_trxOrDb) {
  return 0;
}

/**
 * Retrieves the store time zone from infrastructure TZ environment variable.
 *
 * @returns {string} Store IANA time zone.
 */
export function findStoreTimeZone() {
  return getStoreTimeZone();
}

/**
 * Fetches full header metadata for a single return by ID.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {number|string} returnId - Return primary key ID.
 * @returns {Promise<Object|undefined>} Detailed return header row.
 */
export function findReturnHeaderById(trxOrDb, returnId) {
  const db = trxOrDb || requireDatabase();
  return db('sale_returns as sr')
    .join('sales as s', 's.id', 'sr.sale_id')
    .join('users as u', 'u.id', 'sr.user_id')
    .leftJoin('customers as c', 'c.id', 's.customer_id')
    .select(
      'sr.id',
      'sr.return_no',
      'sr.sale_id',
      's.sale_no',
      's.sold_at',
      'sr.user_id',
      'u.full_name as staff_name',
      's.customer_id',
      'c.name as customer_name',
      'c.phone as customer_phone',
      'sr.returned_at',
      'sr.refund_amount',
      'sr.refund_method',
      'sr.refund_reference',
      'sr.reason',
      'sr.notes'
    )
    .where('sr.id', returnId)
    .first();
}

/**
 * Fetches line items for a return joined with original sale item snapshots.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {number|string} returnId - Return primary key ID.
 * @returns {Promise<Array<Object>>} Return items list.
 */
export function findReturnItemsByReturnId(trxOrDb, returnId) {
  const db = trxOrDb || requireDatabase();
  return db('sale_return_items as sri')
    .join('sale_items as si', 'si.id', 'sri.sale_item_id')
    .select(
      'sri.id',
      'sri.sale_return_id',
      'sri.sale_item_id',
      'sri.product_id',
      'si.sku_snapshot',
      'si.name_snapshot',
      'si.unit_price',
      'sri.quantity',
      'sri.disposition',
      'sri.refund_amount'
    )
    .where('sri.sale_return_id', returnId)
    .orderBy('sri.id', 'asc');
}

/**
 * Fetches serial numbers linked to a set of `sale_return_item` IDs.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {Array<number|string>} returnItemIds - Return item IDs.
 * @returns {Promise<Array<Object>>} Serial records.
 */
export function findReturnSerialsByReturnItemIds(trxOrDb, returnItemIds) {
  if (!returnItemIds.length) {
    return Promise.resolve([]);
  }
  const db = trxOrDb || requireDatabase();
  return db('sale_return_item_serials')
    .whereIn('sale_return_item_id', returnItemIds)
    .orderBy('id', 'asc');
}

/**
 * Lists return headers belonging to a single sale ordered newest first.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {number|string} saleId - Sale primary key ID.
 * @returns {Promise<Array<Object>>} List of return header rows.
 */
export function findReturnsBySaleId(trxOrDb, saleId) {
  const db = trxOrDb || requireDatabase();
  return db('sale_returns as sr')
    .join('users as u', 'u.id', 'sr.user_id')
    .select(
      'sr.id',
      'sr.return_no',
      'sr.sale_id',
      'sr.user_id',
      'u.full_name as staff_name',
      'sr.returned_at',
      'sr.refund_amount',
      'sr.refund_method',
      'sr.refund_reference',
      'sr.reason',
      'sr.notes'
    )
    .where('sr.sale_id', saleId)
    .orderBy('sr.returned_at', 'desc')
    .orderBy('sr.id', 'desc');
}

/**
 * Applies search, date range, sale, actor, and refund method filters to return queries.
 *
 * @param {import('knex').Knex.QueryBuilder} query - Query builder instance.
 * @param {Object} filters - Query filter options including timeZone.
 * @returns {void}
 */
function applyReturnFilters(query, filters) {
  if (filters.sale_id) {
    query.where('sr.sale_id', filters.sale_id);
  }

  if (filters.user_id) {
    query.where('sr.user_id', filters.user_id);
  }

  if (filters.refund_method) {
    query.where('sr.refund_method', filters.refund_method);
  }

  const timeZone = filters.timeZone || 'UTC';
  if (filters.from_date) {
    query.whereRaw('(sr.returned_at AT TIME ZONE ?)::date >= ?::date', [
      timeZone,
      filters.from_date,
    ]);
  }

  if (filters.to_date) {
    query.whereRaw('(sr.returned_at AT TIME ZONE ?)::date <= ?::date', [
      timeZone,
      filters.to_date,
    ]);
  }

  if (filters.q) {
    const escaped = filters.q.replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escaped}%`;
    query.where((builder) => {
      builder
        .whereRaw("sr.return_no ILIKE ? ESCAPE E'\\\\'", [pattern])
        .orWhereRaw("s.sale_no ILIKE ? ESCAPE E'\\\\'", [pattern])
        .orWhereRaw("sr.reason ILIKE ? ESCAPE E'\\\\'", [pattern]);
    });
  }
}

/**
 * Retrieves a paginated list of return records matching applied filters.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {Object} filters - Filter and pagination criteria.
 * @returns {Promise<Array<Object>>} Paginated return records.
 */
export function listReturnsQuery(trxOrDb, filters) {
  const db = trxOrDb || requireDatabase();
  const query = db('sale_returns as sr')
    .join('sales as s', 's.id', 'sr.sale_id')
    .join('users as u', 'u.id', 'sr.user_id')
    .leftJoin('customers as c', 'c.id', 's.customer_id')
    .select(
      'sr.id',
      'sr.return_no',
      'sr.sale_id',
      's.sale_no',
      'sr.user_id',
      'u.full_name as staff_name',
      's.customer_id',
      'c.name as customer_name',
      'sr.returned_at',
      'sr.refund_amount',
      'sr.refund_method',
      'sr.refund_reference',
      'sr.reason'
    );

  applyReturnFilters(query, filters);

  const pageSize = filters.page_size;
  const offset = (filters.page - 1) * pageSize;

  return query
    .orderBy('sr.returned_at', 'desc')
    .orderBy('sr.id', 'desc')
    .limit(pageSize)
    .offset(offset);
}

/**
 * Counts total return records matching applied filters.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {Object} filters - Filter criteria.
 * @returns {Promise<{ count: number|string }>} Matching return record count.
 */
export function countReturnsQuery(trxOrDb, filters) {
  const db = trxOrDb || requireDatabase();
  const query = db('sale_returns as sr')
    .join('sales as s', 's.id', 'sr.sale_id')
    .count('sr.id as count');

  applyReturnFilters(query, filters);
  return query.first();
}
