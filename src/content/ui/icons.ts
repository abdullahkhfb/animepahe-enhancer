/**
 * @fileoverview Inline SVG icons.
 */

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

function createSvg(
  name: string,
  attributes: Record<string, string | number>,
): SVGElement {
  const element = document.createElementNS(SVG_NAMESPACE, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

function lineIcon(size: number, width: number, path: string): SVGElement {
  const icon = createSvg('svg', {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  icon.append(createSvg('path', {d: path}));
  return icon;
}

export const ICONS = {
  check: () => lineIcon(12, 3.5, 'M5 12l5 5 9-10'),
  play: () => {
    const icon = createSvg('svg', {
      viewBox: '0 0 24 24',
      width: 20,
      height: 20,
      fill: 'currentColor',
      'aria-hidden': 'true',
      focusable: 'false',
    });
    icon.append(createSvg('path', {d: 'M8 5.5v13l11-6.5z'}));
    return icon;
  },
  mic: () => {
    const icon = lineIcon(11, 2.4, 'M5 11a7 7 0 0 0 14 0M12 18v4');
    icon.prepend(createSvg('rect', {x: 9, y: 2, width: 6, height: 12, rx: 3}));
    return icon;
  },
  close: () => lineIcon(12, 3, 'M6 6l12 12M18 6L6 18'),
  skip: () => {
    const icon = lineIcon(12, 2.4, 'M19 5v14');
    icon.prepend(
      createSvg('path', {d: 'M5 5l10 7-10 7z', fill: 'currentColor'}),
    );
    return icon;
  },
  binge: () =>
    lineIcon(12, 2.4, 'M4 6h11M4 11h7M4 16h5M14.5 12.5l5.5 3.75-5.5 3.75z'),
} as const;

const RING_LENGTH = 56.5;

/** A ring showing how much of a countdown is left. */
export function countdownRing(secondsLeft: number, total: number): SVGElement {
  const ring = createSvg('svg', {viewBox: '0 0 22 22', width: 22, height: 22});
  const circle = {cx: 11, cy: 11, r: 9, fill: 'none', 'stroke-width': 2.5};
  ring.append(
    createSvg('circle', {...circle, stroke: 'rgba(255,255,255,0.2)'}),
    createSvg('circle', {
      ...circle,
      stroke: '#ff4d94',
      'stroke-dasharray': RING_LENGTH,
      'stroke-dashoffset': RING_LENGTH * (1 - secondsLeft / total),
    }),
  );
  return ring;
}
