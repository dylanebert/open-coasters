import { expect, test } from "bun:test";
import {
  defaults,
  frame,
  length,
  point,
  rotation,
  ties,
  type Configuration,
} from "./track";
import { qRotate } from "@dylanebert/shallot";
const near = (a: number[], b: number[]) =>
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));
for (const kind of ["straight", "curve"] as Configuration[]) {
  test(`${kind}: independent metric station count, spacing and unit orientation`, () => {
    const total = kind === "straight" ? 12 : Math.PI * 4;
    expect(length(kind)).toBeCloseTo(total, 8);
    const stations = ties({ ...defaults, configuration: kind, spacing: 0.7 });
    expect(stations.length).toBe(Math.ceil(total / 0.7));
    for (let i = 0; i < stations.length; i++) {
      const f = stations[i];
      const distance =
        kind === "straight"
          ? 6 - f.p[2]
          : 8 * (Math.atan2(f.p[2], f.p[0] + 6) + Math.PI / 4);
      expect(distance).toBeCloseTo(i * 0.7, 6);
      for (const axis of [f.x, f.y, f.z])
        expect(Math.hypot(...axis)).toBeCloseTo(1, 8);
      expect(f.x.reduce((n, v, j) => n + v * f.y[j], 0)).toBeCloseTo(0, 8);
      near(qRotate(...rotation(f), 1, 0, 0), f.x);
      near(qRotate(...rotation(f), 0, 1, 0), f.y);
    }
  });
}
test("independent orientation landmarks: straight and 30 degree bank", () => {
  near(frame("straight", 6).p, [0, 1.5, 0]);
  near(frame("straight", 6).y, [0, 1, 0]);
  near(point(frame("straight", 6), 0, 0.2), [0, 1.7, 0]);
  near(frame("curve", 2 * Math.PI).x, [-Math.sqrt(3) / 2, -0.5, 0]);
  near(frame("curve", 2 * Math.PI).y, [-0.5, Math.sqrt(3) / 2, 0]);
});
test("a frame's quaternion turns each axis onto the frame, half turns included", () => {
  const h = Math.SQRT1_2, c = Math.cos(1.5), s = Math.sin(1.5);
  for (const q of [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [h, h, 0, 0], [0, h, h, 0], [h, 0, h, 0], [s, 0, 0, c], [0, s, 0, c], [0, 0, s, c]]) {
    const [x, y, z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([a, b, d]) => qRotate(q[0], q[1], q[2], q[3], a, b, d));
    const r = rotation({ p: [0, 0, 0], x, y, z });
    expect(Math.abs(r.reduce((sum, v, i) => sum + v * q[i], 0))).toBeCloseTo(1, 10);
  }
});
