import type { TicketPriority, TicketStatus } from '../api/types';
import { PRIORITY_LABELS, PRIORITY_STYLES, STATUS_DOT, STATUS_LABELS, STATUS_STYLES } from '../constants';

const base = 'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap';

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span className={`${base} ${STATUS_STYLES[status]}`}>
      <span className={`size-1.5 rounded-full ${STATUS_DOT[status]}`} aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return <span className={`${base} ${PRIORITY_STYLES[priority]}`}>{PRIORITY_LABELS[priority]}</span>;
}

export function SupportBadge() {
  return (
    <span className={`${base} bg-indigo-50 text-indigo-700 ring-indigo-600/20`}>Support</span>
  );
}
