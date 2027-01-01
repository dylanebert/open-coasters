import { expect, test } from 'bun:test';
import { nativeSnapshot, type NativeDocument } from './part';

// Hand-authored metre coordinates: a 2 x 3 right triangle, away from origin.
function fixture() {
    const bytes = new Float32Array([10, 20, 30, 12, 20, 30, 10, 23, 30]);
    const document: NativeDocument = {
        asset: { version: '2.0' }, scene: 1,
        scenes: [{ nodes: [2] }, { nodes: [0] }],
        nodes: [
            { translation: [1, 2, 3], children: [1] },
            { mesh: 0, matrix: [2,0,0,0, 0,1,0,0, 0,0,1,0, 4,5,6,1] },
            { mesh: 0, translation: [100, 100, 100] },
        ],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 1 }] }],
        materials: [ { name: 'unused' }, { name: 'authored', pbrMetallicRoughness: {
            baseColorFactor: [0.2, 0.4, 0.6, 1], metallicFactor: 0.3, roughnessFactor: 0.7,
        }, doubleSided: true } ],
        buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    };
    return { document, bytes };
}

test('part retains metric coordinates, outside origin, selected hierarchy, matrix/TRS and native appearance identity', () => {
    const { document, bytes } = fixture();
    const result = nativeSnapshot(document, [bytes.buffer]);
    expect(result.document).toEqual({ ...document, buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${result.buffers[0]}` }] });
    const owned = Uint8Array.from(atob(result.buffers[0]), c => c.charCodeAt(0));
    expect(Array.from(new Float32Array(owned.buffer))).toEqual([10,20,30,12,20,30,10,23,30]);
    // Independent column-major native evaluation, not a reference-core helper.
    const d = result.document, root = d.nodes[d.scenes[d.scene].nodes[0]], child = d.nodes[root.children[0]];
    const m = child.matrix;
    const points = Array.from({length: 3}, (_, i) => [0,1,2].map(a =>
        m[a] * bytes[3*i] + m[4+a] * bytes[3*i+1] + m[8+a] * bytes[3*i+2] + m[12+a] + root.translation[a]));
    expect(points).toEqual([[25,27,39], [29,27,39], [25,30,39]]);
    expect([0,1,2].map(a => Math.max(...points.map(p => p[a])) - Math.min(...points.map(p => p[a])))).toEqual([4,3,0]);
    expect(d.meshes[0].primitives[0].material).toBe(1);
    expect(d.materials[1]).toEqual(document.materials[1]);
    bytes[0] = 999; document.nodes[0].translation[0] = 999;
    expect(new Float32Array(owned.buffer)[0]).toBe(10);
    expect(d.nodes[0].translation).toEqual([1,2,3]);
    expect(Object.isFrozen(d.materials[1])).toBe(true);
});

test('native TRS and matrix are retained without a renderer decomposition gate', () => {
    const { document, bytes } = fixture();
    delete document.nodes[1].matrix;
    document.nodes[1].translation = [4,5,6];
    document.nodes[1].rotation = [0,0,1,0];
    document.nodes[1].scale = [2,3,4];
    expect(nativeSnapshot(document, [bytes.buffer]).document.nodes[1]).toEqual({
        mesh: 0, translation: [4,5,6], rotation: [0,0,1,0], scale: [2,3,4],
    });
    delete document.nodes[1].translation;
    delete document.nodes[1].rotation;
    delete document.nodes[1].scale;
    document.nodes[1].matrix = [-2,0,0,0, 0,3,0,0, 0,0,4,0, 0,0,0,1];
    expect(nativeSnapshot(document, [bytes.buffer]).document.nodes[1].matrix).toEqual([-2,0,0,0, 0,3,0,0, 0,0,4,0, 0,0,0,1]);
});

test('adapters depend inward; the part core has no imports', async () => {
    const core = await Bun.file(new URL('./part.ts', import.meta.url)).text();
    expect(core).not.toMatch(/^import\s/m);
    const adapter = await Bun.file(new URL('./native.ts', import.meta.url)).text();
    expect(adapter).toContain("from './part'");
    const demo = await Bun.file(new URL('../../demo/src/instance.ts', import.meta.url)).text();
    expect(demo).toContain('await readNative(url)');
    expect(demo).not.toContain('requireStaticInstance(snapshot');
    const example = await Bun.file(new URL('../../examples/repeated-tie.ts', import.meta.url)).text();
    expect(example).toContain('nativeSnapshot(document, buffers)');
});

// One edit each to a part that is otherwise accepted, and the whole reason it is refused.
// Node 1 and mesh 0 are selected; node 2 belongs only to the unselected scene.
type Edit = (d: NativeDocument) => unknown;
const refusals: [reason: string, ...edits: Edit[]][] = [
    ['requires glTF 2.0', d => d.asset.version = '2.1', d => delete d.asset],
    ...['animations', 'skins', 'textures', 'images', 'extensionsUsed', 'extensionsRequired'].map((key): [string, Edit] => [`${key} unsupported`, d => d[key] = [{}]]),
    ['cameras unsupported', d => d.cameras = []],
    ['extensions unsupported', d => d.extensions = { X: {} }, d => d.asset.extensions = { X: {} },
        ...['scenes', 'nodes', 'buffers', 'bufferViews', 'accessors', 'materials', 'meshes'].map((key): Edit => d => d[key][0].extensions = { X: {} }),
        d => d.samplers = [{ extensions: { X: {} } }], d => d.meshes[0].primitives[0].extensions = { X: {} },
        d => d.materials[1].pbrMetallicRoughness.extensions = { X: {} }],
    ['nodes must be array', d => d.nodes = { 0: d.nodes[0] }],
    ['invalid scene index', d => delete d.scene, d => d.scene = 2, d => d.scene = -1, d => d.scene = .5],
    ['nonempty selected roots required', d => d.scenes[1].nodes = [], d => delete d.scenes[1].nodes],
    ['all declared buffers must be resolved', d => d.buffers.push({ byteLength: 36 }), d => d.buffers = []],
    ['buffer byteLength mismatch', d => d.buffers[0].byteLength = 35, d => d.buffers[0].byteLength = 37, d => delete d.buffers[0].byteLength],
    ['invalid buffer index', d => d.bufferViews[0].buffer = 1],
    ['bufferView range', d => d.bufferViews[0].byteLength = 37, d => d.bufferViews[0].byteLength = 0, d => d.bufferViews[0].byteOffset = 4, d => d.bufferViews[0].byteOffset = -4],
    ['sparse accessors unsupported', d => d.accessors[0].sparse = {}],
    ['invalid bufferView index', d => d.accessors[0].bufferView = 1, d => delete d.accessors[0].bufferView],
    ['accessor range/layout', d => d.accessors[0].count = 4, d => d.accessors[0].count = 0, d => d.accessors[0].byteOffset = 4, d => d.accessors[0].byteOffset = -4,
        d => d.bufferViews[0].byteStride = 8, d => d.bufferViews[0].byteStride = 16, d => d.accessors[0].type = 'VEC5', d => d.accessors[0].componentType = 5124],
    ['opaque materials required', d => d.materials[0].alphaMode = 'BLEND', d => d.materials[1].alphaMode = 'MASK'],
    ['textures unsupported', ...['normalTexture', 'occlusionTexture', 'emissiveTexture'].map((key): Edit => d => d.materials[0][key] = { index: 0 }),
        ...['baseColorTexture', 'metallicRoughnessTexture'].map((key): Edit => d => d.materials[1].pbrMetallicRoughness[key] = { index: 0 })],
    ['invalid mesh / morph weights', d => d.meshes[0].weights = [], d => d.meshes[0].primitives = []],
    ['only static triangles supported', d => d.meshes[0].primitives[0].targets = [], d => d.meshes[0].primitives[0].mode = 5, d => d.meshes[0].primitives[0].mode = 0],
    ['skinning unsupported', d => d.meshes[0].primitives[0].attributes.JOINTS_0 = 0, d => d.meshes[0].primitives[0].attributes.WEIGHTS_0 = 0],
    ['invalid POSITION index', d => delete d.meshes[0].primitives[0].attributes.POSITION],
    ['non-normalized float VEC3 positions required', d => d.accessors[0].type = 'VEC2', d => d.accessors[0].componentType = 5125],
    ['invalid attribute index', d => d.meshes[0].primitives[0].attributes.NORMAL = 1],
    ['invalid indices index', d => d.meshes[0].primitives[0].indices = 1],
    ['triangle count', d => d.accessors[0].count = 2],
    ['invalid material index', d => d.meshes[0].primitives[0].material = 2],
    ['skin/morph/camera unsupported', d => d.nodes[2].skin = 0, d => d.nodes[2].weights = [], d => d.nodes[2].camera = 0],
    ['matrix and TRS cannot coexist', d => d.nodes[1].translation = [0,0,0], d => d.nodes[1].rotation = [0,0,0,1], d => d.nodes[1].scale = [1,1,1]],
    ['invalid node transform', d => d.nodes[0].translation = [0,0], d => d.nodes[0].scale = [1,1,'1'], d => d.nodes[0].rotation = [0,0,1], d => d.nodes[1].matrix = [1]],
    ['zero native rotation', d => d.nodes[0].rotation = [0,0,0,0]],
    ['invalid mesh index', d => d.nodes[2].mesh = 1],
    ['children array', d => d.nodes[0].children = { 0: 1 }],
    ['invalid child index', d => d.nodes[0].children = [3]],
    ['multiple parents', d => d.nodes[2].children = [1]],
    ['hierarchy cycle', d => d.nodes[1].children = [0], d => { d.nodes[2].children = [3]; d.nodes.push({ children: [2] }); }],
    ['invalid scene roots', d => d.scenes[0].nodes = [2, 2]],
    ['invalid root index', d => d.scenes[0].nodes = [3]],
    ['scene root has parent', d => d.scenes[0].nodes = [1]],
    ['selected scene requires geometry', d => delete d.nodes[1].mesh],
    ['finite plain JSON required', d => d.nodes[0].translation = [Infinity,0,0], d => d.nodes[0].extras = new Map(), d => d.nodes[0].extras = { a: undefined }],
];
test('a part is refused for each unsupported or invalid field, by name', () => {
    for (const [reason, ...edits] of refusals) for (const edit of edits) {
        const { document, bytes } = fixture(); edit(document);
        let message = 'accepted';
        try { nativeSnapshot(document, [bytes.buffer]); } catch (error) { message = (error as Error).message; }
        expect(`${edit}: ${message}`).toBe(`${edit}: native resource: ${reason}`);
    }
});
test('a part is accepted with each allowed or default field written out', () => {
    for (const edit of [
        d => d.meshes[0].primitives[0].mode = 4, d => delete d.meshes[0].primitives[0].material, d => d.accessors[0].normalized = false,
        d => d.accessors[0].byteOffset = 0, d => d.bufferViews[0].byteOffset = 0, d => d.bufferViews[0].byteStride = 12,
        d => d.materials[1].alphaMode = 'OPAQUE', d => delete d.materials, d => d.nodes[0].extensions = {}, d => d.scenes[0] = {},
        d => d.nodes[0].extras = { camera: 1, skin: 0, extensions: { X: {} } }, d => d.scenes[1].nodes = [0, 2], d => d.nodes.push({}),
    ] as Edit[]) {
        const { document, bytes } = fixture(); edit(document);
        if (!document.materials) delete document.meshes[0].primitives[0].material;
        const { document: owned } = nativeSnapshot(document, [new Uint8Array(bytes.buffer)]);
        expect(owned).toEqual({ ...document, buffers: owned.buffers });
    }
});

test('part refuses corrupt bytes and missing dependencies', () => {
    const { document, bytes } = fixture();
    expect(() => nativeSnapshot(document, [])).toThrow();
    bytes[4] = NaN;
    expect(() => nativeSnapshot(document, [bytes.buffer])).toThrow('nonfinite POSITION');
});
