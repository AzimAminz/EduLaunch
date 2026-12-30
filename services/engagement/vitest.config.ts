import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.spec.ts'],
    exclude: ['src/**/*.int-spec.ts'],
    // The service has no unit tests now; keep the shared command from failing.
    passWithNoTests: true,
  },
});
