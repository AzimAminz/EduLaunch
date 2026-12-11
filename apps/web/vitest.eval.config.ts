import { defineConfig } from 'vitest/config';

// Evaluation against hand-checked golden sets (no database needed). Run with: pnpm eval
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['eval/**/*.eval.ts'],
    silent: false,
    reporters: ['default'],
  },
});
