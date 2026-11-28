import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError, type ErrorDetail } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

function sendError(res: Response, status: number, code: string, message: string, details?: ErrorDetail[]) {
  res.status(status).json({
    success: false,
    error: { code, message, ...(details?.length ? { details } : {}) },
  });
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`, 'ROUTE_NOT_FOUND'));
}

/**
 * Central error handler: converts every error into the `{ success: false, error }` envelope.
 * Unknown errors are logged and returned as a generic 500 without leaking internals.
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.') || '(root)',
      message: issue.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, 400, 'INVALID_ID', `Invalid value for "${err.path}"`);
  }

  if (err instanceof mongoose.Error.VersionError) {
    return sendError(
      res,
      409,
      'CONCURRENT_MODIFICATION',
      'This record was modified by someone else. Please reload and try again.',
    );
  }

  if (typeof err === 'object' && err !== null) {
    const e = err as { code?: unknown; type?: unknown; status?: unknown; keyValue?: Record<string, unknown> };
    if (e.code === 11000) {
      const field = Object.keys(e.keyValue ?? {})[0] ?? 'field';
      return sendError(res, 409, 'DUPLICATE_KEY', `A record with this ${field} already exists`);
    }
    if (e.type === 'entity.parse.failed') {
      return sendError(res, 400, 'INVALID_JSON', 'Request body contains invalid JSON');
    }
    if (e.type === 'entity.too.large') {
      return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    }
  }

  logger.error(`Unhandled error on ${req.method} ${req.originalUrl}`, err);
  const message =
    !env.isProduction && err instanceof Error ? err.message : 'Something went wrong. Please try again later.';
  return sendError(res, 500, 'INTERNAL_ERROR', message);
}
