import { humanize } from '../../constants/ticket.js';
import { User } from '../../models/user.model.js';
import { createNotifications } from '../../services/notification.service.js';
import { truncate } from '../../utils/http.js';
import type { EventBus } from '../eventBus.js';
import { EVENTS, type EventName, type EventPayloads } from '../types.js';

type TicketEvent = EventPayloads[EventName];

async function adminIds(): Promise<string[]> {
  const admins = await User.find({ role: 'admin' }).select('_id');
  return admins.map((admin) => admin.id as string);
}

/** Unique recipient ids, never including the person who triggered the event. */
function audience(actorId: string, ids: Array<string | null | undefined>): string[] {
  return [...new Set(ids.filter((id): id is string => Boolean(id) && id !== actorId))];
}

async function notify(
  type: EventName,
  payload: TicketEvent,
  recipients: string[],
  message: string,
  options: { ticketDeleted?: boolean } = {},
) {
  await createNotifications(
    recipients.map((recipient) => ({
      recipient,
      ticket: options.ticketDeleted ? null : payload.ticket.id,
      ticketNumber: payload.ticket.ticketNumber,
      type,
      message: truncate(message, 500),
    })),
  );
}

/**
 * In-app notification rules:
 * - new ticket            → all admins
 * - user activity         → the assigned admin (or all admins when unassigned, for comments)
 * - admin activity        → the ticket owner
 * - assignment            → the new assignee and the ticket owner
 * The actor never receives a notification about their own action.
 */
export function registerNotificationHandlers(bus: EventBus): void {
  bus.on(EVENTS.TICKET_CREATED, async (p) => {
    const recipients = audience(p.actor.id, await adminIds());
    await notify(
      EVENTS.TICKET_CREATED,
      p,
      recipients,
      `New ${p.ticket.priority} priority ticket ${p.ticket.ticketNumber} from ${p.actor.name}: "${p.ticket.title}"`,
    );
  });

  bus.on(EVENTS.TICKET_UPDATED, async (p) => {
    const fields = Object.keys(p.changes).join(', ');
    const byOwner = p.actor.id === p.ticket.owner.id;
    const recipients = audience(p.actor.id, byOwner ? [p.ticket.assignee?.id] : [p.ticket.owner.id]);
    const message = byOwner
      ? `${p.actor.name} updated ticket ${p.ticket.ticketNumber} (${fields})`
      : `${p.actor.name} updated your ticket ${p.ticket.ticketNumber} (${fields})`;
    await notify(EVENTS.TICKET_UPDATED, p, recipients, message);
  });

  bus.on(EVENTS.TICKET_ASSIGNED, async (p) => {
    if (!p.assignee) return;
    await notify(
      EVENTS.TICKET_ASSIGNED,
      p,
      audience(p.actor.id, [p.assignee.id]),
      `You have been assigned ticket ${p.ticket.ticketNumber}: "${p.ticket.title}"`,
    );
    await notify(
      EVENTS.TICKET_ASSIGNED,
      p,
      audience(p.actor.id, [p.ticket.owner.id]),
      `Your ticket ${p.ticket.ticketNumber} has been assigned to ${p.assignee.name}`,
    );
  });

  bus.on(EVENTS.TICKET_STATUS_CHANGED, async (p) => {
    // "Resolved" gets its own, more specific notification below.
    if (p.to === 'resolved') return;
    await notify(
      EVENTS.TICKET_STATUS_CHANGED,
      p,
      audience(p.actor.id, [p.ticket.owner.id]),
      `Your ticket ${p.ticket.ticketNumber} moved from ${humanize(p.from)} to ${humanize(p.to)}`,
    );
  });

  bus.on(EVENTS.TICKET_RESOLVED, async (p) => {
    await notify(
      EVENTS.TICKET_RESOLVED,
      p,
      audience(p.actor.id, [p.ticket.owner.id]),
      `Your ticket ${p.ticket.ticketNumber} has been resolved. Reply in the comments if the issue persists.`,
    );
  });

  bus.on(EVENTS.COMMENT_ADDED, async (p) => {
    const byOwner = p.actor.id === p.ticket.owner.id;
    const ids = byOwner
      ? p.ticket.assignee
        ? [p.ticket.assignee.id]
        : await adminIds()
      : [p.ticket.owner.id, p.ticket.assignee?.id];
    await notify(
      EVENTS.COMMENT_ADDED,
      p,
      audience(p.actor.id, ids),
      `${p.actor.name} commented on ${p.ticket.ticketNumber}: "${truncate(p.comment.body, 80)}"`,
    );
  });

  bus.on(EVENTS.TICKET_DELETED, async (p) => {
    await notify(
      EVENTS.TICKET_DELETED,
      p,
      audience(p.actor.id, [p.ticket.owner.id]),
      `Your ticket ${p.ticket.ticketNumber} "${p.ticket.title}" was deleted by ${p.actor.name}`,
      { ticketDeleted: true },
    );
  });
}
