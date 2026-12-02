import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Kept apart from vite.config.ts so tests don't boot SvelteKit. Modules under
// test take their db, schema and definitions as arguments; only the package
// self-imports need resolving.
export default defineConfig({
  resolve: {
    alias: {
      'sailorcms/core': fileURLToPath(new URL('./src/lib/sailor/core', import.meta.url)),
      'sailorcms/utils': fileURLToPath(new URL('./src/lib/sailor/utils', import.meta.url))
    }
  },
  test: {
    include: ['tests/**/*.test.ts']
  }
});
