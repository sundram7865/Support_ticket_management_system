import { Schema, Types, model, type HydratedDocument } from 'mongoose';
import { jsonOptions } from './shared.js';

export interface IComment {
  ticket: Types.ObjectId;
  author: Types.ObjectId;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CommentDocument = HydratedDocument<IComment>;

const commentSchema = new Schema<IComment>(
  {
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  },
  { timestamps: true, toJSON: jsonOptions() },
);

// Conversation thread of a ticket in chronological order.
commentSchema.index({ ticket: 1, createdAt: 1 });

export const Comment = model<IComment>('Comment', commentSchema);
