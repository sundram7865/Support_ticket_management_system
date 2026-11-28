import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../api/client';
import { adminApi } from '../api/endpoints';
import { Pagination } from '../components/Pagination';
import { Alert, Card, EmptyState, PageLoader } from '../components/ui';
import { useAsync } from '../hooks/useAsync';
import { formatDate } from '../utils/format';

const ACTION_LABELS: Record<string, string> = {
  'ticket.created': 'Created',
  'ticket.updated': 'Updated',
  'ticket.assigned': 'Assigned',
  'ticket.status_changed': 'Status changed',
  'ticket.resolved': 'Resolved',
  'ticket.deleted': 'Deleted',
  'comment.added': 'Comment',
};

/** System-wide audit trail produced by the activity-log event handler (admin only). */
export function ActivityPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1) || 1;
  const activity = useAsync(() => adminApi.activity({ page, limit: 20 }), [page]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Activity log</h1>
        <p className="mt-1 text-sm text-slate-600">Every event raised by users and administrators, newest first.</p>
      </div>

      {activity.error && <Alert>{errorMessage(activity.error)}</Alert>}

      <Card className="overflow-hidden">
        {activity.loading && !activity.data ? (
          <PageLoader />
        ) : activity.data && activity.data.items.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">When</th>
                    <th scope="col" className="px-4 py-3">Ticket</th>
                    <th scope="col" className="px-4 py-3">Event</th>
                    <th scope="col" className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {activity.data.items.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDate(entry.createdAt)}</td>
                      <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                        {entry.action === 'ticket.deleted' ? (
                          <span className="text-slate-400 line-through">{entry.ticketNumber}</span>
                        ) : (
                          <Link to={`/tickets/${entry.ticket}`} className="text-indigo-600 hover:text-indigo-500">
                            {entry.ticketNumber}
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {ACTION_LABELS[entry.action] ?? entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{entry.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={activity.data.meta} onPageChange={(next) => setParams({ page: String(next) })} />
          </>
        ) : (
          <EmptyState title="No activity yet" description="Events appear here as soon as tickets are created or updated." />
        )}
      </Card>
    </div>
  );
}
