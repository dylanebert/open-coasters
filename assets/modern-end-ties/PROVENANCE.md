# Modern start and end ties

[Modern_StartTie.obj](Modern_StartTie.obj) and [Modern_EndTie.obj](Modern_EndTie.obj) are unchanged from [KexEdit's Modern track style](https://github.com/IndividualKex/KexEdit/tree/0bf74c756b6282c589d924087e148909e4b17787/Assets/StreamingAssets/TrackStyles). Retain the upstream [MIT notice](LICENSE.md) and [credits](ATTRIBUTION.md) when redistributing them. These are Felix's track parts, not train assets.

The [start](../../demo/public/assets/Modern_StartTie.gltf) and [end](../../demo/public/assets/Modern_EndTie.gltf) ties are separate static meshes. Both keep the original origin: the start tie lies on its negative Z side and the end tie on its positive Z side. Their names do not specify where to place or attach them. The glTF exports retain the source geometry and normalized corner normals, interpret coordinates as meters, and have no material assignment. Source UVs remain in the editable Blender files, not in the untextured glTF exports.

[rebuild.py](rebuild.py) replaces the editable files from the archived OBJs, discarding Blender edits. [check-source.py](check-source.py) compares the exports with the archived sources without requiring Blender.
