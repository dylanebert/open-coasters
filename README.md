# open coasters

Open Coasters is a specification for sharing and reusing roller coaster assets across tools.

This repository contains sample assets and a TypeScript reference implementation.

The [spec](https://dylanebert.com/open-coasters/) explains how assets are defined and used.

## demo

[Try the demo](https://dylanebert.com/open-coasters/demo/) in a browser with WebGPU. Start with **Rail**: change the path, tie spacing, or rail separation and see how the track changes. See how the [demo places the ties and updates the rails](demo/src/live.ts), using the [tie](demo/public/assets/assembly-tie-bar.gltf) and [rail profile](demo/public/assets/assembly-section.gltf).

To run the demo locally from a checkout with [Bun](https://bun.sh/) 1.4.4 or newer:

```sh
cd demo
bun install --frozen-lockfile
bun run dev
```

MIT, see [`LICENSE`](LICENSE).
