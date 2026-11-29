import { readFile } from 'node:fs/promises';
import { expect, test, type Locator } from '@playwright/test';
import sharp from 'sharp';
import { launchNative, nativeAdapter } from '../../visualizer/native-browser.mjs';

const tie = (rgb: number[]) => Math.max(...rgb) < 230 && Math.max(...rgb) - Math.min(...rgb) <= 1;
const wall = (theme: 'light' | 'dark') => (rgb: number[]) => rgb.every((v, i) =>
  Math.abs(v - (theme === 'light' ? [119, 117, 111] : [170, 167, 156])[i]!) <= 3);

// Sample a small neighborhood in 540 × 340 display coordinates to allow for fractional CSS placement.
async function paint(panel: Locator, path?: string) {
  const png = await panel.locator('picture').screenshot({ path });
  const { data, info: { width, height, channels } } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (x: number, y: number, match: (rgb: number[]) => boolean, present = true) => {
    const cx = Math.round(x * width / 540), cy = Math.round(y * height / 340);
    let hits = 0;
    for (let j = cy - 2; j <= cy + 2; j++) for (let i = cx - 2; i <= cx + 2; i++) {
      const p = (j * width + i) * channels;
      hits += Number(match([...data.subarray(p, p + 3)]));
    }
    expect(present ? hits >= 5 : hits === 0, `${x},${y}: expected ${present ? 'paint' : 'no paint'}, got ${hits}/25`).toBe(true);
  };
}

const code = (panel: Locator) => panel.locator('xpath=preceding-sibling::pre[1]');
const sliders = (panel: Locator) => code(panel).getByRole('slider');
const literals = (panel: Locator) => code(panel).locator('.recipe-literal');
const oneTieLayout = (panel: Locator) => code(panel).evaluate(pre => {
  const range = pre.querySelector('.recipe-range')!.getBoundingClientRect();
  const literal = pre.querySelector('.recipe-literal')!.getBoundingClientRect();
  const frame = pre.getBoundingClientRect();
  const picture = pre.nextElementSibling!.querySelector('picture')!.getBoundingClientRect();
  return { x: range.left - frame.left, y: range.top - frame.top, height: frame.height,
    picture: picture.top - frame.top, inline: Math.abs(range.top + range.height / 2 - literal.top - literal.height / 2) < 5 };
});
async function ready(panel: Locator, values: string[]) {
  await code(panel).scrollIntoViewIfNeeded();
  await expect(panel.locator('.recipe-live canvas')).toBeVisible({ timeout: 9500 });
  await expect(literals(panel)).toHaveText(values);
  await expect(sliders(panel)).toHaveCount(values.length);
  expect(await code(panel).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
}
const set = (slider: Locator, ...values: string[]) => slider.evaluate((el: HTMLInputElement, values) => {
  for (const value of values) {
    el.value = value;
    el.dispatchEvent(new Event('input'));
  }
}, values);

// Hold the real GPU completion after the next guide surface copy. Track bitmap
// exports as well as pixels so a briefly presented obsolete frame cannot pass.
function installFrameGate() {
  const targets = new WeakMap<GPUCanvasContext, GPUDevice>();
  const gate = Object.assign(globalThis, { recipeGate: {
    armed: true, release: null as (() => void) | null, device: null as GPUDevice | null, exports: 0,
    heldDevices: [] as GPUDevice[],
  } }).recipeGate;
  const configure = GPUCanvasContext.prototype.configure;
  GPUCanvasContext.prototype.configure = function (config) {
    targets.set(this, config.device);
    configure.call(this, config);
  };
  const texture = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const device = targets.get(this)!;
    if (gate.armed && this.canvas instanceof OffscreenCanvas) {
      gate.armed = false;
      gate.device = device;
      gate.heldDevices.push(device);
      const queue = device.queue;
      const done = queue.onSubmittedWorkDone;
      queue.onSubmittedWorkDone = async () => {
        queue.onSubmittedWorkDone = done;
        await done.call(queue);
        await new Promise<void>(resolve => { gate.release = resolve; });
      };
    }
    return texture.call(this);
  };
  const transfer = OffscreenCanvas.prototype.transferToImageBitmap;
  OffscreenCanvas.prototype.transferToImageBitmap = function () {
    gate.exports++;
    return transfer.call(this);
  };
}

declare global {
  var recipeGate: { armed: boolean; release: (() => void) | null; device: GPUDevice | null; exports: number; heldDevices: GPUDevice[] };
}

test('native WebGPU edits every recipe in the standard built guide', async ({ baseURL }, info) => {
  test.setTimeout(90000);
  const browser = await launchNative();
  try {
    for (const width of [390, 1280]) {
      const theme = width === 390 ? 'light' : 'dark';
      const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme: theme });
      const errors: string[] = [];
      const images = new Set<string>();
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => { if (request.resourceType() === 'image') images.add(request.url()); });
      // Instrument the built entry in its rendering realm, without a product hook.
      await page.route('**/recipe-worker.js', async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: `(${installFrameGate.toString()})();\n${await response.text()}` });
      });
      const response = await page.goto(`${baseURL}/open-coasters/`);
      expect(response?.ok()).toBe(true);
      console.log(await nativeAdapter(page));
      const panel = (name: string) => page.locator(`[data-recipe="${name}"]`);
      const shot = (name: string) => info.outputPath(`${width}-${theme}-${name}.png`);

      const one = panel('one-tie');
      await code(one).scrollIntoViewIfNeeded();
      const worker = page.workers()[0] ?? await page.waitForEvent('worker');
      const waitHeld = () => expect.poll(() => worker.evaluate(() => !!globalThis.recipeGate?.release), { timeout: 8000 }).toBe(true);
      const release = () => worker.evaluate(() => globalThis.recipeGate.release!());
      const arm = () => worker.evaluate(() => {
        const gate = globalThis.recipeGate;
        gate.release = null;
        gate.armed = true;
        return gate.exports;
      });
      await waitHeld();
      await expect(sliders(one)).toHaveCount(0);
      await expect(literals(one)).toHaveText('2');
      await expect(one.locator('img')).toHaveCSS('opacity', '1');
      if (width === 390) await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const pendingLayout = width === 390 ? await oneTieLayout(one) : undefined;
      (await paint(one, shot('pending')))(264, 205, tie);
      await release();
      await ready(one, ['2']);
      (await paint(one))(264, 205, tie);
      await expect(literals(one)).toHaveCSS('color', theme === 'light' ? 'rgb(150, 91, 50)' : 'rgb(212, 149, 96)');
      if (pendingLayout) {
        expect(pendingLayout.inline).toBe(true);
        expect(await oneTieLayout(one)).toEqual(pendingLayout);
        await sliders(one).press('ArrowRight');
        await expect(literals(one)).toHaveText('2.1');
        expect(await oneTieLayout(one)).toEqual(pendingLayout);
      }
      await sliders(one).press('End');
      await expect(literals(one)).toHaveText('5');
      const moved = await paint(one, shot('distance'));
      moved(264, 205, tie, false);
      moved(289, 49, tie);
      await expect(one.locator('svg text')).toHaveText(['+X', '+Y', '−Z']);
      const ends = await one.locator('path[marker-end^="url(#axis-"]').evaluateAll(paths => paths.map(el => {
        const path = el as SVGPathElement;
        const { x, y } = path.getPointAtLength(path.getTotalLength());
        return [Math.round(x / 2), Math.round(y / 2)];
      }));
      expect(ends).toEqual([[343, 22], [275, 29], [271, 14]]);

      const repeat = panel('repeated-ties');
      if (width === 1280) {
        await expect(repeat.locator('.recipe-live')).toHaveCount(0);
        await arm();
        await code(repeat).scrollIntoViewIfNeeded();
        await waitHeld();
        await expect(repeat.locator('.recipe-live')).toHaveCount(1);
        await expect(repeat.locator('.recipe-live')).toBeHidden();
        await expect(repeat.locator('img')).toHaveCSS('opacity', '1');
        // Put the edited tie and the top of the pending still in the same viewport.
        await one.locator('picture').evaluate(el => window.scrollBy(0, Math.min(0, el.getBoundingClientRect().top + 24)));
        await expect(one.locator('.recipe-live canvas')).toBeInViewport();
        await expect(repeat.locator('img')).toBeInViewport();
        await page.screenshot({ path: shot('both-while-repeat-held') });
        (await paint(repeat, shot('repeat-pending')))(238, 271, tie);
        await expect(one.locator('.recipe-live canvas')).toBeVisible();
        expect(await one.locator('picture').screenshot({ path: shot('earlier-during-repeat') })).toEqual(await readFile(shot('distance')));
        await release();
      }
      await ready(repeat, ['0.6']);
      (await paint(repeat))(238, 271, tie);
      await sliders(repeat).press('End');
      await expect(literals(repeat)).toHaveText('0.8');
      const spaced = await paint(repeat, shot('spacing'));
      spaced(238, 271, tie, false);
      spaced(246, 261, tie);

      const sweep = panel('swept-rail');
      await ready(sweep, ['5.00']);
      (await paint(sweep))(238, 76, wall(theme));
      await sliders(sweep).press('Home');
      await expect(literals(sweep)).toHaveText('0.10');
      const shortened = await paint(sweep, shot('sweep'));
      shortened(164, 286, wall(theme));
      shortened(239, 189, wall(theme), false);
      await expect(sweep.locator('svg text')).toHaveText('profile');
      await sliders(sweep).press('End');
      await expect(literals(sweep)).toHaveText('5.00');
      (await paint(sweep))(238, 76, wall(theme));

      const joined = panel('joined-track');
      await ready(joined, ['0.6', '5.00']);
      await sliders(joined).first().press('Home');
      await expect(literals(joined)).toHaveText(['0.4', '5.00']);
      const joinedSpaced = await paint(joined);
      joinedSpaced(238, 76, wall(theme));
      joinedSpaced(336, 35, wall(theme));
      joinedSpaced(238, 271, tie, false);
      joinedSpaced(230, 281, tie);
      await set(sliders(joined).last(), '1.70');
      await expect(literals(joined)).toHaveText(['0.4', '1.70']);
      const joinedShort = await paint(joined, shot('joined'));
      joinedShort(220, 226, wall(theme));
      joinedShort(318, 232, wall(theme));
      joinedShort(239, 189, wall(theme), false);
      joinedShort(339, 176, wall(theme), false);
      joinedShort(230, 281, tie);

      const gap = panel('tie-gap');
      await ready(gap, ['2.2']);
      await sliders(gap).press('Home');
      await expect(literals(gap)).toHaveText('1.2');
      const min = await paint(gap);
      min(260, 241, tie);
      min(289, 178, tie);
      const before = await arm();
      await set(sliders(gap), '2.4');
      await waitHeld();
      await set(sliders(gap), '1.3', '2.8', '3.6');
      await expect(literals(gap)).toHaveText('1.2');
      (await paint(gap))(289, 178, tie);
      await release();
      await expect(literals(gap)).toHaveText('3.6');
      expect(await worker.evaluate(() => globalThis.recipeGate.exports)).toBe(before + 1);
      expect(await worker.evaluate(() => new Set(globalThis.recipeGate.heldDevices).size)).toBe(width === 1280 ? 3 : 2);
      const max = await paint(gap, shot('gap'));
      max(260, 241, tie, false);
      max(289, 178, tie, false);
      max(238, 76, wall(theme));
      max(336, 35, wall(theme));
      max(238, 271, tie);

      await page.getByRole('button', { name: 'Toggle light and dark' }).click();
      const nextTheme = theme === 'light' ? 'dark' : 'light';
      await expect.poll(async () => {
        const png = await gap.locator('picture').screenshot();
        const { data, info: { width, height } } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const p = (Math.round(76 * height / 340) * width + Math.round(238 * width / 540)) * 3;
        return wall(nextTheme)([...data.subarray(p, p + 3)]);
      }).toBe(true);
      await expect(literals(gap)).toHaveText('3.6');
      await worker.evaluate(() => globalThis.recipeGate.device!.destroy());
      await expect(gap.locator('.recipe-live')).toHaveCount(0);
      await expect(sliders(gap)).toHaveCount(0);
      await expect(literals(gap)).toHaveText('2.2');
      await expect(gap.locator('img')).toHaveCSS('opacity', '1');
      const restored = await paint(gap, shot('device-lost'));
      restored(260, 241, tie, false);
      restored(289, 178, tie);
      restored(238, 76, wall(nextTheme));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const declared = await page.evaluate(() => [...document.querySelectorAll('img[src],picture source[srcset]')].map(node =>
        new URL(node.getAttribute('src') ?? node.getAttribute('srcset')!, location.href).href));
      expect([...images].filter(url => !declared.includes(url))).toEqual([]);
      expect(errors).toEqual([]);
      expect(page.workers()).toEqual([worker]);
      await page.close();
    }
  } finally { await browser.close(); }
});
