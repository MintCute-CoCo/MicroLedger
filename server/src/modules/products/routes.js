import { Router } from 'express';
import multer from 'multer';
import { authenticate, requireRole } from '../../middleware/authenticate.js';
import { HttpError } from '../../utils/http-error.js';
import { listProductMovementsController } from '../inventory/controller.js';
import {
  createProductController,
  getProductController,
  getProductImageController,
  listProductsController,
  lookupProductsController,
  removeProductImageController,
  updateProductController,
  uploadProductImageController,
} from './controller.js';
import { MAX_IMAGE_BYTES } from './image-storage.js';
import { productCreateSchema, productUpdateSchema } from './schema.js';

const router = Router();

/**
 * Configure Multer in-memory upload handling for product images.
 * Enforces single-file upload and hard 2 MB byte cap before buffering.
 */
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
});

/**
 * Middleware converting Multer image upload errors into standard MicroLedger HttpError codes.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} res - Express response.
 * @param {import('express').NextFunction} next - Express next callback.
 */
function handleImageUpload(req, res, next) {
  const uploadSingle = imageUpload.single('file');

  uploadSingle(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(
        new HttpError(413, 'IMAGE_LIMIT_EXCEEDED', 'Product image may not exceed 2 MB.')
      );
    }

    return next(
      new HttpError(415, 'IMAGE_FILE_TYPE', 'Choose one JPEG, PNG, or WebP image file.')
    );
  });
}

/**
 * Higher-order middleware factory that validates request body payloads against a Zod schema.
 * Formats any validation failures into standard MicroLedger 422 HTTP responses.
 *
 * @param {import('zod').ZodSchema} schema - Zod schema to enforce on req.body.
 * @returns {import('express').RequestHandler} Express request handler middleware.
 */
function validate(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errorIssues = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));

      return next(
        new HttpError(422, 'VALIDATION_FAILED', 'Check the submitted fields.', errorIssues)
      );
    }

    req.body = result.data;
    return next();
  };
}

/**
 * Middleware validator verifying that req.params.id is a valid positive integer identifier.
 * Rejects non-numeric or non-positive IDs with a 404 PRODUCT_NOT_FOUND error.
 *
 * @param {import('express').Request} req - Express request.
 * @param {import('express').Response} _res - Express response.
 * @param {import('express').NextFunction} next - Express next middleware callback.
 */
function parseId(req, _res, next) {
  const idParam = req.params.id;
  const isNumeric = /^\d+$/.test(idParam);
  const isPositive = isNumeric && BigInt(idParam) >= 1n;

  if (!isPositive) {
    return next(new HttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
  }

  return next();
}

/**
 * Route: GET /api/v1/products/images/:key
 * Public content-addressed reader for unguessable UUID product image assets.
 * Mounted prior to bearer authentication because HTML <img> tags cannot send custom headers.
 */
router.get('/images/:key', getProductImageController);

/**
 * All catalog product endpoints require an active authenticated user session.
 */
router.use(authenticate);

/**
 * Route: GET /api/v1/products
 * Retrieves a paginated list of catalog products with filtering and sorting.
 */
router.get('/', listProductsController);

/**
 * Route: GET /api/v1/products/lookup
 * Fast ranked search for active products used in Point of Sale (POS) checkouts.
 */
router.get('/lookup', lookupProductsController);

/**
 * Route: GET /api/v1/products/:id/movements
 * Retrieves inventory ledger stock movements for a specific product.
 */
router.get('/:id/movements', parseId, listProductMovementsController);

/**
 * Route: POST /api/v1/products
 * Creates a new catalog product (Admin only).
 */
router.post(
  '/',
  requireRole('admin'),
  validate(productCreateSchema),
  createProductController
);

/**
 * Route: GET /api/v1/products/:id
 * Retrieves full details for a single product.
 */
router.get('/:id', parseId, getProductController);

/**
 * Route: PATCH /api/v1/products/:id
 * Updates product metadata, pricing, or status (Admin only).
 */
router.patch(
  '/:id',
  requireRole('admin'),
  parseId,
  validate(productUpdateSchema),
  updateProductController
);

/**
 * Route: POST /api/v1/products/:id/image
 * Uploads or replaces the image attached to a product (Admin only).
 * Role authorization executes before Multer buffers any bytes.
 */
router.post(
  '/:id/image',
  requireRole('admin'),
  parseId,
  handleImageUpload,
  uploadProductImageController
);

/**
 * Route: DELETE /api/v1/products/:id/image
 * Removes the image attached to a product (Admin only).
 */
router.delete(
  '/:id/image',
  requireRole('admin'),
  parseId,
  removeProductImageController
);

export default router;
