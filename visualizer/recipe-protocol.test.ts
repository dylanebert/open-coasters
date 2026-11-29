import { expect, test } from 'bun:test';
import { recipeClient } from './recipe-client';
import { recipeRenderer, type Geometry, type Reply, type Request } from './recipe-protocol';

type Open = Parameters<typeof recipeRenderer>[0];
type Scene = Awaited<ReturnType<Open>>;

function link(open: Open) {
  const requests: Request[] = [], replies: Reply[] = [];
  const listeners = new Map<string, (event: { data?: Reply }) => void>();
  let terminations = 0;
  const worker = {
    postMessage: (message: Request) => { requests.push(message); },
    addEventListener: (type: string, listener: (event: { data?: Reply }) => void) => { listeners.set(type, listener); },
    terminate: () => { terminations++; },
  } as unknown as Worker;
  const receive = recipeRenderer(open, (reply, transfer) => {
    if (reply.type === 'frame') {
      expect(transfer).toEqual([reply.image]);
      // Transfer creates a new owner. Count both close calls independently.
      replies.push({ ...reply, image: bitmap() });
    } else replies.push(reply);
  });
  return {
    requests, replies, connect: recipeClient(worker), get terminations() { return terminations; },
    crash: () => listeners.get('error')!({}),
    request(type: Request['type'], figure: number, revision?: number) {
      const request = requests.shift()!;
      expect(request).toMatchObject({ type, figure, ...(revision === undefined ? {} : { revision }) });
      return receive(request);
    },
    reply(type: Reply['type'], figure: number, revision?: number) {
      const data = replies.shift()!;
      expect(data).toMatchObject({ type, figure, ...(revision === undefined ? {} : { revision }) });
      listeners.get('message')!({ data });
      return data;
    },
  };
}

const bitmap = () => ({ closed: 0, close() { this.closed++; } } as unknown as ImageBitmap & { closed: number });

function surface() {
  let disposals = 0;
  const sent: ReturnType<typeof bitmap>[] = [];
  const draws: { finish: () => void; refuse: (error: Error) => void }[] = [];
  const scene: Scene = {
    dispose() { disposals++; },
    async prepare({ distance }, theme) {
      const fence = Promise.withResolvers<void>();
      draws.push({ finish: fence.resolve, refuse: fence.reject });
      await fence.promise;
      return {
        geometry: { origin: [distance!, 0], course: theme, glyphs: [], axes: [] },
        exportFrame() { const image = bitmap(); sent.push(image); return image; },
      };
    },
  };
  return { scene, draws, sent, get disposals() { return disposals; } };
}

function unexpectedFailure() { throw Error('Unexpected figure failure'); }

test('obsolete revisions are discarded before export and closed before publication', async () => {
  const gpu = surface();
  const wire = link(async () => gpu.scene);
  const panel = wire.connect('one-tie', unexpectedFailure);
  await wire.request('open', 1);
  wire.reply('opened', 1);
  await panel.ready;
  let revision = 1;
  const commits: { image: ImageBitmap; geometry: Geometry }[] = [];
  const draw = () => {
    const id = revision;
    return panel.draw(id, { distance: id / 10 }, id === 3 ? 'dark' : 'light', () => id === revision,
      (image, geometry) => commits.push({ image, geometry }));
  };
  const first = draw();
  const held = wire.request('prepare', 1, 1);
  revision++;
  gpu.draws[0]!.finish();
  await held;
  wire.reply('prepared', 1, 1);
  await wire.request('discard', 1, 1);
  await first;
  expect(gpu.sent).toHaveLength(0);

  const second = draw();
  const preparing = wire.request('prepare', 1, 2);
  gpu.draws[1]!.finish();
  await preparing;
  wire.reply('prepared', 1, 2);
  await wire.request('export', 1, 2);
  revision++;
  const stale = wire.reply('frame', 1, 2);
  await second;
  expect(stale.type === 'frame' && stale.image).toMatchObject({ closed: 1 });
  expect(commits).toEqual([]);

  const last = draw();
  const prepared = wire.request('prepare', 1, 3);
  gpu.draws[2]!.finish();
  await prepared;
  wire.reply('prepared', 1, 3);
  await wire.request('export', 1, 3);
  wire.reply('frame', 1, 3);
  expect(commits).toEqual([{ image: expect.objectContaining({ closed: 1 }),
    geometry: { origin: [.3, 0], course: 'dark', glyphs: [], axes: [] } }]);
  await last;
  expect(gpu.sent.map(image => image.closed)).toEqual([1, 1]);
});

test('early disposal, open failure and loss are isolated to their figure', async () => {
  const late = surface(), live = surface();
  const opening = Promise.withResolvers<Scene>();
  let openingSignal: AbortSignal | undefined, lose!: () => void, failures = 0;
  const wire = link(async (name, signal, lost) => {
    if (name === 'late') { openingSignal = signal; return opening.promise; }
    if (name === 'broken') throw Error('Open failed');
    lose = lost;
    return live.scene;
  });
  const stopped = wire.connect('late', unexpectedFailure);
  const pending = wire.request('open', 1);
  const notReady = stopped.ready.catch(error => error);
  stopped.dispose();
  await wire.request('dispose', 1);
  expect(openingSignal?.aborted).toBe(true);
  expect(await notReady).toEqual(Error('Recipe stopped'));

  const broken = wire.connect('broken', () => { failures++; });
  const badOpen = broken.ready.catch(error => error);
  await wire.request('open', 2);
  wire.reply('failed', 2);
  await wire.request('dispose', 2);
  expect(await badOpen).toEqual(Error('Recipe stopped'));
  const panel = wire.connect('live', () => { failures++; });
  await wire.request('open', 3);
  wire.reply('opened', 3);
  await panel.ready;
  opening.resolve(late.scene);
  await pending;
  expect(late.disposals).toBe(1);
  expect(wire.replies).toEqual([]);

  const refused = panel.draw(1, {}, 'light', () => true, unexpectedFailure);
  const refusedCheck = refused.catch(error => error);
  const refusing = wire.request('prepare', 3, 1);
  live.draws[0]!.refuse(Error('Validation scope returned an error'));
  await refusing;
  wire.reply('rejected', 3, 1);
  expect(await refusedCheck).toEqual(Error('Recipe frame rejected'));
  const interrupted = panel.draw(2, {}, 'light', () => true, unexpectedFailure);
  const interruptedCheck = interrupted.catch(error => error);
  const waiting = wire.request('prepare', 3, 2);
  lose();
  wire.reply('failed', 3);
  await wire.request('dispose', 3);
  expect(await interruptedCheck).toEqual(Error('Recipe stopped'));
  expect(failures).toBe(2);
  expect(live.disposals).toBe(1);
  live.draws[1]!.finish();
  await waiting;
  expect(wire.replies).toEqual([]);
  expect(live.sent).toEqual([]);
});

test('disposing after export closes the in-flight bitmap; worker failure restores remaining figures', async () => {
  const gpu = surface();
  const wire = link(async () => gpu.scene);
  const panel = wire.connect('live', unexpectedFailure);
  await wire.request('open', 1);
  wire.reply('opened', 1);
  await panel.ready;
  const draw = panel.draw(1, {}, 'light', () => true, unexpectedFailure);
  const drawCheck = draw.catch(error => error);
  const prepared = wire.request('prepare', 1, 1);
  gpu.draws[0]!.finish();
  await prepared;
  wire.reply('prepared', 1, 1);
  await wire.request('export', 1, 1);
  panel.dispose();
  await wire.request('dispose', 1);
  const orphan = wire.reply('frame', 1, 1);
  expect(orphan.type === 'frame' && orphan.image).toMatchObject({ closed: 1 });
  expect(gpu.disposals).toBe(1);
  expect(await drawCheck).toEqual(Error('Recipe stopped'));

  let failures = 0;
  const next = wire.connect('next', () => { failures++; });
  const opening = next.ready.catch(error => error);
  wire.crash();
  expect(await opening).toEqual(Error('Recipe stopped'));
  expect(failures).toBe(1);
  expect(wire.terminations).toBe(1);
  expect(() => wire.connect('later', unexpectedFailure)).toThrow('Recipe renderer unavailable');
});
