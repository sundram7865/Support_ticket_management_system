import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../api/client';
import { adminApi, ticketsApi } from '../api/endpoints';
import type { TicketQuery } from '../api/types';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { Pagination } from '../components/Pagination';
import { Alert, Card, EmptyState, PageLoader, buttonClasses, inputClasses } from '../components/ui';
import { CATEGORIES, CATEGORY_LABELS, PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS } from '../constants';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';
import { timeAgo } from '../utils/format';

const PAGE_SIZE = 10;

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'updatedAt:desc', label: 'Recently updated' },
  { value: 'priority:desc', label: 'Priority: high → low' },
  { value: 'priority:asc', label: 'Priority: low → high' },
  { value: 'title:asc', label: 'Title A → Z' },
] as const;

const selectClasses = `${inputClasses} sm:w-auto`;

export function TicketsPage() {
  const { user, isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');

  const sort = params.get('sort') ?? 'createdAt:desc';
  const [sortBy, order] = sort.split(':') as [TicketQuery['sortBy'], TicketQuery['order']];
  const query: TicketQuery = {
    page: Number(params.get('page') ?? 1) || 1,
    limit: PAGE_SIZE,
    status: (params.get('status') ?? '') as TicketQuery['status'],
    priority: (params.get('priority') ?? '') as TicketQuery['priority'],
    category: (params.get('category') ?? '') as TicketQuery['category'],
    assignedTo: params.get('assignedTo') ?? '',
    q: params.get('q') ?? '',
    sortBy,
    order,
  };

  const tickets = useAsync(() => ticketsApi.list(query), [params.toString()]);
  const admins = useAsync(
    () => (isAdmin ? adminApi.users({ role: 'admin', limit: 100 }) : Promise.resolve(null)),
    [isAdmin],
  );

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  // Debounce the free-text search so we don't hit the API on every keystroke.
  useEffect(() => {
    const current = params.get('q') ?? '';
    if (search.trim() === current) return;
    const timer = window.setTimeout(() => setParam('q', search.trim()), 350);
    return () => window.clearTimeout(timer);
    // Only the typed text should restart the debounce timer.
  }, [search]);

  const hasFilters = ['status', 'priority', 'category', 'assignedTo', 'q'].some((key) => params.get(key));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{isAdmin ? 'All tickets' : 'My tickets'}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin ? 'Search, filter and manage tickets from every user.' : 'Track the progress of your support requests.'}
          </p>
        </div>
        <Link to="/tickets/new" className={buttonClasses()}>
          <span aria-hidden="true">+</span> New ticket
        </Link>
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <svg className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" />
            </svg>
            <input
              type="search"
              aria-label="Search tickets"
              placeholder="Search by title, description or ticket number…"
              className={`${inputClasses} pl-9`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <select aria-label="Filter by status" className={selectClasses} value={query.status} onChange={(e) => setParam('status', e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
            <select aria-label="Filter by priority" className={selectClasses} value={query.priority} onChange={(e) => setParam('priority', e.target.value)}>
              <option value="">All priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
              ))}
            </select>
            <select aria-label="Filter by category" className={selectClasses} value={query.category} onChange={(e) => setParam('category', e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
              ))}
            </select>
            {isAdmin && (
              <select aria-label="Filter by assignee" className={selectClasses} value={query.assignedTo} onChange={(e) => setParam('assignedTo', e.target.value)}>
                <option value="">Any assignee</option>
                <option value="unassigned">Unassigned</option>
                {user && <option value={user.id}>Assigned to me</option>}
                {admins.data?.items
                  .filter((admin) => admin.id !== user?.id)
                  .map((admin) => (
                    <option key={admin.id} value={admin.id}>{admin.name}</option>
                  ))}
              </select>
            )}
            <select aria-label="Sort tickets" className={selectClasses} value={sort} onChange={(e) => setParam('sort', e.target.value === 'createdAt:desc' ? '' : e.target.value)}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                className="text-sm font-medium text-slate-500 hover:text-slate-700"
                onClick={() => {
                  setSearch('');
                  setParams(new URLSearchParams(params.get('sort') ? { sort: params.get('sort') as string } : {}), { replace: true });
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </Card>

      {tickets.error && <Alert>{errorMessage(tickets.error)}</Alert>}

      <Card className="overflow-hidden">
        {tickets.loading && !tickets.data ? (
          <PageLoader />
        ) : tickets.data && tickets.data.items.length > 0 ? (
          <>
            <div className={`overflow-x-auto transition-opacity ${tickets.loading ? 'opacity-60' : ''}`}>
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">Ticket</th>
                    {isAdmin && <th scope="col" className="px-4 py-3">Requester</th>}
                    <th scope="col" className="px-4 py-3">Priority</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    {isAdmin && <th scope="col" className="px-4 py-3">Assignee</th>}
                    <th scope="col" className="px-4 py-3 text-right">Comments</th>
                    <th scope="col" className="px-4 py-3 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {tickets.data.items.map((ticket) => (
                    <tr key={ticket.id} className="hover:bg-slate-50">
                      <td className="max-w-md px-4 py-3">
                        <Link to={`/tickets/${ticket.id}`} className="group block">
                          <span className="block truncate font-medium text-slate-900 group-hover:text-indigo-700">{ticket.title}</span>
                          <span className="text-xs text-slate-500">
                            <span className="font-mono">{ticket.ticketNumber}</span> · {CATEGORY_LABELS[ticket.category]}
                          </span>
                        </Link>
                      </td>
                      {isAdmin && <td className="px-4 py-3 whitespace-nowrap text-slate-700">{ticket.createdBy.name}</td>}
                      <td className="px-4 py-3"><PriorityBadge priority={ticket.priority} /></td>
                      <td className="px-4 py-3"><StatusBadge status={ticket.status} /></td>
                      {isAdmin && (
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          {ticket.assignedTo?.name ?? <span className="text-slate-400">Unassigned</span>}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right text-slate-600">{ticket.commentCount}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-500">{timeAgo(ticket.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={tickets.data.meta} onPageChange={(page) => setParam('page', String(page))} />
          </>
        ) : (
          <EmptyState
            title={hasFilters ? 'No tickets match your filters' : 'No tickets yet'}
            description={hasFilters ? 'Try a different search or clear the filters.' : 'Raise a ticket and our team will get back to you.'}
            action={!hasFilters && <Link to="/tickets/new" className={buttonClasses()}>Raise a ticket</Link>}
          />
        )}
      </Card>
    </div>
  );
}
