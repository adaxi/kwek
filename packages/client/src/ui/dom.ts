type Child = Node | string | null | false | undefined;
type Value = string | number | boolean | null | undefined;
type Props = Record<string, Value | ((event: never) => void)>;

/**
 * Creates an element. Properties are set as attributes, except `on…` handlers, `class` and `style`
 * variables. Text always becomes a text node, so nothing a person types can become markup.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (typeof value === 'function') {
      element.addEventListener(name.slice(2).toLowerCase(), value as EventListener);
    } else {
      element.setAttribute(name, value === true ? '' : String(value));
    }
  }
  element.append(...children.filter((child): child is Node | string => !!child));
  return element;
}
