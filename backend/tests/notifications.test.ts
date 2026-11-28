import { describe, expect, it } from 'vitest';
import { api, createAdmin, createTicketAs, createUser, setStatus } from './helpers.js';

async function setup() {
  const owner = await createUser();
  const admin = await createAdmin();
  const ticket = await createTicketAs(owner.auth);
  await setStatus(admin.auth, ticket.id, 'in_progress').expect(200);
  await setStatus(admin.auth, ticket.id, 'resolved').expect(200);
  return { owner, admin, ticket };
}

describe('Notifications API', () => {
  it('lists the current user notifications, newest first, with an unread count', async () => {
    const { owner, ticket } = await setup();

    const res = await api().get('/api/notifications').set(owner.auth).expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({ type: 'ticket.resolved', ticket: ticket.id, read: false });
    expect(res.body.meta).toMatchObject({ total: 2, unreadCount: 2 });
  });

  it('marks a single notification as read', async () => {
    const { owner } = await setup();
    const list = await api().get('/api/notifications').set(owner.auth).expect(200);
    const target = list.body.data[0];

    const res = await api().patch(`/api/notifications/${target.id}/read`).set(owner.auth).expect(200);
    expect(res.body.data).toMatchObject({ id: target.id, read: true, readAt: expect.any(String) });

    const unread = await api().get('/api/notifications?unread=true').set(owner.auth).expect(200);
    expect(unread.body.data).toHaveLength(1);
    expect(unread.body.meta.unreadCount).toBe(1);
  });

  it("cannot mark someone else's notification", async () => {
    const { owner, admin } = await setup();
    const adminList = await api().get('/api/notifications').set(admin.auth).expect(200);
    const adminNotification = adminList.body.data[0];

    await api().patch(`/api/notifications/${adminNotification.id}/read`).set(owner.auth).expect(404);
  });

  it('marks all notifications as read', async () => {
    const { owner } = await setup();
    const res = await api().patch('/api/notifications/read-all').set(owner.auth).expect(200);
    expect(res.body.data).toEqual({ updated: 2 });

    const after = await api().get('/api/notifications').set(owner.auth).expect(200);
    expect(after.body.meta.unreadCount).toBe(0);
  });

  it('requires authentication', async () => {
    await api().get('/api/notifications').expect(401);
  });
});
