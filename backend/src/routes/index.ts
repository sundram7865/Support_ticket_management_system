import { Router } from 'express';
import { isDatabaseConnected } from '../config/database.js';
import { authenticate } from '../middlewares/authenticate.js';
import { adminRoutes } from './admin.routes.js';
import { authRoutes } from './auth.routes.js';
import { notificationRoutes } from './notification.routes.js';
import { ticketRoutes } from './ticket.routes.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  const up = isDatabaseConnected();
  res.status(up ? 200 : 503).json({
    success: up,
    data: { status: up ? 'ok' : 'degraded', database: up ? 'up' : 'down', uptime: Math.round(process.uptime()) },
  });
});

apiRouter.use('/auth', authRoutes);
apiRouter.use('/tickets', authenticate, ticketRoutes);
apiRouter.use('/notifications', authenticate, notificationRoutes);
apiRouter.use(adminRoutes);
