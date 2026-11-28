import type { Role } from '../constants/roles.js';
import type { TicketPriority, TicketStatus } from '../constants/ticket.js';

/** Every domain event the application emits. */
export const EVENTS = {
  TICKET_CREATED: 'ticket.created',
  TICKET_UPDATED: 'ticket.updated',
  TICKET_STATUS_CHANGED: 'ticket.status_changed',
  TICKET_RESOLVED: 'ticket.resolved',
  TICKET_ASSIGNED: 'ticket.assigned',
  TICKET_DELETED: 'ticket.deleted',
  COMMENT_ADDED: 'comment.added',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];
export const EVENT_NAMES = Object.values(EVENTS) as EventName[];

export interface UserRef {
  id: string;
  name: string;
  email: string;
}

export interface EventActor extends UserRef {
  role: Role;
}

/** Immutable copy of the ticket at the moment the event happened. */
export interface TicketSnapshot {
  id: string;
  ticketNumber: string;
  title: string;
  status: TicketStatus;
  priority: TicketPriority;
  owner: UserRef;
  assignee: UserRef | null;
}

export type FieldChanges = Record<string, { from: unknown; to: unknown }>;

interface BaseEvent {
  actor: EventActor;
  ticket: TicketSnapshot;
  occurredAt: Date;
}

export interface EventPayloads {
  'ticket.created': BaseEvent;
  'ticket.updated': BaseEvent & { changes: FieldChanges };
  'ticket.status_changed': BaseEvent & { from: TicketStatus; to: TicketStatus };
  'ticket.resolved': BaseEvent;
  'ticket.assigned': BaseEvent & { previousAssignee: UserRef | null; assignee: UserRef | null };
  'ticket.deleted': BaseEvent;
  'comment.added': BaseEvent & { comment: { id: string; body: string } };
}

export type EventPayload<E extends EventName = EventName> = EventPayloads[E];
