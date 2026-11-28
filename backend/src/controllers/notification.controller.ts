import type { Request, Response } from 'express';
import { currentUser } from '../middlewares/authorize.js';
import * as notificationService from '../services/notification.service.js';
import { sendSuccess } from '../utils/http.js';
import { idParamSchema } from '../validators/common.js';
import { listNotificationsQuerySchema } from '../validators/misc.validators.js';

export async function listNotifications(req: Request, res: Response) {
  const query = listNotificationsQuerySchema.parse(req.query);
  const { items, meta } = await notificationService.listNotifications(currentUser(req), query);
  sendSuccess(res, items, { meta });
}

export async function markRead(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const notification = await notificationService.markNotificationRead(currentUser(req), id);
  sendSuccess(res, notification);
}

export async function markAllRead(req: Request, res: Response) {
  const updated = await notificationService.markAllNotificationsRead(currentUser(req));
  sendSuccess(res, { updated });
}
