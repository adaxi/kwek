import { readFileSync } from 'node:fs';
import { chromium, type Browser, type CDPSession } from '@playwright/test';
import config from './playwright.config.ts';
import { Person } from './person.ts';

/**
 * Measures what one page costs, for the limits in NFR-9 (Linux only):
 *   npm run measure
 * The viewer runs in a browser of its own, so the people sending video do not count.
 */
const SECONDS = 15;
const url = process.env.KWEK_URL ?? 'http://localhost:8080';
const launch = () => chromium.launch(config.use?.launchOptions);

interface Process {
  id: number;
  type: string;
  cpuTime: number;
}

const processes = async (cdp: CDPSession) =>
  (await cdp.send('SystemInfo.getProcessInfo')).processInfo as Process[];

/** Memory in MB, with memory that processes share divided between them. */
function memory(pid: number): number {
  const rollup = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8');
  return Number(/^Pss:\s+(\d+)/m.exec(rollup)?.[1] ?? 0) / 1024;
}

async function report(title: string, browser: Browser): Promise<void> {
  const cdp = await browser.newBrowserCDPSession();
  const before = new Map((await processes(cdp)).map((p) => [p.id, p.cpuTime]));
  await new Promise((resolve) => setTimeout(resolve, SECONDS * 1000));
  const rows = (await processes(cdp)).map((p) => ({
    process: p.type,
    'cpu %': (((p.cpuTime - (before.get(p.id) ?? 0)) / SECONDS) * 100).toFixed(1),
    'memory MB': memory(p.id).toFixed(0),
  }));
  const sum = (key: 'cpu %' | 'memory MB') =>
    rows.reduce((total, row) => total + Number(row[key]), 0);
  rows.push({
    process: 'total',
    'cpu %': sum('cpu %').toFixed(1),
    'memory MB': sum('memory MB').toFixed(0),
  });
  console.log(`\n${title} (100% is one processor core)`);
  console.table(rows);
}

const viewerBrowser = await launch();
const viewer = await Person.enter(viewerBrowser, 'Viewer', { baseURL: url });
await viewer.page.waitForTimeout(3000);
await report('Alone, everything off', viewerBrowser);

const senders = await launch();
for (let i = 1; i <= 9; i++) {
  const bot = await Person.enter(senders, `Bot ${i}`, { baseURL: url });
  await bot.turnOn('microphone', 'camera');
  await bot.nearName('Viewer', true);
}
await viewer.page.waitForTimeout(8000);
const media = await viewer.receivedDuring(5000);
console.log(`\nReceiving ${((media.video * 8) / 5e6).toFixed(2)} Mbit/s of video.`);
console.log(
  await viewer.page.evaluate(() =>
    [...document.querySelectorAll('video')]
      .map((video) => `${video.videoWidth}x${video.videoHeight}`)
      .join(' '),
  ),
);
await report('9 videos and voices, own devices off', viewerBrowser);

await viewer.turnOn('microphone', 'camera');
await viewer.page.waitForTimeout(3000);
await report('9 videos and voices, own microphone and camera on', viewerBrowser);

await Promise.all([viewerBrowser.close(), senders.close()]);
