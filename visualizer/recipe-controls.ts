import { recipeClient } from './recipe-client';

const gpu = navigator.gpu;
if (gpu) {
  const viewport = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      viewport.unobserve(target);
      const figure = target.nextElementSibling as HTMLElement;
      void activate(figure, gpu);
    }
  });
  for (const panel of document.querySelectorAll('[data-recipe]')) viewport.observe(panel.previousElementSibling!);
}

type Renderer = typeof import('./recipe-figure.svelte');
let renderer: Promise<Renderer> | undefined;
let connect: ReturnType<typeof recipeClient> | undefined;

const root = document.documentElement;
const scheme = matchMedia('(prefers-color-scheme: dark)');
const theme = () => root.dataset.theme === 'light' || root.dataset.theme === 'dark'
  ? root.dataset.theme : scheme.matches ? 'dark' : 'light';

async function activate(figure: HTMLElement, gpu: GPU) {
  const picture = figure.querySelector('picture')!;
  const still = picture.querySelector('img')!;
  const code = figure.previousElementSibling!;
  const controls = [...code.querySelectorAll<HTMLInputElement>('.recipe-range')];
  const literals = [...code.querySelectorAll('.recipe-literal')];
  const layer = document.createElement('div');
  layer.className = 'recipe-live';
  layer.hidden = true;
  layer.setAttribute('aria-hidden', 'true');
  const alt = still.alt;
  let scene: ReturnType<ReturnType<typeof recipeClient>> | undefined;
  let view: ReturnType<Renderer['mountFigure']> | undefined;
  let stopped = false, busy = false, revision = 0, scheduled = 0;
  let timeout = window.setTimeout(fail, 8000);
  const observer = new MutationObserver(request);

  function fail() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    cancelAnimationFrame(scheduled);
    layer.remove();
    still.style.opacity = '';
    still.alt = alt;
    controls.forEach((control, i) => {
      control.hidden = true;
      control.value = control.defaultValue;
      literals[i]!.textContent = control.defaultValue;
      control.removeEventListener('input', request);
    });
    observer.disconnect();
    scheme.removeEventListener('change', request);
    view?.dispose();
    scene?.dispose();
  }

  function request() {
    revision++;
    schedule();
  }

  function schedule() {
    if (!stopped && !busy && !scheduled) scheduled = requestAnimationFrame(draw);
  }

  async function draw() {
    scheduled = 0;
    busy = true;
    const revisionAtStart = revision;
    const values = controls.map(control => control.valueAsNumber);
    const inputs = Object.fromEntries(controls.map((control, i) => [control.dataset.input, values[i]]));
    const palette = theme();
    timeout = window.setTimeout(fail, 8000);
    try {
      await scene!.draw(revisionAtStart, inputs, palette, () => !stopped && revision === revisionAtStart, (image, geometry) => {
        // Pixels, annotations and literals commit synchronously after the final revision check.
        view!.present(image, palette, geometry);
        controls.forEach((control, i) => {
          const digits = control.defaultValue.split('.')[1]?.length;
          literals[i]!.textContent = digits === undefined ? String(values[i]) : values[i]!.toFixed(digits);
          control.hidden = false;
        });
        if (inputs.distance !== undefined) still.alt = alt.replace('at 2 m', `at ${inputs.distance} m`);
        still.style.opacity = '0';
        layer.hidden = false;
      });
    } catch {
      if (revision === revisionAtStart) fail();
    } finally {
      clearTimeout(timeout);
      busy = false;
      if (revision !== revisionAtStart) schedule();
    }
  }

  try {
    // The Window adapter check keeps fallback visits from fetching live code.
    if (!await gpu.requestAdapter() || stopped) { fail(); return; }
    const panel = figure.dataset.recipe!;
    connect ??= recipeClient(new Worker(`${import.meta.env.BASE_URL}recipe-worker.js`, { type: 'module' }));
    scene = connect(panel, fail);
    picture.append(layer);
    const [ready] = await Promise.all([renderer ??= import('./recipe-figure.svelte'), scene.ready]);
    if (stopped) return;
    view = ready.mountFigure(panel, layer);
    clearTimeout(timeout);
    for (const control of controls) control.addEventListener('input', request);
    observer.observe(root, { attributeFilter: ['data-theme'] });
    scheme.addEventListener('change', request);
    request();
  } catch { fail(); }
}
