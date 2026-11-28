export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_CATEGORIES = [
  'technical',
  'billing',
  'account',
  'feature_request',
  'general',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

/** Numeric rank stored alongside the priority so tickets can be sorted by urgency. */
export const PRIORITY_RANK: Record<TicketPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
};

/**
 * Ticket workflow. Keys are the current status, values the statuses an admin may move it to.
 * Happy path: open → in_progress → resolved → closed. Resolved tickets can be reopened
 * (back to open / in_progress) and closed tickets can only be reopened to `open`.
 */
export const STATUS_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  open: ['in_progress', 'resolved', 'closed'],
  in_progress: ['open', 'resolved', 'closed'],
  resolved: ['open', 'in_progress', 'closed'],
  closed: ['open'],
};

export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}

/** Fields a ticket owner may edit (only while the ticket is still open). */
export const OWNER_EDITABLE_FIELDS = ['title', 'description', 'category', 'priority'] as const;

export function humanize(value: string): string {
  return value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
