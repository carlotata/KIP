import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@kip/shared-types': path.resolve(__dirname, '../shared-types/dist/index.js'),
      '@kip/activity-core': path.resolve(__dirname, '../activity-core/dist/index.js'),
    },
  },
});
