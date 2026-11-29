import { flushSync, mount, unmount } from 'svelte';
import { offsetFrames, sampleFrames } from '../reference/geometry';
import { path } from './model';
import RecipeAnnotations from './RecipeAnnotations.svelte';
import type { Geometry, Theme } from './recipe-protocol';
import { project, view } from './view';

export function mountFigure(panel: string, target: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.width = view.width;
  canvas.height = view.height;
  const bitmap = canvas.getContext('bitmaprenderer');
  if (!bitmap) throw Error('ImageBitmap presentation unavailable');
  target.append(canvas);
  const props = $state<{ theme: Theme; geometry?: Geometry; label?: number[] }>({ theme: 'light' });
  if (panel === 'swept-rail') {
    const [near] = offsetFrames(sampleFrames(path, [0]), { translation: [-.60, 0, 0], rotation: [0, 0, 0, 1] });
    props.label = project(near!.translation as [number, number, number], view);
  }
  const annotations = mount(RecipeAnnotations, { target, props });
  return {
    present(image: ImageBitmap, theme: Theme, geometry: Geometry) {
      bitmap.transferFromImageBitmap(image);
      flushSync(() => { props.theme = theme; props.geometry = geometry; });
    },
    dispose() { void unmount(annotations); },
  };
}
