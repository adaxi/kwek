import { BENCH_ZONES, type BenchPerson } from './bench.ts';

/** Messages from the test page to the server. */
export type ClientMessage =
  | { type: 'hello'; key: string; name: string }
  | { type: 'near'; a: string; b: string; on: boolean }
  | { type: 'zone'; id: string; zone: string | null };

/** Whom this person is connected to, and the private zone they are in. */
export interface PeersMessage {
  type: 'peers';
  peers: string[];
  zone: string | null;
}

/** Messages from the server to the test page. */
export type ServerMessage =
  | { type: 'welcome'; id: string; livekitUrl: string | null; token: string }
  | { type: 'bench'; people: BenchPerson[]; near: [string, string][] }
  | PeersMessage;

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;

/** Checks a message from a client. Returns null for anything that is not exactly as expected. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  switch (m.type) {
    case 'hello': {
      const name = typeof m.name === 'string' ? m.name.trim() : '';
      if (!isText(m.key, 200) || !isText(name, 24)) return null;
      return { type: 'hello', key: m.key, name };
    }
    case 'near':
      if (!isText(m.a, 40) || !isText(m.b, 40) || m.a === m.b || typeof m.on !== 'boolean') {
        return null;
      }
      return { type: 'near', a: m.a, b: m.b, on: m.on };
    case 'zone': {
      if (!isText(m.id, 40)) return null;
      const zone = m.zone;
      if (zone !== null && !BENCH_ZONES.some((known) => known === zone)) return null;
      return { type: 'zone', id: m.id, zone: zone as string | null };
    }
    default:
      return null;
  }
}
