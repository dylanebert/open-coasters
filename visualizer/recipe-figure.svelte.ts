import { flushSync, mount, unmount } from 'svelte';
import { offsetFrames, sampleFrames } from '../reference/geometry';
import { readNative } from '../reference/gltf/native';
import { sampledSection } from '../reference/gltf/section';
import { defaultSpacing, defaultTrackEnd, guideTies, tieGap } from '../site/src/guide-recipe';
import { path, tieAt } from './model';
import { palettes } from './palettes';
import RecipeAnnotations from './RecipeAnnotations.svelte';
import { railEnd } from './rail-end';
import { openScene } from './scene';
import { project, sceneGeometry, view } from './view';

type Inputs = Partial<Record<'distance' | 'spacing' | 'trackEnd' | 'gapEnd', number>>;
const asset = (name: string) => new URL(`/open-coasters/demo/assets/${name}`, location.origin);
let tieSnapshot: ReturnType<typeof readNative> | undefined;
let section: ReturnType<typeof loadSection> | undefined;

async function loadSection(url: URL) {
  const load = async (url: URL) => {
    const response = await fetch(url);
    if (!response.ok) throw Error(`Section asset unavailable: ${response.status}`);
    return response;
  };
  const document = await (await load(url)).json();
  return sampledSection(document, await Promise.all(document.buffers.map(async ({ uri }: { uri: string }) =>
    (await load(new URL(uri, url))).arrayBuffer())));
}

export async function openFigure(panel: string, target: HTMLElement, adapter: GPUAdapter, fail: () => void) {
  const one = panel === 'one-tie', sweep = panel === 'swept-rail', gap = panel === 'tie-gap';
  const joined = panel === 'joined-track' || gap;
  const [snapshot, profile] = await Promise.all([
    sweep ? undefined : (tieSnapshot ??= readNative(asset('blitz-tie.gltf'))),
    sweep || joined ? (section ??= loadSection(asset('assembly-section.gltf'))) : undefined,
  ]);
  const tie = snapshot && { snapshot };
  const canvas = document.createElement('canvas');
  target.append(canvas);
  const scene = await openScene(canvas, {
    tie, adapter, course: !one && !joined, onDeviceLost: fail,
    emitter: profile && (world => railEnd(world, profile, joined)),
  });
  const props = $state<{ theme: keyof typeof palettes; geometry?: ReturnType<typeof sceneGeometry>; label?: number[] }>({ theme: 'light' });
  if (sweep) {
    const [near] = offsetFrames(sampleFrames(path, [0]), { translation: [-.60, 0, 0], rotation: [0, 0, 0, 1] });
    props.label = project(near!.translation as [number, number, number], view);
  }
  const annotations = mount(RecipeAnnotations, { target, props });
  return {
    async prepare(inputs: Inputs, theme: keyof typeof palettes) {
      const end = inputs.trackEnd ?? defaultTrackEnd;
      const single = one ? tieAt(tie!, inputs.distance) : undefined;
      const construction = single?.construction ?? (sweep ? { placements: [] } : guideTies(
        tie!, inputs.spacing ?? defaultSpacing, joined ? end : undefined, gap ? tieGap(inputs.gapEnd) : undefined,
      ));
      const geometry = single && sceneGeometry(single.pose, single.distance);
      const present = await scene.prepareLive(construction, palettes[theme].bg, theme, end);
      return () => {
        present();
        flushSync(() => { props.theme = theme; props.geometry = geometry; });
      };
    },
    dispose() {
      void unmount(annotations);
      scene.dispose();
    },
  };
}
