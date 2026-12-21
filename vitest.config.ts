import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

// Frontend tests run in a fake browser (jsdom). The backend has its own tests in backend/.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      env: { VITE_USE_MOCKS: 'false', VITE_API_URL: 'http://api.test/api' },
    },
  }),
)
