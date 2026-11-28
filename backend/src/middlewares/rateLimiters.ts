import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function createLimiter(limit: number, message: string) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (_req, _res, next) => next(AppError.tooManyRequests(message)),
  });
}

/** Brute-force protection for login / register. */
export const authLimiter = createLimiter(
  env.isProduction ? 20 : 200,
  'Too many authentication attempts. Please try again in 15 minutes.',
);

/** Generous global limit to protect the API from abuse. */
export const apiLimiter = createLimiter(1000, 'Too many requests. Please slow down.');
