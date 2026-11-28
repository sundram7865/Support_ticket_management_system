import { env } from '../config/env.js';
import { ActivityLog } from '../models/activityLog.model.js';
import { Comment } from '../models/comment.model.js';
import { Counter } from '../models/counter.model.js';
import { Notification } from '../models/notification.model.js';
import { Ticket } from '../models/ticket.model.js';
import { User, type UserDocument } from '../models/user.model.js';
import { addComment } from '../services/comment.service.js';
import { changeTicketStatus, createTicket, updateTicket } from '../services/ticket.service.js';
import type { AuthUser } from '../types/auth.js';

export const DEMO_ACCOUNTS = {
  admin: {
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL ?? 'admin@helpdesk.com',
    password: env.ADMIN_PASSWORD ?? 'Admin@12345',
    role: 'admin',
  },
  agent: { name: 'Sarah Support', email: 'sarah@helpdesk.com', password: 'Admin@12345', role: 'admin' },
  john: { name: 'John Carter', email: 'john@example.com', password: 'User@12345', role: 'user' },
  priya: { name: 'Priya Sharma', email: 'priya@example.com', password: 'User@12345', role: 'user' },
} as const;

const asActor = (user: UserDocument): AuthUser => ({
  id: user.id as string,
  name: user.name,
  email: user.email,
  role: user.role,
});

/**
 * Wipes the database and creates demo users + tickets.
 * Everything goes through the service layer, so the activity log and notifications are
 * produced by the real event handlers — exactly like in normal use.
 */
export async function seedDatabase(): Promise<void> {
  await Promise.all([
    ActivityLog.deleteMany({}),
    Comment.deleteMany({}),
    Counter.deleteMany({}),
    Notification.deleteMany({}),
    Ticket.deleteMany({}),
    User.deleteMany({}),
  ]);

  const [admin, agent, john, priya] = (
    await Promise.all(Object.values(DEMO_ACCOUNTS).map((account) => User.create(account)))
  ).map(asActor) as [AuthUser, AuthUser, AuthUser, AuthUser];

  // 1. Full lifecycle: created → assigned → in progress → conversation → resolved
  const passwordReset = await createTicket(john, {
    title: 'Unable to reset my password',
    description:
      'I requested a password reset link three times but the email never arrives. I checked my spam folder too.',
    category: 'account',
    priority: 'high',
  });
  await updateTicket(admin, passwordReset.id, { assignedTo: agent.id });
  await changeTicketStatus(agent, passwordReset.id, { status: 'in_progress' });
  await addComment(agent, passwordReset.id, {
    body: 'Thanks for reporting this, John. Our email provider was blocking your domain — we have whitelisted it. Could you try again?',
  });
  await addComment(john, passwordReset.id, { body: 'It worked, I received the email and reset my password. Thank you!' });
  await changeTicketStatus(agent, passwordReset.id, { status: 'resolved' });

  // 2. Urgent billing issue being worked on
  const doubleCharge = await createTicket(john, {
    title: 'Charged twice for my monthly subscription',
    description:
      'My card statement shows two charges of $29.99 on the 1st of this month. Please refund the duplicate payment.',
    category: 'billing',
    priority: 'urgent',
  });
  await updateTicket(admin, doubleCharge.id, { assignedTo: admin.id });
  await changeTicketStatus(admin, doubleCharge.id, { status: 'in_progress' });
  await addComment(admin, doubleCharge.id, {
    body: 'We can see the duplicate transaction. A refund has been initiated and should appear within 5–7 business days.',
  });

  // 3. Open feature request (still editable by the owner)
  await createTicket(john, {
    title: 'Add dark mode to the dashboard',
    description: 'Working late at night is hard on the eyes. A dark theme for the dashboard would be really helpful.',
    category: 'feature_request',
    priority: 'low',
  });

  // 4. Open technical issue with a follow-up from the user
  const upload = await createTicket(priya, {
    title: 'Cannot upload a profile picture',
    description: 'Uploading a 2MB PNG shows "Something went wrong". I tried Chrome and Firefox with the same result.',
    category: 'technical',
    priority: 'medium',
  });
  await addComment(priya, upload.id, { body: 'Smaller JPG files (around 200KB) do upload correctly.' });

  // 5. Resolved and closed
  const address = await createTicket(priya, {
    title: 'Update the billing address on my invoices',
    description: 'Our company moved offices. Please update the billing address to 221B Baker Street, London.',
    category: 'billing',
    priority: 'low',
  });
  await changeTicketStatus(agent, address.id, { status: 'resolved' });
  await changeTicketStatus(agent, address.id, { status: 'closed' });

  // 6. Urgent, assigned, in progress
  const crash = await createTicket(priya, {
    title: 'Mobile app crashes on startup',
    description: 'Since the latest update (v3.2.0) the Android app closes immediately after the splash screen.',
    category: 'technical',
    priority: 'urgent',
  });
  await updateTicket(admin, crash.id, { assignedTo: agent.id });
  await changeTicketStatus(agent, crash.id, { status: 'in_progress' });

  // 7. Quick question answered and resolved
  const exportData = await createTicket(john, {
    title: 'How do I export my account data?',
    description: 'I would like to download all of my data for our yearly audit. Is there an export option?',
    category: 'general',
    priority: 'medium',
  });
  await addComment(admin, exportData.id, {
    body: 'You can export everything from Settings → Privacy → Export data. The file is emailed to you within a few minutes.',
  });
  await changeTicketStatus(admin, exportData.id, { status: 'resolved' });
}
