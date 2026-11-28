/**
 * Shared `toJSON` options: expose `id` instead of `_id`, drop `__v` and any hidden fields.
 * Applied to every model so API responses have a consistent shape.
 */
export function jsonOptions(hiddenFields: readonly string[] = []) {
  return {
    virtuals: true,
    versionKey: false,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      delete ret._id;
      for (const field of hiddenFields) delete ret[field];
      return ret;
    },
  };
}
