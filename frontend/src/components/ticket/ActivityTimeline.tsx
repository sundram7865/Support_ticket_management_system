import type { ActivityEntry } from '../../api/types';
import { formatDate, timeAgo } from '../../utils/format';
import { Card, Spinner } from '../ui';

const ACTION_COLORS: Record<string, string> = {
  'ticket.created': 'bg-indigo-500',
  'ticket.updated': 'bg-slate-400',
  'ticket.assigned': 'bg-violet-500',
  'ticket.status_changed': 'bg-amber-500',
  'ticket.resolved': 'bg-emerald-500',
  'ticket.deleted': 'bg-red-500',
  'comment.added': 'bg-sky-500',
};

/** Rendered from the activity log written by the event handlers. */
export function ActivityTimeline({ entries, loading }: { entries: ActivityEntry[] | undefined; loading: boolean }) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-slate-900">Activity</h2>
      {loading && !entries ? (
        <div className="flex justify-center py-6 text-slate-400">
          <Spinner />
        </div>
      ) : entries && entries.length > 0 ? (
        <ol className="mt-4 space-y-4">
          {entries.map((entry, index) => (
            <li key={entry.id} className="relative flex gap-3">
              {index < entries.length - 1 && (
                <span className="absolute top-4 left-[5px] h-full w-px bg-slate-200" aria-hidden="true" />
              )}
              <span
                className={`relative mt-1.5 size-2.5 shrink-0 rounded-full ring-4 ring-white ${ACTION_COLORS[entry.action] ?? 'bg-slate-400'}`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm text-slate-700">{entry.message}</p>
                <time className="text-xs text-slate-400" dateTime={entry.createdAt} title={formatDate(entry.createdAt)}>
                  {timeAgo(entry.createdAt)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-slate-500">No activity yet.</p>
      )}
    </Card>
  );
}
