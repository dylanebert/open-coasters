# USD part binding

USD is a delivery format for static [parts](../../spec.md#instance-contract) in standalone stages.

A USD part retains its authored origin, root and child transforms, native mesh topology (including polygon connectivity and winding), and bound material identity. Set the stage's `defaultPrim` to the top-level prim that represents the part. Author `metersPerUnit` as a positive finite number and `upAxis` as `Y` or `Z`; do not rely on application defaults. Evaluate the native transforms to get stage coordinates, then multiply lengths by `metersPerUnit`. Renderers and recipes are not required to use Y-up. Do not infer a new front from bounds. Resolve native material bindings to the actual bound materials; matching shader values alone do not preserve material identity.

Open the whole standalone stage before selecting the part. A bound material can live in a sibling scope outside the selected hierarchy; that scope is not part geometry.

See the [placed tie evidence](../../assets/usd-tie/PROVENANCE.md) for a verifier specific to that fixture, not a validator for other parts. This binding preserves native material identity, not rendered appearance. It does not cover external composition, texture or material conversion, USD recipe output, or USD loading in the Shallot demo.
