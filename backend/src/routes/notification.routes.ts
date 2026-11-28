import { Router } from 'express';
import * as notifications from '../controllers/notification.controller.js';

/** All routes require authentication (applied in routes/index.ts). */
export const notificationRoutes = Router();

notificationRoutes.get('/', notifications.listNotifications);
notificationRoutes.patch('/read-all', notifications.markAllRead);
notificationRoutes.patch('/:id/read', notifications.markRead);
