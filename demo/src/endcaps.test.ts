import { expect, test } from 'bun:test';
import { defaults, generate } from './track';
import { sweepProfile } from './profile-sweep';
import type { Profile } from './profile';
import { caps, closure, cross, dot, intersectionArea, packed, sub, type P } from './endcaps-oracle';

test('oracle mutations: missing, reversed, duplicate, internal faces, displaced boundary and wrong normals',()=>{
  const mesh=generate({...defaults,configuration:'straight'});
  const triangles=packed(mesh,'spine');
  expect(()=>closure(triangles.slice(1),1)).toThrow();
  const reversed=structuredClone(triangles); reversed[0].reverse();
  expect(()=>closure(reversed,1)).toThrow();
  expect(()=>closure([...triangles,triangles[0]],1)).toThrow();
  const displaced=structuredClone(triangles); displaced[0][0][0]+=.001;
  expect(()=>closure(displaced,1)).toThrow();
  const internal=triangles.slice(0,2).map(t=>t.map(p=>[p[0],p[1],0]));
  expect(()=>closure([...triangles,...internal],1)).toThrow();
  const bad=structuredClone(mesh),part=bad.parts.find(p=>p.name==='spine')!;
  const last=bad.indices[part.endIndex-1]; bad.vertices[last*8+6]*=-1;
  expect(()=>caps(bad,'spine','straight',2)).toThrow();
});
test('coverage oracle rejects overlap plus gap despite conserved area and no duplicate triangles',()=>{
  const a=[[0,0],[1,0],[.5,1]],b=[[0,0],[1,0],[1,1]];
  const area=(t:P[])=>Math.abs((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[1][1]-t[0][1])*(t[2][0]-t[0][0]))/2;
  expect(area(a)+area(b)).toBe(1); // same as the unit square, but not its cover
  expect(intersectionArea(a,b)).toBeGreaterThan(.3);
  expect(()=>expect(intersectionArea(a,b)).toBeLessThan(1e-10)).toThrow();
});

// A genuinely concave section with an extra collinear point plus a disconnected
// rectangle. Edge normals deliberately are NOT regenerated face normals.
const points:[number,number][]=[[0,0],[1,0],[2,0],[2,1],[1,1],[1,2],[0,2],[3,0],[4,0],[4,1],[3,1]];
const profile:Profile={points,contours:[[0,1,2,3,4,5,6],[7,8,9,10]].map(ids=>ids.map((from,i)=>{
  const to=ids[(i+1)%ids.length], a=points[from],b=points[to];
  const dx=b[0]-a[0],dy=b[1]-a[1],n:[number,number]=[dy+.2*dx,-dx+.2*dy]; const l=Math.hypot(...n);
  return {from,to,normals:[n.map(v=>v/l) as [number,number],n.map(v=>v/l) as [number,number]],material:0};
})),materials:[]};
test('concave, collinear and disconnected contours retain their exact boundary',()=>{
  const mesh=sweepProfile(profile,'straight',7);
  closure(Array.from({length:mesh.indices.length/3},(_,i)=>mesh.indices.slice(i*3,i*3+3).map(j=>mesh.positions[j])),2);
  for(const [i,edge] of profile.contours.flat().entries()) for(let station=0;station<=192;station++) for(let corner=0;corner<2;corner++)
    expect(mesh.normals[i*386+station*2+corner].every((v,k)=>v===[...edge.normals[corner],0][k])).toBe(true);
  const wallFaces=points.length*192*2;
  expect(mesh.materials.slice(wallFaces).every(m=>m===7)).toBe(true);
  const ends=mesh.indices.slice(wallFaces*3);
  const triangles=Array.from({length:ends.length/3},(_,i)=>ends.slice(i*3,i*3+3).map(j=>mesh.positions[j]));
  for(const z of [-6,6]) {
    const cap=triangles.filter(t=>t.every(p=>p[2]===z));
    expect(cap).toHaveLength(7);
    expect(cap.reduce((s,t)=>s+Math.hypot(...cross(sub(t[1],t[0]),sub(t[2],t[0])))/2,0)).toBe(4);
    for(let i=0;i<cap.length;i++) for(let j=0;j<i;j++) expect(intersectionArea(cap[i],cap[j])).toBeLessThan(1e-12);
  }
});

// The asymmetric section extends to local +X, which points down and inward
// on the banked curve. The first edge is horizontal in section coordinates.
test('Modern banked sweep transports the authored basis and winds outward',()=>{
  const mesh=sweepProfile(profile,'curve',7);
  const root=Math.SQRT1_2, right=[-root*Math.sqrt(3)/2,-.5,root*Math.sqrt(3)/2];
  const up=[-.5*root,Math.sqrt(3)/2,.5*root];
  const start=[8*root-6,1.5,-8*root];
  mesh.positions[1].forEach((v,k)=>expect(v).toBeCloseTo(start[k]+right[k],8));
  mesh.normals[0].forEach((v,k)=>expect(v).toBeCloseTo((.2*right[k]-up[k])/Math.hypot(.2,1),8));
  const [a,b,c]=mesh.indices.slice(0,3).map(i=>mesh.positions[i]);
  expect(dot(cross(sub(b,a),sub(c,a)),up)).toBeLessThan(-.01);
});

test('procedural straight starts at +Z with an outward rail wall and yoke extension cap',()=>{
  const mesh=generate({...defaults,configuration:'straight'});
  const p=(i:number)=>Array.from(mesh.vertices.slice(i*8,i*8+3));
  const [a,b,c]=Array.from(mesh.indices.slice(0,3),p);
  expect(a[2]).toBe(6);
  expect(cross(sub(b,a),sub(c,a))[0]).toBeGreaterThan(.001);
  const [d,e,f]=Array.from(mesh.indices.slice(mesh.parts[2].index,mesh.parts[2].index+3),p);
  for(const v of [d,e,f]) expect(v[2]).toBeCloseTo(6.055,6);
  expect(cross(sub(e,d),sub(f,d))[2]).toBeGreaterThan(0);
});
