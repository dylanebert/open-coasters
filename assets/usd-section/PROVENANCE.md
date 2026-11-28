# USD section fixture and evidence

[section.usda](section.usda) supplies a frame within a transformed parent. The
frame has an open strip and an unselected curve as direct children, and two
closed loops under a transformed child. The [USD section binding](../../reference/usd/section.py) defines what is read
from the selected geometry.

## Independent expectations

[test_section.py](test_section.py) compares metric XY and source placement
against values calculated by hand from the authored transforms. It checks that a
different frame or selection changes the extracted geometry and that changing
stage up does not rotate it. Transform tests cover reset stacks, inverse ops,
and ignoring overridden or unselected ops. Negative cases cover invalid
selection, bad counts, off-plane points, a repeated closing point, cubic and
pinned curves, a singular frame, dangling transform ops, and time samples.

## Recorded checks

From the repository root, use Python with OpenUSD's `pxr` bindings. The reader
invocation and all 14 tests passed for the binding draft with Python 3.14.8
and OpenUSD 26.08, using the preload described below.

```sh
python -B reference/usd/section.py assets/usd-section/section.usda \
  /Source/Frame /Source/Frame/Strip /Source/Frame/Offset/Loops
python -B -m unittest assets/usd-section/test_section.py -v
```

If importing `pxr` fails with a static TLS error, see the
[host-specific workaround](../usd-tie/PROVENANCE.md#recorded-checks).
To read another standalone section, substitute its stage file, frame path, and
ordered curve paths in the first command.

The reader imposes implementation restrictions beyond the binding. In addition
to the binding's vertex counts and nondegenerate edges, it requires at least two
distinct metric XY positions per open curve and at least three per closed curve,
using exact equality. For the selected frame and each selected curve prim, the
reader requires a finite affine composed world transform. It rejects time samples
and splines on the transform op order and effective op attributes, and rejects
dangling effective op entries. It checks only the ops after the last reset in an
order and stops walking ancestors at a reset stack. To enforce the binding's
invertible-frame rule, the reader checks that the frame's world transform has a
finite, nonzero linear determinant; it does not apply this check to curve transforms.

The reader does not validate the whole stage, filled regions, curve appearance,
or downstream sweep.
