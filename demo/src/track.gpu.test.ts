import { beforeAll, afterAll, expect, test } from "bun:test";
import { DirectionalLight, Meshes, MeshInstance, type MeshHandle } from "@dylanebert/shallot";
import { openGpuApp } from "@dylanebert/shallot/testing/gpu";
import { TIMEOUT } from "@dylanebert/shallot/testing";
import { attachTexture, captureTexture } from "@dylanebert/shallot/rendering";
import { effective, initialConfiguration } from "./configuration";
import { liveScene } from "./live";
import { Scene } from "./scene";
import { defaults } from "./track";

const track = (path: "straight" | "curve" | "loop", secondSpine: boolean) =>
  effective({ ...initialConfiguration, selected: "track", values: { ...initialConfiguration.values, track: { path, secondSpine } } });
const live = liveScene(track("straight", false), name => new URL(`../public/assets/${name}.gltf`, import.meta.url));
let app: Awaited<ReturnType<typeof openGpuApp>>;
beforeAll(async () => {
  app = await openGpuApp({ plugins: [live.plugin] });
  attachTexture(app.world, app.world.resource(Scene).camera, { width: 384, height: 288 });
}, TIMEOUT.startup);
afterAll(() => app?.dispose());
const frame = async () => {
  app.world.step(0);
  const image = await captureTexture(app.world, app.world.resource(Scene).camera);
  await app.world.frameFence;
  return image.rgba;
};

for (const path of ["straight", "curve", "loop"] as const) for (const secondSpine of [false, true])
  test(`Dawn: ${path}, second spine ${secondSpine}, draws its rails, spine and every tie`, async () => {
    await live.update(track(path, secondSpine));
    const w = app.world, { instances } = w.resource(Scene);
    const indexCount = (entity: number) => w.resource(Meshes).get(w.storage(MeshInstance).mesh.get(entity) as MeshHandle)!.indexCount;
    // 56 authored profile edges with one spine and 80 with two; 300 and 432 cap indices.
    expect(indexCount(instances[0][0]) + indexCount(instances[1][0])).toBe((secondSpine ? 80 : 56) * 192 * 6 + (secondSpine ? 432 : 300));
    const count = Math.ceil((path === "straight" ? 12 : path === "curve" ? 4 * Math.PI : 108.5071019065) / defaults.spacing);
    expect(instances.slice(2).map(([entity]) => indexCount(entity))).toEqual(
      [896 * 3, ...(secondSpine ? [76 * 3] : [])].flatMap(indices => Array(count).fill(indices)));
    const shown = await frame();
    for (const part of [0, 1]) {
      const [entity] = instances[part], mesh = w.storage(MeshInstance).mesh.get(entity);
      w.remove(entity, MeshInstance);
      const hidden = await frame();
      let pixels = 0;
      for (let i = 0; i < shown.length; i += 4)
        if (Math.max(...[0, 1, 2].map(c => Math.abs(shown[i + c] - hidden[i + c]))) > 8) pixels++;
      w.add(entity, MeshInstance, { mesh });
      expect(pixels).toBeGreaterThan(100);
    }
  }, TIMEOUT.gpu);

test("Dawn: standard directional light shapes the track", async () => {
  await live.update(track("curve", false));
  const w = app.world, lit = await frame();
  // Remove only the standard sun, leaving ambient, geometry, material and camera alone.
  for (const eid of w.query([DirectionalLight])) w.storage(DirectionalLight).illuminance.set(eid, 0);
  const ambient = await frame();
  let shaped = 0;
  for (let i = 0; i < lit.length; i += 4) {
    // Cyan subject mask excludes the neutral grid and background.
    if (lit[i+1] > lit[i] * 1.4 && lit[i+2] > lit[i] * 1.4 &&
        Math.max(lit[i+1]-ambient[i+1], lit[i+2]-ambient[i+2]) > 12) shaped++;
  }
  expect(shaped).toBeGreaterThan(100);
}, TIMEOUT.gpu);
