import { TIMEOUT } from "@dylanebert/shallot/testing";
import { test, expect } from 'bun:test';
import { normalTrack, stationGap } from '../../../reference/gltf/normal-track';
import { sampledSection } from '../../../reference/gltf/section';
import { sweep, materialValue } from '../../../reference/gltf/sweep';
import type { Construction } from '../../../reference/gltf/native';
import { nativeSnapshot, contentValue, resolvedNative, snapshotBytes } from '../../../reference/gltf/native';
import { frame, path, offsetFrames, rotate } from '../../../reference/geometry';
const root = new URL('../../public/assets/', import.meta.url);
const json = await Bun.file(new URL('assembly-section.gltf', root)).json();
const bytes = await Bun.file(new URL('assembly-section.bin', root)).arrayBuffer();
const section = sampledSection(json,[bytes]);
const doc = await Bun.file(new URL('../../../assets/construction/resolved-ties.gltf',import.meta.url)).json();
const raw = new Float32Array([.1,.2,.4,.4,.2,.4,.1,.5,.4]);
doc.buffers = [{byteLength:raw.byteLength}]; doc.materials = [{pbrMetallicRoughness:{baseColorFactor:[.2,.3,.4,1]}},{pbrMetallicRoughness:{baseColorFactor:[.6,.7,.8,1]}}];
const snapshot = nativeSnapshot(doc,[new Uint8Array(raw.buffer)]);
const tieContent = contentValue({snapshot});
const material = materialValue({snapshot,material:1});
const I = [0,0,0,1];
const parameters = {path:path({distances:[0,6],positions:[[0,1.5,0],[0,1.5,-6]],rotations:[I,I]}),section,tieContent,separation:1.4,spacing:1,material};
// Independent raw native accessor reader; never calls the generator's transform or decoder.
function read(s: typeof snapshot, index: number): number[][] {
 const a=s.document.accessors[index], v=s.document.bufferViews[a.bufferView];
 const data=new DataView(snapshotBytes(s,v.buffer).buffer);
 return Array.from({length:a.count},(_,i)=>[0,1,2].map(c=>data.getFloat32((v.byteOffset??0)+(a.byteOffset??0)+i*(v.byteStride??12)+c*4,true)));
}
const close = (a: readonly number[], b: readonly number[], tolerance=1e-12) => a.forEach((x,i)=>expect(Math.abs(x-b[i])).toBeLessThanOrEqual(tolerance));

test('straight and curved sweeps wind native walls and caps outward', () => {
 const xy = [[2,3],[5,3],[3,5]];
 const buffer = new ArrayBuffer(42);
 new Float32Array(buffer,0,9).set(xy.flatMap(([x,y])=>[x,y,0]));
 new Uint8Array(buffer,36).set([0,1,1,2,2,0]);
 const section = sampledSection({
  asset:{version:'2.0'}, scene:0, scenes:[{nodes:[0]}], nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0},indices:1,mode:1}]}],
  buffers:[{byteLength:42}], bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:6}],
  accessors:[{bufferView:0,count:3,componentType:5126,type:'VEC3'},{bufferView:1,count:6,componentType:5121,type:'SCALAR'}],
 }, [buffer]);

 const dot = (a: number[], b: number[]) => a.reduce((sum,x,i)=>sum+x*b[i],0);
 const straight = [
  {q:I,turn:(x:number,y:number)=>[x,y]},
  {q:[0,0,Math.SQRT1_2,Math.SQRT1_2],turn:(x:number,y:number)=>[-y,x]},
  {q:[0,0,1,0],turn:(x:number,y:number)=>[-x,-y]},
 ].map(({q,turn})=>[0,-2].map(z=>({
  pose:frame({translation:[0,0,z],rotation:q}),
  ring:xy.map(([x,y])=>[...turn(x,y),z]),
  side:(x:number,y:number)=>[...turn(x,y),0],
  back:[0,0,1],
 })));
 // A bend about Y: half-angle tangent ±1/2 gives cos=.6 and sin=±.8.
 // Compute landmarks and outward directions without using the sweep's rotation.
 const curved = [-1,0,1].map(turn=>{
  const x0 = turn ? -4 : 0, z0 = -4*turn;
  const c = turn ? .6 : 1, s = .8*turn;
  return {
   pose:frame({translation:[x0,0,z0],rotation:[0,turn/2,0,1].map(x=>x/Math.hypot(turn/2,1))}),
   ring:xy.map(([x,y])=>[c*x+x0,y,z0-s*x].map(Math.fround)),
   side:(x:number,y:number)=>[c*x,y,-s*x],
   back:[s,0,c],
  };
 });
 for (const stations of [...straight,curved]) {
  const result = sweep(section, stations.map(s=>s.pose), material);
  expect(result.placements).toHaveLength(1);
  const placement = result.placements[0], s = placement.content.snapshot;
  expect(placement.frame).toEqual(frame({translation:[0,0,0],rotation:I}));
  expect(s.document.materials).toEqual([snapshot.document.materials[1]]);
  const walls = stations.slice(0,-1).flatMap(({ring,side},k)=>ring.flatMap((a,i)=>{
   const j = (i+1)%3, b = ring[j], c = stations[k+1].ring[j], d = stations[k+1].ring[i];
   const outward = side(xy[j][1]-xy[i][1],xy[i][0]-xy[j][0]);
   return [{corners:[a,c,b],outward},{corners:[a,d,c],outward}];
  }));
  const start = stations[0], end = stations.at(-1)!;
  const [a,b,c] = end.ring;
  const caps = [{corners:start.ring,outward:start.back},{corners:[a,c,b],outward:end.back.map(x=>-x)}];
  const primitives = s.document.meshes[0].primitives;
  expect(primitives).toEqual([
   {attributes:{POSITION:0,NORMAL:1},material:0},
   {attributes:{POSITION:2,NORMAL:3},material:0},
  ]);
  for (const [k,triangles] of [walls,caps].entries()) {
   const {POSITION,NORMAL} = primitives[k].attributes;
   const ps = read(s,POSITION), ns = read(s,NORMAL);
   expect(ps).toHaveLength(triangles.length*3);
   expect(ns).toHaveLength(ps.length);
   for (const [i,{corners,outward}] of triangles.entries()) {
    const actual = ps.slice(3*i,3*i+3);
    expect(actual.map(p=>p.join(','))).toEqual(corners.map(p=>p.join(',')));
    const [a,b,c] = actual, u = b.map((x,j)=>x-a[j]), v = c.map((x,j)=>x-a[j]);
    const cross = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    expect(dot(cross,outward)).toBeGreaterThan(0);
    const normal = cross.map(x=>x/Math.hypot(...cross));
    for (const n of ns.slice(3*i,3*i+3)) close(n,normal,1e-7);
   }
  }
 }
}, TIMEOUT.cheap);
test('shipped section keeps known native bounds at 8,193 frames',()=>{
 const frames = Array.from({length:8193},(_,i)=>frame({translation:[0,0,4096-i],rotation:I}));
 const s = sweep(section,frames,material).placements[0].content.snapshot;
 const r = Math.fround(.06); // Shipped section has cardinal vertices at ±.06 m.
 const min = [-r,-r,-4096], max = [r,r,4096];
 const data = new DataView(snapshotBytes(s,0).buffer);
 for (const [index,count] of [[0,8192*16*6],[2,14*6]]) {
  const a = s.document.accessors[index], view = s.document.bufferViews[a.bufferView];
  expect(a.count).toBe(count);
  expect(a.min).toEqual(min); expect(a.max).toEqual(max);
  const low = [Infinity,Infinity,Infinity], high = [-Infinity,-Infinity,-Infinity];
  for (let i=0; i<count; i++) for (let c=0; c<3; c++) {
   const v = data.getFloat32((view.byteOffset??0)+(a.byteOffset??0)+i*(view.byteStride??12)+4*c,true);
   low[c] = Math.min(low[c],v); high[c] = Math.max(high[c],v);
  }
  expect(low).toEqual(min); expect(high).toEqual(max);
 }
}, TIMEOUT.node);

test('NormalTrack base counts, independent native bounds, mesh counts and fresh owned material identities',()=>{
 const result=normalTrack(parameters), again=normalTrack(parameters);
 expect(result.placements.length).toBe(8);
 expect(result.placements.slice(2).map(p=>p.frame.translation)).toEqual([0,1,2,3,4,5].map(z=>[0,1.5,-z || 0]));
 const points=result.placements.slice(0,2).flatMap(p=>read(p.content.snapshot,0));
 close([0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),[-.76,1.44,-6],1e-7);
 close([0,1,2].map(i=>Math.max(...points.map(p=>p[i]))),[.76,1.56,0],1e-7);
 for(const [i,p] of result.placements.slice(0,2).entries()) {
  const s=p.content.snapshot; expect(read(s,0).length).toBe(96); expect(read(s,2).length).toBe(84);
  expect(s.document.materials).toEqual([snapshot.document.materials[1]]);
  expect(s.document.meshes[0].primitives.map((p:any)=>p.material)).toEqual([0,0]);
  expect(s).not.toBe(again.placements[i].content.snapshot); expect(Object.isFrozen(s.buffers[0])).toBe(true);
 }
 expect(result.placements[2].content.snapshot).toBe(snapshot);
}, TIMEOUT.cheap);
test('station gaps preserve the repeat sequence and explicitly owned custom parts',()=>{
 for(const [startOffset,expected] of [[0,[0,1,4,5]],[.5,[.5,1.5,3.5,4.5,5.5]]] as const){
 const result=stationGap({...parameters,startOffset,excluded:[{start:2,end:3.5}]},[{content:tieContent,frames:[frame({translation:[9,8,7],rotation:I})]}]);
 expect(result.placements.slice(2,-1).map(p=>p.frame.translation[2])).toEqual(expected.map(z=>-z || 0));
 expect(result.placements.at(-1)!.frame.translation).toEqual([9,8,7]); expect(result.placements.at(-1)!.content.snapshot).toBe(snapshot);
 }
}, TIMEOUT.cheap);
test('asymmetric local adjustment straight, banked and inverted, plus faceted directed native normals and caps',()=>{
 const local=frame({translation:[.2,-.1,.3],rotation:[0,Math.SQRT1_2,0,Math.SQRT1_2]});
 for(const [q,expected] of [[I,[.6,1.6,2.2]],[[0,0,Math.SQRT1_2,Math.SQRT1_2],[-.1,2.1,2.2]],[[0,0,1,0],[-.6,1.4,2.2]]] as const){
 const f=offsetFrames([frame({translation:[0,1.5,2],rotation:q})],local)[0];
 close(rotate(f.rotation,[.1,.2,.4]).map((x,i)=>x+f.translation[i]),expected);
 const s=sweep(section,[frame({translation:[0,0,0],rotation:q}),frame({translation:[0,0,-6],rotation:q})],material).placements[0].content.snapshot;
 for(const [pi,ni] of [[0,1],[2,3]]){
  const ps=read(s,pi), ns=read(s,ni);
  for(let i=0;i<ps.length;i+=3){
   const [a,b,c]=ps.slice(i,i+3), u=b.map((x,j)=>x-a[j]),v=c.map((x,j)=>x-a[j]);
   const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]], length=Math.hypot(...cross);
   close(ns[i],cross.map(x=>x/length),2e-6); expect(ns[i]).toEqual(ns[i+1]);expect(ns[i]).toEqual(ns[i+2]);
   if(pi===2) close(ns[i],[0,0,a[2]===0?1:-1],1e-7);
   else expect(ns[i][0]*(a[0]+b[0]+c[0])+ns[i][1]*(a[1]+b[1]+c[1])).toBeGreaterThan(0);
  }
 }
 }
}, TIMEOUT.cheap);
const yaw = (angle: number) => [0,Math.sin(angle/2),0,Math.cos(angle/2)];
for (const [label,translation,start,end] of [
 ['reversed travel',[0,0,2],I,I],
 ['perpendicular travel',[1,Math.SQRT2,0],I,I],
 ['backward at the start only',[0,0,-2],yaw(2*Math.PI/3),I],
 ['backward at the end only',[0,0,-2],I,yaw(2*Math.PI/3)],
] as const) test(`sweep refuses ${label}`,()=>{
 const frames = [frame({translation:[0,0,0],rotation:start}),frame({translation,rotation:end})];
 expect(()=>sweep(section,frames,material)).toThrow('sweep chord 0 must advance along both endpoint forward axes');
}, TIMEOUT.cheap);

test('sweep refuses coincident endpoint origins despite different rotations and forward chords',()=>{
 const frames = [
  frame({translation:[0,0,0],rotation:I}),
  frame({translation:[0,0,-2],rotation:yaw(-Math.PI/4)}),
  frame({translation:[2,0,-2],rotation:yaw(-3*Math.PI/4)}),
  frame({translation:[2,0,0],rotation:yaw(3*Math.PI/4)}),
  frame({translation:[0,0,0],rotation:yaw(Math.PI/2)}),
 ];
 // The two open subpaths together exercise every unchanged chord.
 expect(sweep(section,frames.slice(0,-1),material).placements).toHaveLength(1);
 expect(sweep(section,frames.slice(1),material).placements).toHaveLength(1);
 expect(()=>sweep(section,frames,material)).toThrow('sweep endpoint origins coincide');
}, TIMEOUT.cheap);

test('sweep accepts a decoded section but refuses an equal plain array',()=>{
 const frames = [0,-1].map(z=>frame({translation:[0,0,z],rotation:I}));
 expect(sweep(section,frames,material).placements).toHaveLength(1);
 const plain = Object.freeze([...section]);
 expect(plain).toEqual(section);
 // @ts-expect-error Deliberately cross the type boundary to check runtime refusal.
 expect(()=>sweep(plain,frames,material)).toThrow('decoded assembly');
}, TIMEOUT.cheap);

test('section refuses a negative buffer view offset even when accessor bytes are unchanged',()=>{
 const invalid = structuredClone(json);
 // POSITION still reads [0, 192) in the same known-good buffer.
 invalid.bufferViews[0].byteOffset = -4;
 invalid.bufferViews[0].byteLength += 4;
 invalid.accessors[0].byteOffset = 4;
 const view = invalid.bufferViews[0], start = view.byteOffset + invalid.accessors[0].byteOffset;
 expect([start, view.byteOffset + view.byteLength]).toEqual([0, 192]);
 expect(sampledSection(json,[bytes])).toBeArrayOfSize(16);
 expect(()=>sampledSection(invalid,[bytes])).toThrow('negative buffer view offset');
}, TIMEOUT.cheap);

test('sweep refuses unsupported appearance from an issued snapshot',()=>{
 const frames = [0,-1].map(z=>frame({translation:[0,0,z],rotation:I}));
 for(const [record,error] of [
  [{alphaCutoff:.5},'unsupported material appearance'],
  [{pbrMetallicRoughness:{roughnessFactor:1.5}},'invalid material factor'],
  [{doubleSided:'true'},'invalid doubleSided'],
  [{emissiveFactor:[0,0,2]},'invalid material factor'],
  [{pbrMetallicRoughness:{baseColorFactor:[1,1,1]}},'invalid material factor'],
  [{pbrMetallicRoughness:{metallicFactor:-1}},'invalid material factor'],
  [{pbrMetallicRoughness:{other:1}},'unsupported material appearance'],
 ] as const) {
  const d=structuredClone(doc); d.materials[1]=record;
  const source=nativeSnapshot(d,[new Uint8Array(raw.buffer)]);
  expect(sweep(section,frames,{snapshot:source,material:0}).placements).toHaveLength(1);
  expect(()=>sweep(section,frames,{snapshot:source,material:1})).toThrow(error);
 }
 expect(()=>sweep(section,frames,{snapshot,material:2})).toThrow('invalid selected material');
}, TIMEOUT.cheap);

test('unsupported section and geometry fail without publishing results',()=>{
 const f=frame({translation:[0,0,0],rotation:I});
 for(const frames of [[f],[f,f],[f,frame({translation:[0,0,-1e-14],rotation:I})]]) expect(()=>sweep(section,frames,material)).toThrow();
 for(const change of [(j:any)=>j.nodes[0].translation=[1,0,0],(j:any)=>j.meshes[0].primitives[0].mode=3]){
  const j=structuredClone(json);change(j);expect(()=>sampledSection(j,[bytes])).toThrow();
 }
 expect(()=>normalTrack({...parameters,separation:0})).toThrow();
 let published: Construction | undefined;
 expect(()=>{published=normalTrack({...parameters,spacing:NaN});}).toThrow();
 expect(published).toBeUndefined();
}, TIMEOUT.cheap);

test('NormalTrack refuses a non-array exclusion list even with no candidate ties',()=>{
 const noCandidates={...parameters,spacing:8,startOffset:7};
 expect(normalTrack({...noCandidates,excluded:[]}).placements).toHaveLength(2);
 expect(()=>normalTrack({...noCandidates,excluded:new Set() as unknown as readonly []})).toThrow();
}, TIMEOUT.cheap);

test('changing gauge moves only the left and right rails',()=>{
 const baseline=normalTrack(parameters);
 const wider=normalTrack({...parameters,separation:2.4});
 for (const [i,dx] of [[0,-.5],[1,.5]] as const) {
  const before=read(baseline.placements[i].content.snapshot,0);
  const after=read(wider.placements[i].content.snapshot,0);
  expect(after).toHaveLength(before.length);
  after.forEach((p,j)=>close(p,[before[j][0]+dx,before[j][1],before[j][2]],1e-7));
 }
 expect(wider.placements.slice(2)).toEqual(baseline.placements.slice(2));
}, TIMEOUT.cheap);

test('native float32 precision collapse refuses atomically at ordinary and translated coordinates',()=>{
 // Exercise the same representability failure on several axes and scales.
 for (const [a,b] of [
  [[0,0,1],[0,0,1-1e-8]],
  [[0,0,1e8],[0,0,1e8-1]],
  [[2**24,0,0],[2**24,0,-6]],
  [[0,2**24,0],[0,2**24,-6]],
 ]) {
  let published: unknown;
  expect(()=>{published=sweep(section,[frame({translation:a,rotation:I}),frame({translation:b,rotation:I})],material);}).toThrow('degenerate sweep triangle');
  expect(published).toBeUndefined();
 }
 // Finiteness is also an emitted-coordinate property.
 expect(()=>sweep(section,[frame({translation:[0,0,1e39],rotation:I}),frame({translation:[0,0,-2e39],rotation:I})],material)).toThrow('nonfinite');
}, TIMEOUT.cheap);

test('native accessor positions own degeneracy and directed normals on banked nonplanar and precision-boundary sweeps',()=>{
 for (const frames of [
  [frame({translation:[.13,.27,1],rotation:I}),frame({translation:[.19,.31,1-1e-6],rotation:[0,0,Math.sin(.2),Math.cos(.2)]})],
  [frame({translation:[.13,.27,1],rotation:I}),frame({translation:[.19,.31,-3.1],rotation:[Math.sin(.13),0,0,Math.cos(.13)]})],
  [frame({translation:[0,0,1],rotation:I}),frame({translation:[0,0,1-2**-23],rotation:I})],
 ]) {
  const placement=sweep(section,frames,material).placements[0];
  // Generated native node and placement are identity: raw accessors are world coordinates.
  expect(placement.frame).toEqual({translation:[0,0,0],rotation:I});
  expect(placement.content.snapshot.document.nodes).toEqual([{mesh:0}]);
  const s=placement.content.snapshot;
  for(const [pi,ni] of [[0,1],[2,3]]) {
   const ps=read(s,pi), ns=read(s,ni);
   for(let i=0;i<ps.length;i+=3) {
    const [a,b,c]=ps.slice(i,i+3),u=b.map((x,j)=>x-a[j]),v=c.map((x,j)=>x-a[j]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]], length=Math.hypot(...cross);
    expect([...a,...b,...c,...ns[i]].every(Number.isFinite)).toBe(true);
    expect(length).toBeGreaterThan(1e-12);
    // Exactly the float32 encoding of the native POSITION directed cross normal.
    expect(ns[i]).toEqual(cross.map(x=>Math.fround(x/length)));
    expect(ns[i+1]).toEqual(ns[i]);expect(ns[i+2]).toEqual(ns[i]);
   }
  }
 }
}, TIMEOUT.cheap);

test('sweep frames and custom part lists require own slots in arrays', () => {
 const frames = [frame({translation:[0,0,0],rotation:I}),frame({translation:[0,0,-1],rotation:I})];
 const custom = [{content:tieContent,frames}];
 const inherited = <T>(values: T[]) => Object.setPrototypeOf(Array(values.length), values) as T[];
 const arrayLike = <T>(values: T[]) => Object.assign(Object.create(values), {length:values.length});
 for (const list of [inherited(frames), arrayLike(frames)]) {
  expect(()=>sweep(section,list,material)).toThrow();
  expect(()=>stationGap(parameters,[{content:tieContent,frames:list}])).toThrow();
 }
 for (const list of [inherited(custom), arrayLike(custom)]) expect(()=>stationGap(parameters,list)).toThrow();
 expect(resolvedNative(stationGap(parameters,[]))).toEqual(resolvedNative(normalTrack(parameters)));
 for (const list of [inherited([bytes]), arrayLike([bytes])]) expect(()=>sampledSection(json,list)).toThrow();
}, TIMEOUT.cheap);
