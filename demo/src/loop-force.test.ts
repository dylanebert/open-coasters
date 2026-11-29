import { expect, test } from 'bun:test';
import path from './loop-path.json';
import state from '../fixtures/loop-state.json';
import { loopForces, normalForce, forceColor } from './loop-force';

// Authored targets are an expectation, never the production field. The separate
// recorded-motion test in loop.test also qualifies their agreement (<0.003 g).
const matches = (field: (s:number)=>number) => path.every((p,i) => Math.abs(field(p[0])-state.samples[i][2]) < .003);
test('realized support agrees with independently qualified targets, not flat, lateral or shifted fields', () => {
  expect(matches(normalForce)).toBe(true);
  expect(matches(() => 2)).toBe(false);
  expect(matches(() => 0)).toBe(false);
  expect(matches(s => normalForce((s+5)%path.at(-1)![0]))).toBe(false);
  expect(loopForces.length).toBe(path.length);
  for (let i=0;i<path.length;i++) expect(loopForces[i].station).toBe(path[i][0]);
});
test('independent position-curvature expectations recover support, not world-Y or across acceleration', () => {
  const tangent = (i:number) => {
    const chord=path[i+1].slice(1,4).map((v,k)=>v-path[i-1][k+1]);
    return chord.map(v=>v/Math.hypot(...chord));
  };
  let wrongWorldY=0, wrongAcross=0;
  for(let i=2;i<path.length-3;i++) {
    const before=tangent(i-1), after=tangent(i+1), [x,y,z,w]=path[i].slice(4);
    const curvature=after.map((v,k)=>(v-before[k])/(path[i+1][0]-path[i-1][0]));
    const felt=curvature.map((v,k)=>v*state.samples[i][1]**2/9.81+(k===1?1:0));
    const up=[2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w)];
    const right=[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w)];
    const expected=felt.reduce((sum,v,k)=>sum+v*up[k],0);
    expect(normalForce(path[i][0])).toBeCloseTo(expected,3);
    wrongWorldY=Math.max(wrongWorldY,Math.abs(felt[1]-expected));
    wrongAcross=Math.max(wrongAcross,Math.abs(felt.reduce((sum,v,k)=>sum+v*right[k],0)-expected));
  }
  expect(wrongWorldY).toBeGreaterThan(1);
  expect(wrongAcross).toBeGreaterThan(3);
});
test('distance interpolation uses unequal recorded stations; palette is explicit linear RGB', () => {
  for (const i of [0, 100, 300, path.length-2]) {
    const a=loopForces[i], b=loopForces[i+1];
    expect(normalForce(a.station+.25*(b.station-a.station))).toBeCloseTo(.75*a.normal+.25*b.normal, 10);
  }
  for(const [g, rgb] of [[-1,[.1,.3,1]],[1,[.55,.65,1]],[2,[1,1,1]],[3,[1,.55,.55]],[5,[1,.1,.1]]] as const)
    forceColor(g).forEach((v,k)=>expect(v).toBeCloseTo(k===3?1:rgb[k],10));
  expect(() => normalForce(-1)).toThrow();
  expect(() => normalForce(NaN)).toThrow();
});
