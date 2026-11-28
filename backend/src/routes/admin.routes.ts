import { Router } from 'express';
import * as admin from '../controllers/admin.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

/** Admin-only resources. Guards are per-route so unknown paths still fall through to a 404. */
export const adminRoutes = Router();

const adminOnly = [authenticate, authorize('admin')];

adminRoutes.get('/users', ...adminOnly, admin.listUsers);
adminRoutes.get('/activity', ...adminOnly, admin.listActivity);
