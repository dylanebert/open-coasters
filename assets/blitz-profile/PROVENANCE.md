# Modern rails, spines, and ties

The OBJ files and `Modern.json` are unchanged from [KexEdit's Modern track style](https://github.com/IndividualKex/KexEdit/tree/0bf74c756b6282c589d924087e148909e4b17787/Assets/StreamingAssets/TrackStyles). Retain the upstream [MIT notice](LICENSE.md) and [credits](ATTRIBUTION.md) when redistributing the assets. Felix contributed the track; the upstream credits also name the train, which is not included here.

`ModernRail` supplies two rail contours; `ModernSpine_1` and `ModernSpine_2` each supply one spine contour. `ModernTie_Med` and `ModernTie_Dense` are rigid parts, not profiles. The exports interpret the OBJ coordinates as meters and preserve the source origin and corner shading. The Blender files retain source UVs; the untextured glTF exports omit UVs and have no material assignment. The paint in `Modern.json` is a style choice, not an OBJ material.

[rebuild.py](rebuild.py) replaces the editable Blender files from the archived OBJs, **discarding Blender edits**, and writes the `.gltf`/`.bin` pairs to [`demo/public/assets/`](../../demo/public/assets/). To use the profiles independently, run this from the repository root:

```sh
blender -b --python-exit-code 1 --python assets/blitz-profile/adopt.py -- /tmp/modern.blend /tmp/modern.json
```
