# Blitz tie

[ModernTie_Light.obj](ModernTie_Light.obj) is archived unchanged from [KexEdit](https://github.com/IndividualKex/KexEdit/blob/0bf74c756b6282c589d924087e148909e4b17787/Assets/StreamingAssets/TrackStyles/ModernTie_Light.obj). Retain the upstream [MIT notice](LICENSE.md) and [credits](ATTRIBUTION.md) when redistributing it. Felix contributed the Modern track; no train asset is included.

The [glTF tie](../../demo/public/assets/blitz-tie.gltf) interprets the OBJ coordinates as meters: it spans 1.2 m across X and retains its authored origin rather than the center of its bounds. [rebuild.py](rebuild.py) replaces the [editable Blender file](blitz-tie.blend) from the OBJ, discarding Blender edits.

To inspect two placements of the same mesh in Blender, run this from the repository root and open the output file:

```sh
blender --background --python assets/blitz-tie/place-twice.py -- /tmp/ties.blend
```
