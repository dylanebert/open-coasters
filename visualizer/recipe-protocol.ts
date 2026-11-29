import type { palettes } from './palettes';
import type { sceneGeometry } from './view';

export type Inputs = Partial<Record<'distance' | 'spacing' | 'trackEnd' | 'gapEnd', number>>;
export type Theme = keyof typeof palettes;
export type Geometry = ReturnType<typeof sceneGeometry> | undefined;

export type Request = { figure: number } & (
  | { type: 'open'; panel: string }
  | { type: 'prepare'; revision: number; inputs: Inputs; theme: Theme }
  | { type: 'export' | 'discard'; revision: number }
  | { type: 'dispose' }
);
export type Reply = { figure: number } & (
  | { type: 'opened' | 'failed' }
  | { type: 'prepared'; revision: number; geometry: Geometry }
  | { type: 'frame'; revision: number; image: ImageBitmap }
  | { type: 'rejected'; revision: number }
);
type Scene = {
  prepare(inputs: Inputs, theme: Theme): Promise<{ geometry: Geometry; exportFrame: () => ImageBitmap }>;
  dispose(): void;
};

export function recipeRenderer(
  open: (panel: string, signal: AbortSignal, lost: () => void) => Promise<Scene>,
  send: (reply: Reply, transfer?: Transferable[]) => void,
) {
  const figures = new Map<number, {
    abort: AbortController;
    scene?: Scene;
    frame?: { revision: number; exportFrame?: () => ImageBitmap };
  }>();

  function dispose(figure: number) {
    const state = figures.get(figure);
    if (!state) return;
    figures.delete(figure);
    state.abort.abort();
    state.scene?.dispose();
  }

  return async (request: Request) => {
    const { figure } = request;
    if (request.type === 'open') {
      const state = { abort: new AbortController(), scene: undefined as Scene | undefined };
      figures.set(figure, state);
      const { signal } = state.abort;
      const fail = () => {
        if (signal.aborted) return;
        dispose(figure);
        send({ figure, type: 'failed' });
      };
      try {
        const scene = await open(request.panel, signal, fail);
        if (signal.aborted) { scene.dispose(); return; }
        state.scene = scene;
        send({ figure, type: 'opened' });
      } catch { fail(); }
      return;
    }
    if (request.type === 'dispose') { dispose(figure); return; }
    const state = figures.get(figure);
    if (!state?.scene) return;
    const { revision } = request;
    if (request.type === 'prepare') {
      const frame = { revision, exportFrame: undefined as (() => ImageBitmap) | undefined };
      state.frame = frame;
      const current = () => !state.abort.signal.aborted && state.frame === frame;
      try {
        const { geometry, exportFrame } = await state.scene.prepare(request.inputs, request.theme);
        if (!current()) return;
        frame.exportFrame = exportFrame;
        send({ figure, type: 'prepared', revision, geometry });
      } catch {
        if (!current()) return;
        state.frame = undefined;
        send({ figure, type: 'rejected', revision });
      }
    } else if (state.frame?.revision === revision) {
      const { exportFrame } = state.frame;
      state.frame = undefined;
      if (request.type === 'discard' || !exportFrame) return;
      try {
        const image = exportFrame();
        try { send({ figure, type: 'frame', revision, image }, [image]); }
        finally { image.close(); }
      } catch { send({ figure, type: 'rejected', revision }); }
    }
  };
}
