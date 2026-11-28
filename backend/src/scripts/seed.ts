import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { registerEventHandlers } from '../events/index.js';
import { DEMO_ACCOUNTS, seedDatabase } from '../seed/seedDatabase.js';

if (env.isProduction && !process.argv.includes('--force')) {
  console.error('Refusing to wipe a production database. Re-run with --force if you really mean it.');
  process.exit(1);
}

try {
  await connectDatabase(env.MONGODB_URI);
  registerEventHandlers();
  await seedDatabase();

  console.log('\nDatabase seeded. Demo accounts:');
  console.table(
    Object.values(DEMO_ACCOUNTS).map(({ name, email, password, role }) => ({ name, email, password, role })),
  );
} catch (error) {
  console.error('Seeding failed:', error);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
