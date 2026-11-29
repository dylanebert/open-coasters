import { defaultGapEnd, defaultSpacing, defaultTrackEnd } from './guide-recipe';

const spacing = ['spacing', 'Tie spacing in meters', '0.4', '0.8', '0.1', defaultSpacing.toFixed(1)] as const;
const end = ['trackEnd', 'Track length in meters', '0.10', defaultTrackEnd.toFixed(2), '0.10', defaultTrackEnd.toFixed(2)] as const;
const panels = {
  'one-tie': [['distance', 'Sampled distance in meters', '0', String(defaultTrackEnd), '0.1', '2']],
  'repeated-ties': [spacing],
  'swept-rail': [end],
  'joined-track': [spacing, end],
  'tie-gap': [['gapEnd', 'Gap end in meters', '1.2', '3.6', '0.1', defaultGapEnd.toFixed(1)]],
} as const;

export function recipeControls(body: string) {
  for (const [figure, controls] of Object.entries(panels)) {
    const block = new RegExp(`(<pre><code class="language-ts">)([^<]*)(</code></pre>\\s*<figure class="${figure}")>`);
    if (!block.test(body)) throw Error(`Missing recipe snippet for ${figure}`);
    body = body.replace(block, (_, open, code: string, close) => {
      for (const [name, label, min, max, step, initial] of controls) {
        const prefix = name === 'distance' ? 'const frames = sampleFrames(path, [' : `const ${name} = `;
        const suffix = name === 'distance' ? ']);' : ';';
        const declaration = `${prefix}${initial}${suffix}`;
        if (!code.split('\n').includes(declaration)) throw Error(`Unexpected ${figure} default: expected ${declaration}`);
        const aria = figure === 'joined-track' ? `Joined track ${label.toLowerCase()}` : label;
        code = code.replace(declaration,
          `${prefix}<span class="recipe-literal">${initial}</span>${suffix}<input type="range" class="recipe-range" min="${min}" max="${max}" step="${step}" value="${initial}" aria-label="${aria}" data-input="${name}" hidden>`);
      }
      return `${open}${code}${close} data-recipe="${figure}">`;
    });
  }
  return body;
}
