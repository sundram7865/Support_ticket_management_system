import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, inject, vi } from 'vitest';
// Importing the app registers every Mongoose model before we connect.
import '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { registerEventHandlers } from '../src/events/index.js';

beforeAll(async () => {
  await connectDatabase(inject('mongoUri'), `test-${randomUUID()}`);
  registerEventHandlers();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
  );
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDatabase();
});
