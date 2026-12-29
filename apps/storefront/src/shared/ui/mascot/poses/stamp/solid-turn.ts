import { lerp } from '@/shared/ui/mascot/engine/geometry';

export type Solid = readonly [x: number, y: number, z: number];

export type Turn = readonly [w: number, x: number, y: number, z: number];

const cross = ([ax, ay, az]: Solid, [bx, by, bz]: Solid): Solid => [
  ay * bz - az * by,
  az * bx - ax * bz,
  ax * by - ay * bx,
];

const dot = ([ax, ay, az]: Solid, [bx, by, bz]: Solid) => ax * bx + ay * by + az * bz;

const unit = (solid: Solid): Solid => {
  const length = Math.hypot(...solid);
  return [solid[0] / length, solid[1] / length, solid[2] / length];
};

const normalized = (turn: Turn): Turn => {
  const length = Math.hypot(...turn);
  return [turn[0] / length, turn[1] / length, turn[2] / length, turn[3] / length];
};

export function turnFacing(handle: Solid, along: Solid): Turn {
  const y = unit(handle);
  const lean = dot(along, y);
  const x = unit([along[0] - y[0] * lean, along[1] - y[1] * lean, along[2] - y[2] * lean]);
  const z = cross(x, y);
  const trace = x[0] + y[1] + z[2];
  if (trace > 0) {
    const s = 2 * Math.sqrt(1 + trace);
    return [s / 4, (y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]);
    return [(y[2] - z[1]) / s, s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s];
  }
  if (y[1] > z[2]) {
    const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]);
    return [(z[0] - x[2]) / s, (y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s];
  }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]);
  return [(x[1] - y[0]) / s, (z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4];
}

export function mixTurn(from: Turn, to: Turn, t: number): Turn {
  const alike = from.reduce((sum, value, index) => sum + value * to[index], 0);
  const sign = alike < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(1, Math.abs(alike)));
  if (angle < 1e-3) return from;
  const [a, b] = [Math.sin((1 - t) * angle), sign * Math.sin(t * angle)];
  return normalized([
    from[0] * a + to[0] * b,
    from[1] * a + to[1] * b,
    from[2] * a + to[2] * b,
    from[3] * a + to[3] * b,
  ]);
}

export function aboutView(clockwise: number): Turn {
  const half = (-clockwise * Math.PI) / 360;
  return [Math.cos(half), 0, 0, Math.sin(half)];
}

export const combined = ([aw, ax, ay, az]: Turn, [bw, bx, by, bz]: Turn): Turn => [
  aw * bw - ax * bx - ay * by - az * bz,
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
];

export function rotated([x, y, z]: Solid, [w, qx, qy, qz]: Turn): Solid {
  const [tx, ty, tz] = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)];
  return [
    x + w * tx + qy * tz - qz * ty,
    y + w * ty + qz * tx - qx * tz,
    z + w * tz + qx * ty - qy * tx,
  ];
}

export function mixColor(from: Solid, to: Solid, t: number): string {
  const channel = (index: 0 | 1 | 2) => Math.round(lerp(from[index], to[index], t));
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}
