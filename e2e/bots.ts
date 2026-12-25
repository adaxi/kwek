import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import config from './playwright.config.ts';
import { Person } from './person.ts';

/**
 * Fills the test page with people who send a test picture and beeps, to try it with many videos:
 *   npm run bots -- --near "Your name" --count 9
 * Each one connects only to you, so this computer does not also have to show their videos.
 */
const { values } = parseArgs({
  options: {
    near: { type: 'string' },
    count: { type: 'string', default: '9' },
    url: { type: 'string', default: process.env.KWEK_URL ?? 'http://localhost:8080' },
  },
});
if (!values.near) throw new Error('Say who to connect to: --near "Your name"');

const browser = await chromium.launch(config.use?.launchOptions);
for (let i = 1; i <= Number(values.count); i++) {
  const bot = await Person.enter(browser, `Bot ${i}`, { baseURL: values.url });
  await bot.turnOn('microphone', 'camera');
  await bot.nearName(values.near, true);
  console.log(`Bot ${i} is sending to ${values.near}.`);
}
console.log('Press Ctrl+C to stop.');
process.on('SIGINT', () => {
  void browser.close().then(() => process.exit(0));
});
