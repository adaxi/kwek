/**
 * State of the M1 test page. Buttons stand in for the map: they say who is near whom and who is in
 * which private zone. The real peer-set function (T-11) replaces this and works from positions.
 */
export interface BenchPerson {
  id: string;
  name: string;
  zone: string | null;
}

export const BENCH_ZONES = ['Meeting room', 'Desk'] as const;

/** Key of an unordered pair, so that A-B and B-A are the same link. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Who `id` is connected to: everyone in the same zone (FR-14), or near people outside zones (FR-15). */
export function benchPeers(
  id: string,
  people: ReadonlyMap<string, BenchPerson>,
  near: ReadonlySet<string>,
): string[] {
  const self = people.get(id);
  if (!self) return [];
  const peers: string[] = [];
  for (const other of people.values()) {
    if (other.id === id || other.zone !== self.zone) continue;
    if (self.zone !== null || near.has(pairKey(id, other.id))) peers.push(other.id);
  }
  return peers.sort();
}
