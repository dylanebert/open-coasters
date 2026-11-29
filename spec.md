# open coasters

a specification for reusable coaster assets

in this doc:

- [asset contract](#asset-contract): how assets (e.g. ties, rails, props) are defined
- [recipe contract](#construction-contract): how recipes for placing assets and generating geometry are defined

## contents

1. [asset contract](#asset-contract)
   - [parts](#instance-contract)
   - [profiles](#profile-contract)
   - [shared conventions](#asset-conventions)
2. [recipe contract](#construction-contract)
3. [recipe API](#placement-reference)

## asset contract

Assets are reusable parts and profiles, independent of a track layout or
placement recipe.

### parts <a name="instance-contract"></a>

A part defines reusable geometry, materials and hierarchy. A
[recipe](#construction-contract) can place a part without changing its definition.

<div class="figure-pair tie-pair">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/tie-frame-dark.png">
  <img src="assets/figures/tie-frame-light.png" alt="One tie in orthographic view, with its authored origin O and local +X, +Y and +Z axes labeled.">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/tie-context-dark.png">
  <img src="assets/figures/tie-context-light.png" alt="The same authored tie, solid with origin O and local XYZ axes, reused in a faint straight segment of repeated ties and two illustrative rails. Context only; placement rules remain separate.">
</picture>
</div>

Part bindings: [glTF](reference/gltf/part.ts) · [USD](reference/usd/part.md)

### profiles <a name="profile-contract"></a>

Profiles define cross-sections, such as the shape of a rail. A
sweep carries a profile along a
path to generate geometry.

<div class="figure-pair profile-pair">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/profile-dark.png">
  <img src="assets/figures/profile-light.png" alt="An illustrative polygonal profile viewed straight-on in XY, with vertex dots, local origin O, X/Y axes and +Z pointing toward the reader.">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/profile-extrusion-dark.png">
  <img src="assets/figures/profile-extrusion-light.png" alt="The profile forms an uncapped rail in a straight track segment. Its origin and axes are marked; the ties and opposite rail are faint.">
</picture>
</div>

[Recover a cross-section from an uncapped extrusion](reference/profile.ts) ([glTF input checks](reference/gltf/profile.ts)). To read curves drawn directly as a section, see the [USD section reader](reference/usd/section.py) and its [example](assets/usd-section/PROVENANCE.md).

### shared conventions <a name="asset-conventions"></a>

- Meters, right-handed coordinates; axis conversion preserves units and geometry
- Keep authored origins and coordinates; no bounds inference, recentering or normalization
- Geometry, materials and transforms keep their native format's meaning

## recipe contract <a name="construction-contract"></a>

<span id="construction-contract--placements"></span>A recipe places parts or sweeps profiles along a path. Contributors can share an asset with or without a recipe. Other tools can read the exported geometry without running the recipe or supporting its [operations](#placement-reference).

Place a tie 2 m from the start of the path. The examples share a 5 m `path`; `tie` is a part loaded from glTF. [`sampleFrames`](#placement-reference--sampleframes) gives a position and orientation at 2 m; [`instance`](#placement-reference--instance) places the tie in that frame.

```ts
const frames = sampleFrames(path, [2]);
const result = instance(tie, frames);
```

<figure class="one-tie">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/one-tie-dark.png">
  <img src="assets/figures/one-tie-light.png" width="540" height="340" alt="A tie banked on the path at 2 m, with arrows labeled +X, +Y and −Z.">
</picture>
</figure>

### repeated ties <a name="construction-contract--repeated-ties"></a>

Use [`repeat`](#placement-reference--repeat) to space copies of the tie along the same path. The first tie stays 0.15 m from the start.

```ts
const spacing = 0.6;
const ties = repeat(tie, {
  path,
  spacing,
  startOffset: 0.15,
  allowed: [{ start: 0, end: 5 }],
});
```

<figure class="repeated-ties">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/curved-ties-dark.png">
  <img src="assets/figures/curved-ties-light.png" width="540" height="340" alt="Blitz ties banked along the curved centerline.">
</picture>
</figure>

### sweep a rail <a name="construction-contract--sweep-a-rail"></a>

Sweep a rail 0.60 m left of the path. Sample frames at each recorded distance in `path.distances` at or before `trackEnd`. Shift the frames sideways without turning them with [`offsetFrames`](reference/geometry.ts), a helper outside the recipe API. [`sweep`](#placement-reference--sweep) takes a decoded cross-section (`profile`) and a glTF material (`metal`) for the walls and end caps. The faint line is the path centerline.

```ts
const trackEnd = 5.00;
const stations = path.distances.filter(
  s => s <= trackEnd,
);
const frames = sampleFrames(path, stations);
const railFrames = offsetFrames(frames, {
  translation: [-0.60, 0, 0],
  rotation: [0, 0, 0, 1],
});
const rail = sweep(
  profile, railFrames, metal,
);
```

<figure class="swept-rail">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/swept-rail-dark.png">
  <img src="assets/figures/swept-rail-light.png" width="540" height="340" alt="One rail follows the curved path. A profile label points to its fixed near end; a faint line marks the path centerline.">
</picture>
</figure>

### putting it together <a name="construction-contract--putting-it-together"></a>

Sweep both rails and [`join`](#placement-reference--join) them with the ties. Use the same frames for both rails, including one at the cut even when that distance is not recorded in the path. Spacing changes only the ties, whose placement distances must be less than `trackEnd - 0.06`.

```ts
const spacing = 0.6;
const trackEnd = 5.00;
const stations = [
  ...path.distances.filter(s => s < trackEnd),
  trackEnd,
];
const frames = sampleFrames(path, stations);
const leftFrames = offsetFrames(frames, {
  translation: [-0.60, 0, 0],
  rotation: [0, 0, 0, 1],
});
const rightFrames = offsetFrames(frames, {
  translation: [0.60, 0, 0],
  rotation: [0, 0, 0, 1],
});
const leftRail = sweep(
  profile, leftFrames, metal,
);
const rightRail = sweep(
  profile, rightFrames, metal,
);
const ties = repeat(tie, {
  path,
  spacing,
  startOffset: 0.15,
  allowed: [{ start: 0, end: trackEnd - 0.06 }],
});
const track = join([leftRail, rightRail, ties]);
```

<figure class="joined-track">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/joined-track-dark.png">
  <img src="assets/figures/joined-track-light.png" width="540" height="340" alt="Two rails follow a banked path, with ties where there is room before the end.">
</picture>
</figure>

### leave a gap between ties <a name="construction-contract--leave-a-gap-between-ties"></a>

Leave a gap without changing the rails. Replace the joined recipe’s `ties` block to omit ties placed at or after 1.1 m and before `gapEnd`.

```ts
const gapEnd = 2.2;
const ties = repeat(tie, {
  path,
  spacing,
  startOffset: 0.15,
  allowed: [
    { start: 0, end: trackEnd - 0.06 },
  ],
  excluded: [{ start: 1.1, end: gapEnd }],
});
```

<figure class="tie-gap">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/figures/tie-gap-dark.png">
  <img src="assets/figures/tie-gap-light.png" width="540" height="340" alt="Two rails on the banked curve with the ties that fall outside the excluded span.">
</picture>
</figure>

The remaining ties stay at their original distances.

## recipe API <a name="placement-reference"></a>

| function | returns |
| --- | --- |
| <span id="placement-reference--sampleframes">[`sampleFrames`](reference/geometry.ts)</span>`(path, distances)` | a frame at each requested distance |
| <span id="placement-reference--instance">[`instance`](reference/gltf/placement.ts)</span>`(content, frames)` | one placement per frame |
| <span id="placement-reference--repeat">[`repeat`](reference/gltf/repeat.ts)</span>`(content, options)` | placements at regularly spaced distances in an `allowed` span and outside all `excluded` spans |
| <span id="placement-reference--sweep">[`sweep`](reference/gltf/sweep.ts)</span>`(section, frames, material)` | one placement of geometry swept from a [decoded section](reference/gltf/section.ts) through ordered [frames](reference/geometry.ts) |
| <span id="placement-reference--join">[`join`](reference/gltf/placement.ts)</span>`(constructions)` | placements from the supplied recipe results, in input order |
