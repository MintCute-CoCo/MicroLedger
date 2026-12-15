import { HttpError } from '../../utils/http-error.js';
import { exportQuerySchema } from './schema.js';
import { buildReportExport, streamDatasetExport } from './service.js';

/**
 * Controller to handle file downloads for dataset and report exports.
 *
 * Purpose:
 * Validates request query parameters, routes to either the streaming dataset export
 * generator or analytical report export generator based on route parameters, configures
 * the appropriate Content-Type and Content-Disposition download headers, and transmits
 * the payload to the client.
 *
 * @param {import('express').Request} req - Express request object containing params and query.
 * @param {import('express').Response} res - Express response object.
 * @returns {Promise<import('express').Response|void>} Express response or completed stream.
 * @throws {HttpError} Throws 422 VALIDATION_FAILED if export filters are invalid or row count exceeds 50,000.
 * @throws {HttpError} Throws 404 EXPORT_NOT_FOUND if export type or report name is not supported.
 */
export async function exportController(req, res) {
  const parseResult = exportQuerySchema.safeParse(req.query);

  if (!parseResult.success) {
    const validationErrors = parseResult.error.issues;
    throw new HttpError(
      422,
      'VALIDATION_FAILED',
      'Check the export filters.',
      validationErrors
    );
  }

  const currentUser = req.user;
  const validatedFilters = parseResult.data;

  if (req.params.name) {
    const reportName = req.params.name;
    const exportFile = await buildReportExport(
      currentUser,
      reportName,
      validatedFilters
    );
    res.setHeader('Content-Type', exportFile.type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${exportFile.filename}"`
    );
    return res.send(exportFile.content);
  }

  const datasetType = req.params.type;
  await streamDatasetExport(currentUser, datasetType, validatedFilters, res);
}
