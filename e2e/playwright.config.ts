import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

/**
 * Starts its own Kwek with an empty set of accounts, next to the one you may be using. It only
 * needs the LiveKit of a started stack, and the secrets in .env:
 *   docker compose up -d livekit
 *   npm run e2e
 */
process.loadEnvFile(join(import.meta.dirname, '../.env'));

const PORT = 8090;
const livekit = `localhost:${process.env.LIVEKIT_PORT ?? 7880}`;
export const ORIGIN = `http://localhost:${PORT}`;

// The tests make their administrators with the command line, which reads these too.
Object.assign(process.env, {
  PORT: String(PORT),
  PUBLIC_ORIGIN: ORIGIN,
  DATABASE_PATH: join(tmpdir(), 'kwek-e2e', 'kwek.db'),
  LIVEKIT_API_KEY: 'kwek',
  LIVEKIT_URL: `http://${livekit}`,
  LIVEKIT_PUBLIC_URL: `ws://${livekit}`,
});

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  webServer: {
    command: 'npm run build && node e2e/server.ts',
    cwd: join(import.meta.dirname, '..'),
    url: ORIGIN,
    reuseExistingServer: false,
  },
  use: {
    baseURL: ORIGIN,
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.CHROME_PATH,
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--auto-select-desktop-capture-source=Kwek',
        '--auto-select-tab-capture-source-by-title=Kwek',
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  },
});
