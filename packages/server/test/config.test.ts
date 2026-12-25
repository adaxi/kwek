import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';

const good = {
  LIVEKIT_API_KEY: 'kwek',
  LIVEKIT_API_SECRET: 's'.repeat(32),
  PUBLIC_ORIGIN: 'https://kwek.example.com/',
};

describe('readConfig', () => {
  it('reads valid settings and keeps the test page off by default', () => {
    const config = readConfig(good);
    expect(config.allowedOrigins).toEqual(['https://kwek.example.com']);
    expect(config.testPageKey).toBeNull();
    expect(config.port).toBe(8080);
    expect(config.databasePath).toBe('/data/kwek.db');
    expect(config.livekitUrl).toBe('http://livekit:7880');
  });

  it('refuses missing or weak secrets', () => {
    expect(() => readConfig({ ...good, LIVEKIT_API_KEY: '' })).toThrow('LIVEKIT_API_KEY');
    expect(() => readConfig({ ...good, LIVEKIT_API_SECRET: 'short' })).toThrow('32');
    expect(() => readConfig({ ...good, TEST_PAGE_KEY: 'short' })).toThrow('16');
  });
});
