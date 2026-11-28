import { Types, type QueryFilter } from 'mongoose';
import {
  OWNER_EDITABLE_FIELDS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  canTransition,
  humanize,
  type TicketStatus,
} from '../constants/ticket.js';
import { eventBus } from '../events/eventBus.js';
import { baseEventPayload, toUserRef } from '../events/snapshot.js';
import { EVENTS, type FieldChanges, type UserRef } from '../events/types.js';
import { Comment } from '../models/comment.model.js';
import { nextSequence } from '../models/counter.model.js';
import { Notification } from '../models/notification.model.js';
import { Ticket, type ITicket, type TicketDocument } from '../models/ticket.model.js';
import { User } from '../models/user.model.js';
import type { AuthUser } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { escapeRegex, paginationMeta, truncate } from '../utils/http.js';
import type {
  CreateTicketInput,
  ListTicketsQuery,
  UpdateStatusInput,
  UpdateTicketInput,
} from '../validators/ticket.validators.js';

export const TICKET_POPULATE = [
  { path: 'createdBy', select: 'name email role' },
  { path: 'assignedTo', select: 'name email role' },
];

const isAdmin = (actor: AuthUser) => actor.role === 'admin';

/**
 * Single place that enforces ticket visibility:
 * admins can access every ticket, users only the ones they created.
 * Non-owners get a 404 (not 403) so ticket ids cannot be probed.
 */
export async function findAccessibleTicket(actor: AuthUser, ticketId: string): Promise<TicketDocument> {
  const filter: QueryFilter<ITicket> = isAdmin(actor)
    ? { _id: ticketId }
    : { _id: ticketId, createdBy: new Types.ObjectId(actor.id) };

  const ticket = await Ticket.findOne(filter).populate(TICKET_POPULATE);
  if (!ticket) throw AppError.notFound('Ticket not found', 'TICKET_NOT_FOUND');
  return ticket;
}

export async function createTicket(actor: AuthUser, input: CreateTicketInput): Promise<TicketDocument> {
  const sequence = await nextSequence('ticket');
  const ticket = await Ticket.create({
    ...input,
    ticketNumber: `TKT-${1000 + sequence}`,
    createdBy: actor.id,
  });
  await ticket.populate(TICKET_POPULATE);

  await eventBus.emit(EVENTS.TICKET_CREATED, baseEventPayload(actor, ticket));
  return ticket;
}

export async function listTickets(actor: AuthUser, query: ListTicketsQuery) {
  const filter: QueryFilter<ITicket> = {};

  if (isAdmin(actor)) {
    if (query.createdBy) filter.createdBy = new Types.ObjectId(query.createdBy);
    if (query.assignedTo) {
      filter.assignedTo = query.assignedTo === 'unassigned' ? null : new Types.ObjectId(query.assignedTo);
    }
  } else {
    // Users can never widen this filter — they only see their own tickets.
    filter.createdBy = new Types.ObjectId(actor.id);
  }

  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.category) filter.category = query.category;
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ title: pattern }, { description: pattern }, { ticketNumber: pattern }];
  }

  const sortField = query.sortBy === 'priority' ? 'priorityRank' : query.sortBy;
  const direction = query.order === 'asc' ? 1 : -1;

  const [items, total] = await Promise.all([
    Ticket.find(filter)
      .sort({ [sortField]: direction, _id: direction })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate(TICKET_POPULATE),
    Ticket.countDocuments(filter),
  ]);

  return { items, meta: paginationMeta(query.page, query.limit, total) };
}

export async function getTicket(actor: AuthUser, ticketId: string): Promise<TicketDocument> {
  return findAccessibleTicket(actor, ticketId);
}

export async function updateTicket(
  actor: AuthUser,
  ticketId: string,
  input: UpdateTicketInput,
): Promise<TicketDocument> {
  const ticket = await findAccessibleTicket(actor, ticketId);

  if (!isAdmin(actor)) {
    if (input.assignedTo !== undefined) {
      throw AppError.forbidden('Only administrators can assign tickets');
    }
    if (ticket.status !== 'open') {
      throw AppError.conflict(
        'This ticket is already being handled and can no longer be edited. Add a comment instead.',
        'TICKET_LOCKED',
      );
    }
  }

  const changes: FieldChanges = {};
  for (const field of OWNER_EDITABLE_FIELDS) {
    const next = input[field];
    const previous = ticket[field];
    if (next === undefined || next === previous) continue;
    changes[field] =
      field === 'description'
        ? { from: truncate(previous, 120), to: truncate(next, 120) }
        : { from: previous, to: next };
    ticket.set(field, next);
  }

  let assignment: { previousAssignee: UserRef | null; assignee: UserRef | null } | null = null;
  if (input.assignedTo !== undefined) {
    const previousAssignee = toUserRef(ticket.assignedTo);
    if ((previousAssignee?.id ?? null) !== input.assignedTo) {
      let assignee: UserRef | null = null;
      if (input.assignedTo) {
        const admin = await User.findOne({ _id: input.assignedTo, role: 'admin' });
        if (!admin) {
          throw AppError.badRequest('Tickets can only be assigned to an administrator', 'INVALID_ASSIGNEE');
        }
        assignee = { id: admin.id as string, name: admin.name, email: admin.email };
      }
      ticket.set('assignedTo', assignee ? new Types.ObjectId(assignee.id) : null);
      assignment = { previousAssignee, assignee };
    }
  }

  if (Object.keys(changes).length === 0 && !assignment) return ticket;

  await ticket.save();
  await ticket.populate(TICKET_POPULATE);

  if (Object.keys(changes).length > 0) {
    await eventBus.emit(EVENTS.TICKET_UPDATED, { ...baseEventPayload(actor, ticket), changes });
  }
  if (assignment) {
    await eventBus.emit(EVENTS.TICKET_ASSIGNED, { ...baseEventPayload(actor, ticket), ...assignment });
  }
  return ticket;
}

/** Admin-only status workflow. Emits `ticket.status_changed` and, when resolved, `ticket.resolved`. */
export async function changeTicketStatus(
  actor: AuthUser,
  ticketId: string,
  { status }: UpdateStatusInput,
): Promise<TicketDocument> {
  const ticket = await findAccessibleTicket(actor, ticketId);
  const from: TicketStatus = ticket.status;

  if (from === status) {
    throw AppError.conflict(`Ticket is already ${humanize(status)}`, 'STATUS_UNCHANGED');
  }
  if (!canTransition(from, status)) {
    throw AppError.conflict(
      `Cannot change status from ${humanize(from)} to ${humanize(status)}`,
      'INVALID_STATUS_TRANSITION',
    );
  }

  ticket.status = status;
  const now = new Date();
  if (status === 'resolved') ticket.resolvedAt = now;
  if (status === 'closed') ticket.closedAt = now;
  if (status === 'open' || status === 'in_progress') {
    // Reopened: clear the previous resolution.
    ticket.resolvedAt = null;
    ticket.closedAt = null;
  }

  await ticket.save();

  const payload = baseEventPayload(actor, ticket);
  await eventBus.emit(EVENTS.TICKET_STATUS_CHANGED, { ...payload, from, to: status });
  if (status === 'resolved') {
    await eventBus.emit(EVENTS.TICKET_RESOLVED, payload);
  }
  return ticket;
}

export async function deleteTicket(actor: AuthUser, ticketId: string): Promise<void> {
  const ticket = await findAccessibleTicket(actor, ticketId);

  if (!isAdmin(actor) && ticket.status !== 'open') {
    throw AppError.conflict(
      'Only open tickets can be deleted. Contact support to close this ticket instead.',
      'TICKET_LOCKED',
    );
  }

  // Snapshot before deleting: handlers still need the ticket number, title and owner.
  const payload = baseEventPayload(actor, ticket);

  await ticket.deleteOne();
  // Cascade: comments and notifications belong to the ticket. Activity logs are kept as an audit trail.
  await Promise.all([
    Comment.deleteMany({ ticket: ticket._id }),
    Notification.deleteMany({ ticket: ticket._id }),
  ]);

  await eventBus.emit(EVENTS.TICKET_DELETED, payload);
}

interface CountBucket {
  _id: string;
  count: number;
}

interface StatsFacet {
  total: Array<{ count: number }>;
  byStatus: CountBucket[];
  byPriority: CountBucket[];
  byCategory: CountBucket[];
  unassigned: Array<{ count: number }>;
  resolution: Array<{ avgMs: number }>;
}

function toCounts<K extends string>(keys: readonly K[], buckets: CountBucket[]): Record<K, number> {
  const counts = Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
  for (const bucket of buckets) {
    if ((keys as readonly string[]).includes(bucket._id)) counts[bucket._id as K] = bucket.count;
  }
  return counts;
}

/** Dashboard numbers. Admins get system-wide stats, users get stats for their own tickets. */
export async function getTicketStats(actor: AuthUser) {
  const match = isAdmin(actor) ? {} : { createdBy: new Types.ObjectId(actor.id) };

  const [facet] = await Ticket.aggregate<StatsFacet>([
    { $match: match },
    {
      $facet: {
        total: [{ $count: 'count' }],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
        byCategory: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
        unassigned: [
          { $match: { assignedTo: null, status: { $in: ['open', 'in_progress'] } } },
          { $count: 'count' },
        ],
        resolution: [
          { $match: { resolvedAt: { $ne: null } } },
          { $group: { _id: null, avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } } } },
        ],
      },
    },
  ]);

  const avgMs = facet?.resolution[0]?.avgMs;
  return {
    total: facet?.total[0]?.count ?? 0,
    byStatus: toCounts(TICKET_STATUSES, facet?.byStatus ?? []),
    byPriority: toCounts(TICKET_PRIORITIES, facet?.byPriority ?? []),
    byCategory: toCounts(TICKET_CATEGORIES, facet?.byCategory ?? []),
    unassigned: facet?.unassigned[0]?.count ?? 0,
    avgResolutionHours: typeof avgMs === 'number' ? Math.round((avgMs / 3_600_000) * 10) / 10 : null,
  };
}
