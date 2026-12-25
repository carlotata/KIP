import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@kip/shared-types': path.resolve(__dirname, '../../packages/shared-types/dist/index.js'),
      '@kip/validation': path.resolve(__dirname, '../../packages/validation/dist/index.js'),
      '@kip/activity-core': path.resolve(__dirname, '../../packages/activity-core/dist/index.js'),
      '@kip/routing-core': path.resolve(__dirname, '../../packages/routing-core/dist/index.js'),
    },
  },
});
