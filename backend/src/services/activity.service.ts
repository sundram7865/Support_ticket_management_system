import { ActivityLog } from '../models/activityLog.model.js';
import type { AuthUser } from '../types/auth.js';
import { paginationMeta } from '../utils/http.js';
import type { ListActivityQuery } from '../validators/misc.validators.js';
import { findAccessibleTicket } from './ticket.service.js';

const ACTOR_POPULATE = { path: 'actor', select: 'name role' };

/** Timeline of one ticket (visible to the ticket owner and admins). */
export async function listTicketActivity(actor: AuthUser, ticketId: string) {
  const ticket = await findAccessibleTicket(actor, ticketId);
  return ActivityLog.find({ ticket: ticket._id }).sort({ createdAt: -1, _id: -1 }).populate(ACTOR_POPULATE);
}

/** System-wide audit feed (admin only). */
export async function listAllActivity(query: ListActivityQuery) {
  const [items, total] = await Promise.all([
    ActivityLog.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate(ACTOR_POPULATE),
    ActivityLog.countDocuments(),
  ]);
  return { items, meta: paginationMeta(query.page, query.limit, total) };
}
