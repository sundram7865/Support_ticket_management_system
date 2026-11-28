import { z } from 'zod';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from '../constants/ticket.js';
import { objectId, optionalQuery, paginationSchema } from './common.js';

const title = z
  .string({ error: 'Title is required' })
  .trim()
  .min(5, 'Title must be at least 5 characters')
  .max(150, 'Title must be at most 150 characters');

const description = z
  .string({ error: 'Description is required' })
  .trim()
  .min(10, 'Description must be at least 10 characters')
  .max(5000, 'Description must be at most 5000 characters');

const category = z.enum(TICKET_CATEGORIES, {
  error: `Category must be one of: ${TICKET_CATEGORIES.join(', ')}`,
});

const priority = z.enum(TICKET_PRIORITIES, {
  error: `Priority must be one of: ${TICKET_PRIORITIES.join(', ')}`,
});

const status = z.enum(TICKET_STATUSES, {
  error: `Status must be one of: ${TICKET_STATUSES.join(', ')}`,
});

/** `.strict()` rejects fields such as `status` or `createdBy` instead of silently ignoring them. */
export const createTicketSchema = z
  .object({
    title,
    description,
    category,
    priority: priority.default('medium'),
  })
  .strict();

export const updateTicketSchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    category: category.optional(),
    priority: priority.optional(),
    /** Admin only. `null` un-assigns the ticket. */
    assignedTo: objectId.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one field to update',
  });

export const updateStatusSchema = z.object({ status }).strict();

export const TICKET_SORT_FIELDS = ['createdAt', 'updatedAt', 'priority', 'title', 'ticketNumber'] as const;

export const listTicketsQuerySchema = paginationSchema.extend({
  status: optionalQuery(status),
  priority: optionalQuery(priority),
  category: optionalQuery(category),
  /** Admin filters (ignored for regular users, who only ever see their own tickets). */
  createdBy: optionalQuery(objectId),
  assignedTo: optionalQuery(z.union([z.literal('unassigned'), objectId])),
  q: optionalQuery(z.string().trim().max(100, 'Search term is too long')),
  sortBy: optionalQuery(z.enum(TICKET_SORT_FIELDS)).transform((value) => value ?? 'createdAt'),
  order: optionalQuery(z.enum(['asc', 'desc'])).transform((value) => value ?? 'desc'),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
