/**
 * ============================================================================
 * Exports Streaming Writer
 * ============================================================================
 *
 * PURPOSE:
 * Streams large CSV and XLSX dataset exports directly to the HTTP response
 * without materializing an entire 50,000-row ExcelJS DOM workbook or giant
 * CSV string buffer in Node heap memory.
 */

import ExcelJS from 'exceljs';

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;
const CSV_FLUSH_BATCH_SIZE = 200;

/**
 * Neutralizes potential formula injection in exported cell values (CWE-1236).
 *
 * @param {*} value - Raw cell value.
 * @returns {*} Sanitized value safe for spreadsheet opening.
 */
export function neutralizeFormulaInjection(value) {
  if (typeof value !== 'string') {
    return value;
  }
  if (FORMULA_TRIGGER_REGEX.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Formats an individual cell value for CSV output with formula neutralization and quote escaping.
 *
 * @param {*} value - Raw cell value.
 * @returns {string} Quoted CSV cell string.
 */
export function formatCsvCell(value) {
  const safeValue = neutralizeFormulaInjection(value);
  let rawString = '';
  if (safeValue !== null && safeValue !== undefined) {
    rawString = String(safeValue);
  }
  const escapedQuotes = rawString.replace(/"/g, '""');
  return `"${escapedQuotes}"`;
}

/**
 * Writes a chunk to a writable HTTP response stream, respecting backpressure
 * and aborting early if the client disconnects.
 *
 * @param {import('node:stream').Writable} res - Writable response stream.
 * @param {string} chunk - UTF-8 string chunk to write.
 * @returns {Promise<boolean>} False if the stream closed before completion.
 */
async function writeChunkWithBackpressure(res, chunk) {
  if (res.writableEnded || res.destroyed) {
    return false;
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      res.off('drain', handleDrain);
      res.off('close', handleClose);
      res.off('error', handleError);
    };

    const finish = (canContinue) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(canContinue);
    };

    const handleDrain = () => finish(true);
    const handleClose = () => finish(false);
    const handleError = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };

    res.once('drain', handleDrain);
    res.once('close', handleClose);
    res.once('error', handleError);

    if (res.writableEnded || res.destroyed) {
      finish(false);
      return;
    }

    try {
      const canContinue = res.write(chunk, 'utf8');
      if (canContinue) {
        finish(true);
        return;
      }

      if (res.writableEnded || res.destroyed) {
        finish(false);
      }
    } catch (error) {
      handleError(error);
    }
  });
}

/**
 * Streams dataset rows directly as UTF-8 CSV (with BOM) to the HTTP response.
 *
 * @param {Object} options - Stream options.
 * @param {import('express').Response} options.res - Express response stream.
 * @param {Array<string>} options.headers - Ordered column keys.
 * @param {Array<Object>} options.rows - Dataset rows to serialize.
 * @returns {Promise<void>} Resolves when streaming completes or aborts cleanly.
 */
export async function writeCsvToStream({ res, headers, rows }) {
  const headerLine = headers.map((header) => formatCsvCell(header)).join(',');
  let batch = [`\uFEFF${headerLine}`];

  for (let i = 0; i < rows.length; i += 1) {
    if (res.writableEnded || res.destroyed) {
      return;
    }
    const row = rows[i];
    const lineCells = headers.map((key) => formatCsvCell(row[key]));
    batch.push(lineCells.join(','));

    if (batch.length >= CSV_FLUSH_BATCH_SIZE) {
      const ok = await writeChunkWithBackpressure(res, `${batch.join('\r\n')}\r\n`);
      batch = [];
      if (!ok) {
        return;
      }
    }
  }

  if (batch.length > 0 && !res.writableEnded && !res.destroyed) {
    await writeChunkWithBackpressure(res, batch.join('\r\n'));
  }

  if (!res.writableEnded && !res.destroyed) {
    res.end();
  }
}

/**
 * Streams dataset rows directly as an XLSX workbook using ExcelJS WorkbookWriter
 * to avoid full in-memory workbook buffering on up to 50,000 rows.
 *
 * @param {Object} options - Stream options.
 * @param {import('express').Response} options.res - Express response stream.
 * @param {string} options.sheetName - Target worksheet name.
 * @param {Array<string>} options.headers - Ordered column keys.
 * @param {Array<Object>} options.rows - Dataset rows to serialize.
 * @returns {Promise<void>} Resolves when workbook commit completes or aborts cleanly.
 */
export async function writeXlsxToStream({ res, sheetName, headers, rows }) {
  let aborted = false;
  const onClose = () => {
    if (!res.writableEnded) {
      aborted = true;
    }
  };
  res.on('close', onClose);

  try {
    const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
      stream: res,
      useSharedStrings: false,
      useStyles: false,
    });
    const sheet = workbook.addWorksheet(sheetName);
    sheet.addRow(headers).commit();

    for (let i = 0; i < rows.length; i += 1) {
      if (aborted || res.writableEnded || res.destroyed) {
        return;
      }
      const row = rows[i];
      const rowValues = headers.map((key) => neutralizeFormulaInjection(row[key]));
      const addedRow = sheet.addRow(rowValues);
      addedRow.commit();
    }

    if (!aborted && !res.writableEnded && !res.destroyed) {
      await workbook.commit();
    }
  } finally {
    res.off('close', onClose);
  }
}
