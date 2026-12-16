import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'off' },
  webServer: {
    command: 'npx vite preview --config vite.simulator.config.ts',
    url: 'http://127.0.0.1:5175',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
