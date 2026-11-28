import type { TicketDocument } from '../models/ticket.model.js';
import type { AuthUser } from '../types/auth.js';
import type { EventActor, TicketSnapshot, UserRef } from './types.js';

/** Converts a populated user document into a plain reference (null when not populated / empty). */
export function toUserRef(value: unknown): UserRef | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as { _id?: unknown; name?: unknown; email?: unknown };
  if (typeof candidate.name !== 'string') return null;
  return {
    id: String(candidate._id),
    name: candidate.name,
    email: typeof candidate.email === 'string' ? candidate.email : '',
  };
}

export function toActor(user: AuthUser): EventActor {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/** Expects `createdBy` / `assignedTo` to be populated. */
export function toTicketSnapshot(ticket: TicketDocument): TicketSnapshot {
  return {
    id: ticket.id as string,
    ticketNumber: ticket.ticketNumber,
    title: ticket.title,
    status: ticket.status,
    priority: ticket.priority,
    owner: toUserRef(ticket.createdBy) ?? {
      id: String(ticket.createdBy),
      name: 'Unknown user',
      email: '',
    },
    assignee: toUserRef(ticket.assignedTo),
  };
}

export function baseEventPayload(actor: AuthUser, ticket: TicketDocument) {
  return { actor: toActor(actor), ticket: toTicketSnapshot(ticket), occurredAt: new Date() };
}
