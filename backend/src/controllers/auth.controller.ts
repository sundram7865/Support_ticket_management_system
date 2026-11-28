import type { CookieOptions, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AUTH_COOKIE } from '../middlewares/authenticate.js';
import { currentUser } from '../middlewares/authorize.js';
import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/http.js';
import { tokenTtlMs } from '../utils/jwt.js';
import { loginSchema, registerSchema } from '../validators/auth.validators.js';

/**
 * httpOnly → not readable by JavaScript (XSS can't steal it).
 * sameSite=lax → not sent on cross-site POST/PATCH/DELETE (CSRF protection).
 * secure → HTTPS only in production.
 */
const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax',
  path: '/',
};

function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, { ...baseCookieOptions, maxAge: tokenTtlMs(token) });
}

export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);
  const { user, token } = await authService.registerUser(input);
  setAuthCookie(res, token);
  sendSuccess(res, { user, token }, { status: 201 });
}

export async function login(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);
  const { user, token } = await authService.loginUser(input);
  setAuthCookie(res, token);
  sendSuccess(res, { user, token });
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(AUTH_COOKIE, baseCookieOptions);
  sendSuccess(res, { message: 'Logged out successfully' });
}

export async function me(req: Request, res: Response) {
  const user = await authService.getProfile(currentUser(req).id);
  sendSuccess(res, { user });
}
