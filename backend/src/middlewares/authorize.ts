import type { NextFunction, Request, Response } from 'express';
import type { Role } from '../constants/roles.js';
import type { AuthUser } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';

/** Role-based guard. Must run after `authenticate`. */
export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw AppError.unauthorized();
    if (!roles.includes(req.user.role)) throw AppError.forbidden();
    next();
  };
}

/** Returns the authenticated user or throws 401 — keeps controllers free of `!` assertions. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}
