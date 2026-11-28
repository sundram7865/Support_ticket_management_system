import { describe, expect, it } from 'vitest';
import { Comment } from '../src/models/comment.model.js';
import { api, createAdmin, createTicketAs, createUser, setStatus, validTicket } from './helpers.js';

describe('Tickets — as a regular user', () => {
  it('requires authentication', async () => {
    await api().get('/api/tickets').expect(401);
    await api().post('/api/tickets').send(validTicket()).expect(401);
  });

  describe('create', () => {
    it('creates an open ticket owned by the current user', async () => {
      const { auth, user } = await createUser();
      const res = await api()
        .post('/api/tickets')
        .set(auth)
        .send({ title: '  Printer is on fire  ', description: 'Smoke is coming out of the office printer.', category: 'technical' })
        .expect(201);

      expect(res.body.data).toMatchObject({
        ticketNumber: 'TKT-1001',
        title: 'Printer is on fire',
        category: 'technical',
        priority: 'medium',
        status: 'open',
        assignedTo: null,
        commentCount: 0,
        resolvedAt: null,
        createdBy: { id: user.id, name: user.name, email: user.email },
      });
      expect(res.body.data).not.toHaveProperty('priorityRank');
      expect(res.body.data).not.toHaveProperty('__v');
    });

    it('generates sequential ticket numbers', async () => {
      const { auth } = await createUser();
      const first = await createTicketAs(auth);
      const second = await createTicketAs(auth);
      expect([first.ticketNumber, second.ticketNumber]).toEqual(['TKT-1001', 'TKT-1002']);
    });

    it('validates required fields and enums', async () => {
      const { auth } = await createUser();
      const res = await api()
        .post('/api/tickets')
        .set(auth)
        .send({ title: 'Hey', category: 'random', priority: 'whenever' })
        .expect(400);

      const fields = res.body.error.details.map((d: { field: string }) => d.field);
      expect(fields).toEqual(expect.arrayContaining(['title', 'description', 'category', 'priority']));
    });

    it('rejects attempts to set server-controlled fields such as status', async () => {
      const { auth } = await createUser();
      const res = await api()
        .post('/api/tickets')
        .set(auth)
        .send(validTicket({ status: 'resolved' }))
        .expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('list & view', () => {
    it('only lists tickets created by the current user', async () => {
      const alice = await createUser();
      const bob = await createUser();
      await createTicketAs(alice.auth, { title: 'Alice ticket one' });
      await createTicketAs(alice.auth, { title: 'Alice ticket two' });
      await createTicketAs(bob.auth, { title: 'Bob ticket only' });

      const res = await api().get('/api/tickets').set(alice.auth).expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data.every((t: { createdBy: { id: string } }) => t.createdBy.id === alice.id)).toBe(true);
      expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
    });

    it('cannot widen the scope with the createdBy filter', async () => {
      const alice = await createUser();
      const bob = await createUser();
      await createTicketAs(bob.auth);
      const res = await api().get(`/api/tickets?createdBy=${bob.id}`).set(alice.auth).expect(200);
      expect(res.body.data).toHaveLength(0);
    });

    it('paginates results', async () => {
      const { auth } = await createUser();
      for (let i = 1; i <= 5; i += 1) await createTicketAs(auth, { title: `Paginated ticket ${i}` });

      const res = await api().get('/api/tickets?page=2&limit=2').set(auth).expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3 });
    });

    it('filters by status, priority and category and searches by text', async () => {
      const { auth } = await createUser();
      await createTicketAs(auth, { title: 'Refund my last invoice', category: 'billing', priority: 'high' });
      await createTicketAs(auth, { title: 'App crashes on launch', category: 'technical', priority: 'urgent' });
      await createTicketAs(auth, { title: 'Change my username', category: 'account', priority: 'low' });

      const byPriority = await api().get('/api/tickets?priority=urgent').set(auth).expect(200);
      expect(byPriority.body.data.map((t: { title: string }) => t.title)).toEqual(['App crashes on launch']);

      const byCategory = await api().get('/api/tickets?category=billing&status=open').set(auth).expect(200);
      expect(byCategory.body.data).toHaveLength(1);

      const search = await api().get('/api/tickets?q=crash').set(auth).expect(200);
      expect(search.body.data).toHaveLength(1);

      const byNumber = await api().get('/api/tickets?q=TKT-1003').set(auth).expect(200);
      expect(byNumber.body.data[0].title).toBe('Change my username');

      const regexSafe = await api().get('/api/tickets?q=.*').set(auth).expect(200);
      expect(regexSafe.body.data).toHaveLength(0);
    });

    it('sorts by priority (urgency) and by title', async () => {
      const { auth } = await createUser();
      await createTicketAs(auth, { title: 'Bravo medium', priority: 'medium' });
      await createTicketAs(auth, { title: 'Alpha urgent', priority: 'urgent' });
      await createTicketAs(auth, { title: 'Charlie low', priority: 'low' });

      const byPriority = await api().get('/api/tickets?sortBy=priority&order=desc').set(auth).expect(200);
      expect(byPriority.body.data.map((t: { priority: string }) => t.priority)).toEqual(['urgent', 'medium', 'low']);

      const byTitle = await api().get('/api/tickets?sortBy=title&order=asc').set(auth).expect(200);
      expect(byTitle.body.data[0].title).toBe('Alpha urgent');
    });

    it('rejects invalid query parameters', async () => {
      const { auth } = await createUser();
      const res = await api().get('/api/tickets?status=done&limit=1000').set(auth).expect(400);
      const fields = res.body.error.details.map((d: { field: string }) => d.field);
      expect(fields).toEqual(expect.arrayContaining(['status', 'limit']));
    });

    it('returns a single own ticket', async () => {
      const { auth } = await createUser();
      const ticket = await createTicketAs(auth);
      const res = await api().get(`/api/tickets/${ticket.id}`).set(auth).expect(200);
      expect(res.body.data.id).toBe(ticket.id);
    });

    it("returns 404 for another user's ticket (does not leak its existence)", async () => {
      const alice = await createUser();
      const bob = await createUser();
      const ticket = await createTicketAs(bob.auth);
      const res = await api().get(`/api/tickets/${ticket.id}`).set(alice.auth).expect(404);
      expect(res.body.error.code).toBe('TICKET_NOT_FOUND');
    });

    it('returns 400 for malformed ids', async () => {
      const { auth } = await createUser();
      const res = await api().get('/api/tickets/not-an-id').set(auth).expect(400);
      expect(res.body.error.details[0].field).toBe('id');
    });
  });

  describe('update', () => {
    it('lets the owner edit an open ticket', async () => {
      const { auth } = await createUser();
      const ticket = await createTicketAs(auth);
      const res = await api()
        .patch(`/api/tickets/${ticket.id}`)
        .set(auth)
        .send({ title: 'Updated ticket title', priority: 'high' })
        .expect(200);
      expect(res.body.data).toMatchObject({ title: 'Updated ticket title', priority: 'high', status: 'open' });
    });

    it('locks the ticket once support has started working on it', async () => {
      const { auth } = await createUser();
      const admin = await createAdmin();
      const ticket = await createTicketAs(auth);
      await setStatus(admin.auth, ticket.id, 'in_progress').expect(200);

      const res = await api().patch(`/api/tickets/${ticket.id}`).set(auth).send({ title: 'Too late to edit' }).expect(409);
      expect(res.body.error.code).toBe('TICKET_LOCKED');
    });

    it('does not let users assign tickets', async () => {
      const { auth } = await createUser();
      const admin = await createAdmin();
      const ticket = await createTicketAs(auth);
      await api().patch(`/api/tickets/${ticket.id}`).set(auth).send({ assignedTo: admin.id }).expect(403);
    });

    it('does not let users change the status', async () => {
      const { auth } = await createUser();
      const ticket = await createTicketAs(auth);
      await api().patch(`/api/tickets/${ticket.id}`).set(auth).send({ status: 'closed' }).expect(400);
      const res = await setStatus(auth, ticket.id, 'closed').expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it("cannot edit another user's ticket", async () => {
      const alice = await createUser();
      const bob = await createUser();
      const ticket = await createTicketAs(bob.auth);
      await api().patch(`/api/tickets/${ticket.id}`).set(alice.auth).send({ title: 'Hijacked ticket' }).expect(404);
    });

    it('rejects an empty update', async () => {
      const { auth } = await createUser();
      const ticket = await createTicketAs(auth);
      const res = await api().patch(`/api/tickets/${ticket.id}`).set(auth).send({}).expect(400);
      expect(res.body.error.details[0].message).toBe('Provide at least one field to update');
    });
  });

  describe('delete', () => {
    it('lets the owner delete an open ticket and removes its comments', async () => {
      const { auth } = await createUser();
      const ticket = await createTicketAs(auth);
      await api().post(`/api/tickets/${ticket.id}/comments`).set(auth).send({ body: 'Some extra details' }).expect(201);

      await api().delete(`/api/tickets/${ticket.id}`).set(auth).expect(204);
      await api().get(`/api/tickets/${ticket.id}`).set(auth).expect(404);
      expect(await Comment.countDocuments({ ticket: ticket.id })).toBe(0);
    });

    it('prevents deleting a ticket that is no longer open', async () => {
      const { auth } = await createUser();
      const admin = await createAdmin();
      const ticket = await createTicketAs(auth);
      await setStatus(admin.auth, ticket.id, 'resolved').expect(200);

      const res = await api().delete(`/api/tickets/${ticket.id}`).set(auth).expect(409);
      expect(res.body.error.code).toBe('TICKET_LOCKED');
    });

    it("cannot delete another user's ticket", async () => {
      const alice = await createUser();
      const bob = await createUser();
      const ticket = await createTicketAs(bob.auth);
      await api().delete(`/api/tickets/${ticket.id}`).set(alice.auth).expect(404);
    });
  });

  it('returns dashboard stats scoped to the current user', async () => {
    const alice = await createUser();
    const bob = await createUser();
    await createTicketAs(alice.auth, { priority: 'high' });
    await createTicketAs(bob.auth);
    await createTicketAs(bob.auth);

    const res = await api().get('/api/tickets/stats').set(alice.auth).expect(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.byStatus).toEqual({ open: 1, in_progress: 0, resolved: 0, closed: 0 });
    expect(res.body.data.byPriority.high).toBe(1);
  });
});
