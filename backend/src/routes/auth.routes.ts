import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authLimiter } from '../middlewares/rateLimiters.js';

export const authRoutes = Router();

authRoutes.post('/register', authLimiter, auth.register);
authRoutes.post('/login', authLimiter, auth.login);
authRoutes.post('/logout', auth.logout);
authRoutes.get('/me', authenticate, auth.me);
