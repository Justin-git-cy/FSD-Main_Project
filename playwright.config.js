const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5055',
    headless: true,
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'node backend/tests/e2eServer.js',
    url: 'http://localhost:5055/api/health',
    reuseExistingServer: false,
    timeout: 120000,
  },
});
