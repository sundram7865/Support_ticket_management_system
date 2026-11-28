import { isValidObjectId } from 'mongoose';
import { z } from 'zod';

export const objectId = z
  .string()
  .trim()
  .refine((value) => isValidObjectId(value) && /^[a-f\d]{24}$/i.test(value), {
    message: 'Must be a valid id',
  });

export const idParamSchema = z.object({ id: objectId });

/** Empty query-string values (`?status=`) are treated as "not provided". */
export function optionalQuery<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema.optional());
}

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .pipe(z.email('Please provide a valid email address'));
