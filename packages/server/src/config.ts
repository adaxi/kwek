export interface Config {
  port: number;
  /** The SQLite file with the accounts. */
  databasePath: string;
  livekitApiKey: string;
  livekitApiSecret: string;
  /** Address this server uses for LiveKit. */
  livekitUrl: string;
  /** Address browsers use for LiveKit. Null means: the same host as the page. */
  livekitPublicUrl: string | null;
  /** Origins that may open a WebSocket. Links that people pass on use the first. */
  allowedOrigins: [string, ...string[]];
  /** Key for the M1 test page. Null switches the page's server side off. */
  testPageKey: string | null;
}

const MIN_SECRET_LENGTH = 32;
const MIN_TEST_KEY_LENGTH = 16;

export function readConfig(env: Record<string, string | undefined>): Config {
  const need = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`${name} is missing. See .env.example.`);
    return value;
  };
  const livekitApiSecret = need('LIVEKIT_API_SECRET');
  if (livekitApiSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`LIVEKIT_API_SECRET needs at least ${MIN_SECRET_LENGTH} characters.`);
  }
  const testPageKey = env.TEST_PAGE_KEY || null;
  if (testPageKey && testPageKey.length < MIN_TEST_KEY_LENGTH) {
    throw new Error(`TEST_PAGE_KEY needs at least ${MIN_TEST_KEY_LENGTH} characters.`);
  }
  const port = Number(env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT is not valid.');
  return {
    port,
    databasePath: env.DATABASE_PATH || '/data/kwek.db',
    livekitApiKey: need('LIVEKIT_API_KEY'),
    livekitApiSecret,
    livekitUrl: env.LIVEKIT_URL || 'http://livekit:7880',
    livekitPublicUrl: env.LIVEKIT_PUBLIC_URL || null,
    allowedOrigins: need('PUBLIC_ORIGIN')
      .split(',')
      .map((origin) => new URL(origin.trim()).origin) as [string, ...string[]],
    testPageKey,
  };
}
