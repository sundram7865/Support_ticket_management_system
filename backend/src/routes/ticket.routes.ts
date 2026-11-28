import { Router } from 'express';
import * as tickets from '../controllers/ticket.controller.js';
import { authorize } from '../middlewares/authorize.js';

/** All routes require authentication (applied in routes/index.ts). */
export const ticketRoutes = Router();

ticketRoutes.get('/', tickets.listTickets);
ticketRoutes.post('/', tickets.createTicket);
ticketRoutes.get('/stats', tickets.getStats);

ticketRoutes.get('/:id', tickets.getTicket);
ticketRoutes.patch('/:id', tickets.updateTicket);
ticketRoutes.delete('/:id', tickets.deleteTicket);
ticketRoutes.patch('/:id/status', authorize('admin'), tickets.changeStatus);

ticketRoutes.get('/:id/comments', tickets.listComments);
ticketRoutes.post('/:id/comments', tickets.addComment);

ticketRoutes.get('/:id/activity', tickets.listActivity);
