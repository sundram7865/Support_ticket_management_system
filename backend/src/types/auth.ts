import type { Role } from '../constants/roles.js';

/** The authenticated user attached to `req.user` by the `authenticate` middleware. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}
