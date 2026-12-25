/** The first places are in view on every phone without scrolling. */
const FRONT = 3;

/**
 * Chooses whose cameras to show, and in which order (FR-18). Recent speakers have priority, but
 * pictures move as little as possible: people keep their place, and at most trade it with someone.
 */
export function chooseTiles(
  previous: readonly string[],
  cameras: readonly string[],
  lastSpoke: ReadonlyMap<string, number>,
  most: number,
): string[] {
  const spoke = (id: string) => lastSpoke.get(id) ?? 0;
  // Sorting is stable, so among the silent, those already shown stay.
  const candidates = [
    ...previous.filter((id) => cameras.includes(id)),
    ...cameras.filter((id) => !previous.includes(id)),
  ];
  const chosen = new Set([...candidates].sort((a, b) => spoke(b) - spoke(a)).slice(0, most));
  const newcomers = [...chosen].filter((id) => !previous.includes(id));
  const stillThere = new Set(cameras);
  const places = previous.flatMap((id) => {
    if (chosen.has(id)) return [id];
    // Someone whose camera went off leaves no gap; someone who lost priority is replaced in place.
    if (!stillThere.has(id)) return [];
    const newcomer = newcomers.shift();
    return newcomer ? [newcomer] : [];
  });
  places.push(...newcomers);

  for (let i = FRONT; i < places.length; i++) {
    const front = places.slice(0, FRONT);
    const quietest = front.reduce((a, b) => (spoke(b) < spoke(a) ? b : a));
    if (spoke(places[i]!) <= spoke(quietest)) continue;
    places[places.indexOf(quietest)] = places[i]!;
    places[i] = quietest;
  }
  return places;
}
