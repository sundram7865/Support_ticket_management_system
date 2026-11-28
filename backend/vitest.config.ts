import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['./tests/globalSetup.ts'],
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 20_000,
    // The first run downloads a MongoDB binary for mongodb-memory-server.
    hookTimeout: 300_000,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      JWT_SECRET: 'test-only-secret-that-is-longer-than-thirty-two-characters',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/unused-in-tests',
      BCRYPT_ROUNDS: '4',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts', 'src/scripts/**', 'src/seed/**', 'src/types/**'],
      reporter: ['text', 'html'],
    },
  },
});
