import { expect, test } from "bun:test";
import { geometryCenter } from "./scene";

test("initial target follows asymmetric geometry bounds, not the origin", () => {
  const vertices = new Float32Array([
    -2, 3, 5, 0, 0, 0, 0, 0,
    12, 17, 9, 0, 0, 0, 0, 0,
    4, 6, 7, 0, 0, 0, 0, 0,
  ]);
  expect(geometryCenter(vertices)).toEqual([5, 10, 7]);
});
