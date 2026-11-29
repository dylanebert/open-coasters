<script lang="ts">
  import TieAxes from './TieAxes.svelte';
  import { sceneGeometry, view } from './view';
  import { palettes } from './palettes';
  let { theme, geometry, label }: {
    theme: keyof typeof palettes;
    geometry?: ReturnType<typeof sceneGeometry>;
    label?: number[];
  } = $props();
  const { bg, ink } = $derived(palettes[theme]);
</script>

{#if geometry}
  <TieAxes {geometry} {bg} {ink} />
{:else if label}
  {@const [x, y] = label}
  <svg viewBox={`0 0 ${view.width} ${view.height}`} aria-hidden="true">
    <path d={`M${x - 11},${y + 10}l-10,32`} stroke={ink} stroke-width="2.5" fill="none"/>
    <text x={x - 29} y={y + 52} text-anchor="end" font-family="sans-serif" font-size="42" fill={ink}>profile</text>
  </svg>
{/if}
