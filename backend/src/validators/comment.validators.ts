import { z } from 'zod';

export const createCommentSchema = z
  .object({
    body: z
      .string({ error: 'Comment body is required' })
      .trim()
      .min(1, 'Comment cannot be empty')
      .max(2000, 'Comment must be at most 2000 characters'),
  })
  .strict();

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
