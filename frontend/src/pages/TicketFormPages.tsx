import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { errorMessage } from '../api/client';
import { ticketsApi } from '../api/endpoints';
import { TicketForm } from '../components/TicketForm';
import { Alert, Card, PageLoader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';

function FormShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </div>
      <Card className="p-6 sm:p-8">{children}</Card>
    </div>
  );
}

export function NewTicketPage() {
  const navigate = useNavigate();
  return (
    <FormShell title="Raise a support ticket" description="Describe your issue and our support team will get back to you.">
      <TicketForm
        submitLabel="Submit ticket"
        onCancel={() => navigate(-1)}
        onSubmit={async (values) => {
          const ticket = await ticketsApi.create(values);
          navigate(`/tickets/${ticket.id}`, { replace: true });
        }}
      />
    </FormShell>
  );
}

export function EditTicketPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const ticket = useAsync(() => ticketsApi.get(id), [id]);

  if (ticket.loading && !ticket.data) return <PageLoader />;
  if (ticket.error) return <Alert>{errorMessage(ticket.error)}</Alert>;
  if (!ticket.data) return null;

  const { data } = ticket;
  const canEdit = isAdmin || (data.createdBy.id === user?.id && data.status === 'open');

  return (
    <FormShell title={`Edit ${data.ticketNumber}`} description="Update the details of this ticket.">
      {canEdit ? (
        <TicketForm
          submitLabel="Save changes"
          initialValues={{
            title: data.title,
            description: data.description,
            category: data.category,
            priority: data.priority,
          }}
          onCancel={() => navigate(`/tickets/${data.id}`)}
          onSubmit={async (values) => {
            await ticketsApi.update(data.id, values);
            navigate(`/tickets/${data.id}`, { replace: true });
          }}
        />
      ) : (
        <div className="space-y-4">
          <Alert tone="info">This ticket is already being handled by support and can no longer be edited.</Alert>
          <Link to={`/tickets/${data.id}`} className="text-sm font-medium text-indigo-600 hover:text-indigo-500">
            ← Back to ticket
          </Link>
        </div>
      )}
    </FormShell>
  );
}
