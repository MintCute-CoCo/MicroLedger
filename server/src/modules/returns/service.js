import { HttpError } from '../../utils/http-error.js';
import {
  countReturnsQuery,
  findActiveClaimsForSaleItems,
  findPriorReturnedSerialIds,
  findPriorReturnItemsForSale,
  findReturnByIdempotencyKey,
  findReturnHeaderById,
  findReturnItemsByReturnId,
  findReturnsBySaleId,
  findReturnSerialsByReturnItemIds,
  findSaleForUpdate,
  findSaleItemSerials,
  findSaleItemsWithProductMeta,
  findStoreCurrencyDecimals,
  findStoreTimeZone,
  insertReturnInventoryTransaction,
  insertSaleReturn,
  insertSaleReturnItems,
  insertSaleReturnSerials,
  listReturnsQuery,
  lockIdempotencyKey,
  lockProductsAscending,
  releaseSelectedSerials,
  runInTransaction,
  updateProductStock,
  writeReturnAudit,
} from './repository.js';

const MAX_STOCK_LIMIT = 2_147_483_647;

/**
 * Converts a decimal monetary amount string or number into integer minor units (cents).
 *
 * @param {string|number|null} amount - Monetary value (e.g. "1250.00").
 * @returns {number} Integer minor units.
 */
export function toMinorUnits(amount) {
  const amountStr = String(amount ?? '0');
  const parts = amountStr.split('.');
  const wholePart = parts[0] || '0';
  const fractionPart = parts[1] || '';

  const paddedFraction = fractionPart.padEnd(2, '0').slice(0, 2);
  const totalCents = Number(wholePart) * 100 + Number(paddedFraction);
  return totalCents;
}

/**
 * Formats integer minor units (cents) into a 2-decimal monetary string for PostgreSQL NUMERIC(12,2).
 *
 * @param {number} amountMinor - Integer minor units.
 * @returns {string} Formatted decimal string (e.g. "1250.00").
 */
export function fromMinorUnits(amountMinor) {
  const safeMinor = Math.max(0, Math.round(amountMinor));
  const units = Math.floor(safeMinor / 100);
  const cents = safeMinor % 100;
  const paddedCents = String(cents).padStart(2, '0');
  return `${units}.${paddedCents}`;
}

/**
 * Allocates a sale-level fixed discount across individual sale line items using deterministic
 * largest-remainder integer arithmetic in whole-VND (100-minor-unit) steps so the sum of
 * net line totals equals `sales.total` exactly with zero fractional dong.
 *
 * @param {Array<Object>} saleItems - Original sale items (`id`, `line_total`).
 * @param {number} saleDiscountMinor - Total sale-level discount in minor units.
 * @param {number} [currencyDecimals=0] - Store decimal precision (fixed 0 for VND).
 * @returns {Map<string, number>} Map from String(sale_item.id) to net line total in minor units.
 */
export function allocateSaleNetLineTotalsMinor(
  saleItems,
  saleDiscountMinor,
  currencyDecimals = 0
) {
  const netBySaleItemId = new Map();

  let subtotalMinor = 0;
  for (const item of saleItems) {
    subtotalMinor += toMinorUnits(item.line_total);
  }

  if (saleDiscountMinor <= 0 || subtotalMinor <= 0) {
    for (const item of saleItems) {
      netBySaleItemId.set(String(item.id), toMinorUnits(item.line_total));
    }
    return netBySaleItemId;
  }

  let step = 1;
  if (currencyDecimals === 0) {
    step = 100;
  } else if (currencyDecimals === 1) {
    step = 10;
  }

  const allLinesAlignedToStep =
    saleDiscountMinor % step === 0 &&
    saleItems.every((item) => toMinorUnits(item.line_total) % step === 0);
  const unitScale = allLinesAlignedToStep ? step : 1;

  const subtotalUnits = Math.floor(subtotalMinor / unitScale);
  const discountUnits = Math.floor(saleDiscountMinor / unitScale);

  const allocations = [];
  let distributedUnits = 0;

  for (let index = 0; index < saleItems.length; index += 1) {
    const item = saleItems[index];
    const lineUnits = Math.floor(toMinorUnits(item.line_total) / unitScale);
    const numerator = BigInt(discountUnits) * BigInt(lineUnits);
    const denominator = BigInt(subtotalUnits);

    const floorDiscountUnits = Number(numerator / denominator);
    const remainder = numerator % denominator;

    distributedUnits += floorDiscountUnits;
    allocations.push({
      id: String(item.id),
      lineUnits,
      discountUnits: floorDiscountUnits,
      remainder,
      index,
    });
  }

  let unallocatedUnits = discountUnits - distributedUnits;
  const ranked = [...allocations].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    return a.index - b.index;
  });

  for (let idx = 0; idx < ranked.length && unallocatedUnits > 0; idx += 1) {
    if (ranked[idx].discountUnits < ranked[idx].lineUnits) {
      ranked[idx].discountUnits += 1;
      unallocatedUnits -= 1;
    }
  }

  for (const entry of allocations) {
    const netMinor = Math.max(0, (entry.lineUnits - entry.discountUnits) * unitScale);
    netBySaleItemId.set(entry.id, netMinor);
  }

  return netBySaleItemId;
}

/**
 * Computes the server-enforced refund amount (in minor units) for returning `returnQty` units
 * of a sale line item, reconciling exact remaining net value on the final returned unit.
 *
 * @param {Object} params - Calculation parameters.
 * @param {number} params.originalQty - Original sold quantity on `sale_items`.
 * @param {number} params.netLineTotalMinor - Net line total after prorated discount.
 * @param {number} params.remainingQty - Unreturned quantity prior to this line.
 * @param {number} params.remainingRefundableMinor - Unrefunded minor units prior to this line.
 * @param {number} params.returnQty - Quantity being returned in this request line.
 * @param {number} params.currencyDecimals - Store decimal precision (0, 1, or 2).
 * @returns {number} Computed integer minor-unit refund amount.
 */
function calculateLineRefundMinor({
  originalQty,
  netLineTotalMinor,
  remainingQty,
  remainingRefundableMinor,
  returnQty,
  currencyDecimals,
}) {
  if (returnQty >= remainingQty) {
    return remainingRefundableMinor;
  }

  let minorStep = 1n;
  if (currencyDecimals === 0) {
    minorStep = 100n;
  } else if (currencyDecimals === 1) {
    minorStep = 10n;
  }

  const rawProportional =
    (BigInt(netLineTotalMinor) * BigInt(returnQty)) / BigInt(originalQty);
  const roundedToStep = (rawProportional / minorStep) * minorStep;
  const computedMinor = Number(roundedToStep);

  return Math.min(remainingRefundableMinor, Math.max(0, computedMinor));
}

/**
 * Consolidates repeated `(saleItemId, disposition)` pairs in a return request body
 * and checks for duplicate serials across the entire request.
 *
 * @param {Array<Object>} rawItems - Validated return request items.
 * @returns {Array<Object>} Merged return lines.
 * @throws {HttpError} 422 if a serial number is duplicated inside the request.
 */
function mergeReturnRequestLines(rawItems) {
  const mergedMap = new Map();
  const seenSerials = new Set();

  for (const rawItem of rawItems) {
    const saleItemIdKey = String(BigInt(rawItem.saleItemId));
    const mapKey = `${saleItemIdKey}:${rawItem.disposition}`;
    const incomingSerials = rawItem.serialNumbers ?? [];

    for (const serialNo of incomingSerials) {
      const normalizedSerialKey = `${saleItemIdKey}:${serialNo}`;
      if (seenSerials.has(normalizedSerialKey)) {
        throw new HttpError(
          422,
          'VALIDATION_FAILED',
          `Serial number ${serialNo} is listed more than once in this return.`,
          { field: 'items' }
        );
      }
      seenSerials.add(normalizedSerialKey);
    }

    const existing = mergedMap.get(mapKey);
    const nextQty = (existing?.quantity ?? 0) + rawItem.quantity;
    if (nextQty > MAX_STOCK_LIMIT) {
      throw new HttpError(
        422,
        'VALIDATION_FAILED',
        'Return quantity is too large.'
      );
    }

    mergedMap.set(mapKey, {
      saleItemId: saleItemIdKey,
      disposition: rawItem.disposition,
      quantity: nextQty,
      serialNumbers: [...(existing?.serialNumbers ?? []), ...incomingSerials],
    });
  }

  return Array.from(mergedMap.values());
}

/**
 * Formats a return header and its items/serials into a clean public API response.
 *
 * @param {Object} header - Row returned by `findReturnHeaderById`.
 * @param {Array<Object>} items - Rows returned by `findReturnItemsByReturnId`.
 * @param {Array<Object>} serials - Rows returned by `findReturnSerialsByReturnItemIds`.
 * @returns {Object} Public return response object (contains no cost/profit fields).
 */
function formatPublicReturn(header, items = [], serials = []) {
  const serialsByReturnItemId = new Map();
  for (const serialRow of serials) {
    const key = String(serialRow.sale_return_item_id);
    const list = serialsByReturnItemId.get(key) ?? [];
    list.push(serialRow.serial_no);
    serialsByReturnItemId.set(key, list);
  }

  const formattedItems = items.map((item) => ({
    id: String(item.id),
    saleItemId: String(item.sale_item_id),
    productId: String(item.product_id),
    sku: item.sku_snapshot,
    name: item.name_snapshot,
    unitPrice: item.unit_price,
    quantity: item.quantity,
    disposition: item.disposition,
    refundAmount: item.refund_amount,
    serialNumbers: serialsByReturnItemId.get(String(item.id)) ?? [],
  }));

  return {
    id: String(header.id),
    returnNo: header.return_no,
    saleId: String(header.sale_id),
    saleNo: header.sale_no,
    soldAt: header.sold_at ?? null,
    userId: String(header.user_id),
    staffName: header.staff_name,
    customerId:
      header.customer_id === null || header.customer_id === undefined
        ? null
        : String(header.customer_id),
    customerName: header.customer_name ?? 'Walk-in',
    customerPhone: header.customer_phone ?? '',
    returnedAt: header.returned_at,
    refundAmount: header.refund_amount,
    refundMethod: header.refund_method,
    refundReference: header.refund_reference ?? null,
    reason: header.reason,
    notes: header.notes ?? null,
    items: formattedItems,
  };
}

/**
 * Loads a complete return record with line items and serial numbers inside a DB/trx context.
 *
 * @param {import('knex').Knex|import('knex').Knex.Transaction} trxOrDb - DB client or transaction.
 * @param {number|string} returnId - Return primary key ID.
 * @returns {Promise<Object|null>} Formatted return details or null.
 */
async function loadReturnDetailWithin(trxOrDb, returnId) {
  const header = await findReturnHeaderById(trxOrDb, returnId);
  if (!header) {
    return null;
  }

  const items = await findReturnItemsByReturnId(trxOrDb, returnId);
  const returnItemIds = items.map((item) => item.id);
  const serials = await findReturnSerialsByReturnItemIds(
    trxOrDb,
    returnItemIds
  );

  return formatPublicReturn(header, items, serials);
}

/**
 * Creates a partial return and offline refund transactionally against a completed sale.
 * Enforces role permissions (Admin-only `damaged`), idempotency, row locking, quantity &
 * prorated refund caps, serial/warranty claim guards, restock ledger invariants, and audits.
 *
 * @param {Object} actor - Authenticated user processing the return (`id`, `role`).
 * @param {number|string} saleId - Target original sale ID.
 * @param {Object} input - Validated `createReturnSchema` request body.
 * @param {string} idempotencyKey - Client-supplied `Idempotency-Key` header.
 * @returns {Promise<{ created: boolean, data: Object }>} Created or replayed return object.
 */
export async function createPartialReturn(actor, saleId, input, idempotencyKey) {
  if (!idempotencyKey || idempotencyKey.length < 1 || idempotencyKey.length > 64) {
    throw new HttpError(
      422,
      'VALIDATION_FAILED',
      'Provide a valid Idempotency-Key header.',
      { field: 'Idempotency-Key' }
    );
  }

  // Only Administrators can mark returned stock as damaged (non-restocked)
  const hasDamagedLine = input.items.some(
    (item) => item.disposition === 'damaged'
  );
  if (hasDamagedLine && actor.role !== 'admin') {
    throw new HttpError(
      403,
      'AUTH_FORBIDDEN',
      'Only Administrators may mark returned items as damaged.'
    );
  }

  const requestedLines = mergeReturnRequestLines(input.items);

  try {
    return await runInTransaction(async (trx) => {
      // Shared lock order (T-175): 1. idempotency advisory lock -> 2. sales row -> 3. check claims -> 4. products ascending
      await lockIdempotencyKey(trx, idempotencyKey);

      const existing = await findReturnByIdempotencyKey(trx, idempotencyKey);
      if (existing) {
        if (String(existing.sale_id) !== String(saleId)) {
          throw new HttpError(
            422,
            'VALIDATION_FAILED',
            'This Idempotency-Key was already used for another sale return.',
            { field: 'Idempotency-Key' }
          );
        }
        const replayed = await loadReturnDetailWithin(trx, existing.id);
        return { created: false, data: replayed };
      }

      // Lock parent sale row to serialize concurrent partial returns against this sale
      const sale = await findSaleForUpdate(trx, saleId);
      if (!sale) {
        throw new HttpError(404, 'SALE_NOT_FOUND', 'Sale not found.');
      }

      if (sale.status === 'voided') {
        throw new HttpError(
          409,
          'SALE_ALREADY_VOIDED',
          'A voided sale cannot be returned.'
        );
      }

      const saleItemsList = await findSaleItemsWithProductMeta(trx, sale.id);
      const saleItemById = new Map(
        saleItemsList.map((item) => [String(item.id), item])
      );
      const saleItemIds = saleItemsList.map((item) => item.id);

      const [
        priorReturnItems,
        saleSerialsList,
        priorReturnedSerials,
        activeClaims,
        currencyDecimals,
      ] = await Promise.all([
        findPriorReturnItemsForSale(trx, sale.id),
        findSaleItemSerials(trx, saleItemIds),
        findPriorReturnedSerialIds(trx, saleItemIds),
        findActiveClaimsForSaleItems(trx, saleItemIds),
        findStoreCurrencyDecimals(trx),
      ]);

      // Track prior returned qty and refund amount per sale item
      const priorReturnedQtyByItem = new Map();
      const priorRefundedByItem = new Map();
      let priorSaleRefundedMinor = 0;

      for (const priorItem of priorReturnItems) {
        const key = String(priorItem.sale_item_id);
        const itemRefundMinor = toMinorUnits(priorItem.refund_amount);

        priorReturnedQtyByItem.set(
          key,
          (priorReturnedQtyByItem.get(key) ?? 0) + priorItem.quantity
        );
        priorRefundedByItem.set(
          key,
          (priorRefundedByItem.get(key) ?? 0) + itemRefundMinor
        );
        priorSaleRefundedMinor += itemRefundMinor;
      }

      // Build serial lookup & claim guard maps
      const serialRecordByItemAndNo = new Map();
      for (const serialRow of saleSerialsList) {
        const composite = `${serialRow.sale_item_id}:${serialRow.serial_no}`;
        serialRecordByItemAndNo.set(composite, serialRow);
      }

      const priorReturnedSerialSet = new Set(
        priorReturnedSerials.map((row) => String(row.sale_item_serial_id))
      );

      const claimedSaleItems = new Set();
      const claimedSerialSet = new Set();
      for (const claim of activeClaims) {
        if (claim.serial_no) {
          claimedSerialSet.add(`${claim.sale_item_id}:${claim.serial_no}`);
        } else {
          claimedSaleItems.add(String(claim.sale_item_id));
        }
      }

      // Compute exact deterministic net line totals after prorated sale discount
      const saleDiscountMinor = toMinorUnits(sale.discount_amount);
      const netLineTotalByItem = allocateSaleNetLineTotalsMinor(
        saleItemsList,
        saleDiscountMinor
      );

      // Prepare mutable remaining trackers in case both restock + damaged lines target one saleItem
      const remainingQtyByItem = new Map();
      const remainingRefundByItem = new Map();
      for (const item of saleItemsList) {
        const key = String(item.id);
        const alreadyReturnedQty = priorReturnedQtyByItem.get(key) ?? 0;
        const alreadyRefundedMinor = priorRefundedByItem.get(key) ?? 0;
        const netTotalMinor = netLineTotalByItem.get(key) ?? 0;

        remainingQtyByItem.set(key, Math.max(0, item.quantity - alreadyReturnedQty));
        remainingRefundByItem.set(
          key,
          Math.max(0, netTotalMinor - alreadyRefundedMinor)
        );
      }

      const preparedLines = [];
      let totalReturnRefundMinor = 0;

      for (const line of requestedLines) {
        const origItem = saleItemById.get(line.saleItemId);
        if (!origItem) {
          throw new HttpError(
            422,
            'VALIDATION_FAILED',
            'A returned line item does not belong to this sale.',
            { field: 'items' }
          );
        }

        const currentRemainingQty = remainingQtyByItem.get(line.saleItemId) ?? 0;
        const currentRemainingRefund =
          remainingRefundByItem.get(line.saleItemId) ?? 0;

        if (line.quantity > currentRemainingQty) {
          throw new HttpError(
            409,
            'RETURN_QUANTITY_EXCEEDED',
            `Cannot return ${line.quantity} of ${origItem.name_snapshot}; only ${currentRemainingQty} remaining.`,
            {
              saleItemId: line.saleItemId,
              available: currentRemainingQty,
              requested: line.quantity,
            }
          );
        }

        const matchedSerialRows = [];
        if (origItem.tracks_serial) {
          if (line.serialNumbers.length !== line.quantity) {
            throw new HttpError(
              422,
              'VALIDATION_FAILED',
              `Select exact serial numbers matching return quantity (${line.quantity}) for ${origItem.name_snapshot}.`,
              { field: 'serialNumbers', saleItemId: line.saleItemId }
            );
          }

          for (const serialNo of line.serialNumbers) {
            const composite = `${origItem.id}:${serialNo}`;
            const serialRow = serialRecordByItemAndNo.get(composite);

            if (!serialRow) {
              throw new HttpError(
                422,
                'VALIDATION_FAILED',
                `Serial number ${serialNo} does not belong to ${origItem.name_snapshot} in this sale.`,
                { field: 'serialNumbers', serialNo }
              );
            }

            if (priorReturnedSerialSet.has(String(serialRow.id))) {
              throw new HttpError(
                409,
                'RETURN_QUANTITY_EXCEEDED',
                `Serial number ${serialNo} has already been returned.`,
                { serialNo }
              );
            }

            if (claimedSerialSet.has(composite) || claimedSaleItems.has(String(origItem.id))) {
              throw new HttpError(
                409,
                'SALE_ITEM_HAS_CLAIMS',
                `Serial number ${serialNo} has an active warranty claim and cannot be returned.`,
                { serialNo }
              );
            }

            matchedSerialRows.push(serialRow);
          }
        } else {
          if (line.serialNumbers.length > 0) {
            throw new HttpError(
              422,
              'VALIDATION_FAILED',
              `${origItem.name_snapshot} does not track serial numbers.`,
              { field: 'serialNumbers' }
            );
          }

          if (claimedSaleItems.has(String(origItem.id))) {
            throw new HttpError(
              409,
              'SALE_ITEM_HAS_CLAIMS',
              `${origItem.name_snapshot} has an active warranty claim and cannot be returned.`,
              { saleItemId: line.saleItemId }
            );
          }
        }

        const netLineTotalMinor = netLineTotalByItem.get(line.saleItemId) ?? 0;
        const lineRefundMinor = calculateLineRefundMinor({
          originalQty: origItem.quantity,
          netLineTotalMinor,
          remainingQty: currentRemainingQty,
          remainingRefundableMinor: currentRemainingRefund,
          returnQty: line.quantity,
          currencyDecimals,
        });

        remainingQtyByItem.set(
          line.saleItemId,
          currentRemainingQty - line.quantity
        );
        remainingRefundByItem.set(
          line.saleItemId,
          currentRemainingRefund - lineRefundMinor
        );

        totalReturnRefundMinor += lineRefundMinor;
        preparedLines.push({
          origItem,
          quantity: line.quantity,
          disposition: line.disposition,
          lineRefundMinor,
          matchedSerialRows,
        });
      }

      const saleTotalMinor = toMinorUnits(sale.total);
      if (priorSaleRefundedMinor + totalReturnRefundMinor > saleTotalMinor) {
        throw new HttpError(
          409,
          'RETURN_QUANTITY_EXCEEDED',
          'Cumulative refunds cannot exceed the original sale total.'
        );
      }

      // Lock products for restocked lines in ascending product_id order
      const restockProductIdSet = new Set();
      for (const prep of preparedLines) {
        if (prep.disposition === 'restock') {
          restockProductIdSet.add(String(prep.origItem.product_id));
        }
      }
      const sortedRestockProductIds = Array.from(restockProductIdSet).sort((a, b) =>
        BigInt(a) < BigInt(b) ? -1 : 1
      );
      const lockedProducts = await lockProductsAscending(
        trx,
        sortedRestockProductIds
      );
      const productsById = new Map(
        lockedProducts.map((product) => [String(product.id), product])
      );

      // Insert parent sale_return header
      const [createdReturn] = await insertSaleReturn(trx, {
        sale_id: sale.id,
        idempotency_key: idempotencyKey,
        user_id: actor.id,
        refund_amount: fromMinorUnits(totalReturnRefundMinor),
        refund_method: input.refundMethod,
        refund_reference: input.refundReference || null,
        reason: input.reason,
        notes: input.notes || null,
      });

      // Insert child sale_return_items
      const returnItemPayloads = preparedLines.map((prep) => ({
        sale_return_id: createdReturn.id,
        sale_item_id: prep.origItem.id,
        product_id: prep.origItem.product_id,
        quantity: prep.quantity,
        disposition: prep.disposition,
        refund_amount: fromMinorUnits(prep.lineRefundMinor),
      }));
      const createdReturnItems = await insertSaleReturnItems(
        trx,
        returnItemPayloads
      );

      // Process serial links, restock stock updates, and inventory_transactions
      const serialLinkPayloads = [];
      const restockSerialIds = [];
      let totalRestockQty = 0;
      let totalDamagedQty = 0;

      for (let i = 0; i < preparedLines.length; i += 1) {
        const prep = preparedLines[i];
        const createdItem = createdReturnItems[i];

        for (const serialRow of prep.matchedSerialRows) {
          serialLinkPayloads.push({
            sale_return_item_id: createdItem.id,
            sale_item_serial_id: serialRow.id,
            serial_no: serialRow.serial_no,
          });
          if (prep.disposition === 'restock') {
            restockSerialIds.push(serialRow.id);
          }
        }

        if (prep.disposition === 'restock') {
          const product = productsById.get(String(prep.origItem.product_id));
          const nextStock = product.stock_qty + prep.quantity;

          if (nextStock > MAX_STOCK_LIMIT) {
            throw new HttpError(
              409,
              'STOCK_LIMIT_EXCEEDED',
              'Restocking this return would exceed the maximum stock limit.'
            );
          }

          await updateProductStock(trx, product.id, nextStock);
          product.stock_qty = nextStock;

          await insertReturnInventoryTransaction(trx, {
            product_id: product.id,
            type: 'return_restock',
            quantity_change: prep.quantity,
            balance_after: nextStock,
            reason: `${createdReturn.return_no}: ${input.reason}`,
            reference_type: 'sale_return',
            reference_id: createdReturn.id,
            user_id: actor.id,
          });

          totalRestockQty += prep.quantity;
        } else {
          totalDamagedQty += prep.quantity;
        }
      }

      await insertSaleReturnSerials(trx, serialLinkPayloads);
      await releaseSelectedSerials(trx, restockSerialIds);

      await writeReturnAudit(trx, actor.id, createdReturn.id, {
        return_no: createdReturn.return_no,
        sale_id: String(sale.id),
        sale_no: sale.sale_no,
        refund_amount: createdReturn.refund_amount,
        refund_method: createdReturn.refund_method,
        restock_qty: totalRestockQty,
        damaged_qty: totalDamagedQty,
        reason: input.reason,
      });

      const detail = await loadReturnDetailWithin(trx, createdReturn.id);
      return { created: true, data: detail };
    });
  } catch (error) {
    if (error.code === '23505') {
      if (String(error.constraint || '').includes('sale_item_serial')) {
        throw new HttpError(
          409,
          'RETURN_QUANTITY_EXCEEDED',
          'One or more serial numbers have already been returned.'
        );
      }
    }
    throw error;
  }
}

/**
 * Retrieves a paginated list of partial return records matching filter criteria.
 *
 * @param {Object} filters - Validated filter parameters.
 * @returns {Promise<{ items: Array<Object>, total: number, page: number, pageSize: number }>}
 */
export async function listReturns(filters) {
  const timeZone = findStoreTimeZone();
  const queryFilters = {
    ...filters,
    timeZone,
  };

  const [rows, countRecord] = await Promise.all([
    listReturnsQuery(null, queryFilters),
    countReturnsQuery(null, queryFilters),
  ]);

  const items = rows.map((row) => ({
    id: String(row.id),
    returnNo: row.return_no,
    saleId: String(row.sale_id),
    saleNo: row.sale_no,
    userId: String(row.user_id),
    staffName: row.staff_name,
    customerId:
      row.customer_id === null || row.customer_id === undefined
        ? null
        : String(row.customer_id),
    customerName: row.customer_name ?? 'Walk-in',
    returnedAt: row.returned_at,
    refundAmount: row.refund_amount,
    refundMethod: row.refund_method,
    refundReference: row.refund_reference ?? null,
    reason: row.reason,
  }));

  return {
    items,
    total: Number(countRecord?.count ?? 0),
    page: filters.page,
    pageSize: filters.page_size,
  };
}

/**
 * Retrieves full return details including line items and serial numbers for a single return ID.
 *
 * @param {number|string} returnId - Return primary key ID.
 * @returns {Promise<Object>} Full formatted return detail object.
 * @throws {HttpError} 404 RETURN_NOT_FOUND if return does not exist.
 */
export async function getReturn(returnId) {
  const detail = await loadReturnDetailWithin(null, returnId);
  if (!detail) {
    throw new HttpError(404, 'RETURN_NOT_FOUND', 'Return record not found.');
  }
  return detail;
}

/**
 * Retrieves all return headers and line items belonging to a specific sale.
 *
 * @param {number|string} saleId - Sale primary key ID.
 * @returns {Promise<Array<Object>>} Ordered return detail objects for the sale.
 */
export async function listSaleReturns(saleId) {
  const headers = await findReturnsBySaleId(null, saleId);
  if (!headers.length) {
    return [];
  }

  const results = [];
  for (const header of headers) {
    const detail = await loadReturnDetailWithin(null, header.id);
    if (detail) {
      results.push(detail);
    }
  }
  return results;
}
