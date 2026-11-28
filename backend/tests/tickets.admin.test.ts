import { describe, expect, it } from 'vitest';
import { api, createAdmin, createTicketAs, createUser, setStatus } from './helpers.js';

describe('Tickets — as an admin', () => {
  it('lists tickets from every user', async () => {
    const admin = await createAdmin();
    const alice = await createUser();
    const bob = await createUser();
    await createTicketAs(alice.auth);
    await createTicketAs(bob.auth);

    const res = await api().get('/api/tickets').set(admin.auth).expect(200);
    expect(res.body.meta.total).toBe(2);
    const owners = res.body.data.map((t: { createdBy: { id: string } }) => t.createdBy.id);
    expect(owners).toEqual(expect.arrayContaining([alice.id, bob.id]));
  });

  it('filters by status, priority, owner and assignee', async () => {
    const admin = await createAdmin();
    const alice = await createUser();
    const bob = await createUser();
    const urgent = await createTicketAs(alice.auth, { priority: 'urgent' });
    await createTicketAs(alice.auth, { priority: 'low' });
    await createTicketAs(bob.auth, { priority: 'urgent' });
    await setStatus(admin.auth, urgent.id, 'in_progress').expect(200);
    await api().patch(`/api/tickets/${urgent.id}`).set(admin.auth).send({ assignedTo: admin.id }).expect(200);

    const get = async (query: string) =>
      (await api().get(`/api/tickets?${query}`).set(admin.auth).expect(200)).body.data as Array<{ id: string }>;

    expect(await get('status=in_progress')).toHaveLength(1);
    expect(await get('priority=urgent')).toHaveLength(2);
    expect(await get('status=open&priority=urgent')).toHaveLength(1);
    expect(await get(`createdBy=${alice.id}`)).toHaveLength(2);
    expect((await get(`assignedTo=${admin.id}`)).map((t) => t.id)).toEqual([urgent.id]);
    expect(await get('assignedTo=unassigned')).toHaveLength(2);
  });

  it('views any ticket', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const ticket = await createTicketAs(user.auth);
    await api().get(`/api/tickets/${ticket.id}`).set(admin.auth).expect(200);
  });

  describe('status workflow', () => {
    it('moves a ticket through its lifecycle and tracks timestamps', async () => {
      const admin = await createAdmin();
      const user = await createUser();
      const ticket = await createTicketAs(user.auth);

      const inProgress = await setStatus(admin.auth, ticket.id, 'in_progress').expect(200);
      expect(inProgress.body.data.status).toBe('in_progress');

      const resolved = await setStatus(admin.auth, ticket.id, 'resolved').expect(200);
      expect(resolved.body.data.resolvedAt).toEqual(expect.any(String));

      const closed = await setStatus(admin.auth, ticket.id, 'closed').expect(200);
      expect(closed.body.data.closedAt).toEqual(expect.any(String));
      expect(closed.body.data.resolvedAt).toEqual(resolved.body.data.resolvedAt);

      const reopened = await setStatus(admin.auth, ticket.id, 'open').expect(200);
      expect(reopened.body.data).toMatchObject({ status: 'open', resolvedAt: null, closedAt: null });
    });

    it('rejects transitions that are not allowed', async () => {
      const admin = await createAdmin();
      const user = await createUser();
      const ticket = await createTicketAs(user.auth);
      await setStatus(admin.auth, ticket.id, 'closed').expect(200);

      const res = await setStatus(admin.auth, ticket.id, 'resolved').expect(409);
      expect(res.body.error).toEqual({
        code: 'INVALID_STATUS_TRANSITION',
        message: 'Cannot change status from Closed to Resolved',
      });
    });

    it('rejects setting the current status again', async () => {
      const admin = await createAdmin();
      const user = await createUser();
      const ticket = await createTicketAs(user.auth);
      const res = await setStatus(admin.auth, ticket.id, 'open').expect(409);
      expect(res.body.error.code).toBe('STATUS_UNCHANGED');
    });

    it('validates the status value', async () => {
      const admin = await createAdmin();
      const user = await createUser();
      const ticket = await createTicketAs(user.auth);
      await setStatus(admin.auth, ticket.id, 'done').expect(400);
    });

    it('returns 404 for a ticket that does not exist', async () => {
      const admin = await createAdmin();
      await setStatus(admin.auth, '64b7f9f9f9f9f9f9f9f9f9f9', 'closed').expect(404);
    });
  });

  it('updates the priority of any ticket, whatever its status', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const ticket = await createTicketAs(user.auth, { priority: 'low' });
    await setStatus(admin.auth, ticket.id, 'in_progress').expect(200);

    const res = await api().patch(`/api/tickets/${ticket.id}`).set(admin.auth).send({ priority: 'urgent' }).expect(200);
    expect(res.body.data.priority).toBe('urgent');
  });

  it('assigns and unassigns tickets to administrators only', async () => {
    const admin = await createAdmin();
    const agent = await createAdmin();
    const user = await createUser();
    const ticket = await createTicketAs(user.auth);

    const assigned = await api()
      .patch(`/api/tickets/${ticket.id}`)
      .set(admin.auth)
      .send({ assignedTo: agent.id })
      .expect(200);
    expect(assigned.body.data.assignedTo).toMatchObject({ id: agent.id, name: agent.user.name });

    const invalid = await api()
      .patch(`/api/tickets/${ticket.id}`)
      .set(admin.auth)
      .send({ assignedTo: user.id })
      .expect(400);
    expect(invalid.body.error.code).toBe('INVALID_ASSIGNEE');

    const unassigned = await api()
      .patch(`/api/tickets/${ticket.id}`)
      .set(admin.auth)
      .send({ assignedTo: null })
      .expect(200);
    expect(unassigned.body.data.assignedTo).toBeNull();
  });

  it('deletes any ticket regardless of status', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const ticket = await createTicketAs(user.auth);
    await setStatus(admin.auth, ticket.id, 'in_progress').expect(200);

    await api().delete(`/api/tickets/${ticket.id}`).set(admin.auth).expect(204);
    await api().get(`/api/tickets/${ticket.id}`).set(admin.auth).expect(404);
  });

  it('returns system-wide dashboard stats', async () => {
    const admin = await createAdmin();
    const alice = await createUser();
    const bob = await createUser();
    const first = await createTicketAs(alice.auth, { category: 'billing', priority: 'urgent' });
    await createTicketAs(bob.auth, { category: 'technical' });
    await setStatus(admin.auth, first.id, 'resolved').expect(200);

    const res = await api().get('/api/tickets/stats').set(admin.auth).expect(200);
    expect(res.body.data).toMatchObject({
      total: 2,
      byStatus: { open: 1, in_progress: 0, resolved: 1, closed: 0 },
      byPriority: { low: 0, medium: 1, high: 0, urgent: 1 },
      byCategory: { billing: 1, technical: 1, account: 0, feature_request: 0, general: 0 },
      unassigned: 1,
    });
    expect(res.body.data.avgResolutionHours).toEqual(expect.any(Number));
  });
});

describe('Admin-only endpoints', () => {
  it('lists users with role filter and search (admin only)', async () => {
    const admin = await createAdmin({ name: 'Zara Admin' });
    await createUser({ name: 'Regular Rita' });

    const all = await api().get('/api/users').set(admin.auth).expect(200);
    expect(all.body.meta.total).toBe(2);
    expect(all.body.data[0]).not.toHaveProperty('password');

    const admins = await api().get('/api/users?role=admin').set(admin.auth).expect(200);
    expect(admins.body.data.map((u: { name: string }) => u.name)).toEqual(['Zara Admin']);

    const search = await api().get('/api/users?q=rita').set(admin.auth).expect(200);
    expect(search.body.data).toHaveLength(1);
  });

  it('forbids regular users from admin endpoints', async () => {
    const user = await createUser();
    for (const path of ['/api/users', '/api/activity']) {
      const res = await api().get(path).set(user.auth).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });
});
