import { useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../api/client';
import { ticketsApi } from '../../api/endpoints';
import type { Comment, Ticket } from '../../api/types';
import { formatDate, timeAgo } from '../../utils/format';
import { SupportBadge } from '../Badges';
import { Alert, Avatar, Button, Card, Spinner, inputClasses } from '../ui';

interface CommentsSectionProps {
  ticket: Ticket;
  comments: Comment[] | undefined;
  loading: boolean;
  isAdmin: boolean;
  onAdded: (comment: Comment) => void;
}

export function CommentsSection({ ticket, comments, loading, isAdmin, onAdded }: CommentsSectionProps) {
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const closed = ticket.status === 'closed';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const text = body.trim();
    if (!text) {
      setError('Comment cannot be empty');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      onAdded(await ticketsApi.addComment(ticket.id, text));
      setBody('');
    } catch (err) {
      setError(err instanceof ApiError && err.details[0] ? err.details[0].message : errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <div className="border-b border-slate-100 px-6 py-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Conversation <span className="font-normal text-slate-500">({comments?.length ?? ticket.commentCount})</span>
        </h2>
      </div>

      <div className="px-6 py-5">
        {loading && !comments ? (
          <div className="flex justify-center py-6 text-slate-400">
            <Spinner />
          </div>
        ) : comments && comments.length > 0 ? (
          <ul className="space-y-5">
            {comments.map((comment) => {
              const fromSupport = comment.author.role === 'admin';
              return (
                <li key={comment.id} className="flex gap-3">
                  <Avatar name={comment.author.name} admin={fromSupport} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">{comment.author.name}</span>
                      {fromSupport && <SupportBadge />}
                      <time className="text-xs text-slate-400" dateTime={comment.createdAt} title={formatDate(comment.createdAt)}>
                        {timeAgo(comment.createdAt)}
                      </time>
                    </div>
                    <div
                      className={`mt-1.5 rounded-lg px-4 py-3 text-sm whitespace-pre-wrap text-slate-700 ${
                        fromSupport ? 'bg-indigo-50/60 ring-1 ring-indigo-100' : 'bg-slate-50 ring-1 ring-slate-100'
                      }`}
                    >
                      {comment.body}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-4 text-center text-sm text-slate-500">No comments yet. Start the conversation below.</p>
        )}
      </div>

      <div className="border-t border-slate-100 px-6 py-5">
        {closed ? (
          <Alert tone="info">
            This ticket is closed. {isAdmin ? 'Reopen it to continue the conversation.' : 'Contact support if you need to reopen it.'}
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="comment" className="sr-only">
              Add a comment
            </label>
            <textarea
              id="comment"
              rows={3}
              maxLength={2000}
              className={inputClasses}
              placeholder={isAdmin ? 'Reply to the customer…' : 'Add more details or ask for an update…'}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                setError(null);
              }}
            />
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">{body.length}/2000</span>
              <Button type="submit" size="sm" loading={submitting}>
                {isAdmin ? 'Send reply' : 'Add comment'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Card>
  );
}
