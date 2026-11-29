import { expect, test } from 'bun:test';
import { render } from './page';
import { root } from '../scripts/build';

test('standard guide renders six progressive controls beside their recipe literals', () => {
  const { html, llms } = render(root, 'v0.1.0');
  for (const [figure, defaults] of Object.entries({
    'one-tie': ['2'], 'repeated-ties': ['0.6'], 'swept-rail': ['5.00'],
    'joined-track': ['0.6', '5.00'], 'tie-gap': ['2.2'],
  })) {
    const code = html.match(new RegExp(`<pre><code class="language-ts">((?:(?!</code>)[\\s\\S])*)</code></pre>\\s*<figure class="${figure}"`))?.[1];
    expect(code, figure).toBeDefined();
    expect([...code!.matchAll(/<span class="recipe-literal">([^<]+)<\/span>/g)].map(m => m[1])).toEqual(defaults);
    expect([...code!.matchAll(/<input type="range"[^>]* hidden>/g)]).toHaveLength(defaults.length);
  }
  expect(html).toContain('src="/open-coasters/recipes/controls.js"');
  expect(html).toContain('/blob/v0.1.0/reference/gltf/placement.ts');
  expect(llms).not.toContain('recipe-literal');
});
