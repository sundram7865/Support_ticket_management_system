import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { adminApi, ticketsApi } from '../../api/endpoints';
import type { Ticket, TicketPriority, TicketStatus } from '../../api/types';
import { PRIORITIES, PRIORITY_LABELS, STATUS_TRANSITIONS } from '../../constants';
import { useAsync } from '../../hooks/useAsync';
import { Alert, Button, Card, inputClasses } from '../ui';

function transitionLabel(from: TicketStatus, to: TicketStatus): string {
  switch (to) {
    case 'in_progress':
      return from === 'open' ? 'Start progress' : 'Back to in progress';
    case 'resolved':
      return 'Mark as resolved';
    case 'closed':
      return 'Close ticket';
    case 'open':
      return from === 'in_progress' ? 'Back to open' : 'Reopen ticket';
  }
}

/** Admin-only controls: workflow transitions, priority and assignment. */
export function AdminPanel({ ticket, onUpdated }: { ticket: Ticket; onUpdated: (ticket: Ticket) => void }) {
  const admins = useAsync(() => adminApi.users({ role: 'admin', limit: 100 }), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (key: string, action: () => Promise<Ticket>) => {
    setBusy(key);
    setError(null);
    try {
      onUpdated(await action());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-slate-900">Manage ticket</h2>
      <p className="mt-0.5 text-xs text-slate-500">Visible to administrators only</p>

      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}

      <div className="mt-4">
        <p className="mb-2 text-xs font-medium tracking-wide text-slate-500 uppercase">Status</p>
        <div className="flex flex-wrap gap-2">
          {STATUS_TRANSITIONS[ticket.status].map((next) => (
            <Button
              key={next}
              size="sm"
              variant={next === 'resolved' ? 'primary' : 'secondary'}
              loading={busy === `status:${next}`}
              disabled={busy !== null}
              onClick={() => run(`status:${next}`, () => ticketsApi.changeStatus(ticket.id, next))}
            >
              {transitionLabel(ticket.status, next)}
            </Button>
          ))}
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <div>
          <label htmlFor="admin-priority" className="mb-1.5 block text-xs font-medium tracking-wide text-slate-500 uppercase">
            Priority
          </label>
          <select
            id="admin-priority"
            className={inputClasses}
            value={ticket.priority}
            disabled={busy !== null}
            onChange={(event) =>
              run('priority', () => ticketsApi.update(ticket.id, { priority: event.target.value as TicketPriority }))
            }
          >
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="admin-assignee" className="mb-1.5 block text-xs font-medium tracking-wide text-slate-500 uppercase">
            Assignee
          </label>
          <select
            id="admin-assignee"
            className={inputClasses}
            value={ticket.assignedTo?.id ?? ''}
            disabled={busy !== null || admins.loading}
            onChange={(event) =>
              run('assignee', () => ticketsApi.update(ticket.id, { assignedTo: event.target.value || null }))
            }
          >
            <option value="">Unassigned</option>
            {admins.data?.items.map((admin) => (
              <option key={admin.id} value={admin.id}>
                {admin.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </Card>
  );
}
