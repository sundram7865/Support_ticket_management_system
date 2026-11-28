import { eventBus } from '../events/eventBus.js';
import { baseEventPayload } from '../events/snapshot.js';
import { EVENTS } from '../events/types.js';
import { Comment, type CommentDocument } from '../models/comment.model.js';
import { Ticket } from '../models/ticket.model.js';
import type { AuthUser } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { truncate } from '../utils/http.js';
import type { CreateCommentInput } from '../validators/comment.validators.js';
import { findAccessibleTicket } from './ticket.service.js';

const AUTHOR_POPULATE = { path: 'author', select: 'name role' };

export async function listComments(actor: AuthUser, ticketId: string): Promise<CommentDocument[]> {
  const ticket = await findAccessibleTicket(actor, ticketId);
  return Comment.find({ ticket: ticket._id }).sort({ createdAt: 1, _id: 1 }).populate(AUTHOR_POPULATE);
}

/** Ticket owners and admins can comment; closed tickets are read-only until reopened. */
export async function addComment(
  actor: AuthUser,
  ticketId: string,
  input: CreateCommentInput,
): Promise<CommentDocument> {
  const ticket = await findAccessibleTicket(actor, ticketId);

  if (ticket.status === 'closed') {
    throw AppError.conflict(
      'This ticket is closed. It must be reopened before new comments can be added.',
      'TICKET_CLOSED',
    );
  }

  const comment = await Comment.create({ ticket: ticket._id, author: actor.id, body: input.body });
  await Ticket.updateOne({ _id: ticket._id }, { $inc: { commentCount: 1 } });
  await comment.populate(AUTHOR_POPULATE);

  await eventBus.emit(EVENTS.COMMENT_ADDED, {
    ...baseEventPayload(actor, ticket),
    comment: { id: comment.id as string, body: truncate(comment.body, 200) },
  });

  return comment;
}
