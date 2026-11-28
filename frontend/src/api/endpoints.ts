import { apiRequest } from './client';
import type {
  ActivityEntry,
  AppNotification,
  Comment,
  Paginated,
  PaginationMeta,
  Ticket,
  TicketInput,
  TicketQuery,
  TicketStats,
  TicketStatus,
  User,
} from './types';

const paginated = async <T>(promise: Promise<{ data: T[]; meta: PaginationMeta }>): Promise<Paginated<T>> => {
  const { data, meta } = await promise;
  return { items: data, meta };
};

export const authApi = {
  me: async () => (await apiRequest<{ user: User }>('/auth/me')).data.user,
  login: async (email: string, password: string) =>
    (await apiRequest<{ user: User }>('/auth/login', { method: 'POST', body: { email, password } })).data.user,
  register: async (input: { name: string; email: string; password: string }) =>
    (await apiRequest<{ user: User }>('/auth/register', { method: 'POST', body: input })).data.user,
  logout: async () => {
    await apiRequest('/auth/logout', { method: 'POST' });
  },
};

export const ticketsApi = {
  list: (query: TicketQuery) => paginated(apiRequest<Ticket[], PaginationMeta>('/tickets', { query })),
  get: async (id: string) => (await apiRequest<Ticket>(`/tickets/${id}`)).data,
  create: async (input: TicketInput) => (await apiRequest<Ticket>('/tickets', { method: 'POST', body: input })).data,
  update: async (id: string, input: Partial<TicketInput> & { assignedTo?: string | null }) =>
    (await apiRequest<Ticket>(`/tickets/${id}`, { method: 'PATCH', body: input })).data,
  changeStatus: async (id: string, status: TicketStatus) =>
    (await apiRequest<Ticket>(`/tickets/${id}/status`, { method: 'PATCH', body: { status } })).data,
  remove: async (id: string) => {
    await apiRequest(`/tickets/${id}`, { method: 'DELETE' });
  },
  stats: async () => (await apiRequest<TicketStats>('/tickets/stats')).data,
  comments: async (id: string) => (await apiRequest<Comment[]>(`/tickets/${id}/comments`)).data,
  addComment: async (id: string, body: string) =>
    (await apiRequest<Comment>(`/tickets/${id}/comments`, { method: 'POST', body: { body } })).data,
  activity: async (id: string) => (await apiRequest<ActivityEntry[]>(`/tickets/${id}/activity`)).data,
};

export const notificationsApi = {
  list: async (query: { page?: number; limit?: number; unread?: boolean } = {}) => {
    const { data, meta } = await apiRequest<AppNotification[], PaginationMeta & { unreadCount: number }>(
      '/notifications',
      { query },
    );
    return { items: data, meta };
  },
  markRead: async (id: string) =>
    (await apiRequest<AppNotification>(`/notifications/${id}/read`, { method: 'PATCH' })).data,
  markAllRead: async () => {
    await apiRequest('/notifications/read-all', { method: 'PATCH' });
  },
};

export const adminApi = {
  users: (query: { role?: 'user' | 'admin'; q?: string; page?: number; limit?: number } = {}) =>
    paginated(apiRequest<User[], PaginationMeta>('/users', { query })),
  activity: (query: { page?: number; limit?: number } = {}) =>
    paginated(apiRequest<ActivityEntry[], PaginationMeta>('/activity', { query })),
};
