import { z } from 'zod';
import { ROLES } from '../constants/roles.js';
import { optionalQuery, paginationSchema } from './common.js';

export const listNotificationsQuerySchema = paginationSchema.extend({
  unread: optionalQuery(z.enum(['true', 'false'])).transform((value) => value === 'true'),
});

export const listUsersQuerySchema = paginationSchema.extend({
  role: optionalQuery(z.enum(ROLES)),
  q: optionalQuery(z.string().trim().max(100)),
});

export const listActivityQuerySchema = paginationSchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type ListActivityQuery = z.infer<typeof listActivityQuerySchema>;
