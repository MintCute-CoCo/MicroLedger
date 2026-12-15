/**
 * ============================================================================
 * Imports Spreadsheet & CSV File Parser
 * ============================================================================
 *
 * PURPOSE:
 * Handles in-memory decoding, streaming row-limit enforcement (5,000 rows / 5 MB),
 * magic-byte validation, header mapping, and cell primitive parsing for `.xlsx`
 * and `.csv` product import uploads. Contains zero database logic.
 */

import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { HttpError } from '../../utils/http-error.js';

/**
 * Standard product columns supported in import templates and files.
 */
export const IMPORT_COLUMNS = [
  'sku',
  'name',
  'category',
  'selling_price',
  'cost_price',
  'unit',
  'reorder_level',
  'warranty_months',
  'tracks_serial',
  'opening_stock',
];

export const REQUIRED_COLUMNS = ['sku', 'name', 'category', 'selling_price'];
const MAX_DATA_ROWS = 5000;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * Sanitizes and trims a raw input value into a string.
 *
 * @param {any} value - Raw value to sanitize.
 * @returns {string} Trimmed string value.
 */
export function clean(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).trim();
}

/**
 * Extracts the display or calculated value from an ExcelJS cell.
 * Handles rich text objects, formula results, and primitive strings or numbers.
 *
 * @param {any} cell - ExcelJS cell object or primitive value.
 * @returns {string|number|any} Extracted cell value.
 */
export function cellValue(cell) {
  if (cell === null || cell === undefined) {
    return '';
  }

  let value = cell;

  if (cell?.result !== undefined) {
    value = cell.result;
  } else if (cell?.text !== undefined && cell.type === ExcelJS.ValueType.Formula) {
    value = cell.result;
  }

  if (typeof value === 'object' && value?.text) {
    return value.text;
  }

  return value;
}

/**
 * Parses and validates numerical fields such as prices, stock counts, and thresholds.
 *
 * @param {any} value - Raw input value.
 * @param {string} column - Name of the column being parsed.
 * @param {Object} [options] - Parsing configuration options.
 * @param {boolean} [options.money=false] - Whether to parse as a monetary currency value with whole-VND precision.
 * @param {number} [options.fallback=0] - Default value when the cell is empty.
 * @returns {number|string} Parsed number or formatted decimal string.
 * @throws {Error} If numerical format constraints are violated.
 */
export function parseNumber(value, column, options = {}) {
  const isMoney = Boolean(options.money);
  const fallback = options.fallback !== undefined ? options.fallback : 0;

  if (value === '' || value === null || value === undefined) {
    return fallback;
  }

  const text = clean(value);
  const pattern = isMoney ? /^\d{1,10}(?:\.0{1,2})?$/ : /^\d+$/;

  if (!pattern.test(text)) {
    const formatDescription = isMoney
      ? 'whole-number VND amount (0 decimal places)'
      : 'whole number';
    throw new Error(`${column} must be a non-negative ${formatDescription}.`);
  }

  if (isMoney) {
    return Number(text).toFixed(2);
  }

  return Number(text);
}

/**
 * Parses a boolean cell value representing flags like serial tracking.
 * Accepts boolean primitives or textual synonyms ('true', 'false', 'yes', 'no', '1', '0').
 *
 * @param {any} value - Raw input value.
 * @returns {boolean} Parsed boolean representation.
 * @throws {Error} If the value cannot be interpreted as a valid boolean.
 */
export function parseBoolean(value) {
  if (value === '' || value === null || value === undefined) {
    return false;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  const cleanedLower = clean(value).toLowerCase();

  if (['true', 'yes', '1'].includes(cleanedLower)) {
    return true;
  }

  if (['false', 'no', '0'].includes(cleanedLower)) {
    return false;
  }

  throw new Error('tracks_serial must be true or false.');
}

/**
 * Streaming RFC 4180 CSV parser that parses rows and enforces MAX_DATA_ROWS during parsing.
 *
 * @param {string} text - UTF-8 CSV content string.
 * @param {number} maxDataRows - Maximum data rows allowed (excluding header).
 * @returns {Array<Array<string>>} Parsed raw rows.
 * @throws {HttpError} If data rows exceed maxDataRows during parsing.
 */
function parseCsvWithRowLimit(text, maxDataRows) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const maxTotalRows = maxDataRows + 1;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        row.push(field);
        field = '';
      } else if (char === '\r') {
        if (nextChar === '\n') {
          i++;
        }
        row.push(field);
        field = '';
        if (row.length > 0) {
          rows.push(row);
          if (rows.length > maxTotalRows) {
            throw new HttpError(
              422,
              'IMPORT_LIMIT_EXCEEDED',
              'Files may contain at most 5,000 data rows.'
            );
          }
          row = [];
        }
      } else if (char === '\n') {
        row.push(field);
        field = '';
        if (row.length > 0) {
          rows.push(row);
          if (rows.length > maxTotalRows) {
            throw new HttpError(
              422,
              'IMPORT_LIMIT_EXCEEDED',
              'Files may contain at most 5,000 data rows.'
            );
          }
          row = [];
        }
      } else {
        field += char;
      }
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
    if (rows.length > maxTotalRows) {
      throw new HttpError(
        422,
        'IMPORT_LIMIT_EXCEEDED',
        'Files may contain at most 5,000 data rows.'
      );
    }
  }

  return rows;
}

/**
 * Reads and decodes an uploaded spreadsheet or CSV file buffer into structured row objects.
 * Validates file signature, row limits, header mapping, and mandatory columns.
 *
 * @param {Express.Multer.File} file - Multer file object containing the uploaded file buffer.
 * @param {Record<string, string>} [mapping={}] - Optional column header alias mapping.
 * @returns {Promise<{ ext: string, rows: Array<{ rowNumber: number, source: Record<string, any> }> }>} Decoded rows.
 * @throws {HttpError} If file type, structure, or limits are invalid.
 */
export async function decodeFile(file, mapping = {}) {
  if (!file) {
    throw new HttpError(422, 'IMPORT_FILE_TYPE', 'Choose an .xlsx or .csv file.');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new HttpError(422, 'IMPORT_LIMIT_EXCEEDED', 'Files may not exceed 5 MB.');
  }

  const filenameParts = file.originalname.split('.');
  const ext = filenameParts.pop()?.toLowerCase();

  if (!['xlsx', 'csv'].includes(ext)) {
    throw new HttpError(422, 'IMPORT_FILE_TYPE', 'Only .xlsx and .csv files are supported.');
  }

  const rawRows = [];

  try {
    if (ext === 'xlsx') {
      const hasValidSignature =
        file.buffer.length >= 4 &&
        file.buffer[0] === 0x50 &&
        file.buffer[1] === 0x4b;

      if (!hasValidSignature) {
        throw new Error('Invalid XLSX signature.');
      }

      const stream = Readable.from([file.buffer]);
      const reader = new ExcelJS.stream.xlsx.WorkbookReader(stream, {
        sharedStrings: 'cache',
        hyperlinks: 'ignore',
        worksheets: 'emit',
        entries: 'ignore',
      });

      for await (const worksheet of reader) {
        for await (const row of worksheet) {
          const rowValues = row.values.slice(1).map(cellValue);
          rawRows.push(rowValues);

          if (rawRows.length > MAX_DATA_ROWS + 1) {
            throw new HttpError(
              422,
              'IMPORT_LIMIT_EXCEEDED',
              'Files may contain at most 5,000 data rows.'
            );
          }
        }
        break;
      }
    } else {
      if (file.buffer.includes(0)) {
        throw new Error('Invalid CSV file.');
      }

      const utf8Text = file.buffer.toString('utf8').replace(/^\uFEFF/, '');
      const parsedCsvRows = parseCsvWithRowLimit(utf8Text, MAX_DATA_ROWS);
      rawRows.push(...parsedCsvRows);
    }
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    const message = error.message || 'The file could not be read.';
    throw new HttpError(422, 'IMPORT_FILE_TYPE', message);
  }

  if (rawRows.length === 0) {
    throw new HttpError(422, 'IMPORT_FILE_TYPE', 'The file is empty.');
  }

  const dataRowCount = rawRows.length - 1;
  if (dataRowCount > MAX_DATA_ROWS) {
    throw new HttpError(
      422,
      'IMPORT_LIMIT_EXCEEDED',
      'Files may contain at most 5,000 data rows.'
    );
  }

  const rawHeaders = rawRows[0];
  const headers = rawHeaders.map((cell) => clean(cell).toLowerCase());
  const positions = new Map();

  headers.forEach((header, index) => {
    const mappedHeader = mapping[header] || header;
    const normalizedKey = mappedHeader.toLowerCase();
    positions.set(normalizedKey, index);
  });

  const missingColumns = REQUIRED_COLUMNS.filter((col) => !positions.has(col));
  if (missingColumns.length > 0) {
    throw new HttpError(
      422,
      'IMPORT_FILE_TYPE',
      `Missing required columns: ${missingColumns.join(', ')}.`
    );
  }

  const rawDataRows = rawRows.slice(1);
  const formattedRows = rawDataRows.map((row, index) => {
    const sourceRecord = {};

    for (const column of IMPORT_COLUMNS) {
      if (positions.has(column)) {
        const columnIndex = positions.get(column);
        sourceRecord[column] = cellValue(row[columnIndex]);
      } else {
        sourceRecord[column] = '';
      }
    }

    return {
      rowNumber: index + 2,
      source: sourceRecord,
    };
  });

  return {
    ext,
    rows: formattedRows,
  };
}
