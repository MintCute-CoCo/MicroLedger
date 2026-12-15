import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody } from '../../middleware/validate.js';
import {
  changePasswordController,
  loginController,
  logoutController,
  refreshController,
} from './controller.js';
import { changePasswordSchema, loginSchema } from './schema.js';

/**
 * Authentication Module Express Router
 *
 * Purpose:
 * Configures HTTP endpoints for user authentication lifecycle:
 * - User login with rate limiting and credential validation
 * - Token rotation and session refreshing
 * - User logout and session termination
 * - Self-service password changes for authenticated users
 */
const router = Router();

/**
 * Rate limiter middleware for the login endpoint.
 *
 * Purpose:
 * Protects against brute-force password guessing attacks by restricting login attempts
 * to 10 requests per minute per IP address. Bypassed in automated testing environments.
 */
const loginLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  skip: (req) => {
    if (process.env.NODE_ENV === 'production') {
      return false;
    }
    return (
      process.env.NODE_ENV === 'test' ||
      req.headers['x-test-suite'] === 'true' ||
      process.env.DISABLE_RATE_LIMIT === 'true'
    );
  },
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    const rateLimitError = {
      code: 'RATE_LIMITED',
      message: 'Too many login attempts. Try again shortly.',
      details: null,
    };
    return res.status(429).json(rateLimitError);
  },
});

// Route: POST /login - Authenticate user with credentials and issue tokens
router.post(
  '/login',
  loginLimiter,
  validateBody(loginSchema),
  loginController
);

// Route: POST /refresh - Rotate refresh token and issue a fresh access token
router.post(
  '/refresh',
  refreshController
);

// Route: POST /logout - Revoke refresh token and terminate session
router.post(
  '/logout',
  logoutController
);

// Route: POST /change-password - Change password for the authenticated user
router.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  changePasswordController
);

export default router;
