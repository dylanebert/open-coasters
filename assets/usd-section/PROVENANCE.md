# Read a USD section

[section.usda](section.usda) contains an open strip and two closed loops under a common frame. Read those curves in the frame's local XY plane with OpenUSD's Python bindings, from the repository root:

```sh
python reference/usd/section.py assets/usd-section/section.usda \
  /Source/Frame /Source/Frame/Strip /Source/Frame/Offset/Loops
python -m unittest assets/usd-section/test_section.py -v
```

For another asset, substitute its stage file, frame path, and ordered curve paths. The [reader](../../reference/usd/section.py) extracts the selected section, not a filled region or a swept surface.
