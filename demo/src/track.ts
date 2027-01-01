// Provisional demo construction, not an asset or track specification. Meters throughout.
import { qRotate } from "@dylanebert/shallot";
import loopPath from "./loop-path.json";

// Recorded KexEdit positions/rotations; no solver runs in the demo. See tools/AGENTS.md.
const loopLength = loopPath.at(-1)![0];
const loopApex = loopPath.reduce((highest, row) =>
  row[2] > highest[2] ? row : highest,
);
/** Rigid demo placement: a Y half-turn and fixed ground clearance. */
export function placeLoopPosition(p: readonly number[]): Vec {
  return [loopApex[1] - p[0], p[1] + 1.5, loopApex[3] - p[2]];
}
function loopFrame(s: number) {
  s = Math.max(0, Math.min(loopLength, s));
  let low = 0,
    high = loopPath.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >>> 1;
    if (loopPath[mid][0] <= s) low = mid;
    else high = mid;
  }
  const a = loopPath[low],
    b = loopPath[high];
  const t = (s - a[0]) / (b[0] - a[0]);
  const p = [1, 2, 3].map((i) => a[i] + t * (b[i] - a[i]));
  const sign = a.slice(4).reduce((n, v, i) => n + v * b[i + 4], 0) < 0 ? -1 : 1;
  const q = [4, 5, 6, 7].map((i) => a[i] + t * (sign * b[i] - a[i]));
  const norm = Math.hypot(...q);
  const axis = (x: number, y: number, z: number) =>
    qRotate(q[0] / norm, q[1] / norm, q[2] / norm, q[3] / norm, x, y, z);
  const world = ([x, y, z]: readonly number[]): Vec => [-x, y, -z];
  return {
    p: placeLoopPosition(p),
    x: world(axis(1, 0, 0)),
    y: world(axis(0, 1, 0)),
    z: world(axis(0, 0, 1)),
  };
}
export type Vec = [number, number, number];
export type Configuration = "straight" | "curve" | "loop";
export interface Parameters {
  configuration: Configuration;
  spacing: number;
  secondSpine?: boolean;
}
export const defaults: Parameters = {
  configuration: "curve",
  spacing: 0.65,
};
export function length(kind: Configuration) {
  return kind === "straight"
    ? 12
    : kind === "curve"
      ? 4 * Math.PI
      : loopLength;
}
export function frame(kind: Configuration, s: number) {
  if (kind === "straight")
    return {
      p: [0, 1.5, 6 - s] as Vec,
      x: [1, 0, 0] as Vec,
      y: [0, 1, 0] as Vec,
      z: [0, 0, 1] as Vec,
    };
  if (kind === "loop") return loopFrame(s);
  return bankedCurveFrame(s, 1 / 8);
}
export function bankedCurveFrame(s: number, curvature: number) {
  const a = s * curvature - length('curve') / 2 * curvature,
    b = Math.PI / 6, radius = 1 / curvature;
  return {
    p: [radius * Math.cos(a) + (2 - radius), 1.5, radius * Math.sin(a)] as Vec,
    x: [
      -Math.cos(a) * Math.cos(b),
      -Math.sin(b),
      -Math.sin(a) * Math.cos(b),
    ] as Vec,
    y: [
      -Math.cos(a) * Math.sin(b),
      Math.cos(b),
      -Math.sin(a) * Math.sin(b),
    ] as Vec,
    z: [Math.sin(a), 0, -Math.cos(a)] as Vec,
  };
}
export function point(
  f: ReturnType<typeof frame>,
  x: number,
  y: number,
  z = 0,
): Vec {
  return f.p.map((v, i) => v + f.x[i] * x + f.y[i] * y + f.z[i] * z) as Vec;
}
export function ties(p: Parameters, at = (s: number) => frame(p.configuration, s)) {
  return Array.from(
    { length: Math.floor((length(p.configuration) - 1e-6) / p.spacing) + 1 },
    (_, i) => ({ s: i * p.spacing, ...at(i * p.spacing) }),
  );
}
// Proper orthonormal frame -> quaternion, retaining the asset's authored axes.
export function rotation(
  f: ReturnType<typeof frame>,
): [number, number, number, number] {
  const m = [f.x, f.y, f.z],
    q = [0, 0, 0, 0];
  const trace = m[0][0] + m[1][1] + m[2][2];
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    q[3] = s / 4;
    q[0] = (m[1][2] - m[2][1]) / s;
    q[1] = (m[2][0] - m[0][2]) / s;
    q[2] = (m[0][1] - m[1][0]) / s;
  } else {
    let i = 0;
    if (m[1][1] > m[0][0]) i = 1;
    if (m[2][2] > m[i][i]) i = 2;
    const j = (i + 1) % 3,
      k = (i + 2) % 3,
      s = 2 * Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]);
    q[i] = s / 4;
    q[j] = (m[i][j] + m[j][i]) / s;
    q[k] = (m[i][k] + m[k][i]) / s;
    q[3] = (m[j][k] - m[k][j]) / s;
  }
  return q as [number, number, number, number];
}
