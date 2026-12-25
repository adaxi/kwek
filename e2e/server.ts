import { mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';

/** Starts the server for the tests with an empty database. Playwright runs it. */
const directory = dirname(process.env.DATABASE_PATH!);
rmSync(directory, { recursive: true, force: true });
mkdirSync(directory, { recursive: true });
await import('../packages/server/src/main.ts');
