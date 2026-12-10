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
    alias: [
      { find: '@bravo/core/client', replacement: path.resolve(__dirname, 'packages/core/src/client.ts') },
      { find: '@bravo/core', replacement: path.resolve(__dirname, 'packages/core/src/index.ts') },
      { find: '@bravo/db', replacement: path.resolve(__dirname, 'packages/db/src/index.ts') },
      { find: '@bravo/services', replacement: path.resolve(__dirname, 'packages/services/src/index.ts') },
    ],
  },
});
