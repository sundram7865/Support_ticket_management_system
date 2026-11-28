/**
 * Zero-setup demo: starts an in-memory MongoDB, boots the API and seeds demo data.
 * No local MongoDB or .env file required. Data is lost when the process stops.
 *
 *   npm run dev:demo        (from the repository root, also starts the React dev server)
 */
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create();

process.env.MONGODB_URI = mongo.getUri('helpdesk');
process.env.JWT_SECRET ??= 'demo-only-secret-do-not-use-in-production-0123456789abcdef';
process.env.ADMIN_EMAIL ??= 'admin@helpdesk.com';
process.env.ADMIN_PASSWORD ??= 'Admin@12345';

const { startServer } = await import('../src/server.js');
const { DEMO_ACCOUNTS, seedDatabase } = await import('../src/seed/seedDatabase.js');

await startServer();
await seedDatabase();

console.log('\nIn-memory database seeded. Demo accounts:');
console.table(
  Object.values(DEMO_ACCOUNTS).map(({ name, email, password, role }) => ({ name, email, password, role })),
);
