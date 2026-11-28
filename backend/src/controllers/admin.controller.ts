import type { Request, Response } from 'express';
import * as activityService from '../services/activity.service.js';
import * as userService from '../services/user.service.js';
import { sendSuccess } from '../utils/http.js';
import { listActivityQuerySchema, listUsersQuerySchema } from '../validators/misc.validators.js';

export async function listUsers(req: Request, res: Response) {
  const query = listUsersQuerySchema.parse(req.query);
  const { items, meta } = await userService.listUsers(query);
  sendSuccess(res, items, { meta: { ...meta } });
}

export async function listActivity(req: Request, res: Response) {
  const query = listActivityQuerySchema.parse(req.query);
  const { items, meta } = await activityService.listAllActivity(query);
  sendSuccess(res, items, { meta: { ...meta } });
}
