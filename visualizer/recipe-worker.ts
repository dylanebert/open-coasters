import { readNative } from '../reference/gltf/native';
import { sampledSection } from '../reference/gltf/section';
import { defaultSpacing, defaultTrackEnd, guideTies, tieGap } from '../site/src/guide-recipe';
import { tieAt } from './model';
import { palettes } from './palettes';
import { railEnd } from './rail-end';
import { recipeRenderer, type Inputs, type Theme } from './recipe-protocol';
import { openScene } from './scene';
import { sceneGeometry } from './view';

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

async function open(panel: string, signal: AbortSignal, onDeviceLost: () => void) {
  const adapter = await navigator.gpu?.requestAdapter();
  signal.throwIfAborted();
  if (!adapter) throw Error('Worker adapter unavailable');
  const one = panel === 'one-tie', sweep = panel === 'swept-rail', gap = panel === 'tie-gap';
  const joined = panel === 'joined-track' || gap;
  const [snapshot, profile] = await Promise.all([
    sweep ? undefined : (tieSnapshot ??= readNative(asset('blitz-tie.gltf'))),
    sweep || joined ? (section ??= loadSection(asset('assembly-section.gltf'))) : undefined,
  ]);
  signal.throwIfAborted();
  const tie = snapshot && { snapshot };
  const scene = await openScene(null, {
    tie, adapter, signal, course: !one && !joined, onDeviceLost,
    emitter: profile && (world => railEnd(world, profile, joined)),
  });
  return {
    dispose: scene.dispose,
    async prepare(inputs: Inputs, theme: Theme) {
      const end = inputs.trackEnd ?? defaultTrackEnd;
      const single = one ? tieAt(tie!, inputs.distance) : undefined;
      const construction = single?.construction ?? (sweep ? { placements: [] } : guideTies(
        tie!, inputs.spacing ?? defaultSpacing, joined ? end : undefined, gap ? tieGap(inputs.gapEnd) : undefined,
      ));
      const geometry = single && sceneGeometry(single.pose, single.distance);
      const exportFrame = await scene.prepareLive(construction, palettes[theme].bg, theme, end);
      return { exportFrame, geometry };
    },
  };
}

const receive = recipeRenderer(open, (reply, transfer = []) => postMessage(reply, transfer));
self.onmessage = ({ data }) => { void receive(data); };
