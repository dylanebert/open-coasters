import { requireStaticInstance, type NativeDocument } from "./part";

const fail = (reason: string): never => { throw new Error(`Profile: ${reason}`); };

/** Provisional matching-end glTF capability, not universal profile validity.
 * Mutates only omitted primitive material assignments: one appended native glTF
 * default slot, distinct from all authored slots. Retains legacy document-only
 * static preflight (not nativeSnapshot's stricter byte/layout checks).
 * Refuses transforms, even identity fields, and attributes other than POSITION
 * and authored NORMAL. Native decoding remains the caller's responsibility.
 */
export function prepareProfileDocument(json: NativeDocument): void {
  requireStaticInstance(json);
  for (const node of json.nodes ?? []) {
    if (node.matrix || node.translation || node.rotation || node.scale)
      fail("authored transforms unsupported; export section in the root frame");
  }
  let defaultMaterial: number | undefined;
  for (const mesh of json.meshes ?? []) for (const primitive of mesh.primitives) {
    // An empty core material expresses glTF's default, in a distinct table slot.
    if (primitive.material === undefined) {
      if (defaultMaterial === undefined) {
        json.materials ??= [];
        defaultMaterial = json.materials.push({}) - 1;
      }
      primitive.material = defaultMaterial;
    }
    if (Object.keys(primitive.attributes).some(key => key !== "POSITION" && key !== "NORMAL"))
      fail("only POSITION and NORMAL attributes supported");
    if (primitive.attributes.NORMAL === undefined) fail("authored NORMAL required");
  }
}
