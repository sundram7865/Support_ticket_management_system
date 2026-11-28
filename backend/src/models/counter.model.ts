import { Schema, model } from 'mongoose';

/** Atomic sequence generator used for human-friendly ticket numbers (TKT-1001, TKT-1002, ...). */
interface ICounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false },
);

export const Counter = model<ICounter>('Counter', counterSchema);

export async function nextSequence(name: string): Promise<number> {
  const counter = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  if (!counter) throw new Error(`Failed to increment counter "${name}"`);
  return counter.seq;
}
