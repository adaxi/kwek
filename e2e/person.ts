import { expect, type Browser, type Page } from '@playwright/test';

/**
 * Counts all media bytes a page receives on any connection, below LiveKit's own code. Nothing the
 * page does or claims can hide media from this.
 */
export function countReceivedMedia(): void {
  const connections: RTCPeerConnection[] = [];
  const Native = window.RTCPeerConnection;
  window.RTCPeerConnection = new Proxy(Native, {
    construct(target, args) {
      const connection = new target(...(args as [RTCConfiguration?]));
      connections.push(connection);
      return connection;
    },
  });
  Object.assign(window, {
    receivedMedia: async () => {
      const total = { audio: 0, video: 0 };
      for (const connection of connections) {
        if (connection.connectionState === 'closed') continue;
        for (const report of (await connection.getStats()).values() as Iterable<
          RTCInboundRtpStreamStats & { kind: 'audio' | 'video' }
        >) {
          if (report.type === 'inbound-rtp') total[report.kind] += report.bytesReceived ?? 0;
        }
      }
      return total;
    },
  });
}

export interface Bytes {
  audio: number;
  video: number;
}

/** One browser with one person on the test page. */
export class Person {
  readonly name: string;
  readonly page: Page;
  id = '';

  private constructor(name: string, page: Page) {
    this.name = name;
    this.page = page;
  }

  static async enter(
    browser: Browser,
    name: string,
    options: { rogue?: boolean; baseURL?: string } = {},
  ): Promise<Person> {
    const context = await browser.newContext(options.baseURL ? { baseURL: options.baseURL } : {});
    const page = await context.newPage();
    await page.addInitScript(countReceivedMedia);
    await page.goto(`/test.html#key=${process.env.TEST_PAGE_KEY ?? ''}`);
    await page.locator('#name').fill(name);
    if (options.rogue) await page.locator('#rogue').check();
    await page.getByRole('button', { name: 'Enter' }).click();
    await expect(page.locator('#log')).toContainText('LiveKit: connected');
    const person = new Person(name, page);
    person.id = (await page.evaluate(() => document.body.dataset.id)) ?? '';
    return person;
  }

  control(kind: 'microphone' | 'camera' | 'screen') {
    return this.page.locator(`[data-kind=${kind}]`);
  }

  async turnOn(...kinds: ('microphone' | 'camera' | 'screen')[]): Promise<void> {
    for (const kind of kinds) {
      await this.control(kind).click();
      await expect(this.control(kind)).toHaveAttribute('aria-pressed', 'true');
      await expect(this.control(kind)).toBeEnabled();
    }
  }

  #row(name: string) {
    return this.page.locator('.person', {
      has: this.page.locator('strong', { hasText: new RegExp(`^${name}( \\(you\\))?$`) }),
    });
  }

  near(other: Person, on: boolean): Promise<void> {
    return this.nearName(other.name, on);
  }

  async nearName(name: string, on: boolean): Promise<void> {
    const button = this.#row(this.name).getByRole('button', { name: `Near ${name}`, exact: true });
    await expect(button).toHaveAttribute('aria-pressed', String(!on));
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', String(on));
  }

  async goTo(zone: 'Open space' | 'Meeting room' | 'Desk'): Promise<void> {
    const button = this.#row(this.name).getByRole('button', { name: zone, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }

  received(): Promise<Bytes> {
    return this.page.evaluate(() =>
      (window as unknown as { receivedMedia(): Promise<Bytes> }).receivedMedia(),
    );
  }

  /** Media bytes that arrive in the given time. */
  async receivedDuring(ms: number): Promise<Bytes> {
    const before = await this.received();
    await this.page.waitForTimeout(ms);
    const after = await this.received();
    return { audio: after.audio - before.audio, video: after.video - before.video };
  }

  /**
   * Milliseconds until audio starts or stops arriving, measured inside the page. "Stopped" is the
   * last arrival before 400 ms of silence. Call it before the change, and await it after.
   */
  timeUntilAudio(what: 'starts' | 'stops'): Promise<number> {
    return this.page.evaluate(async (what) => {
      const read = () => (window as unknown as { receivedMedia(): Promise<Bytes> }).receivedMedia();
      const start = performance.now();
      let bytes = (await read()).audio;
      let last = start;
      while (performance.now() - start < 10_000) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        const now = (await read()).audio;
        if (now > bytes) {
          bytes = now;
          last = performance.now();
          if (what === 'starts') return last - start;
        } else if (what === 'stops' && performance.now() - last > 400) {
          return last - start;
        }
      }
      throw new Error(`Audio never ${what}`);
    }, what);
  }

  async leave(): Promise<void> {
    await this.page.context().close();
  }
}
