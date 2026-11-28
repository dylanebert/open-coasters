# open coasters

Open Coasters is a specification for sharing reusable roller coaster assets across tools. Share a tie or rail cross-section on its own, or use it in a recipe to place ties and sweep rails along a path. Other tools can read the exported geometry without running the recipe.

This repository contains sample assets and a TypeScript reference implementation.

[Read the spec](https://dylanebert.com/open-coasters/) for the asset rules and worked recipes.

## demo

[Try the demo](https://dylanebert.com/open-coasters/demo/) in a browser with WebGPU. Start with **Rail**: change the path, tie spacing, or rail separation and see how the track changes. The runnable examples live in [`demo/`](demo/).

To run the demo locally from a checkout with [Bun](https://bun.sh/) 1.4.4 or newer:

```sh
cd demo
bun install --frozen-lockfile
bun run dev
```

MIT, see [`LICENSE`](LICENSE).
