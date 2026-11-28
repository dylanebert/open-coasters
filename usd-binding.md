# USD asset binding

USD is a delivery format for [parts](spec.md#instance-contract) and [profile section geometry](spec.md#profile-contract). This binding covers static assets in standalone stages.

## Parts

A USD part retains its authored origin, root and child transforms, native mesh topology (including polygon connectivity and winding), and bound material identity. Set the stage's `defaultPrim` to the top-level prim that represents the part. Author `metersPerUnit` as a positive finite number and `upAxis` as `Y` or `Z`; do not rely on application defaults. Evaluate the native transforms to get stage coordinates, then multiply lengths by `metersPerUnit`. Renderers and recipes are not required to use Y-up. Do not infer a new front from bounds. Resolve native material bindings to the actual bound materials; matching shader values alone do not preserve material identity.

Open the whole standalone stage before selecting the part. A bound material can live in a sibling scope outside the selected hierarchy; that scope is not part geometry.

See the [placed tie evidence](assets/usd-tie/PROVENANCE.md) for a verifier specific to that fixture, not a validator for other parts.

## Sections

Declare one `Xform` as the section frame and explicitly list one or more distinct descendant `BasisCurves` prims by absolute prim path. The stage needs the same explicit units and up axis as a part. The frame transform must be invertible. For each curve point, apply the composed curve-to-stage transform, then the inverse of the composed frame-to-stage transform, then multiply by `metersPerUnit`. The section is the resulting frame-local XY; reject points more than `1e-6` m off that plane. Stage up does not rotate the section XY. The reader reports the frame's source placement separately, in the source stage axes with translation in meters.

Use static, linear curves. `curveVertexCounts` splits each prim's ordered points into separate curves; curves are returned in selection order, then in authored order within each prim. `nonperiodic` is an open polyline with at least two vertices; `periodic` is a closed polyline with at least three, joined from last to first without repeating the first vertex. Degenerate XY edges are rejected.

The [section reader](assets/usd-section/check_section.py) reads the selected frame and curves from a supplied stage, not just the fixture. It reports ordered metric XY and closure for each curve and a separate row-vector frame-to-world matrix. See the [section evidence](assets/usd-section/PROVENANCE.md) for reproduction.

## Limits

The section binding covers selected curve geometry and connectivity, not filled regions or curve imaging (including widths and shading). The part binding preserves native material identity, not rendered appearance. Neither the tie verifier nor the section reader establishes downstream sweep behavior or rendered appearance. This binding does not cover cubic curves, external composition, texture or material conversion, USD recipe output, or USD loading in the Shallot demo.
