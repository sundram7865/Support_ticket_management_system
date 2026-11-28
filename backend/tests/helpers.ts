import request from 'supertest';
import { createApp } from '../src/app.js';
import type { Role } from '../src/constants/roles.js';
import { User } from '../src/models/user.model.js';
import { signAccessToken } from '../src/utils/jwt.js';

export const app = createApp();
export const api = () => request(app);

export type AuthHeader = { Authorization: string };

let sequence = 0;

export async function createUser(
  overrides: Partial<{ name: string; email: string; password: string; role: Role }> = {},
) {
  sequence += 1;
  const user = await User.create({
    name: `Test User ${sequence}`,
    email: `user${sequence}.${Date.now()}@example.com`,
    password: 'Password123',
    role: 'user',
    ...overrides,
  });
  const token = signAccessToken({ sub: user.id as string, role: user.role });
  const auth: AuthHeader = { Authorization: `Bearer ${token}` };
  return { user, token, auth, id: user.id as string };
}

export const createAdmin = (overrides: Parameters<typeof createUser>[0] = {}) =>
  createUser({ name: `Admin ${sequence + 1}`, ...overrides, role: 'admin' });

export const validTicket = (overrides: Record<string, unknown> = {}) => ({
  title: 'Cannot log in to my account',
  description: 'I get an "invalid session" error every time I try to log in.',
  category: 'account',
  priority: 'medium',
  ...overrides,
});

export async function createTicketAs(auth: AuthHeader, overrides: Record<string, unknown> = {}) {
  const res = await api().post('/api/tickets').set(auth).send(validTicket(overrides)).expect(201);
  return res.body.data as { id: string; ticketNumber: string; status: string; [key: string]: unknown };
}

/** Returns the supertest request (not a promise) so callers can chain `.expect(...)`. */
export function setStatus(auth: AuthHeader, ticketId: string, status: string) {
  return api().patch(`/api/tickets/${ticketId}/status`).set(auth).send({ status });
}
