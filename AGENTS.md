# Open Coasters

Get maintainer approval before changing a README claim. Keep agent instructions in `AGENTS.md` files, not in a parallel user guide.

[spec.md](spec.md) is the source for the published guide; its section order is the reading order. In `reference/`, keep an operation outside `gltf/` and `usd/` only if neither its inputs nor its outputs depend on a format. Keep asset evidence, reproduction and notices under `assets/`.

## Development and checks

From the repository root, `bun test ./reference` runs the part, profile recovery and glTF preflight tests without a renderer. `uvx --from usd-core==26.8 python -B -m unittest assets/usd-section/test_section.py` checks the USD section reader. From `demo/`, `bun test ./tools/normal-track.test.ts` checks native export and inspection at the command boundary.

After installing `demo/` dependencies, typecheck the reference tests and the modules they import from the repository root: `bun check -p demo/tsconfig.json ./reference/gltf/part.test.ts ./reference/profile.test.ts ./reference/gltf/profile.test.ts`.

From `demo/`, with Bun 1.5.0 or newer:

```sh
bun install --frozen-lockfile
bun run dev
```

The demo requires WebGPU. The Bun preload supplies the shader transform; Vite uses the public Shallot plugin. Local engine links are iteration aids, not committed dependencies; verify the release pin with a frozen install.

`bun run typecheck` covers Svelte components, which `bun check` does not.

Iterate on affected CPU files. `bun run test` is every CPU test; GPU (`*.gpu.test.ts`) and browser (`*.e2e.ts`) checks are explicit tiers. Budgets come from Shallot's `testing` export.

Use CPU state or native bytes where they can decide the claim. Run an affected GPU file for a changed device/resource boundary, or one headless browser subject for changed built-page input, loading or presentation. Dawn requires an adapter. Playwright needs an installed Chromium (`bunx playwright install chromium` if missing) and tests the built `/open-coasters/` route; use headless Chromium unless an interactive run is requested.

Run explicit files with `bun test ./src/<subject>.gpu.test.ts` or `bunx playwright test tests/<subject>.e2e.ts`. The GPU and browser tiers are dispatch-only in `.github/workflows/test.yml`; run them for a named change or doubt, not every local landing.

## Spec site and figures

From `site/`, `bun install --frozen-lockfile && bun run test` checks source/output fidelity, the static HTTP boundary and committed figures without a browser or GPU.

Run `bun install --frozen-lockfile` in `demo/`, `site/` and `visualizer/` before a Pages build. From `site/`, run `bun run build` and serve the result with `bun run preview`. To build elsewhere, pass `bun run build` a directory that does not already contain `open-coasters/`.

After building, `bun run test:page` checks the guide without requiring WebGPU. `bun run test:recipes` checks live edits and requires a native WebGPU adapter. Stop the preview before either check; both start their own server. Set `CHROMIUM_PATH` to use an executable other than Playwright's matching Chromium.

`site/package.json` lists the asset plate capture and annotation commands. Captures require a GPU; annotations reuse the raw PNGs.

For the one-tie still, build and serve `visualizer/` separately. From `visualizer/`, run `VISUALIZER_URL=<served app URL> bun run capture` with a native WebGPU adapter.

Pre-land check: `uvx --from usd-core==26.8 python -B -m unittest assets/usd-section/test_section.py && bun test ./reference ./examples/one-tie.test.ts ./examples/repeated-tie.test.ts ./visualizer/model.test.ts && cd demo && bun install --frozen-lockfile && bun check -p tsconfig.json ../reference/gltf/part.test.ts ../reference/profile.test.ts ../reference/gltf/profile.test.ts && bun check && bun run typecheck && bun run test && bun test ./tools/normal-track.test.ts && cd ../site && bun install --frozen-lockfile && bun run test`.
