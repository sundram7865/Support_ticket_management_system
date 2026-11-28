import { startServer } from './server.js';
import { logger } from './utils/logger.js';

startServer().catch((error: unknown) => {
  logger.error('Failed to start server', error);
  process.exit(1);
});
