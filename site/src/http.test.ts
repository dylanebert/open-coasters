import { test, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { buildPage, root } from '../scripts/build';
import { render } from './page';
import { staticHandler } from '../scripts/serve';
import { boundedPath } from './paths';

test('bounded static HTTP rejects encoded traversal, malformed escapes and symlink escapes', async () => {
  const dir=mkdtempSync(resolve(tmpdir(),'coasters-http-'));
  const root=resolve(dir,'public');mkdirSync(root);mkdirSync(resolve(root,'open-coasters'));
  writeFileSync(resolve(dir,'harmless.txt'),'negative-control');
  writeFileSync(resolve(root,'open-coasters/index.html'),'positive-control');
  symlinkSync(resolve(dir,'harmless.txt'),resolve(root,'escape.txt'));
  const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch:staticHandler(root)});
  try {
    expect(server.hostname).toBe('127.0.0.1');
    const response=await fetch(`${server.url}open-coasters/`);expect(response.status).toBe(200);expect(await response.text()).toBe('positive-control');
    for(const path of ['open-coasters/%2f..%2f..%2fharmless.txt','open-coasters/%2f..%2f..%2f..%2fAGENTS.md','%zz','%E0%A4%A','escape.txt','open-coasters/%5c..%5c..%5charmless.txt']) {
      const result=await fetch(`${server.url}${path}`);expect(result.status).toBe(400);expect(await result.text()).toBe('Bad path');
    }
    expect(()=>boundedPath(root,'../harmless.txt')).toThrow();
    expect(()=>boundedPath(root,'escape.txt')).toThrow();
    expect(()=>boundedPath(root,'../new-output/file')).toThrow();
    symlinkSync(resolve(dir,'absent.txt'),resolve(root,'dangling.txt'));
    expect(()=>boundedPath(root,'dangling.txt')).toThrow();
    expect(boundedPath(root,'new/file')).toBe(resolve(root,'new/file'));
  } finally {await server.stop(true);rmSync(dir,{recursive:true,force:true});}
});

test('the static build serves the recipe still without exposing draft sources', async () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'coasters-static-'));
  const destination = resolve(dir, 'open-coasters');
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: staticHandler(dir) });
  try {
    mkdirSync(resolve(destination, 'draft/construction'), { recursive: true });
    writeFileSync(resolve(destination, 'draft/construction/sweep.ts.txt'), 'obsolete');
    buildPage(destination);
    const get = (path: string) => fetch(new URL(`open-coasters/${path}`, server.url));
    const { html, llms } = render(root);
    expect(await (await get('')).text()).toBe(html);
    expect(await (await get('llms.txt')).text()).toBe(llms);
    const figure = 'assets/figures/one-tie-light.png';
    const still = await get(figure);
    expect(still.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await still.arrayBuffer())).toEqual(new Uint8Array(readFileSync(resolve(root, figure))));
    for (const path of ['draft/construction/sweep.ts.txt', 'draft/construction/geometry.ts.txt',
      'draft/construction/repeat.ts.txt', 'draft/construction/section.ts.txt', 'draft/construction/normal-track.ts.txt',
      'draft/examples/one-tie.ts.txt', 'draft/examples/repeated-tie.ts.txt', 'draft/examples/repeated-tie-recipe.ts.txt',
      'draft/reference/gltf/part.test.ts.txt', 'draft/reference/profile.test.ts.txt', 'draft/reference/gltf/profile.test.ts.txt',
      'draft/part-rules.md.txt', 'draft/AGENTS.md.txt', 'visualizer/one-tie.json']) {
      expect((await get(path)).status, path).toBe(404);
    }
    for (const path of ['draft/%2f..%2f..%2f..%2fAGENTS.md', 'draft/%zz']) expect((await get(path)).status).toBe(400);
  } finally { await server.stop(true); rmSync(dir, { recursive: true, force: true }); }
});
