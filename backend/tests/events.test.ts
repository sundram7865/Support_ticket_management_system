import { describe, expect, it, vi } from 'vitest';
import { eventBus } from '../src/events/eventBus.js';
import { EVENTS } from '../src/events/types.js';
import { ActivityLog } from '../src/models/activityLog.model.js';
import { Notification } from '../src/models/notification.model.js';
import { mailService } from '../src/services/mail.service.js';
import { api, createAdmin, createTicketAs, createUser, setStatus } from './helpers.js';

async function notificationsFor(userId: string) {
  return Notification.find({ recipient: userId }).sort({ createdAt: 1, _id: 1 }).lean();
}

describe('Event-driven workflow', () => {
  describe('activity log', () => {
    it('records every event of a ticket lifecycle', async () => {
      const owner = await createUser({ name: 'Olivia' });
      const admin = await createAdmin({ name: 'Adam' });
      const ticket = await createTicketAs(owner.auth);

      await api().patch(`/api/tickets/${ticket.id}`).set(owner.auth).send({ priority: 'high' }).expect(200);
      await api().patch(`/api/tickets/${ticket.id}`).set(admin.auth).send({ assignedTo: admin.id }).expect(200);
      await setStatus(admin.auth, ticket.id, 'in_progress').expect(200);
      await api().post(`/api/tickets/${ticket.id}/comments`).set(admin.auth).send({ body: 'Fixed it' }).expect(201);
      await setStatus(admin.auth, ticket.id, 'resolved').expect(200);

      const res = await api().get(`/api/tickets/${ticket.id}/activity`).set(owner.auth).expect(200);
      const timeline = [...res.body.data].reverse(); // API returns newest first

      expect(timeline.map((entry: { action: string }) => entry.action)).toEqual([
        EVENTS.TICKET_CREATED,
        EVENTS.TICKET_UPDATED,
        EVENTS.TICKET_ASSIGNED,
        EVENTS.TICKET_STATUS_CHANGED,
        EVENTS.COMMENT_ADDED,
        EVENTS.TICKET_STATUS_CHANGED,
        EVENTS.TICKET_RESOLVED,
      ]);
      expect(timeline.map((entry: { message: string }) => entry.message)).toEqual([
        'Olivia created the ticket',
        'Olivia updated priority',
        'Adam assigned the ticket to Adam',
        'Adam changed the status from Open to In Progress',
        'Adam added a comment',
        'Adam changed the status from In Progress to Resolved',
        'Adam marked the ticket as resolved',
      ]);
      expect(timeline[1].metadata).toEqual({ changes: { priority: { from: 'medium', to: 'high' } } });
      expect(timeline[0].actor).toMatchObject({ id: owner.id, name: 'Olivia', role: 'user' });
    });

    it('keeps the audit trail when a ticket is deleted', async () => {
      const owner = await createUser();
      const ticket = await createTicketAs(owner.auth);
      await api().delete(`/api/tickets/${ticket.id}`).set(owner.auth).expect(204);

      const logs = await ActivityLog.find({ ticket: ticket.id }).sort({ createdAt: 1, _id: 1 }).lean();
      expect(logs.map((log) => log.action)).toEqual([EVENTS.TICKET_CREATED, EVENTS.TICKET_DELETED]);
      expect(logs[1]?.ticketNumber).toBe(ticket.ticketNumber);
    });

    it('exposes a global, paginated activity feed to admins', async () => {
      const owner = await createUser();
      const admin = await createAdmin();
      await createTicketAs(owner.auth);
      await createTicketAs(owner.auth);

      const res = await api().get('/api/activity?limit=1').set(admin.auth).expect(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.meta).toMatchObject({ total: 2, totalPages: 2 });
      expect(res.body.data[0].ticketNumber).toBe('TKT-1002');
    });

    it("hides another user's ticket timeline", async () => {
      const owner = await createUser();
      const stranger = await createUser();
      const ticket = await createTicketAs(owner.auth);
      await api().get(`/api/tickets/${ticket.id}/activity`).set(stranger.auth).expect(404);
    });
  });

  describe('notifications', () => {
    it('notifies every admin when a ticket is created', async () => {
      const owner = await createUser({ name: 'Olivia' });
      const adminA = await createAdmin();
      const adminB = await createAdmin();
      const ticket = await createTicketAs(owner.auth, { title: 'VPN keeps disconnecting', priority: 'high' });

      for (const admin of [adminA, adminB]) {
        const [notification] = await notificationsFor(admin.id);
        expect(notification).toMatchObject({
          type: EVENTS.TICKET_CREATED,
          ticketNumber: ticket.ticketNumber,
          read: false,
          message: `New high priority ticket ${ticket.ticketNumber} from Olivia: "VPN keeps disconnecting"`,
        });
      }
      expect(await notificationsFor(owner.id)).toHaveLength(0);
    });

    it('notifies the owner about status changes, with a single notification on resolution', async () => {
      const owner = await createUser();
      const admin = await createAdmin();
      const ticket = await createTicketAs(owner.auth);

      await setStatus(admin.auth, ticket.id, 'in_progress').expect(200);
      await setStatus(admin.auth, ticket.id, 'resolved').expect(200);

      const notifications = await notificationsFor(owner.id);
      expect(notifications.map((n) => n.type)).toEqual([EVENTS.TICKET_STATUS_CHANGED, EVENTS.TICKET_RESOLVED]);
      expect(notifications[0]?.message).toBe(`Your ticket ${ticket.ticketNumber} moved from Open to In Progress`);
    });

    it('routes comment notifications between owner and support', async () => {
      const owner = await createUser();
      const adminA = await createAdmin();
      const adminB = await createAdmin();
      const ticket = await createTicketAs(owner.auth);
      await Notification.deleteMany({}); // ignore the "ticket created" notifications

      // Unassigned ticket: an owner comment reaches every admin.
      await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send({ body: 'Any update?' }).expect(201);
      expect(await notificationsFor(adminA.id)).toHaveLength(1);
      expect(await notificationsFor(adminB.id)).toHaveLength(1);

      // Once assigned, only the assignee hears about owner comments.
      await api().patch(`/api/tickets/${ticket.id}`).set(adminA.auth).send({ assignedTo: adminB.id }).expect(200);
      await Notification.deleteMany({});
      await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send({ body: 'Hello again' }).expect(201);
      expect(await notificationsFor(adminA.id)).toHaveLength(0);
      expect(await notificationsFor(adminB.id)).toHaveLength(1);

      // An admin reply reaches the owner (and the assignee, if someone else replied).
      await Notification.deleteMany({});
      await api().post(`/api/tickets/${ticket.id}/comments`).set(adminA.auth).send({ body: 'Fix deployed' }).expect(201);
      const ownerNotifications = await notificationsFor(owner.id);
      expect(ownerNotifications).toHaveLength(1);
      expect(ownerNotifications[0]?.message).toMatch(/commented on TKT-1001: "Fix deployed"/);
      expect(await notificationsFor(adminB.id)).toHaveLength(1);
      expect(await notificationsFor(adminA.id)).toHaveLength(0);
    });

    it('notifies the assignee and the owner when a ticket is assigned', async () => {
      const owner = await createUser();
      const admin = await createAdmin();
      const agent = await createAdmin({ name: 'Agent Smith' });
      const ticket = await createTicketAs(owner.auth);
      await Notification.deleteMany({});

      await api().patch(`/api/tickets/${ticket.id}`).set(admin.auth).send({ assignedTo: agent.id }).expect(200);

      expect((await notificationsFor(agent.id)).map((n) => n.message)).toEqual([
        `You have been assigned ticket ${ticket.ticketNumber}: "Cannot log in to my account"`,
      ]);
      expect((await notificationsFor(owner.id)).map((n) => n.message)).toEqual([
        `Your ticket ${ticket.ticketNumber} has been assigned to Agent Smith`,
      ]);
      expect(await notificationsFor(admin.id)).toHaveLength(0);
    });

    it('tells the owner when an admin deletes their ticket', async () => {
      const owner = await createUser();
      const admin = await createAdmin();
      const ticket = await createTicketAs(owner.auth);
      await api().delete(`/api/tickets/${ticket.id}`).set(admin.auth).expect(204);

      const [notification] = await notificationsFor(owner.id);
      expect(notification).toMatchObject({ type: EVENTS.TICKET_DELETED, ticket: null });
    });
  });

  describe('email notifications', () => {
    it('emails the owner on creation, status changes and support replies', async () => {
      const send = vi.spyOn(mailService, 'send').mockResolvedValue();
      const owner = await createUser({ email: 'owner@example.com' });
      const admin = await createAdmin();
      const ticket = await createTicketAs(owner.auth);

      await setStatus(admin.auth, ticket.id, 'resolved').expect(200);
      await api().post(`/api/tickets/${ticket.id}/comments`).set(admin.auth).send({ body: 'All done!' }).expect(201);
      await api().post(`/api/tickets/${ticket.id}/comments`).set(owner.auth).send({ body: 'Thanks!' }).expect(201);

      const subjects = send.mock.calls.map(([message]) => message.subject);
      expect(subjects).toEqual([
        `[${ticket.ticketNumber}] We received your support request`,
        `[${ticket.ticketNumber}] Status changed to Resolved`,
        `[${ticket.ticketNumber}] New reply from support`,
      ]);
      expect(send.mock.calls.every(([message]) => message.to === 'owner@example.com')).toBe(true);
    });

    it('never fails the request when sending email fails', async () => {
      vi.spyOn(mailService, 'send').mockRejectedValue(new Error('SMTP down'));
      const owner = await createUser();
      await createTicketAs(owner.auth);
    });
  });

  it('isolates failing handlers: the request and other handlers still succeed', async () => {
    const unsubscribe = eventBus.on(EVENTS.TICKET_CREATED, () => {
      throw new Error('Handler exploded');
    });
    try {
      const owner = await createUser();
      const ticket = await createTicketAs(owner.auth);
      expect(await ActivityLog.countDocuments({ ticket: ticket.id })).toBe(1);
    } finally {
      unsubscribe();
    }
  });
});
