# parts

A part defines reusable geometry, materials and hierarchy. A
[recipe](construction-contract.md) can place a part without changing its definition.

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

[Native glTF part contract](part.ts)
