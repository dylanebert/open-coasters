# Open glTF capability decisions

The [part contract](reference/gltf/part.ts) owns the current provisional binding and its checks.
These decisions are open; the reference reader’s refusals are not a portable
asset whitelist.

- Decide whether static-only and triangle-only define the initial binding or are
  optional capabilities.
- Qualify textures, alpha modes, and extensions independently; do not treat them
  as a single material capability.
- Qualify sparse accessors and GLB separately.

## Outside the part contract

[Shared asset conventions](spec.md#asset-conventions) rule out recentering and
normalization. A checked part is not a substitute for full Khronos glTF validation.

[Native URL loading](reference/gltf/native.ts) resolves explicit external or data-URI
buffers; the part core takes supplied bytes. The [Shallot demo](demo/src/live.ts)
requires decomposable TRS for rendering. That requirement, GPU packing, and
resource budgets are consumer concerns, not part conformance rules.
