import type { Request, Response } from 'express';
import { currentUser } from '../middlewares/authorize.js';
import * as activityService from '../services/activity.service.js';
import * as commentService from '../services/comment.service.js';
import * as ticketService from '../services/ticket.service.js';
import { sendSuccess } from '../utils/http.js';
import { createCommentSchema } from '../validators/comment.validators.js';
import { idParamSchema } from '../validators/common.js';
import {
  createTicketSchema,
  listTicketsQuerySchema,
  updateStatusSchema,
  updateTicketSchema,
} from '../validators/ticket.validators.js';

export async function listTickets(req: Request, res: Response) {
  const query = listTicketsQuerySchema.parse(req.query);
  const { items, meta } = await ticketService.listTickets(currentUser(req), query);
  sendSuccess(res, items, { meta: { ...meta } });
}

export async function createTicket(req: Request, res: Response) {
  const input = createTicketSchema.parse(req.body);
  const ticket = await ticketService.createTicket(currentUser(req), input);
  sendSuccess(res, ticket, { status: 201 });
}

export async function getStats(req: Request, res: Response) {
  const stats = await ticketService.getTicketStats(currentUser(req));
  sendSuccess(res, stats);
}

export async function getTicket(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const ticket = await ticketService.getTicket(currentUser(req), id);
  sendSuccess(res, ticket);
}

export async function updateTicket(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const input = updateTicketSchema.parse(req.body);
  const ticket = await ticketService.updateTicket(currentUser(req), id, input);
  sendSuccess(res, ticket);
}

export async function changeStatus(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const input = updateStatusSchema.parse(req.body);
  const ticket = await ticketService.changeTicketStatus(currentUser(req), id, input);
  sendSuccess(res, ticket);
}

export async function deleteTicket(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  await ticketService.deleteTicket(currentUser(req), id);
  res.status(204).end();
}

export async function listComments(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const comments = await commentService.listComments(currentUser(req), id);
  sendSuccess(res, comments);
}

export async function addComment(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const input = createCommentSchema.parse(req.body);
  const comment = await commentService.addComment(currentUser(req), id, input);
  sendSuccess(res, comment, { status: 201 });
}

export async function listActivity(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const activity = await activityService.listTicketActivity(currentUser(req), id);
  sendSuccess(res, activity);
}
