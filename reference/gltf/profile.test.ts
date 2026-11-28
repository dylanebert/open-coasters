import { expect, test } from "bun:test";
import { prepareProfileDocument } from "./profile";

test("preflight normalizes omitted default once without merging authored slots", () => {
  const authored = {};
  const j: any = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    accessors: [{ count: 4 }], meshes: [{ primitives: [0, undefined, undefined].map(material => ({ attributes: { POSITION: 0, NORMAL: 1 }, material })) }], materials: [authored] };
  prepareProfileDocument(j);
  expect(j.meshes[0].primitives.map((p: any) => p.material)).toEqual([0, 1, 1]);
  expect(j.materials).toEqual([{}, {}]); expect(j.materials[0]).toBe(authored);
  prepareProfileDocument(j); expect(j.materials).toHaveLength(2);
  // Document-only acceptance stays independent of nativeSnapshot layout rules.
  const sparse = structuredClone(j);
  sparse.accessors[0].sparse = { count: 1, indices: { bufferView: 0, componentType: 5123 }, values: { bufferView: 1 } };
  prepareProfileDocument(sparse);
  for (const field of ["translation", "rotation", "scale", "matrix"]) {
    const bad = structuredClone(j); bad.nodes[0][field] = field === "matrix" ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : field === "rotation" ? [0, 0, 0, 1] : field === "scale" ? [1, 1, 1] : [0, 0, 0];
    expect(() => prepareProfileDocument(bad)).toThrow("transforms unsupported");
  }
  const missing = structuredClone(j); delete missing.meshes[0].primitives[0].attributes.NORMAL;
  expect(() => prepareProfileDocument(missing)).toThrow("NORMAL required");
  const uv = structuredClone(j); uv.meshes[0].primitives[0].attributes.TEXCOORD_0 = 2;
  expect(() => prepareProfileDocument(uv)).toThrow("only POSITION and NORMAL");
});
