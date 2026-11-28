import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Ticket } from '../src/models/ticket.model.js';
import { User } from '../src/models/user.model.js';
import { createTicketAs, createUser } from './helpers.js';

describe('Models', () => {
  it('rejects stale concurrent saves of a ticket (optimistic concurrency)', async () => {
    const { auth } = await createUser();
    const { id } = await createTicketAs(auth);

    const first = await Ticket.findById(id).orFail();
    const second = await Ticket.findById(id).orFail();

    first.priority = 'high';
    await first.save();

    second.priority = 'low';
    await expect(second.save()).rejects.toBeInstanceOf(mongoose.Error.VersionError);
  });

  it('keeps priorityRank in sync with priority for sorting', async () => {
    const { auth } = await createUser();
    const { id } = await createTicketAs(auth, { priority: 'urgent' });
    const ticket = await Ticket.findById(id).orFail();
    expect(ticket.priorityRank).toBe(4);

    ticket.priority = 'low';
    await ticket.save();
    expect(ticket.priorityRank).toBe(1);
  });

  it('never selects the password hash by default', async () => {
    const { user } = await createUser();
    const reloaded = await User.findById(user.id).orFail();
    expect(reloaded.password).toBeUndefined();
    expect(JSON.stringify(reloaded)).not.toContain('password');
  });

  it('enforces unique emails at the database level', async () => {
    await createUser({ email: 'dupe@example.com' });
    await expect(
      User.create({ name: 'Dupe Two', email: 'DUPE@example.com', password: 'Password123' }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
