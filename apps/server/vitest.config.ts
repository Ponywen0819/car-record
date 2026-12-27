import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Starting several PGlite WASM instances at once can exhaust the test timeout.
    maxWorkers: 2,
    include: ['src/**/*.test.ts'],
  },
});
