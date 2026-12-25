const LIST = new Intl.ListFormat('en-GB');

/** "Ada, Ben and 3 others". */
export function listNames(names: readonly string[], most = 4): string {
  if (names.length <= most) return LIST.format(names);
  const others = names.length - most + 1;
  return LIST.format([...names.slice(0, most - 1), `${others} others`]);
}

export function minutes(ms: number): string {
  const count = Math.max(1, Math.ceil(ms / 60_000));
  return count === 1 ? '1 minute' : `${count} minutes`;
}

/**
 * Replaces the content only when `key` says that it differs, and keeps the focus on the button with
 * the same `data-focus`, so that news from the server does not disturb anyone.
 */
export function redraw(element: HTMLElement, key: unknown, content: () => Node[]): void {
  const next = JSON.stringify(key);
  if (element.dataset.key === next) return;
  element.dataset.key = next;
  const active = element.contains(document.activeElement)
    ? (document.activeElement as HTMLElement).dataset.focus
    : undefined;
  element.replaceChildren(...content());
  if (active) {
    element.querySelector<HTMLElement>(`[data-focus="${CSS.escape(active)}"]`)?.focus();
  }
}
