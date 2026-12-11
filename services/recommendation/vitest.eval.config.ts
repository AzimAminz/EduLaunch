import { defineConfig } from 'vitest/config';

// Evaluation against hand-checked golden sets and the local catalogue (pnpm db:start). Run with: pnpm eval
export default defineConfig({
  test: {
    globals: true,
    include: ['eval/**/*.eval.ts'],
    fileParallelism: false,
    silent: false,
    reporters: ['default'],
  },
});
