import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

mongoose.set('strictQuery', true);

export async function connectDatabase(uri: string, dbName?: string): Promise<typeof mongoose> {
  const connection = await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: 10_000,
  });
  // Make sure unique/compound indexes exist before the app starts serving requests.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  logger.info(`MongoDB connected (${connection.connection.name})`);
  return connection;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  logger.info('MongoDB disconnected');
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
