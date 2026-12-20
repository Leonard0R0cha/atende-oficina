import { defineConfig, devices } from '@playwright/test';

const PORTA = 3100;
const naCi = Boolean(process.env.CI);

/**
 * Sobe a API já compilada servindo o front compilado (o mesmo jeito que roda
 * em produção), com banco em memória e o assistente simulado.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: naCi ? 1 : 0,
  reporter: naCi ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORTA}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // Localmente usa o Chrome instalado; na CI, o Chromium do Playwright.
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...(naCi ? {} : { channel: 'chrome' }) },
    },
  ],
  webServer: {
    command: 'node ../api/dist/main.js',
    url: `http://localhost:${PORTA}/api/saude`,
    reuseExistingServer: false,
    env: { PORT: String(PORTA), NODE_ENV: 'production', ASSISTENTE: 'simulado', ANTHROPIC_API_KEY: '', DATABASE_URL: '', REDIS_URL: '' },
  },
});
