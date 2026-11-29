import type { Geometry, Inputs, Reply, Request, Theme } from './recipe-protocol';

export function recipeClient(worker: Pick<Worker, 'postMessage' | 'addEventListener' | 'terminate'>) {
  type Draw = {
    revision: number;
    current: () => boolean;
    commit: (image: ImageBitmap, geometry: Geometry) => void;
    resolve: () => void;
    reject: (error: Error) => void;
    prepared?: { geometry: Geometry };
  };
  const figures = new Map<number, { receive: (reply: Reply) => void; fail: () => void }>();
  let lastFigure = 0;
  let broken = false;
  const send = (request: Request) => worker.postMessage(request);

  worker.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
    try { figures.get(data.figure)?.receive(data); }
    finally { if (data.type === 'frame') data.image.close(); }
  });
  function crash() {
    broken = true;
    worker.terminate();
    for (const state of figures.values()) state.fail();
  }
  worker.addEventListener('error', crash);
  worker.addEventListener('messageerror', crash);

  return (panel: string, failed: () => void) => {
    if (broken) throw Error('Recipe renderer unavailable');
    const figure = ++lastFigure;
    const stopped = Error('Recipe stopped');
    let draw: Draw | undefined;
    let opened!: () => void, rejectOpen!: (error: Error) => void;
    const ready = new Promise<void>((resolve, reject) => { opened = resolve; rejectOpen = reject; });
    function dispose() {
      if (!figures.delete(figure)) return;
      rejectOpen(stopped);
      draw?.reject(stopped);
      draw = undefined;
      if (!broken) send({ figure, type: 'dispose' });
    }
    function fail() { dispose(); failed(); }
    figures.set(figure, { fail, receive(reply) {
      if (reply.type === 'failed') { fail(); return; }
      if (reply.type === 'opened') { opened(); return; }
      if (!draw || !('revision' in reply) || draw.revision !== reply.revision) return;
      const pending = draw;
      try {
        if (reply.type === 'prepared') {
          // Do not export stale GPU work. Changes after this permit still
          // invalidate the transferred bitmap at the publication boundary.
          if (pending.current()) {
            pending.prepared = { geometry: reply.geometry };
            send({ figure, type: 'export', revision: reply.revision });
            return;
          }
          send({ figure, type: 'discard', revision: reply.revision });
        } else if (reply.type === 'rejected') {
          throw Error('Recipe frame rejected');
        } else if (pending.prepared && pending.current()) {
          pending.commit(reply.image, pending.prepared.geometry);
        }
        pending.resolve();
      } catch (error) { pending.reject(error as Error); }
      draw = undefined;
    } });
    try { send({ figure, type: 'open', panel }); }
    catch (error) { figures.delete(figure); rejectOpen(error as Error); }
    return {
      ready, dispose,
      draw(revision: number, inputs: Inputs, theme: Theme, current: Draw['current'], commit: Draw['commit']) {
        return new Promise<void>((resolve, reject) => {
          if (!figures.has(figure) || draw) { reject(stopped); return; }
          draw = { revision, current, commit, resolve, reject };
          try { send({ figure, type: 'prepare', revision, inputs, theme }); }
          catch (error) { draw = undefined; reject(error); }
        });
      },
    };
  };
}
