import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { apiLimiter } from './middlewares/rateLimiters.js';
import { apiRouter } from './routes/index.js';

// Same relative location from both src/ (tsx) and dist/ (compiled).
const FRONTEND_DIST = fileURLToPath(new URL('../../frontend/dist', import.meta.url));

export function createApp(): Express {
  const app = express();

  if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (!env.isTest) app.use(morgan(env.isProduction ? 'combined' : 'dev'));

  app.use('/api', apiLimiter, apiRouter);
  app.use('/api', notFoundHandler);

  // In production the API also serves the built React app (single deployable, same origin).
  const indexHtml = path.join(FRONTEND_DIST, 'index.html');
  if (env.SERVE_FRONTEND && existsSync(indexHtml)) {
    app.use(
      '/assets',
      express.static(path.join(FRONTEND_DIST, 'assets'), { immutable: true, maxAge: '1y' }),
    );
    app.use(express.static(FRONTEND_DIST, { index: false }));
    // SPA fallback: let the client-side router handle any other GET.
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
