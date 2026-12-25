const SVG = 'http://www.w3.org/2000/svg';

/** Line drawings on a 16 × 16 grid. */
const PATHS = {
  muted: 'M6 7V4a2 2 0 0 1 4 0v3.5M4 7.5a4 4 0 0 0 6.5 3.1M8 11.5V14M2.5 2.5l11 11',
  microphone: 'M6 4a2 2 0 0 1 4 0v3.5a2 2 0 0 1-4 0zM4 7.5a4 4 0 0 0 8 0M8 11.5V14',
  speaking: 'M2.5 6.5v3M5.25 4v8M8 2v12M10.75 4v8M13.5 6.5v3',
  camera: 'M2 5h7.5v6H2zM9.5 7.5 14 5v6L9.5 8.5',
  away: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM4.8 8h6.4',
  screen: 'M2 3h12v8H2zM5.5 13.5h5',
};
export type Icon = keyof typeof PATHS;

export function icon(name: Icon): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', `game-icon game-icon-${name}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
