import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { render } from '../src/page';
import { boundedPath } from '../src/paths';
export const root=resolve(import.meta.dir,'../..');
export const out=resolve(root,'site/out/open-coasters');
export function buildPage(destination=out, sourceRef?: string) {
  const page=render(root, sourceRef);
  mkdirSync(destination,{recursive:true});
  writeFileSync(boundedPath(destination,'index.html'),page.html);
  writeFileSync(boundedPath(destination,'llms.txt'),page.llms);
  rmSync(boundedPath(destination,'sources'),{recursive:true,force:true});
  rmSync(boundedPath(destination,'draft'),{recursive:true,force:true});
  const fonts = [...page.html.matchAll(/url\('\/open-coasters\/(fonts\/[^']+)'\)/g)].map(m=>m[1]!);
  const notices = new Set(fonts.map(font=>dirname(font)+'/OFL.txt'));
  for(const asset of [...page.assets,...fonts,...notices]) {
    const target=boundedPath(destination,asset);
    mkdirSync(dirname(target),{recursive:true});
    cpSync(boundedPath(root,asset.startsWith('fonts/')?'demo/public/'+asset:asset),target);
  }
}
if(import.meta.main) {
  const parent = process.argv[2];
  if (parent?.startsWith('--') || process.argv.length > 3) throw Error('Expected an optional output directory');
  const destination = parent ? resolve(parent, 'open-coasters') : out;
  if (parent) mkdirSync(destination);
  else rmSync(resolve(root,'site/out'),{recursive:true,force:true});
  buildPage(destination, process.env.COASTERS_SOURCE_REF);
  const result=Bun.spawnSync(['bun','run','build','--base=./','--outDir',resolve(destination,'demo')],{cwd:resolve(root,'demo'),stdout:'inherit',stderr:'inherit'});
  if(result.exitCode) throw Error('Demo build failed');
  cpSync(resolve(root,'LICENSE'),boundedPath(destination,'LICENSE'));
  const recipes = Bun.spawnSync(['bun','run','build:recipes','--outDir',resolve(destination,'recipes')],{
    cwd:resolve(root,'visualizer'),stdout:'inherit',stderr:'inherit',
  });
  if(recipes.exitCode) throw Error('Recipe controls build failed');
  // Vite emits package licenses, not Shallot's separate notices for vendored code.
  const supplemental = ['LICENSE-*','crates/*/licenses/LICENSE*','src/core/rendering/*-LICENSE-*'];
  for (const [project, bundle] of [['demo', 'demo'], ['visualizer', 'recipes']]) {
    const shallot = resolve(root,`${project}/node_modules/@dylanebert/shallot`);
    for(const notice of supplemental.flatMap(pattern => [...new Bun.Glob(pattern).scanSync(shallot)])) {
      const target = boundedPath(destination,`${bundle}/licenses/shallot/${notice}`);
      mkdirSync(dirname(target),{recursive:true});
      cpSync(resolve(shallot,notice),target);
    }
  }
  console.log(destination);
}
