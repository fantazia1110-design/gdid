import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
  resolve: {
    alias: {
      '@bravo/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@bravo/db': path.resolve(__dirname, 'packages/db/src/index.ts'),
      '@bravo/services': path.resolve(__dirname, 'packages/services/src/index.ts'),
    },
  },
});
