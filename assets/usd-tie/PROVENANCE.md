# USD tie

[tie.usda](tie.usda) is an original Open Coasters asset, exported from Blender by [author.py](author.py) and covered by the [MIT license](../../LICENSE).

The stage is Z-up with centimeter units. The root transform supplies the unit conversion; the tie's long edge measures 1.20 m. Import the complete file: masking the stage to `/Tie` excludes its material at `/_materials/TieSteel`.

From the repository root, run `python assets/usd-tie/check-openusd.py -v` with OpenUSD's Python bindings to check this tie's placement, winding, and bound material. The [USD part binding](../../reference/usd/part.md) defines the rules for other parts.
