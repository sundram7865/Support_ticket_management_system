import { Link } from 'react-router';
import { errorMessage } from '../api/client';
import { adminApi, ticketsApi } from '../api/endpoints';
import type { TicketStatus } from '../api/types';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { Alert, Card, EmptyState, PageLoader, buttonClasses } from '../components/ui';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  PRIORITIES,
  PRIORITY_BAR,
  PRIORITY_LABELS,
  STATUS_DOT,
  STATUS_LABELS,
  STATUSES,
} from '../constants';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';
import { formatHours, timeAgo } from '../utils/format';

export function DashboardPage() {
  const { user, isAdmin } = useAuth();
  const stats = useAsync(() => ticketsApi.stats(), []);
  const recent = useAsync(() => ticketsApi.list({ limit: 5, sortBy: 'updatedAt', order: 'desc' }), []);
  const activity = useAsync(() => (isAdmin ? adminApi.activity({ limit: 8 }) : Promise.resolve(null)), [isAdmin]);

  if (stats.loading && !stats.data) return <PageLoader />;
  if (stats.error) return <Alert>{errorMessage(stats.error)}</Alert>;
  const data = stats.data;
  if (!data) return null;

  const maxPriority = Math.max(1, ...PRIORITIES.map((p) => data.byPriority[p]));
  const maxCategory = Math.max(1, ...CATEGORIES.map((c) => data.byCategory[c]));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back, {user?.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin ? 'Overview of every support ticket in the system.' : 'Here is the status of your support requests.'}
          </p>
        </div>
        <Link to="/tickets/new" className={buttonClasses()}>
          <span aria-hidden="true">+</span> New ticket
        </Link>
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5" aria-label="Ticket counts">
        <StatCard label="Total tickets" value={data.total} to="/tickets" accent="bg-indigo-500" />
        {STATUSES.map((status: TicketStatus) => (
          <StatCard
            key={status}
            label={STATUS_LABELS[status]}
            value={data.byStatus[status]}
            to={`/tickets?status=${status}`}
            accent={STATUS_DOT[status]}
          />
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-slate-900">By priority</h2>
          <ul className="mt-4 space-y-3">
            {PRIORITIES.slice().reverse().map((priority) => (
              <li key={priority}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-slate-600">{PRIORITY_LABELS[priority]}</span>
                  <span className="font-medium text-slate-900">{data.byPriority[priority]}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div
                    className={`h-2 rounded-full ${PRIORITY_BAR[priority]}`}
                    style={{ width: `${(data.byPriority[priority] / maxPriority) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-semibold text-slate-900">By category</h2>
          <ul className="mt-4 space-y-3">
            {CATEGORIES.map((category) => (
              <li key={category}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-slate-600">{CATEGORY_LABELS[category]}</span>
                  <span className="font-medium text-slate-900">{data.byCategory[category]}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div
                    className="h-2 rounded-full bg-indigo-400"
                    style={{ width: `${(data.byCategory[category] / maxCategory) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col justify-between gap-6 p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Average resolution time</h2>
            <p className="mt-2 text-3xl font-bold text-slate-900">{formatHours(data.avgResolutionHours)}</p>
            <p className="mt-1 text-xs text-slate-500">From ticket creation to resolution</p>
          </div>
          {isAdmin && (
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Unassigned &amp; active</h2>
              <p className="mt-2 text-3xl font-bold text-amber-600">{data.unassigned}</p>
              <Link to="/tickets?assignedTo=unassigned" className="mt-1 inline-block text-xs font-medium text-indigo-600 hover:text-indigo-500">
                View unassigned tickets →
              </Link>
            </div>
          )}
        </Card>
      </div>

      <div className={`grid grid-cols-1 gap-6 ${isAdmin ? 'lg:grid-cols-2' : ''}`}>
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recently updated tickets</h2>
            <Link to="/tickets" className="text-xs font-medium text-indigo-600 hover:text-indigo-500">
              View all →
            </Link>
          </div>
          {recent.loading && !recent.data ? (
            <PageLoader />
          ) : recent.data && recent.data.items.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {recent.data.items.map((ticket) => (
                <li key={ticket.id}>
                  <Link to={`/tickets/${ticket.id}`} className="flex items-center gap-4 px-6 py-3 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{ticket.title}</p>
                      <p className="text-xs text-slate-500">
                        {ticket.ticketNumber} · updated {timeAgo(ticket.updatedAt)}
                      </p>
                    </div>
                    <PriorityBadge priority={ticket.priority} />
                    <StatusBadge status={ticket.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No tickets yet"
              description="When you raise a support ticket it will show up here."
              action={<Link to="/tickets/new" className={buttonClasses()}>Raise a ticket</Link>}
            />
          )}
        </Card>

        {isAdmin && (
          <Card>
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-sm font-semibold text-slate-900">Latest activity</h2>
              <Link to="/activity" className="text-xs font-medium text-indigo-600 hover:text-indigo-500">
                Full log →
              </Link>
            </div>
            {activity.data && activity.data.items.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {activity.data.items.map((entry) => (
                  <li key={entry.id} className="px-6 py-3">
                    <p className="text-sm text-slate-700">
                      <span className="font-mono text-xs text-slate-500">{entry.ticketNumber}</span> · {entry.message}
                    </p>
                    <p className="text-xs text-slate-400">{timeAgo(entry.createdAt)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No activity yet" />
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, to, accent }: { label: string; value: number; to: string; accent: string }) {
  return (
    <Link to={to} className="group rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:ring-indigo-300">
      <div className="flex items-center gap-2">
        <span className={`size-2 rounded-full ${accent}`} aria-hidden="true" />
        <p className="text-sm text-slate-600">{label}</p>
      </div>
      <p className="mt-2 text-3xl font-bold text-slate-900 group-hover:text-indigo-700">{value}</p>
    </Link>
  );
}
