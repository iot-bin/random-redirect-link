import type { CSSProperties } from 'react';
import { LinkIcon } from './Icons';

/**
 * Isometric scene for the sign-in page. It borrows the blocks of the logo to show what the
 * product does: one short link sends every visit to a different random subdomain.
 */

type Point = [a: number, b: number];

const UNIT = 44;
const GRID_REACH = 16;

/** Projects tile coordinates onto the drawing; `a` runs down-right and `b` runs down-left. */
function project(a: number, b: number, z = 0): string {
  const x = (a - b) * UNIT * 0.866;
  const y = (a + b) * UNIT * 0.5 - z * UNIT;
  return `${x.toFixed(1)},${y.toFixed(1)}`;
}

const polyline = (points: Point[]) => 'M' + points.map(([a, b]) => project(a, b)).join('L');

const gridPath = Array.from({ length: GRID_REACH * 2 + 1 }, (_, index) => index - GRID_REACH)
  .map(
    (line) =>
      polyline([
        [line, -GRID_REACH],
        [line, GRID_REACH],
      ]) +
      polyline([
        [-GRID_REACH, line],
        [GRID_REACH, line],
      ]),
  )
  .join('');

interface Destination {
  subdomain: string;
  route: Point[];
}

// Ordered from back to front, so nearer blocks cover the ones behind them.
const destinations: Destination[] = [
  {
    subdomain: 'x7q2m',
    route: [
      [0, 0],
      [0, -3.5],
      [-1.5, -3.5],
      [-1.5, -6],
    ],
  },
  {
    subdomain: 'k3f9a',
    route: [
      [0, 0],
      [-3, 0],
      [-3, 0.5],
      [-5, 0.5],
    ],
  },
  {
    subdomain: 'p8w4d',
    route: [
      [0, 0],
      [3, 0],
      [3, -1],
      [4.5, -1],
    ],
  },
  {
    subdomain: 't5n1c',
    route: [
      [0, 0],
      [0, 3],
      [1.5, 3],
      [1.5, 5],
    ],
  },
  {
    subdomain: 'h2v6r',
    route: [
      [0, 0.9],
      [4.2, 0.9],
      [4.2, 3.9],
    ],
  },
];

// Position of each destination in the animation cycle; neighbours never light up in a row.
const turns = [2, 0, 3, 1, 4];

const tiles: Point[] = [
  [-7, 1],
  [-6, -5],
  [-3, 4],
  [2, -5],
  [3, -8],
  [7, -1],
  [6, 6],
  [-1, 8],
  [-9, -6],
  [8, 3],
];

const farBlocks: { at: Point; height: number }[] = [
  { at: [-9, -4], height: 0.7 },
  { at: [-5, -10], height: 1.1 },
  { at: [-6, 3.5], height: 0.5 },
  { at: [9, 4.5], height: 0.6 },
];

function Block({
  at: [a, b],
  size,
  height,
  base = 0,
  tone,
}: {
  at: Point;
  size: number;
  height: number;
  base?: number;
  tone: string;
}) {
  const r = size / 2;
  const top = base + height;
  const face = (...corners: string[]) => 'M' + corners.join('L') + 'Z';
  return (
    <g className={`login-block is-${tone}`}>
      <path
        className="login-block-left"
        d={face(
          project(a - r, b + r, top),
          project(a + r, b + r, top),
          project(a + r, b + r, base),
          project(a - r, b + r, base),
        )}
      />
      <path
        className="login-block-right"
        d={face(
          project(a + r, b - r, top),
          project(a + r, b + r, top),
          project(a + r, b + r, base),
          project(a + r, b - r, base),
        )}
      />
      <path
        className="login-block-top"
        d={face(
          project(a - r, b - r, top),
          project(a + r, b - r, top),
          project(a + r, b + r, top),
          project(a - r, b + r, top),
        )}
      />
    </g>
  );
}

const turnStyle = (index: number) => ({ '--turn': turns[index] }) as CSSProperties;

export function LoginArt() {
  return (
    <svg className="login-scene" viewBox="-290 -275 580 560" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="login-scene-fade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="560">
          <stop offset="0.25" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask
          id="login-scene-mask"
          maskUnits="userSpaceOnUse"
          x="-700"
          y="-700"
          width="1400"
          height="1400"
        >
          <rect x="-700" y="-700" width="1400" height="1400" fill="url(#login-scene-fade)" />
        </mask>
      </defs>

      <g mask="url(#login-scene-mask)">
        <path className="login-grid" d={gridPath} />
        {tiles.map(([a, b]) => (
          <path
            key={`${a}:${b}`}
            className="login-tile"
            d={`M${project(a, b)}L${project(a + 1, b)}L${project(a + 1, b + 1)}L${project(a, b + 1)}Z`}
          />
        ))}
        {farBlocks.map(({ at, height }) => (
          <Block key={at.join(':')} at={at} size={1} height={height} tone="far" />
        ))}
      </g>

      {destinations.map(({ subdomain, route }, index) => (
        <g key={subdomain}>
          <path className="login-route" d={polyline(route)} />
          <path
            className="login-pulse"
            d={polyline(route)}
            pathLength={100}
            style={turnStyle(index)}
          />
        </g>
      ))}

      {destinations.slice(0, 2).map((destination, index) => (
        <DestinationBlock key={destination.subdomain} {...destination} index={index} />
      ))}

      <Block at={[0, 0]} size={3.4} height={0.35} tone="base" />
      <Block at={[0, 0]} size={2} height={1.6} base={0.35} tone="source" />
      <g
        className="login-source-mark"
        transform={`translate(${project(0, 0, 1.95)}) matrix(0.866 0.5 -0.866 0.5 0 0) scale(2) translate(-12 -12)`}
      >
        <LinkIcon size={24} />
      </g>
      <g className="login-label is-source" transform="translate(0 -156)">
        <rect x="-96" y="-16" width="192" height="32" rx="9" />
        <text y="4.5">
          go.example.com/<tspan>launch</tspan>
        </text>
      </g>

      {destinations.slice(2).map((destination, index) => (
        <DestinationBlock key={destination.subdomain} {...destination} index={index + 2} />
      ))}
    </svg>
  );
}

function DestinationBlock({ subdomain, route, index }: Destination & { index: number }) {
  const at = route[route.length - 1];
  return (
    <g>
      <Block at={at} size={1.2} height={1.1} tone="idle" />
      <g className="login-lit" style={turnStyle(index)}>
        <Block at={at} size={1.2} height={1.1} tone="lit" />
      </g>
      <g className="login-label" transform={`translate(${project(at[0], at[1], -1.15)})`}>
        <rect x="-72" y="-13" width="144" height="26" rx="8" />
        <rect
          className="login-lit"
          style={turnStyle(index)}
          x="-72"
          y="-13"
          width="144"
          height="26"
          rx="8"
        />
        <text y="4">
          <tspan>{subdomain}</tspan>.example.com
        </text>
      </g>
    </g>
  );
}
