import { test, expect } from 'bun:test';
import { createHash } from 'node:crypto';
import { Marked } from 'marked';
import { existsSync, cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { render } from './page';
import { buildPage } from '../scripts/build';
const root=resolve(import.meta.dir,'../..');
function fixture(run:(root:string)=>void){const dir=mkdtempSync(resolve(tmpdir(),'coasters-page-'));try{for(const name of ['spec.md','reference','assets'])cpSync(resolve(root,name),resolve(dir,name),{recursive:true,filter:s=>!s.includes('/node_modules')&&!s.includes('/out')&&!s.includes('/.git')});run(dir);}finally{rmSync(dir,{recursive:true,force:true});}}
test('USD bindings and section evidence are linked in both guide outputs', () => {
  const { html, llms } = render(root);
  for (const [file, label] of [
    ['reference/usd/part.md', 'part binding'],
    ['reference/usd/section.py', 'section reader'],
    ['assets/usd-section/PROVENANCE.md', 'USD section fixture'],
  ]) {
    const url = `https://github.com/dylanebert/open-coasters/blob/main/${file}`;
    expect(html).toContain(`<a href="${url}">${label}</a>`);
    expect(llms).toContain(`[${label}](${url})`);
  }
});
test('tagged artifact pins only repository file links', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'coasters-tagged-'));
  try {
    buildPage(dir, 'v0.1.0');
    const { html, llms } = render(root);
    const repo = 'https://github.com/dylanebert/open-coasters';
    const tagged = (text: string) => text.replaceAll(`${repo}/blob/main/`, `${repo}/blob/v0.1.0/`);
    expect(html).toContain(`<header><a class="icon" href="${repo}/"`);
    expect(html).toContain(`<a href="${repo}">github</a>`);
    expect(html).toContain(`${repo}/blob/main/LICENSE`);
    expect(llms).toContain(`${repo}/blob/main/reference/usd/part.md`);
    const failures = [];
    for (const [surface, preview] of [['index.html', html], ['llms.txt', llms]] as const) {
      const actual = readFileSync(resolve(dir, surface), 'utf8');
      const refs = actual.split(`${repo}/blob/`).slice(1).map(tail => tail.match(/^[^/\s"')]{1,80}/)?.[0] ?? '(missing)');
      const unexpected = [...new Set(refs.filter(ref => ref !== 'v0.1.0'))];
      if (unexpected.length) failures.push(`${surface}: expected source ref v0.1.0, found ${unexpected.join(', ')}`);
      else if (actual !== tagged(preview)) failures.push(`${surface}: output differs beyond pinning repository file links`);
    }
    expect(failures).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('shared figure layout retains distinct tie and profile semantic groups',()=>{
 const {html}=render(root);
 expect([...html.matchAll(/class="figure-pair tie-pair"/g)]).toHaveLength(1);
 expect([...html.matchAll(/class="figure-pair profile-pair"/g)]).toHaveLength(1);
 expect(html).not.toContain('class="tie-pair profile-pair"');
});
test('tagline and plain lead-in stay separate from the two linked bullets',()=>{
  const {html}=render(root);
  const intro=html.slice(html.indexOf('<main>'),html.indexOf('<h2 id="asset-contract">'));
  expect(intro).toMatch(/<p>[^<]+<\/p>\s*<p>[^<]+<\/p>\s*<ul>/);
  const bullets=intro.match(/<ul>([\s\S]*?)<\/ul>/)?.[1] ?? '';
  expect([...bullets.matchAll(/<li>/g)]).toHaveLength(2);
  expect([...bullets.matchAll(/href="#([^"]+)"/g)].map(m=>m[1])).toEqual(['asset-contract','construction-contract']);
  expect(intro).not.toContain('<h2');
  const entries=[...bullets.matchAll(/<li><a href="#([^"]+)">([^<]+)<\/a>: ([^<]+)<\/li>/g)];
  expect(entries.map(m=>m[2])).toEqual(['asset contract','recipe contract']);
  expect(entries[0]?.[3]).toContain('how assets (e.g. ties, rails, props) are defined');
  expect(entries[1]?.[3]).toBe('how recipes for placing assets and generating geometry are defined');
});
test('purpose precedes scoped authoring references',()=>{
  const {html,llms}=render(root);
  for(const [id,subject] of [['asset-contract','Assets'],['instance-contract','A part defines reusable geometry'],['profile-contract','Profiles'],['construction-contract','A recipe places parts or sweeps profiles along a path.']]) {
    const opening=html.split(`id="${id}">`)[1]!.split('</p>')[0]!;
    expect(opening).toContain(subject!);
    expect(opening).not.toMatch(/quaternion|right-handed|normal \+Z|Native glTF/);
  }
  const ordered=['id="asset-contract"','id="instance-contract"','assets/figures/tie-frame-light.png','id="profile-contract"','assets/figures/profile-light.png','id="asset-conventions"','id="construction-contract"'];
  for(let i=1;i<ordered.length;i++)expect(html.indexOf(ordered[i]!)).toBeGreaterThan(html.indexOf(ordered[i-1]!));
  expect(html).toContain('<h3 id="asset-conventions">shared conventions</h3>');
  const part=html.slice(html.indexOf('id="instance-contract"'),html.indexOf('id="profile-contract"'));
  const partUrl='https://github.com/dylanebert/open-coasters/blob/main/reference/gltf/part.ts';
  expect([...part.matchAll(/href="([^"]+)"/g)].map(m=>m[1])).toEqual(['#construction-contract',partUrl]);
  const common=html.slice(html.indexOf('id="asset-conventions"'),html.indexOf('id="construction-contract"'));
  const rules=[...common.matchAll(/<li>([^<]+)<\/li>/g)].map(m=>m[1]!);
  expect(rules).toEqual([
    'Meters, right-handed coordinates; axis conversion preserves units and geometry',
    'Keep authored origins and coordinates; no bounds inference, recentering or normalization',
    'Geometry, materials and transforms keep their native format&#39;s meaning',
  ]);
  for(const rule of rules) expect(html.split(rule)).toHaveLength(2);
  const profile=html.slice(html.indexOf('id="profile-contract"'),html.indexOf('id="asset-conventions"'));
  expect(profile.replace(/<[^>]*>/g,'').replace(/\s+/g,' ')).toContain('A sweep carries a profile along a path to generate geometry.');
  expect(profile).toContain('assets/figures/profile-light.png');
  const profileUrl='https://github.com/dylanebert/open-coasters/blob/main/reference/profile.ts';
  const preflightUrl='https://github.com/dylanebert/open-coasters/blob/main/reference/gltf/profile.ts';
  expect([...profile.matchAll(/href="([^"]+)"/g)].map(m=>m[1])).toEqual([profileUrl, preflightUrl]);
  expect(part).toContain(`</div>\n\n<p><a href="${partUrl}">Native glTF part contract</a></p>`);
  expect(llms).toContain(`</div>\n\n[Native glTF part contract](${partUrl})`);
  expect(profile).toContain(`</div>\n\n<p><a href="${profileUrl}">Provisional matching-end recovery</a> · <a href="${preflightUrl}">glTF profile preflight</a></p>`);
  expect(llms).toContain(`</div>\n\n[Provisional matching-end recovery](${profileUrl}) · [glTF profile preflight](${preflightUrl})`);
});
test('published headings keep their order, hierarchy and public anchors', () => {
  const { html, llms } = render(root);
  const headings = [
    [1, 'open-coasters', 'open coasters'],
    [2, 'asset-contract', 'asset contract'],
    [3, 'instance-contract', 'parts'],
    [3, 'profile-contract', 'profiles'],
    [3, 'asset-conventions', 'shared conventions'],
    [2, 'construction-contract', 'recipe contract'],
    [3, 'construction-contract--repeated-ties', 'repeated ties'],
    [3, 'construction-contract--sweep-a-rail', 'sweep a rail'],
    [3, 'construction-contract--putting-it-together', 'putting it together'],
    [3, 'construction-contract--leave-a-gap-between-ties', 'leave a gap between ties'],
    [2, 'placement-reference', 'recipe API'],
  ] as const;
  expect(html.match(/<h[1-6] id="[^"]+">[^<]+<\/h[1-6]>/g)).toEqual(
    headings.map(([level, id, label]) => `<h${level} id="${id}">${label}</h${level}>`),
  );
  const [title, ...sections] = headings.map(([level, , label]) => `${'#'.repeat(level)} ${label}`);
  expect(llms.match(/^#+ .+$/gm)).toEqual([title!, '## contents', ...sections]);
  expect(llms).toContain('   - [parts](/open-coasters/#instance-contract)');
});

test('broken Contents links and duplicate published anchors fail closed', () => fixture(dir => {
  const path = resolve(dir, 'spec.md');
  const text = readFileSync(path, 'utf8');
  writeFileSync(path, text.replace('[parts](#instance-contract)', '[parts](#absent)'));
  expect(() => render(dir)).toThrow('Missing anchor: spec.md#absent');
  writeFileSync(path, text + '\n### duplicate <a name="instance-contract"></a>\n');
  expect(() => render(dir)).toThrow('Duplicate anchor: instance-contract');
}));
test('actual static artifact contains HTML, complete LLM and unchanged images',()=>{const dir=mkdtempSync(resolve(tmpdir(),'coasters-artifact-'));try{mkdirSync(resolve(dir,'sources'));writeFileSync(resolve(dir,'sources/spec.md'),'obsolete');buildPage(dir);expect(readFileSync(resolve(dir,'index.html'),'utf8')).toBe(render(root).html);expect(readFileSync(resolve(dir,'llms.txt'),'utf8')).toBe(render(root).llms);expect(existsSync(resolve(dir,'sources'))).toBe(false);for(const asset of render(root).assets)if(asset.endsWith('.png'))expect(readFileSync(resolve(dir,asset))).toEqual(readFileSync(resolve(root,asset)));}finally{rmSync(dir,{recursive:true,force:true});}});
test('local guide links cannot escape the product root', () => fixture(dir => {
  const path = resolve(dir, 'spec.md');
  const text = readFileSync(path, 'utf8');
  for (const target of ['../outside.md', '/tmp/outside.md']) {
    writeFileSync(path, text + `\n[bad](${target})\n`);
    expect(() => render(dir)).toThrow('Path escapes root');
  }
}));
test('builder rejects symlinked output targets without writing outside',()=>{const dir=mkdtempSync(resolve(tmpdir(),'coasters-output-'));try{const out=resolve(dir,'out');mkdirSync(out);const control=resolve(dir,'control.txt');writeFileSync(control,'unchanged');symlinkSync(control,resolve(out,'index.html'));expect(()=>buildPage(out)).toThrow('Symlink escapes root');expect(readFileSync(control,'utf8')).toBe('unchanged');}finally{rmSync(dir,{recursive:true,force:true});}});
test('fresh artifact includes both font family license notices',()=>{const dir=mkdtempSync(resolve(tmpdir(),'coasters-font-notices-'));try{buildPage(dir);for(const family of ['plex','mono'])expect(readFileSync(resolve(dir,'fonts',family,'OFL.txt'))).toEqual(readFileSync(resolve(root,'demo/public/fonts',family,'OFL.txt')));expect(existsSync(resolve(dir,'fonts/mono/JetBrainsMono-Bold.woff2'))).toBe(false);}finally{rmSync(dir,{recursive:true,force:true});}});
test('obsolete views cleanup rejects escaping symlinks',()=>{const dir=mkdtempSync(resolve(tmpdir(),'coasters-stale-'));try{const out=resolve(dir,'out'),outside=resolve(dir,'outside');mkdirSync(out);mkdirSync(outside);writeFileSync(resolve(outside,'control.txt'),'untouched');for(const obsolete of ['sources','draft']){const path=resolve(out,obsolete);symlinkSync(outside,path);expect(()=>buildPage(out)).toThrow('Symlink escapes root');rmSync(path);}expect(readFileSync(resolve(outside,'control.txt'),'utf8')).toBe('untouched');}finally{rmSync(dir,{recursive:true,force:true});}});
test('complete LLM normalizes figures and internal guide links',()=>{const {llms}=render(root);expect(llms).toContain('![One tie in orthographic view');expect(llms).toContain('/open-coasters/assets/figures/tie-frame-light.png');expect(llms).toContain('![The same authored tie, solid with origin O and local XYZ axes');expect(llms).toContain('/open-coasters/assets/figures/tie-context-light.png');expect(llms).toContain('](/open-coasters/#construction-contract)');});
test('ordinary headings and useful footer links, without source controls or views',()=>{const p=render(root);expect(p.html).not.toContain('<nav');expect(p.html).not.toContain('/sources/');expect(p.html).not.toContain('Markdown source');expect(p).not.toHaveProperty('markdownViews');expect(p.html).toContain('<h2 id="asset-contract">asset contract</h2>');expect(p.html).toContain('<h3 id="instance-contract">parts</h3>');expect(p.html).toContain('<h3 id="profile-contract">profiles</h3>');expect(p.html).toContain('<footer><a href="/open-coasters/llms.txt">llms.txt</a>');for(const label of ['github','license'])expect(p.html).toContain(`>${label}</a>`);expect(p.html).not.toContain('CONTRIBUTING.md');expect(p.html).toContain('>◐</button>');expect(p.html).toContain('aria-label="GitHub"');});
test('unique headings, project paths, disclosure and repository links',()=>{const p=render(root);const ids=[...p.html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);expect(new Set(ids).size).toBe(ids.length);for(const match of p.html.matchAll(/href="#([^"]+)"/g))expect(ids).toContain(match[1]);expect(p.llms).toContain('An illustrative polygonal profile');});

test('Markdown, HTML and llms.txt share the direct recipe and captured still', () => {
  const source = readFileSync(resolve(root, 'spec.md'), 'utf8');
  const plain = new Marked().parse(source) as string;
  const image = plain.match(/<img src="(assets\/figures\/one-tie-light\.png)"[^>]*alt="([^"]+)"/);
  expect(image).not.toBeNull();
  const [, path, alt] = image!;
  const page = render(root);
  expect(page.html).toContain(`src="/open-coasters/${path}"`);
  expect(page.llms).toContain(`![${alt}](/open-coasters/${path})`);
  const snippet = 'const frames = sampleFrames(path, [2]);\nconst result = instance(tie, frames);';
  expect(page.html.replace(/<span class="recipe-literal">([^<]+)<\/span>|<input type="range"[^>]*>/g, '$1')).toContain(snippet);
  expect(page.llms).toContain(snippet);
  expect(page.html).not.toMatch(/iframe|\/visualizer\//);
  const receipt = JSON.parse(readFileSync(resolve(root, 'assets/figures/one-tie-capture.json'), 'utf8'));
  const hash = (p: string) => createHash('sha256').update(readFileSync(resolve(root, p))).digest('hex');
  expect(receipt.recipe).toBe('examples/one-tie.ts');
  expect(receipt.recipeSha256).toBe(hash(receipt.recipe));
  expect(receipt.captures.map(({ file }) => file)).toEqual(['one-tie-light.png', 'one-tie-dark.png']);
  for (const { file, sha256, distance, bounds, axes, deviceScaleFactor } of receipt.captures) {
    const asset = `assets/figures/${file}`;
    expect(page.assets.has(asset)).toBe(true);
    expect(hash(asset)).toBe(sha256);
    const png = readFileSync(resolve(root, asset));
    expect(deviceScaleFactor).toBe(2);
    expect(png.readUInt32BE(16) / deviceScaleFactor).toBe(bounds.width);
    expect(png.readUInt32BE(20) / deviceScaleFactor).toBe(bounds.height);
    expect(plain).toContain(`width="${bounds.width}" height="${bounds.height}"`);
    expect(distance).toBe(2);
    expect(axes).toEqual(['+X', '+Y', '−Z']);
  }
});

test('a mismatched Markdown still path fails the page build', () => fixture(dir => {
  const path = resolve(dir, 'spec.md');
  writeFileSync(path, readFileSync(path, 'utf8').replace('one-tie-light.png', 'one-tie-absent.png'));
  expect(() => render(dir)).toThrow('Missing local target: assets/figures/one-tie-absent.png');
}));

test('recipes link to their function entries in the following section',()=>{
  const {html,llms}=render(root);
  const recipe=html.slice(html.indexOf('<h2 id="construction-contract"'),html.indexOf('<h2 id="placement-reference"'));
  expect(recipe).toContain('<h2 id="construction-contract">recipe contract</h2>');
  expect(recipe).toContain('id="construction-contract--placements"');
  expect(recipe).toContain('Contributors can share an asset with or without a recipe.');
  expect(recipe).not.toContain('<details>');
  expect(html).not.toMatch(/(?:id="|href="#)examples(?:"|--)/);
  expect(llms).not.toMatch(/^# examples$|\/open-coasters\/#examples\b/m);
  const referenceHtml = html.slice(html.indexOf('<h2 id="placement-reference"'), html.indexOf('</main>'));
  const table = referenceHtml.match(/<table>[\s\S]*?<\/table>/)![0];
  expect(referenceHtml.trim()).toEndWith('</table>');
  const lastRow = 'placements combined in input order |';
  expect(llms.trim()).toEndWith(lastRow);
  expect(table.match(/<th>/g)).toHaveLength(2);
  expect(table.match(/<tbody>[\s\S]*<\/tbody>/)![0].match(/<tr>/g)).toHaveLength(5);
  expect(table).toContain('<th>function</th>\n<th>returns</th>');
  expect(llms).toContain('| function | returns |');
  for (const [fn, [owner, args]] of Object.entries({
    sampleFrames: ['geometry', 'path, distances'], instance: ['gltf/placement', 'content, frames'],
    repeat: ['gltf/repeat', 'content, options'], sweep: ['gltf/sweep', 'section, frames, material'],
    join: ['gltf/placement', 'constructions'],
  })) {
    const fragment = fn.toLowerCase();
    const id = `placement-reference--${fragment}`;
    const source = `https://github.com/dylanebert/open-coasters/blob/main/reference/${owner}.ts`;
    expect(table).toContain(`<td><span id="${id}"><a href="${source}"><code>${fn}</code></a></span><code>(${args})</code></td>`);
    expect(llms).toContain(`| [\`${fn}\`](${source})\`(${args})\` |`);
    if (fn === 'sweep' || fn === 'join') continue;
    expect(recipe).toContain(`href="#${id}"><code>${fn}</code>`);
    expect(llms).toContain(`[\`${fn}\`](/open-coasters/#${id})`);
  }
  const section = 'https://github.com/dylanebert/open-coasters/blob/main/reference/gltf/section.ts';
  expect(table).toContain(`<a href="${section}">decoded section</a>`);
  expect(llms).toContain(`[decoded section](${section})`);
  expect(recipe).not.toMatch(/Run only recipes|examples\/repeated-tie(?:-recipe)?\.ts/);
  for (const output of [html, llms]) {
    expect(output).not.toMatch(/examples\/one-tie\.ts|The tie banks with the path\.|repeated-tie-recipe\.ts|\/open-coasters\/draft\//);
    expect(output).toContain('Blitz ties banked along the curved centerline.');
  }
  const link = '#placement-reference';
  expect(recipe).toContain(`href="${link}"`);
  expect(llms).toContain(`](/open-coasters/${link})`);
  for (const id of ['sweeps-and-supports','distances-and-frames','distance-and-frame-operations','recipes-and-results','execution']) {
    expect(html).not.toContain(`construction-contract--${id}`);
    expect(llms).not.toContain(`construction-contract--${id}`);
  }
});
