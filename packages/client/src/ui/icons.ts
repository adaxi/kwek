const SVG = 'http://www.w3.org/2000/svg';

/** Line drawings on a 24 × 24 grid. */
const PATHS = {
  microphone: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  'microphone-off':
    'M9 9v2a3 3 0 0 0 4.5 2.6M15 10.5V6a3 3 0 0 0-5.7-1.3M5.5 11a6.5 6.5 0 0 0 10.2 5.3M18.5 11a6.5 6.5 0 0 1-.7 2.9M12 17.5V21M8.5 21h7M3 3l18 18',
  camera: 'M3 6.5h12v11H3zM15 10.5l6-3.5v10l-6-3.5',
  'camera-off': 'M7.5 6.5H15v7.5M15 10.5l6-3.5v10l-3-1.7M14.5 17.5H3v-11h1M3 3l18 18',
  screen: 'M3 4.5h18v12H3zM8.5 20.5h7M12 13.5v-6M9.5 10 12 7.5l2.5 2.5',
  'screen-stop': 'M3 4.5h18v12H3zM8.5 20.5h7M9.7 8.2l4.6 4.6M14.3 8.2l-4.6 4.6',
  desk: 'M3 10h18M5 10v9M19 10v9M12.5 10v5H19M7 10V5h6v5',
  emoji:
    'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8.2 14a4.5 4.5 0 0 0 7.6 0M9.2 9v1M14.8 9v1',
  away: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM7.8 12h8.4',
  people:
    'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19.5a6 6 0 0 1 12 0M15.5 5.3a3 3 0 0 1 0 5.4M17.5 14.2a6 6 0 0 1 3.5 5.3',
  menu: 'M4 7h16M4 12h16M4 17h16',
  up: 'M7 14.5l5-5 5 5',
  close: 'M6 6l12 12M18 6 6 18',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  enlarge: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
} as const;
export type Icon = keyof typeof PATHS;

export function icon(name: Icon): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
