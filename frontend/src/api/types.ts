export type Role = 'user' | 'admin';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketCategory = 'technical' | 'billing' | 'account' | 'feature_request' | 'general';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface UserSummary {
  id: string;
  name: string;
  email?: string;
  role?: Role;
}

export interface Ticket {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdBy: UserSummary;
  assignedTo: UserSummary | null;
  commentCount: number;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketInput {
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
}

export interface Comment {
  id: string;
  ticket: string;
  author: UserSummary;
  body: string;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  ticket: string;
  ticketNumber: string;
  actor: UserSummary;
  action: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  ticket: string | null;
  ticketNumber: string;
  type: string;
  message: string;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface TicketStats {
  total: number;
  byStatus: Record<TicketStatus, number>;
  byPriority: Record<TicketPriority, number>;
  byCategory: Record<TicketCategory, number>;
  unassigned: number;
  avgResolutionHours: number | null;
}

export interface TicketQuery {
  page?: number;
  limit?: number;
  status?: TicketStatus | '';
  priority?: TicketPriority | '';
  category?: TicketCategory | '';
  assignedTo?: string;
  createdBy?: string;
  q?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'priority' | 'title' | 'ticketNumber';
  order?: 'asc' | 'desc';
}
