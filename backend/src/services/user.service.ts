import type { QueryFilter } from 'mongoose';
import { env } from '../config/env.js';
import { User, type IUser } from '../models/user.model.js';
import { escapeRegex, paginationMeta } from '../utils/http.js';
import { logger } from '../utils/logger.js';
import type { ListUsersQuery } from '../validators/misc.validators.js';

export async function listUsers(query: ListUsersQuery) {
  const filter: QueryFilter<IUser> = {};
  if (query.role) filter.role = query.role;
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ name: 1, _id: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit),
    User.countDocuments(filter),
  ]);
  return { items, meta: paginationMeta(query.page, query.limit, total) };
}

/**
 * Admins cannot self-register. On startup, if ADMIN_EMAIL / ADMIN_PASSWORD are configured and
 * no account with that email exists, a bootstrap admin is created.
 */
export async function ensureAdminAccount(): Promise<void> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    logger.warn('ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping bootstrap admin creation');
    return;
  }
  const existing = await User.findOne({ email: env.ADMIN_EMAIL });
  if (existing) {
    if (existing.role !== 'admin') {
      logger.warn(`Bootstrap admin email ${env.ADMIN_EMAIL} belongs to a non-admin account; leaving it unchanged`);
    }
    return;
  }
  await User.create({
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    role: 'admin',
  });
  logger.info(`Bootstrap admin account created: ${env.ADMIN_EMAIL}`);
}
