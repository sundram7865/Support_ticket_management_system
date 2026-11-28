import { describe, expect, it } from 'vitest';
import { api, createAdmin, createTicketAs, createUser, setStatus } from './helpers.js';

const comment = (body: string) => ({ body });

describe('Comments', () => {
  it('lets the owner comment and lists the thread chronologically with authors', async () => {
    const owner = await createUser({ name: 'Olivia Owner' });
    const admin = await createAdmin({ name: 'Adam Admin' });
    const ticket = await createTicketAs(owner.auth);

    const created = await api()
      .post(`/api/tickets/${ticket.id}/comments`)
      .set(owner.auth)
      .send(comment('  Here is a screenshot of the error.  '))
      .expect(201);
    expect(created.body.data).toMatchObject({
      ticket: ticket.id,
      body: 'Here is a screenshot of the error.',
      author: { id: owner.id, name: 'Olivia Owner', role: 'user' },
    });

    await api().post(`/api/tickets/${ticket.id}/comments`).set(admin.auth).send(comment('Thanks, looking into it.')).expect(201);

    const thread = await api().get(`/api/tickets/${ticket.id}/comments`).set(owner.auth).expect(200);
    expect(thread.body.data.map((c: { author: { name: string } }) => c.author.name)).toEqual([
      'Olivia Owner',
      'Adam Admin',
    ]);
    expect(thread.body.data[1].author.role).toBe('admin');
  });

  it('keeps the ticket comment count in sync', async () => {
    const owner = await createUser();
    const ticket = await createTicketAs(owner.auth);
    await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send(comment('First')).expect(201);
    await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send(comment('Second')).expect(201);

    const res = await api().get(`/api/tickets/${ticket.id}`).set(owner.auth).expect(200);
    expect(res.body.data.commentCount).toBe(2);
  });

  it('lets admins respond to any ticket', async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const ticket = await createTicketAs(owner.auth);
    await api().post(`/api/tickets/${ticket.id}/comments`).set(admin.auth).send(comment('We are on it.')).expect(201);
    await api().get(`/api/tickets/${ticket.id}/comments`).set(admin.auth).expect(200);
  });

  it("prevents other users from reading or commenting on someone else's ticket", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const ticket = await createTicketAs(owner.auth);

    await api().get(`/api/tickets/${ticket.id}/comments`).set(stranger.auth).expect(404);
    await api().post(`/api/tickets/${ticket.id}/comments`).set(stranger.auth).send(comment('Sneaky')).expect(404);
  });

  it('validates the comment body', async () => {
    const owner = await createUser();
    const ticket = await createTicketAs(owner.auth);

    const empty = await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send(comment('   ')).expect(400);
    expect(empty.body.error.details[0]).toEqual({ field: 'body', message: 'Comment cannot be empty' });

    await api()
      .post(`/api/tickets/${ticket.id}/comments`)
      .set(owner.auth)
      .send(comment('x'.repeat(2001)))
      .expect(400);
  });

  it('blocks new comments on closed tickets until they are reopened', async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const ticket = await createTicketAs(owner.auth);
    await setStatus(admin.auth, ticket.id, 'closed').expect(200);

    const res = await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send(comment('Hello?')).expect(409);
    expect(res.body.error.code).toBe('TICKET_CLOSED');

    await setStatus(admin.auth, ticket.id, 'open').expect(200);
    await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send(comment('Still broken')).expect(201);
  });

  it('allows comments on resolved tickets (e.g. "the issue is back")', async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const ticket = await createTicketAs(owner.auth);
    await setStatus(admin.auth, ticket.id, 'resolved').expect(200);
    await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send(comment('It happened again')).expect(201);
  });
});
