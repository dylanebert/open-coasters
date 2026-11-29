<script lang="ts">
  import { axisColors, sampleColors, sceneGeometry, view } from './view';
  let { geometry, bg, ink }: { geometry: ReturnType<typeof sceneGeometry>; bg: string; ink: string } = $props();
</script>

<svg viewBox={`0 0 ${view.width} ${view.height}`} aria-hidden="true">
  <defs>{#each axisColors as color, i}
    <marker id={`axis-${i}`} markerUnits="userSpaceOnUse" markerWidth="15" markerHeight="14" refX="15" refY="7" orient="auto"><path d="M0 0L15 7L0 14Z" fill={color}/></marker>
  {/each}
    {#each sampleColors as color, i}
      <marker id={`sample-axis-${i}`} markerUnits="userSpaceOnUse" markerWidth="6" markerHeight="5.6" refX="15" refY="7" viewBox="0 0 15 14" orient="auto"><path d="M0 0L15 7L0 14Z" fill={color}/></marker>
    {/each}
  </defs>
  <path d={geometry.course} fill="none" stroke={ink} stroke-opacity=".38" stroke-width="2.8" />
  <g opacity=".7" fill="none" stroke-width="2.8">
    {#each geometry.glyphs as rays}
      {#each rays as ray, i}<path d={ray} stroke={sampleColors[i]} marker-end={`url(#sample-axis-${i})`}/>{/each}
    {/each}
  </g>
  {#each geometry.axes as [x, y], i}
    {@const line = `M${geometry.origin}L${x},${y}`}
    <path d={line} fill="none" stroke={bg} stroke-width="7" />
    <path d={line} fill="none" stroke={axisColors[i]} stroke-width="3.5" marker-end={`url(#axis-${i})`} />
    <text x={x + [17, -12, 17][i]} y={Math.max(49, Math.min(view.height - 16, y + [15, -20, 4][i]))} text-anchor={i === 1 ? 'end' : 'start'} fill={ink} font-size="46">{['+X', '+Y', '−Z'][i]}</text>
  {/each}
  <circle cx={geometry.origin[0]} cy={geometry.origin[1]} r="5" stroke={bg} stroke-width="2" fill={ink}/>
</svg>
