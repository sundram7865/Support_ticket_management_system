import { Schema, Types, model } from 'mongoose';
import { EVENT_NAMES, type EventName } from '../events/types.js';
import { jsonOptions } from './shared.js';

/** Append-only audit trail written by the activity-log event handler. */
export interface IActivityLog {
  /** Kept even after the ticket is deleted so the audit trail survives. */
  ticket: Types.ObjectId;
  ticketNumber: string;
  actor: Types.ObjectId;
  action: EventName;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const activityLogSchema = new Schema<IActivityLog>(
  {
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    ticketNumber: { type: String, required: true },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, enum: EVENT_NAMES, required: true },
    message: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    minimize: false,
    toJSON: jsonOptions(),
  },
);

// Timeline of a single ticket and the global admin feed.
activityLogSchema.index({ ticket: 1, createdAt: -1 });
activityLogSchema.index({ createdAt: -1 });

export const ActivityLog = model<IActivityLog>('ActivityLog', activityLogSchema);
