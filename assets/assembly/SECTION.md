# Rail section

The [assembly section](../../demo/public/assets/assembly-section.gltf) is a
closed polygon in local XY, in meters, with section normal +Z and its authored
origin retained. Its sixteen points sample a circle of radius 0.06 m (diameter
0.12 m); the shape is the polygon, not an analytic circle. The fixture supplies
no bore, thickness, wall, material, vertex normals, UVs or end treatment.

## Export and interpretation

The glTF contains evaluated geometry, not the editable Blender curve. Its
units, coordinates and indexed LINES keep their standard glTF meaning; glTF does
not define section winding or sweep behavior. For this export, the
[assembly tests](../../demo/src/assembly.test.ts) check the directed
0→1→…→15→0 serialization and metric coordinates. That order is not assumed
for other exporters. Any near-zero local Z in this export is export noise, not
longitudinal detail. The tests also check that off-origin XY coordinates are
retained, not support for arbitrary hierarchies, transforms or numeric scales.
[Provenance](PROVENANCE.md) records the independent native and format checks and
what they establish; the native import's undirected graph does not establish
serialization order.

The [core sampled-section decoder](../../reference/gltf/section.ts) defines the
accepted geometry, accessor layout and tolerances. The
[demo loader](../../demo/src/sampled-section.ts) fetches JSON and resolves
external or data buffer URIs before decoding. Neither is a general glTF
validator or an upload boundary. The convex, geometry-only subset is not a
limit on valid glTF assets; it lets the sweep close the ends flat without
inferring filled regions or holes. This binding does not replace or tighten
[matching-end profile recovery](../../reference/profile.ts), the Modern reader or existing
source examples.

## What the demo adds

The [assembly adapter](../../demo/src/assembly.ts) chooses the path, rigid
station frames and rail offsets. Both rails reuse the section at every station
without changing its dimensions. The [sweep](../../reference/gltf/sweep.ts) adds
faceted walls and exposed flat closures, using an
[untextured native rail/cap material](../../demo/src/rail-material.ts) chosen by
the demo. Ties are separately placed static glTF meshes with native materials.
Placement does not promise welding, watertight attachment or engineering
suitability. The asymmetric fitting is a source/import example, not a public
track component.

[Consumer tests](../../demo/src/loop-force.test.ts) exercise recorded-loop
force coloring outside the ordinary controls. This adds no force or appearance
input to the section and makes no portable or export claim.
