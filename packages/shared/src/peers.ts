import { CONNECT_DISTANCE, DISCONNECT_DISTANCE } from './constants.ts';
import type { Point } from './map.ts';

export interface Placed extends Point {
  id: string;
  /** Id of the private zone they are in. */
  zone: string | null;
  /** Connected to nobody, wherever they are (FR-48). */
  unavailable?: boolean;
}

export type Peers = ReadonlyMap<string, ReadonlySet<string>>;

/**
 * Who is connected to whom. In a private zone: everyone in it, and nobody else (FR-14, FR-15).
 * Outside: pairs within 3 tiles, who stay connected up to 4 tiles (FR-10, FR-11).
 */
export function computePeers(people: readonly Placed[], previous: Peers): Peers {
  const result = new Map<string, Set<string>>(people.map((person) => [person.id, new Set()]));
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i]!;
      const b = people[j]!;
      if (a.unavailable || b.unavailable || a.zone !== b.zone) continue;
      if (a.zone === null) {
        const limit = previous.get(a.id)?.has(b.id) ? DISCONNECT_DISTANCE : CONNECT_DISTANCE;
        if (Math.hypot(a.x - b.x, a.y - b.y) > limit) continue;
      }
      result.get(a.id)!.add(b.id);
      result.get(b.id)!.add(a.id);
    }
  }
  return result;
}
