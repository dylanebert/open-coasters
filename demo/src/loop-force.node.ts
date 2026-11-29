import { expect, test, setDefaultTimeout } from 'bun:test';
import { TIMEOUT } from '@dylanebert/shallot/testing';
import path from './loop-path.json';
import state from '../fixtures/loop-state.json';
import { normalForce, forceColor } from './loop-force';
import { assemblyDefaults, packRails, railAppearance, resolveAssembly } from './assembly';
import { rotation } from './track';
import { loadSampledSection } from './sampled-section';
import { sweep } from '../../reference/gltf/sweep';

setDefaultTimeout(TIMEOUT.node);
const section = await loadSampledSection(new URL('../public/assets/assembly-section.gltf',import.meta.url));

// Independent distance lookup over the qualified target evidence, not production
// normalForce/forceColor. Explicit expected stations do not read resolved .s.
function expectedColor(s:number) {
  const right=path.findIndex(p=>p[0]>=s), hi=Math.max(1,right);
  const t=(s-path[hi-1][0])/(path[hi][0]-path[hi-1][0]);
  const g=state.samples[hi-1][2]*(1-t)+state.samples[hi][2]*t;
  return g<2 ? [.1+.45*g,.3+.35*g,1,1] : [1,1-.45*(g-2),1-.45*(g-2),1];
}
test('unchanged section receives longitudinal corner colors; flat, transverse and shifted output controls fail', () => {
  const rails=resolveAssembly({...assemblyDefaults,path:'loop'}).railFrames;
  const construction={placements:rails.flatMap(r=>sweep(section,r.map(f=>({translation:f.p,rotation:rotation(f)})),railAppearance).placements)};
  const pack=(appearance?: (s:number)=>readonly number[])=>packRails(construction,rails[0].map(f=>f.s),section.length,appearance);
  const plain=pack(), colored=pack(s=>forceColor(normalForce(s)));
  expect(colored.vertices).toEqual(plain.vertices);
  expect(colored.indices).toEqual(plain.indices);
  const loopLength=108.5071019065;
  const ringColors=Array.from({length:97},(_,i)=>expectedColor(loopLength*i/96));
  const rings:number[]=[];
  for(let rail=0;rail<2;rail++) {
    for(let i=0;i<96;i++) for(let j=0;j<section.length;j++)
      rings.push(i,i+1,i,i,i+1,i+1);
    // Shared native sweep alternates start/end triangles for each fan edge.
    for(let fan=0;fan<section.length-2;fan++) rings.push(0,0,0,96,96,96);
  }
  const audit=(color:Float32Array)=>rings.every((r,i)=>ringColors[r].every((v,k)=>Math.abs(v-color[i*4+k])<.002));
  expect(rings.length).toBe(colored.vertices.length/8);
  expect(audit(colored.color!)).toBe(true);
  const flat=new Float32Array(colored.color!.length).fill(1);
  expect(audit(flat)).toBe(false);
  const shifted=pack(s=>forceColor(normalForce((s+5)%loopLength)));
  expect(audit(shifted.color!)).toBe(false);
  const transverseColors=Array.from({length:24},(_,i)=>expectedColor(i/24*loopLength));
  const transverse=new Float32Array(colored.color!.length);
  for(let i=0;i<rings.length;i++) transverse.set(transverseColors[i%24],i*4);
  expect(audit(transverse)).toBe(false);
});
