import { defineConfig, devices } from '@playwright/test';

// Two ways to run:
// - Default: starts the Identidad stand-in and the web; Parqueo has to be
//   running on PARQUEO_URL (3001) with its database. See README.md.
// - E2E_BASE_URL=http://host:port: runs only the @sistema tests against a
//   complete stack that is already up (docker compose), with nothing started.
const sistema = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  grep: sistema ? /@sistema/ : undefined,
  grepInvert: sistema ? undefined : /@sistema/,
  use: {
    baseURL: sistema ?? 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
  ],
  webServer: sistema
    ? undefined
    : [
        {
          command: 'node e2e/identidad-simulada.mjs',
          url: 'http://127.0.0.1:3000/auth/perfil',
          reuseExistingServer: !process.env.CI,
        },
        {
          command: 'npx vite --host 127.0.0.1 --port 5173 --strictPort',
          url: 'http://127.0.0.1:5173',
          reuseExistingServer: !process.env.CI,
        },
      ],
});
