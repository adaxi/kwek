import { inZone, type Zone } from '@kwek/shared';
import type { Person, Space } from '../net/space.ts';

export interface Inside {
  id: string;
  name: string;
  unavailable: boolean;
}

export const isAway = (person: Person | undefined): boolean =>
  (person?.unavailableUntil ?? null) !== null;

/**
 * Everyone else in the private zone we are in. That is who we are connected to, and also the people
 * who are not connected to us only because they or we are unavailable (FR-48).
 */
export function peopleIn(space: Space, zone: Zone): Inside[] {
  const { people, peers, self, selfId } = space;
  const ids = new Set(peers);
  for (const [id, person] of people) {
    if (id === selfId || !(isAway(self) || isAway(person))) continue;
    if (inZone(zone, person)) ids.add(id);
  }
  return [...ids].map((id) => ({
    id,
    name: people.get(id)?.displayName ?? 'Someone',
    unavailable: isAway(people.get(id)),
  }));
}
