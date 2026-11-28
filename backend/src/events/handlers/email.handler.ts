import { humanize } from '../../constants/ticket.js';
import { mailService, type MailMessage } from '../../services/mail.service.js';
import { logger } from '../../utils/logger.js';
import type { EventBus } from '../eventBus.js';
import { EVENTS } from '../types.js';

/** Fire-and-forget: a slow SMTP server must never slow down the API response. */
function sendInBackground(message: MailMessage): void {
  if (!message.to) return;
  mailService.send(message).catch((error: unknown) => {
    logger.error(`[mail] failed to send "${message.subject}" to ${message.to}`, error);
  });
}

/** Email notifications to the ticket owner for the events they care most about. */
export function registerEmailHandlers(bus: EventBus): void {
  bus.on(EVENTS.TICKET_CREATED, (p) => {
    sendInBackground({
      to: p.ticket.owner.email,
      subject: `[${p.ticket.ticketNumber}] We received your support request`,
      text:
        `Hi ${p.ticket.owner.name},\n\n` +
        `Your ticket "${p.ticket.title}" has been created with ${p.ticket.priority} priority.\n` +
        `Our support team will get back to you soon.\n\n— HelpDesk`,
    });
  });

  bus.on(EVENTS.TICKET_STATUS_CHANGED, (p) => {
    if (p.actor.id === p.ticket.owner.id) return;
    sendInBackground({
      to: p.ticket.owner.email,
      subject: `[${p.ticket.ticketNumber}] Status changed to ${humanize(p.to)}`,
      text:
        `Hi ${p.ticket.owner.name},\n\n` +
        `The status of your ticket "${p.ticket.title}" changed from ${humanize(p.from)} to ${humanize(p.to)}.\n\n— HelpDesk`,
    });
  });

  bus.on(EVENTS.COMMENT_ADDED, (p) => {
    if (p.actor.role !== 'admin' || p.actor.id === p.ticket.owner.id) return;
    sendInBackground({
      to: p.ticket.owner.email,
      subject: `[${p.ticket.ticketNumber}] New reply from support`,
      text:
        `Hi ${p.ticket.owner.name},\n\n${p.actor.name} replied to your ticket "${p.ticket.title}":\n\n` +
        `"${p.comment.body}"\n\n— HelpDesk`,
    });
  });
}
