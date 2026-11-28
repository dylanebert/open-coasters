import { Camera, CameraMode, DirectionalLight, GlobalAmbientLight, StandardRenderer, StandardRenderingPlugin, Transform, createApp, lookAtRotation, resetInterpolation } from '@dylanebert/shallot';
import { Tonemapping, TonemappingMethod, attachTexture, captureTexture } from '@dylanebert/shallot/rendering';
import { loadGltfScene, spawnGltfScene } from '@dylanebert/shallot/gltf';
import { nativeURL, type Construction } from '../reference/gltf/native';
import { view } from './view';

export async function openScene(canvas: HTMLCanvasElement, construction: Construction, bg: string) {
  const { width, height, size, camera: eye, target: look } = view;
  const { content, frame } = construction.placements[0]!;
  const doc = content.snapshot.document;
  // This specimen has one mesh at identity. Its mesh transform is its placement.
  const roots = doc.scenes[doc.scene].nodes;
  const node = doc.nodes[roots[0]];
  if (roots.length !== 1 || node.mesh === undefined ||
    ['children', 'matrix', 'translation', 'rotation', 'scale', 'skin'].some(key => key in node)) {
    throw Error('Expected the archived Blitz tie at its local origin');
  }
  const ctx = canvas.getContext('2d')!;
  let mesh: Awaited<ReturnType<typeof loadGltfScene>>;
  let camera: number;
  canvas.width = width;
  canvas.height = height;
  const app = await createApp({ pixelRatio: 1, plugins: [{
    name: 'OneTie', dependencies: [StandardRenderingPlugin], async initialize(world) {
      mesh = await loadGltfScene(world, nativeURL(doc));
      Object.assign(world.resource(GlobalAmbientLight), { brightness: 350 });
      const light = world.create();
      world.add(light, DirectionalLight, { illuminance: 1800 });
      world.add(light, Transform, { rotation: lookAtRotation(-1, 2, 3, 0, 0, 0, 0, 1, 0) });
      camera = world.create();
      world.add(camera, Camera, { mode: CameraMode.Orthographic, size, near: .1, far: 10 });
      world.add(camera, Tonemapping, { method: TonemappingMethod.None });
      world.add(camera, StandardRenderer);
      world.add(camera, Transform, { translation: [...eye], rotation: lookAtRotation(eye[0]!, eye[1]!, eye[2]!, look[0]!, look[1]!, look[2]!, 0, 1, 0) });
      attachTexture(world, camera, { width, height });
    },
  }] });
  const { world } = app;
  return {
    async holdStill() {
      world.storage(Camera).clearColor.set(camera, parseInt(bg.slice(1), 16));
      const instance = spawnGltfScene(world, mesh);
      if (instance.entities.length !== 1) throw Error('Expected one Blitz tie mesh');
      const specimen = instance.entities[0]!;
      const t = world.storage(Transform);
      t.translation.set(specimen, ...frame.translation as [number, number, number]);
      t.rotation.set(specimen, ...frame.rotation as [number, number, number, number]);
      resetInterpolation(world, specimen);
      world.step(0);
      await world.frameFence;
      const { rgba, width, height } = await captureTexture(world, camera);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
      // Let the browser present the completed bitmap before advertising readiness.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    },
    dispose() {
      app.dispose();
    },
  };
}
