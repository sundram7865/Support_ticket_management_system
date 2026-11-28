import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, errorMessage } from '../api/client';
import { ticketsApi } from '../api/endpoints';
import type { Comment, Ticket } from '../api/types';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { ActivityTimeline } from '../components/ticket/ActivityTimeline';
import { AdminPanel } from '../components/ticket/AdminPanel';
import { CommentsSection } from '../components/ticket/CommentsSection';
import { Alert, Button, Card, EmptyState, PageLoader, buttonClasses } from '../components/ui';
import { CATEGORY_LABELS } from '../constants';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';
import { formatDate } from '../utils/format';

export function TicketDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const ticketState = useAsync(() => ticketsApi.get(id), [id]);
  const comments = useAsync(() => ticketsApi.comments(id), [id]);
  const activity = useAsync(() => ticketsApi.activity(id), [id]);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (ticketState.loading && !ticketState.data) return <PageLoader label="Loading ticket…" />;

  if (ticketState.error) {
    const notFound = ticketState.error instanceof ApiError && [400, 404].includes(ticketState.error.status);
    return notFound ? (
      <Card>
        <EmptyState
          title="Ticket not found"
          description="It may have been deleted, or you don't have access to it."
          action={<Link to="/tickets" className={buttonClasses('secondary')}>Back to tickets</Link>}
        />
      </Card>
    ) : (
      <Alert>{errorMessage(ticketState.error)}</Alert>
    );
  }

  const ticket = ticketState.data;
  if (!ticket) return null;

  const isOwner = ticket.createdBy.id === user?.id;
  const canModify = isAdmin || (isOwner && ticket.status === 'open');

  const handleUpdated = (updated: Ticket) => {
    ticketState.setData(updated);
    activity.reload();
  };

  const handleCommentAdded = (comment: Comment) => {
    comments.setData([...(comments.data ?? []), comment]);
    ticketState.setData({ ...ticket, commentCount: ticket.commentCount + 1 });
    activity.reload();
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete ticket ${ticket.ticketNumber}? This cannot be undone.`)) return;
    setDeleting(true);
    setActionError(null);
    try {
      await ticketsApi.remove(ticket.id);
      navigate('/tickets', { replace: true });
    } catch (error) {
      setActionError(errorMessage(error));
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/tickets" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-700">
        <span aria-hidden="true">←</span> Back to tickets
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-slate-500">{ticket.ticketNumber}</span>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight wrap-break-word text-slate-900">{ticket.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Opened by <span className="font-medium text-slate-700">{isOwner ? 'you' : ticket.createdBy.name}</span> on{' '}
            {formatDate(ticket.createdAt)}
          </p>
        </div>

        {canModify && (
          <div className="flex gap-2">
            <Link to={`/tickets/${ticket.id}/edit`} className={buttonClasses('secondary')}>
              Edit
            </Link>
            <Button variant="danger" onClick={handleDelete} loading={deleting}>
              Delete
            </Button>
          </div>
        )}
      </div>

      {actionError && <Alert>{actionError}</Alert>}
      {isOwner && !isAdmin && ticket.status !== 'open' && (
        <Alert tone="info">
          Our team is already working on this ticket, so it can no longer be edited or deleted. Use the conversation
          below to share any updates.
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <h2 className="text-sm font-semibold text-slate-900">Description</h2>
            <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{ticket.description}</p>
          </Card>

          <CommentsSection
            ticket={ticket}
            comments={comments.data}
            loading={comments.loading}
            isAdmin={isAdmin}
            onAdded={handleCommentAdded}
          />
        </div>

        <aside className="space-y-6">
          {isAdmin && <AdminPanel ticket={ticket} onUpdated={handleUpdated} />}

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <Detail label="Status"><StatusBadge status={ticket.status} /></Detail>
              <Detail label="Priority"><PriorityBadge priority={ticket.priority} /></Detail>
              <Detail label="Category">{CATEGORY_LABELS[ticket.category]}</Detail>
              <Detail label="Requester">{ticket.createdBy.name}</Detail>
              <Detail label="Assigned to">{ticket.assignedTo?.name ?? <span className="text-slate-400">Unassigned</span>}</Detail>
              <Detail label="Created">{formatDate(ticket.createdAt)}</Detail>
              <Detail label="Last updated">{formatDate(ticket.updatedAt)}</Detail>
              {ticket.resolvedAt && <Detail label="Resolved">{formatDate(ticket.resolvedAt)}</Detail>}
              {ticket.closedAt && <Detail label="Closed">{formatDate(ticket.closedAt)}</Detail>}
            </dl>
          </Card>

          <ActivityTimeline entries={activity.data} loading={activity.loading} />
        </aside>
      </div>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children}</dd>
    </div>
  );
}
