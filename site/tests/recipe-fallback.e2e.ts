import { expect, test } from '@playwright/test';

test('the built guide keeps its stills when WebGPU returns no adapter', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', {
    value: { requestAdapter: async () => {
      const { dataset } = document.documentElement;
      dataset.adapterRequests = String(Number(dataset.adapterRequests ?? '0') + 1);
      return null;
    } },
  }));
  const loads: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/open-coasters/recipes/')) loads.push(path);
  });
  await page.goto('/open-coasters/');
  for (const panel of await page.locator('[data-recipe]').all()) {
    const code = panel.locator('xpath=preceding-sibling::pre[1]');
    await code.scrollIntoViewIfNeeded();
    await expect(code.locator('.recipe-range:visible')).toHaveCount(0);
    await expect(panel.locator('.recipe-live, canvas, iframe')).toHaveCount(0);
    expect(await panel.locator('img').evaluate(async img => {
      await img.decode();
      return img.naturalWidth === 1080 && getComputedStyle(img).opacity === '1';
    })).toBe(true);
  }
  await expect(page.locator('html')).toHaveAttribute('data-adapter-requests', '5');
  expect(loads).toEqual(['/open-coasters/recipes/controls.js']);
});
