import { HttpError } from '../../utils/http-error.js';
import {
  clean,
  decodeFile,
  IMPORT_COLUMNS as columns,
  parseBoolean,
  parseNumber,
  REQUIRED_COLUMNS as required,
} from './file-parser.js';
import {
  runInTransaction,
  runInRowSavepoint,
  findAllCategories,
  findProductsBySkus,
  createImportLog,
  findImportLogById,
  findImportLogByIdForUpdate,
  expireImportLog,
  markImportLogCommitted,
  insertProduct,
  updateProduct,
  insertInventoryTransaction,
  insertAuditLog,
  listImportLogs,
} from './repository.js';

// File decoding & primitive parsing imported from ./file-parser.js

/**
 * Validates, normalizes, and classifies each row in an import batch.
 * Identifies errors, warnings, whether the product is new or an update to an existing SKU,
 * and attaches foreign key associations.
 *
 * @param {Array<{ rowNumber: number, source: Record<string, any> }>} sourceRows - Raw imported rows.
 * @returns {Promise<Array<Object>>} Classified rows with status, errors, warnings, and normalized data.
 */
async function classifyRows(sourceRows) {
  // Query category lookup table
  const categories = await findAllCategories();
  const categoryMap = new Map();
  for (const category of categories) {
    const normalizedName = category.name.trim().toLowerCase();
    categoryMap.set(normalizedName, category);
  }

  // Query existing products matching SKUs present in this file
  const extractedSkus = sourceRows
    .map((row) => clean(row.source.sku).toLowerCase())
    .filter(Boolean);

  const existingProducts = extractedSkus.length > 0
    ? await findProductsBySkus(extractedSkus)
    : [];

  const skuMap = new Map();
  for (const product of existingProducts) {
    const normalizedSku = product.sku.trim().toLowerCase();
    skuMap.set(normalizedSku, product);
  }

  const seenSkusInFile = new Set();

  return sourceRows.map(({ rowNumber, source }) => {
    const errors = [];
    const warnings = [];
    const data = {};

    // Check mandatory fields
    for (const col of required) {
      if (!clean(source[col])) {
        errors.push({ column: col, message: 'This field is required.' });
      }
    }

    data.sku = clean(source.sku);
    data.name = clean(source.name);
    data.categoryName = clean(source.category);

    const normalizedSku = data.sku.toLowerCase();

    // Check intra-file duplicate SKU
    if (normalizedSku) {
      if (seenSkusInFile.has(normalizedSku)) {
        errors.push({ column: 'sku', message: 'SKU is duplicated in this file.' });
      }
      seenSkusInFile.add(normalizedSku);
    }

    // Verify category reference
    const matchedCategory = categoryMap.get(data.categoryName.toLowerCase());
    if (data.categoryName && !matchedCategory) {
      errors.push({ column: 'category', message: 'Category does not exist.' });
    } else if (matchedCategory && matchedCategory.status !== 'active') {
      errors.push({ column: 'category', message: 'Category is inactive.' });
    }

    // Validate string lengths
    if (data.sku.length > 50) {
      errors.push({ column: 'sku', message: 'SKU may not exceed 50 characters.' });
    }
    if (data.name.length > 200) {
      errors.push({ column: 'name', message: 'Name may not exceed 200 characters.' });
    }

    // Parse monetary selling price
    try {
      data.sellingPrice = parseNumber(source.selling_price, 'selling_price', { money: true });
    } catch (parseErr) {
      errors.push({ column: 'selling_price', message: parseErr.message });
    }

    // Parse monetary cost price
    try {
      data.costPrice = parseNumber(source.cost_price, 'cost_price', { money: true });
    } catch (parseErr) {
      errors.push({ column: 'cost_price', message: parseErr.message });
    }

    // Parse integer thresholds and inventory fields
    const integerFields = [
      { sourceCol: 'reorder_level', dataKey: 'reorderLevel', fallback: 5, max: 1_000_000 },
      { sourceCol: 'warranty_months', dataKey: 'warrantyMonths', fallback: 0, max: 120 },
      { sourceCol: 'opening_stock', dataKey: 'openingStock', fallback: 0, max: 1_000_000 },
    ];

    for (const { sourceCol, dataKey, fallback, max } of integerFields) {
      try {
        const parsedVal = parseNumber(source[sourceCol], sourceCol, { fallback });
        if (parsedVal > max) {
          throw new Error(`${sourceCol} exceeds the allowed limit.`);
        }
        data[dataKey] = parsedVal;
      } catch (parseErr) {
        errors.push({ column: sourceCol, message: parseErr.message });
      }
    }

    // Parse serial tracking flag
    try {
      data.tracksSerial = parseBoolean(source.tracks_serial);
    } catch (parseErr) {
      errors.push({ column: 'tracks_serial', message: parseErr.message });
    }

    data.unit = clean(source.unit) || 'pcs';
    data.categoryId = matchedCategory?.id;

    if (data.unit.length > 20) {
      errors.push({ column: 'unit', message: 'unit may not exceed 20 characters.' });
    }

    // Check match against existing database products
    const existingDbProduct = skuMap.get(normalizedSku);
    if (existingDbProduct?.status === 'inactive') {
      errors.push({ column: 'sku', message: 'SKU belongs to an inactive product.' });
    }

    // Classify row status: error, update, or new
    let status = 'new';
    if (errors.length > 0) {
      status = 'error';
    } else if (existingDbProduct) {
      status = 'update';
    }

    // If updating an existing product, opening stock will be ignored
    if (status === 'update' && Number(data.openingStock) > 0) {
      warnings.push({
        column: 'opening_stock',
        message: 'Opening stock is ignored for an existing product.',
      });
    }

    return {
      rowNumber,
      status,
      errors,
      warnings,
      productId: existingDbProduct?.id ?? null,
      data,
    };
  });
}

/**
 * Creates an import preview session by decoding the uploaded file, classifying rows,
 * persisting the preview in the import_logs table, and returning the first page of results.
 *
 * @param {Object} user - The authenticated administrative user initiating the preview.
 * @param {Express.Multer.File} file - The uploaded file object.
 * @param {Record<string, string>} [mapping={}] - Optional column header alias mapping.
 * @param {Object} [pagination={ page: 1, page_size: 25 }] - Pagination parameters.
 * @returns {Promise<Object>} Created preview summary and paginated row slice.
 */
export async function createPreview(user, file, mapping = {}, pagination = { page: 1, page_size: 25 }) {
  const decoded = await decodeFile(file, mapping);
  const rows = await classifyRows(decoded.rows);

  // Calculate status counts
  const counts = {
    total: rows.length,
    new: 0,
    update: 0,
    error: 0,
    warning: 0,
  };

  for (const row of rows) {
    counts[row.status] += 1;
    if (row.warnings.length > 0) {
      counts.warning += 1;
    }
  }

  // Persist import preview record in the database
  const createdLog = await createImportLog({
    userId: user.id,
    filename: file.originalname,
    fileType: decoded.ext,
    rowsTotal: counts.total,
    rowsValid: counts.new + counts.update,
    rowsError: counts.error,
    status: 'previewed',
    payload: JSON.stringify(rows),
  });

  const page = pagination.page;
  const pageSize = pagination.page_size;
  const startIndex = (page - 1) * pageSize;
  const pagedRows = rows.slice(startIndex, startIndex + pageSize);

  return {
    id: String(createdLog.id),
    filename: file.originalname,
    counts,
    rows: pagedRows,
    page,
    pageSize,
    expiresAt: createdLog.expires_at,
  };
}

/**
 * Retrieves the error details for an import preview session.
 * Used to generate the error CSV report.
 *
 * @param {string|number} id - Import log primary identifier.
 * @returns {Promise<Array<Object>>} Array of row records that contain errors.
 * @throws {HttpError} 404 if not found, 410 if expired.
 */
export async function getPreviewErrors(id) {
  const row = await findImportLogById(id);

  if (!row) {
    throw new HttpError(404, 'IMPORT_NOT_FOUND', 'Import not found.');
  }

  const now = new Date();
  const expiresAt = new Date(row.expires_at);
  if (expiresAt < now) {
    throw new HttpError(410, 'IMPORT_EXPIRED', 'This import preview has expired.');
  }

  const payload = typeof row.payload === 'string'
    ? JSON.parse(row.payload)
    : (row.payload || []);

  const errorRows = payload.filter((item) => item.errors && item.errors.length > 0);
  return errorRows;
}

/**
 * Retrieves the paginated preview details and status counts for an active import session.
 *
 * @param {string|number} id - Import log primary identifier.
 * @param {Object} pagination - Pagination parameters ({ page, page_size }).
 * @returns {Promise<Object>} Import session preview details.
 * @throws {HttpError} 404 if not found, 410 if expired.
 */
export async function getPreview(id, pagination) {
  const row = await findImportLogById(id);

  if (!row) {
    throw new HttpError(404, 'IMPORT_NOT_FOUND', 'Import not found.');
  }

  const now = new Date();
  const expiresAt = new Date(row.expires_at);
  if (expiresAt < now) {
    throw new HttpError(410, 'IMPORT_EXPIRED', 'This import preview has expired.');
  }

  const rows = typeof row.payload === 'string'
    ? JSON.parse(row.payload)
    : (row.payload || []);

  const page = pagination.page;
  const pageSize = pagination.page_size;
  const startIndex = (page - 1) * pageSize;
  const pagedRows = rows.slice(startIndex, startIndex + pageSize);

  const newCount = rows.filter((r) => r.status === 'new').length;
  const updateCount = rows.filter((r) => r.status === 'update').length;
  const warningCount = rows.filter((r) => r.warnings && r.warnings.length > 0).length;

  const counts = {
    total: row.rows_total,
    new: newCount,
    update: updateCount,
    error: row.rows_error,
    warning: warningCount,
  };

  return {
    id: String(row.id),
    filename: row.filename,
    status: row.status,
    counts,
    rows: pagedRows,
    page,
    pageSize,
    expiresAt: row.expires_at,
  };
}

/**
 * Commits an import preview batch into the database within a transaction.
 * In 'all' mode, commits only if there are zero errors; in 'valid_only' mode,
 * commits valid rows and skips rows with errors.
 *
 * @param {Object} user - Authenticated user committing the import.
 * @param {string|number} id - Import log primary identifier.
 * @param {'all'|'valid_only'} mode - Commit mode.
 * @returns {Promise<Object>} Summary of created, updated, and skipped records.
 * @throws {HttpError} 404, 409, or 410 if constraints fail.
 */
export async function commitPreview(user, id, mode) {
  const result = await runInTransaction(async (trx) => {
    // Lock the import log row for atomic status check
    const log = await findImportLogByIdForUpdate(id, trx);

    if (!log) {
      throw new HttpError(404, 'IMPORT_NOT_FOUND', 'Import not found.');
    }

    if (log.status !== 'previewed') {
      throw new HttpError(409, 'IMPORT_ALREADY_COMMITTED', 'This import cannot be committed again.');
    }

    const now = new Date();
    const expiresAt = new Date(log.expires_at);
    if (expiresAt < now) {
      await expireImportLog(id, trx);
      return { expired: true };
    }

    const rows = typeof log.payload === 'string'
      ? JSON.parse(log.payload)
      : (log.payload || []);

    // Mode "all" requires strictly zero error rows
    const hasErrorRows = rows.some((row) => row.status === 'error');
    if (mode === 'all' && hasErrorRows) {
      throw new HttpError(409, 'IMPORT_HAS_ERRORS', 'Fix or skip error rows before committing.');
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const row of rows) {
      if (row.status === 'error') {
        skipped += 1;
        continue;
      }

      const rowData = row.data;

      try {
        // Execute each row inside an isolated transaction savepoint
        await runInRowSavepoint(trx, async (rowTrx) => {
          const productAttributes = {
            sku: rowData.sku,
            name: rowData.name,
            category_id: rowData.categoryId,
            unit: rowData.unit,
            cost_price: rowData.costPrice,
            selling_price: rowData.sellingPrice,
            stock_qty: row.status === 'new' ? rowData.openingStock : undefined,
            reorder_level: rowData.reorderLevel,
            warranty_months: rowData.warrantyMonths,
            tracks_serial: rowData.tracksSerial,
            status: 'active',
          };

          if (row.status === 'new') {
            const inserted = await insertProduct(productAttributes, rowTrx);

            // Record initial inventory transaction if opening stock was provided
            if (rowData.openingStock > 0) {
              await insertInventoryTransaction({
                productId: inserted.id,
                quantityChange: rowData.openingStock,
                balanceAfter: rowData.openingStock,
                reason: 'Product import',
                userId: user.id,
              }, rowTrx);
            }

            // Log individual product import audit trail
            await insertAuditLog({
              userId: user.id,
              action: 'product.imported',
              entityType: 'product',
              entityId: inserted.id,
              details: {
                sku: rowData.sku,
                import_id: String(id),
              },
            }, rowTrx);
          } else {
            // Preserve tracks_serial if product already has sale history (T-176)
            const existingRow = await rowTrx('products')
              .where({ id: row.productId })
              .forUpdate()
              .first('id', 'tracks_serial');
            if (
              existingRow &&
              Boolean(rowData.tracksSerial) !== Boolean(existingRow.tracks_serial)
            ) {
              const soldRow = await rowTrx('sale_items')
                .where({ product_id: row.productId })
                .first('id');
              if (soldRow) {
                throw new HttpError(
                  409,
                  'PRODUCT_HAS_SALE_HISTORY',
                  'Cannot change serial tracking after a product has sale history.'
                );
              }
            }

            // Update existing active product without altering stock balance
            await updateProduct(row.productId, {
              sku: rowData.sku,
              name: rowData.name,
              category_id: rowData.categoryId,
              unit: rowData.unit,
              cost_price: rowData.costPrice,
              selling_price: rowData.sellingPrice,
              reorder_level: rowData.reorderLevel,
              warranty_months: rowData.warrantyMonths,
              tracks_serial: rowData.tracksSerial,
            }, rowTrx);
          }
        });

        if (row.status === 'new') {
          created += 1;
        } else {
          updated += 1;
        }
      } catch (error) {
        // PostgreSQL unique violation (code 23505) e.g. concurrent SKU conflict
        if (error.code === '23505') {
          if (mode === 'all') {
            throw new HttpError(409, 'SKU_DUPLICATE', `SKU conflict on row ${row.rowNumber}.`);
          }
          skipped += 1;
          continue;
        }
        throw error;
      }
    }

    // Mark import log as committed
    await markImportLogCommitted(id, trx);

    // Record system audit log for the committed import batch
    await insertAuditLog({
      userId: user.id,
      action: 'import.committed',
      entityType: 'import',
      entityId: id,
      details: {
        created,
        updated,
        skipped,
        mode,
      },
    }, trx);

    return {
      id: String(id),
      created,
      updated,
      skipped,
      status: 'committed',
    };
  });

  if (result.expired) {
    throw new HttpError(410, 'IMPORT_EXPIRED', 'This import preview has expired.');
  }

  return result;
}

/**
 * Retrieves up to 100 recent import logs ordered from newest to oldest.
 *
 * @returns {Promise<Array<Object>>} List of recent import records.
 */
export async function listImports() {
  const logs = await listImportLogs();
  return logs;
}

export { columns as importColumns };
