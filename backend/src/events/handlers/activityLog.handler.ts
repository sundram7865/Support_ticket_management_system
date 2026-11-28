import { humanize } from '../../constants/ticket.js';
import { ActivityLog } from '../../models/activityLog.model.js';
import type { EventName, EventPayloads } from '../types.js';

/** Discriminated union so `switch (event.name)` narrows the payload type. */
type DomainEvent = { [K in EventName]: { name: K; payload: EventPayloads[K] } }[EventName];

interface ActivityDescription {
  message: string;
  metadata: Record<string, unknown>;
}

export function describeEvent(event: DomainEvent): ActivityDescription {
  const actor = event.payload.actor.name;

  switch (event.name) {
    case 'ticket.created':
      return {
        message: `${actor} created the ticket`,
        metadata: { title: event.payload.ticket.title, priority: event.payload.ticket.priority },
      };
    case 'ticket.updated':
      return {
        message: `${actor} updated ${Object.keys(event.payload.changes).join(', ')}`,
        metadata: { changes: event.payload.changes },
      };
    case 'ticket.status_changed':
      return {
        message: `${actor} changed the status from ${humanize(event.payload.from)} to ${humanize(event.payload.to)}`,
        metadata: { from: event.payload.from, to: event.payload.to },
      };
    case 'ticket.resolved':
      return { message: `${actor} marked the ticket as resolved`, metadata: {} };
    case 'ticket.assigned':
      return {
        message: event.payload.assignee
          ? `${actor} assigned the ticket to ${event.payload.assignee.name}`
          : `${actor} unassigned the ticket`,
        metadata: {
          from: event.payload.previousAssignee?.name ?? null,
          to: event.payload.assignee?.name ?? null,
        },
      };
    case 'ticket.deleted':
      return {
        message: `${actor} deleted ticket ${event.payload.ticket.ticketNumber} "${event.payload.ticket.title}"`,
        metadata: { title: event.payload.ticket.title, owner: event.payload.ticket.owner.name },
      };
    case 'comment.added':
      return {
        message: `${actor} added a comment`,
        metadata: { commentId: event.payload.comment.id, excerpt: event.payload.comment.body },
      };
  }
}

/** Subscribed to every event: persists an append-only audit trail entry. */
export async function recordActivity<E extends EventName>(name: E, payload: EventPayloads[E]): Promise<void> {
  const { message, metadata } = describeEvent({ name, payload } as DomainEvent);
  await ActivityLog.create({
    ticket: payload.ticket.id,
    ticketNumber: payload.ticket.ticketNumber,
    actor: payload.actor.id,
    action: name,
    message,
    metadata,
  });
}
