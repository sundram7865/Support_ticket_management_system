import { Schema, Types, model, type HydratedDocument } from 'mongoose';
import {
  PRIORITY_RANK,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '../constants/ticket.js';
import { jsonOptions } from './shared.js';

export interface ITicket {
  ticketNumber: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  /** Derived from `priority`; lets us sort low → urgent numerically. */
  priorityRank: number;
  status: TicketStatus;
  createdBy: Types.ObjectId;
  assignedTo: Types.ObjectId | null;
  /** Denormalised counter so ticket lists don't need to join comments. */
  commentCount: number;
  resolvedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type TicketDocument = HydratedDocument<ITicket>;

const ticketSchema = new Schema<ITicket>(
  {
    ticketNumber: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 150 },
    description: { type: String, required: true, trim: true, minlength: 10, maxlength: 5000 },
    category: { type: String, enum: TICKET_CATEGORIES, required: true },
    priority: { type: String, enum: TICKET_PRIORITIES, default: 'medium' },
    priorityRank: { type: Number, default: PRIORITY_RANK.medium },
    status: { type: String, enum: TICKET_STATUSES, default: 'open' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    commentCount: { type: Number, default: 0, min: 0 },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    // Rejects concurrent saves of a stale document (two admins editing at once) with a VersionError.
    optimisticConcurrency: true,
    toJSON: jsonOptions(['priorityRank']),
  },
);

ticketSchema.pre('validate', function syncPriorityRank() {
  this.priorityRank = PRIORITY_RANK[this.priority];
});

// "My tickets" list for a user, newest first.
ticketSchema.index({ createdBy: 1, createdAt: -1 });
// Admin queue filtering by status / priority.
ticketSchema.index({ status: 1, priorityRank: -1, createdAt: -1 });
// Tickets assigned to a given admin.
ticketSchema.index({ assignedTo: 1, status: 1 });

export const Ticket = model<ITicket>('Ticket', ticketSchema);
