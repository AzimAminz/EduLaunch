import { defineConfig } from 'vitest/config';

// Integration tests talk to the local Supabase database (pnpm db:start). Run with: pnpm test:integration
export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.int-spec.ts'],
    fileParallelism: false,
    // The service has no integration tests now; keep the shared command from failing.
    passWithNoTests: true,
    testTimeout: 20_000,
  },
});
