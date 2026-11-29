# Wheel and carrier

The [wheel-and-carrier model](wheel-carrier.blend) was built from Blender primitives for Open Coasters and is covered by its [MIT license](../../LICENSE). It is illustrative, not a model of manufacturer hardware.

The orange nose marks local +Z. The [glTF export](../../demo/public/assets/wheel-carrier.gltf) keeps the assembly object's authored translation of `(0.25, 0.30, -0.20)` m; do not recenter the geometry. To regenerate the `.gltf`/`.bin` pair without overwriting the Blender source, run this from the repository root:

```sh
blender --background --python assets/wheel-carrier/export.py
```
