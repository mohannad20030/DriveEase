import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    exclude: ['dist/**', 'node_modules/**'],
    // The database test files share one test database and each empties it first,
    // so they must run one after another, not at the same time.
    fileParallelism: false,
    env: {
      DATABASE_URL: 'postgresql://localhost:1/tests_never_use_the_real_database',
    },
  },
})
