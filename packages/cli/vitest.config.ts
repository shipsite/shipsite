import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    // `tsc` compiles the tests too: without this, their copies in dist/ run as well
    exclude: [...configDefaults.exclude, 'dist/**'],
  },
});
