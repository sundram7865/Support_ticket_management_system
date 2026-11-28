import type { NextFunction, Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { User } from '../models/user.model.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/jwt.js';

export const AUTH_COOKIE = 'access_token';

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim() || null;
  const cookie: unknown = req.cookies?.[AUTH_COOKIE];
  return typeof cookie === 'string' && cookie ? cookie : null;
}

/**
 * Accepts a JWT from either the `Authorization: Bearer` header (API clients / Postman)
 * or the httpOnly `access_token` cookie (browser). The user is re-loaded from the database on
 * every request so deleted users and role changes take effect immediately.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) throw AppError.unauthorized('Authentication required');

  let userId: string;
  try {
    userId = verifyAccessToken(token).sub;
  } catch {
    throw AppError.unauthorized('Invalid or expired token', 'INVALID_TOKEN');
  }

  if (!isValidObjectId(userId)) throw AppError.unauthorized('Invalid or expired token', 'INVALID_TOKEN');

  const user = await User.findById(userId);
  if (!user) throw AppError.unauthorized('User no longer exists', 'INVALID_TOKEN');

  req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  next();
}
