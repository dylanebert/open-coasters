import {
  Camera,
  DirectionalLight,
  GlobalAmbientLight,
  lookAtRotation,
  StandardRenderer,
  Transform,
  type World,
} from "@dylanebert/shallot";
import { Orbit } from "@dylanebert/shallot/extras";
import { Grid } from "@dylanebert/shallot-grid";

import type { Parameters } from "./track";

export const Scene = {
  create: () => ({ camera: -1, grid: -1, instances: [] as number[][] }),
};
// Positions occupy the first three floats of each eight-float vertex.
export function geometryCenter(vertices: Float32Array): [number, number, number] {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 8)
    for (let axis = 0; axis < 3; axis++) {
      low[axis] = Math.min(low[axis], vertices[i + axis]);
      high[axis] = Math.max(high[axis], vertices[i + axis]);
    }
  return low.map((value, axis) => (value + high[axis]) / 2) as [number, number, number];
}
export function frameTrack(world: World, parameters: Parameters, vertices: Float32Array) {
  frameTrackCenter(world, parameters, geometryCenter(vertices));
}
export function frameTrackCenter(world: World, parameters: Parameters, center: readonly [number, number, number]) {
  const orbit = world.storage(Orbit);
  const camera = world.resource(Scene).camera;
  orbit.pan.set(camera, ...center);
  orbit.distance.set(camera, parameters.configuration === "loop" ? 68 : 19);
}
export function initializeView(world: World) {
  const refs = world.resource(Scene);
  Object.assign(world.resource(GlobalAmbientLight), {
    color: 0xd8e4ff,
    brightness: 380,
  });
  const sun = world.create();
  world.add(sun, Transform, {
    rotation: lookAtRotation(0, 0, 0, 1, -2, -0.35),
  });
  world.add(sun, DirectionalLight, { color: 0xffe8cc, illuminance: 6000 });
  world.storage(DirectionalLight).shadowMapsEnabled.set(sun, 1);
  refs.camera = world.create();
  world.add(refs.camera, Camera, { clearColor: 0x191816 });
  world.add(refs.camera, StandardRenderer);
  world.add(refs.camera, Transform);
  world.add(refs.camera, Orbit, {
    distance: 8,
    pan: [0, 0, 0],
    yaw: 0.7,
    pitch: 0.5,
  });
  refs.grid = world.create();
  world.add(refs.grid, Grid);
}
