<script lang="ts">
  import { onMount } from 'svelte';
  import { readNative } from '../reference/gltf/native';
  import { tieAt } from './model';
  import { sceneGeometry } from './view';
  import { palettes } from './palettes';
  import TieAxes from './TieAxes.svelte';
  import { openScene } from './scene';

  const theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const { bg, ink } = palettes[theme];
  let canvas: HTMLCanvasElement;
  let geometry = $state<ReturnType<typeof sceneGeometry>>();
  let distance = $state<number>();
  let error = $state('');

  onMount(() => {
    let scene: Awaited<ReturnType<typeof openScene>> | undefined;
    let disposed = false;
    void (async () => {
      const snapshot = await readNative(new URL('assets/blitz-tie.gltf', document.baseURI));
      if (disposed) return;
      const result = tieAt({ snapshot });
      scene = await openScene(canvas, { tie: { snapshot } });
      if (disposed) { scene.dispose(); return; }
      await scene.holdStill(result.construction, bg);
      if (!disposed) {
        geometry = sceneGeometry(result.pose, result.distance);
        distance = result.distance;
      }
    })().catch(reason => {
      if (!disposed) error = String(reason);
    });
    return () => {
      disposed = true;
      scene?.dispose();
    };
  });
</script>

<main style:color-scheme={theme} data-ready={distance !== undefined} data-distance={distance}>
  <div class="viewport">
    <canvas bind:this={canvas} aria-label="Blitz tie banked on the sampled path"></canvas>
    {#if geometry}
    <TieAxes {geometry} {bg} {ink} />
    {/if}
  </div>
  {#if error}<p role="alert">The 3D view could not start: {error}</p>{/if}
</main>

<style>
  :global(body) { margin: 0; font: 1rem system-ui, sans-serif; }
  main { max-width: 540px; margin: auto; }
  .viewport { position: relative; aspect-ratio: 1080 / 680; }
  canvas, .viewport :global(svg) { display: block; width: 100%; height: 100%; position: absolute; inset: 0; }
</style>
