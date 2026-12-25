import { createApp } from './app.ts';
import { readConfig } from './config.ts';

const STOP_TIMEOUT_MS = 3000;

const config = readConfig(process.env);
const app = createApp(config);

app.server.listen(config.port, () => {
  console.log(`Kwek listens on port ${config.port}.`);
  if (config.testPageKey) console.log('The test page is on. Unset TEST_PAGE_KEY to turn it off.');
});

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    app.close();
    app.server.on('close', () => process.exit(0));
    setTimeout(() => process.exit(0), STOP_TIMEOUT_MS).unref();
  });
}
