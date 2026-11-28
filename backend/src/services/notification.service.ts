import { Types } from 'mongoose';
import type { EventName } from '../events/types.js';
import { Notification } from '../models/notification.model.js';
import type { AuthUser } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { paginationMeta } from '../utils/http.js';
import type { ListNotificationsQuery } from '../validators/misc.validators.js';

export interface NewNotification {
  recipient: string;
  ticket: string | null;
  ticketNumber: string;
  type: EventName;
  message: string;
}

export async function createNotifications(notifications: NewNotification[]): Promise<void> {
  if (notifications.length === 0) return;
  await Notification.insertMany(notifications);
}

export async function listNotifications(actor: AuthUser, query: ListNotificationsQuery) {
  const recipient = new Types.ObjectId(actor.id);
  const filter = query.unread ? { recipient, read: false } : { recipient };

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient, read: false }),
  ]);

  return { items, meta: { ...paginationMeta(query.page, query.limit, total), unreadCount } };
}

export async function markNotificationRead(actor: AuthUser, notificationId: string) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: new Types.ObjectId(actor.id) },
    { $set: { read: true, readAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!notification) throw AppError.notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
  return notification;
}

export async function markAllNotificationsRead(actor: AuthUser): Promise<number> {
  const result = await Notification.updateMany(
    { recipient: new Types.ObjectId(actor.id), read: false },
    { $set: { read: true, readAt: new Date() } },
  );
  return result.modifiedCount;
}
