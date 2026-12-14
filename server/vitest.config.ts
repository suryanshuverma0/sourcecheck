import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    // Tests never touch the network: every HTTP call goes through stubs or recorded fixtures.
    env: { SOURCECHECK_CACHE: 'false' },
  },
});
