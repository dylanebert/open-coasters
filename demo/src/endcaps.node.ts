import { setDefaultTimeout, test } from 'bun:test';
import { TIMEOUT } from '@dylanebert/shallot/testing';
import { defaults, generate, type Configuration } from './track';
import { trackGeometry } from './modern-track';
import { caps, closure, packed } from './endcaps-oracle';

setDefaultTimeout(TIMEOUT.node);

const build=trackGeometry(name=>new URL(`../public/assets/${name}.gltf`,import.meta.url));
for(const configuration of ['straight','curve','loop'] as Configuration[]) for(const style of ['parametric','single','dual']) for(const part of ['rails','spine']) test(`closed exposed boundaries: ${style} ${configuration} ${part}`,async()=>{
  const mesh=style==='parametric'?generate({...defaults,configuration}):await build({...defaults,configuration,fixed:true,secondSpine:style==='dual'});
  closure(packed(mesh,part),part==='rails'||style==='dual'?2:1);
  caps(mesh,part,configuration,part==='rails'?(style==='parametric'?20:28):(style==='parametric'?2:style==='dual'?44:22));
});
