import { describe, expect, it } from 'vitest';
import { declaredFrame } from '../declare/declared.js';
import { countOf } from '../declare/count.js';
import { declaredValuesOf } from '../wgsl-pipelines.js';
import { validate } from '../graph/validate.js';
import { buffer, moduleHandle, pipelineHandle, sampler, texture, uniform } from '../graph/handles.js';
import { createWebGPUBackend } from '../gpu/webgpu';
import { createFakeGPU } from './support/fake-gpu';
import type { DeclaredFrame } from '../declare/declared-frame.js';
import type { BufferResource, FrameGraph, RenderPipelineSpec, TextureResource } from '@altpsyche/engine';

/**
 * What a frame declaration reads off the names its source declares.
 *
 * A count may be a name the source declares, so a frame sized by
 * `POPULATION * 32` follows the source when a rung reduces the population. Each
 * case below is a disagreement that would otherwise reach the card silently, so
 * each is a refusal naming what disagreed.
 */

// A particle field shaped like a reduction ladder: the population is an override
// a caller may lower, the field side and the channel count are consts a build
// rewrites into the text per rung.
const FIELD_OF = (side: string) => `struct Uniforms { u_time: f32 };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
struct Particle { at: vec3<f32>, age: f32, speed: vec3<f32>, spin: f32 };
override POPULATION: u32 = 786432u;
const FIELD = ${side};
const CHANNELS = 4u;
@group(0) @binding(1) var<storage, read_write> particles: array<Particle>;
@group(0) @binding(2) var<storage, read_write> light: array<atomic<u32>>;

@compute @workgroup_size(64)
fn orbit(@builtin(global_invocation_id) which: vec3<u32>) {
  if (which.x >= POPULATION) { return; }
  particles[which.x].age = uniforms.u_time;
  atomicAdd(&light[which.x % (u32(FIELD) * u32(FIELD) * CHANNELS)], 1u);
}

@compute @workgroup_size(8, 8)
fn gather(@builtin(global_invocation_id) cell: vec3<u32>) {
  atomicStore(&light[cell.x], 0u);
}`;

const FIELD_FRAME: DeclaredFrame = {
  buffers: [
    { name: 'particles', bytes: 'POPULATION * 32' },
    { name: 'light', bytes: 'FIELD * FIELD * CHANNELS * 4' },
  ],
  passes: [
    { pipeline: 'orbit', groups: { cover: ['POPULATION'] } },
    { pipeline: 'gather', groups: { cover: ['FIELD', 'FIELD'] } },
  ],
};

const bytesOf = (frame: FrameGraph) =>
  frame.resources.filter((one): one is BufferResource => one.kind === 'buffer').map((one) => one.bytes);
const groupsOf = (frame: FrameGraph) => frame.passes.map((pass) => ('groups' in pass ? pass.groups : undefined));

describe('a value the source declares', () => {
  it('is read at module scope, as a const or an override, whatever its suffix', () => {
    const values = declaredValuesOf(`const A = 4u; const B = 1536.0; override C: u32 = 0x10u; override D: u32;
      const E = u32(A); /* const F = 9u; */ fn f() { const G = 2u; }`);
    expect(Object.fromEntries(values)).toEqual({
      A: { kind: 'const', value: 4 },
      B: { kind: 'const', value: 1536 },
      C: { kind: 'override', value: 16 },
      D: { kind: 'override' },
      E: { kind: 'const' },
    });
  });
});

describe('a count written as arithmetic', () => {
  const valueOf = (name: string) => ({ A: 3, B: 4 })[name] ?? Number.NaN;

  it('takes products before sums, and brackets before both', () => {
    expect(countOf('x', 'it', 'A + B * 2', valueOf)).toBe(11);
    expect(countOf('x', 'it', '(A + B) * 2', valueOf)).toBe(14);
    expect(countOf('x', 'it', 'B * B / 2 - A', valueOf)).toBe(5);
  });

  it('is refused where a division leaves no whole number, rather than rounded', () => {
    expect(() => countOf('x', 'it', 'A / 2', valueOf)).toThrow(/divides 3 by 2, which leaves no whole number/);
  });

  it('is refused where it is not the grammar, since nothing here is evaluated as code', () => {
    expect(() => countOf('x', 'it', 'A; B', valueOf)).toThrow(/cannot be read past ";/);
    expect(() => countOf('x', 'it', '(A + B', valueOf)).toThrow(/opens a bracket it never closes/);
    expect(() => countOf('x', 'it', 'A B', valueOf)).toThrow(/has "B" left over once read/);
    expect(() => countOf('x', 'it', 'A *', valueOf)).toThrow(/ends where a number or a name was wanted/);
  });
});

describe('a frame sized by the names its source declares', () => {
  it('sizes every buffer and covers every dispatch off the source’s own numbers', () => {
    const frame = declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME);
    expect(bytesOf(frame)).toEqual([786432 * 32, 1536 * 1536 * 4 * 4]);
    expect(groupsOf(frame)).toEqual([
      [12288, 1, 1],
      [192, 192, 1],
    ]);
  });

  it('follows each rung, from the text a build rewrote and the override a caller handed in', () => {
    const rungs: { side: string; values: Record<string, number>; bytes: number[]; groups: number[][] }[] = [
      { side: '1536.0', values: {}, bytes: [25165824, 37748736], groups: [[12288, 1, 1], [192, 192, 1]] },
      { side: '768.0', values: { POPULATION: 196608 }, bytes: [6291456, 9437184], groups: [[3072, 1, 1], [96, 96, 1]] },
      { side: '768.0', values: { POPULATION: 98304 }, bytes: [3145728, 9437184], groups: [[1536, 1, 1], [96, 96, 1]] },
    ];
    for (const rung of rungs) {
      const frame = declaredFrame('field', FIELD_OF(rung.side), FIELD_FRAME, rung.values);
      expect(bytesOf(frame)).toEqual(rung.bytes);
      expect(groupsOf(frame)).toEqual(rung.groups);
    }
  });

  it('covers a size the workgroup does not divide with a block running past it', () => {
    const frame = declaredFrame('field', FIELD_OF('100.0'), FIELD_FRAME, { POPULATION: 65 });
    expect(groupsOf(frame)).toEqual([
      [2, 1, 1],
      [13, 13, 1],
    ]);
  });

  it('refuses a name the source never declares, or declares as no number', () => {
    expect(() =>
      declaredFrame('field', FIELD_OF('1536.0'), { ...FIELD_FRAME, buffers: [{ name: 'particles', bytes: 'COUNT * 32' }, FIELD_FRAME.buffers![1]!] })
    ).toThrow(/the frame for "field" is sized by "COUNT", which its source never declares/);
    expect(() => declaredFrame('field', FIELD_OF('u32(768)'), FIELD_FRAME)).toThrow(
      /is sized by "FIELD", which its source declares as something other than a number/
    );
  });

  it('refuses an override with no number in the source when the caller hands none', () => {
    const bare = FIELD_OF('1536.0').replace('override POPULATION: u32 = 786432u;', 'override POPULATION: u32;');
    expect(() => declaredFrame('field', bare, FIELD_FRAME)).toThrow(
      /the override "POPULATION", which carries no number in its source and was handed none/
    );
    expect(bytesOf(declaredFrame('field', bare, FIELD_FRAME, { POPULATION: 10 }))[0]).toBe(320);
  });

  it('refuses a value for a const the text fixes at another number, and for a name it never declares', () => {
    expect(() => declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME, { FIELD: 768 })).toThrow(
      /is handed 768 for "FIELD", which its source fixes as a const at 1536/
    );
    expect(() => declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME, { TRAIL: 2 })).toThrow(
      /is handed a value for "TRAIL", which its source never declares/
    );
    expect(bytesOf(declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME, { FIELD: 1536 }))[1]).toBe(37748736);
  });

  it('refuses a count that comes to no whole number', () => {
    expect(() =>
      declaredFrame('field', FIELD_OF('1536.5'), FIELD_FRAME)
    ).toThrow(/sizes the buffer "light" by "FIELD \* FIELD \* CHANNELS \* 4", which reads "FIELD" as 1536.5, which is no whole number/);
  });
});

describe('what review found the first reading let through', () => {
  it('reads every declaration of a run written on one line', () => {
    expect(Object.fromEntries(declaredValuesOf('const A = 1;const B = 2;override C = 3;'))).toEqual({
      A: { kind: 'const', value: 1 },
      B: { kind: 'const', value: 2 },
      C: { kind: 'override', value: 3 },
    });
  });

  it('refuses a literal or a value that is no safe whole number before any arithmetic', () => {
    const valueOf = (name: string) => ({ HALF: 0.5 })[name] ?? Number.NaN;
    expect(() => countOf('x', 'it', '9007199254740993 - 1', valueOf)).toThrow(/which is no whole number/);
    expect(() => countOf('x', 'it', 'HALF * 2', valueOf)).toThrow(/reads "HALF" as 0.5, which is no whole number/);
    expect(() => countOf('x', 'it', '3 / HALF', valueOf)).toThrow(/reads "HALF" as 0.5, which is no whole number/);
  });

  it('holds a count written as a number to the same rule, zero included', () => {
    const valueOf = () => Number.NaN;
    for (const bad of [1.5, -4, Number.NaN, 0]) {
      expect(() => countOf('x', 'it', bad, valueOf)).toThrow(/is no whole number of one or more/);
    }
    expect(() =>
      declaredFrame('field', FIELD_OF('1536.0'), {
        ...FIELD_FRAME,
        buffers: [{ name: 'particles', bytes: 'POPULATION - POPULATION' }, FIELD_FRAME.buffers![1]!],
      })
    ).toThrow(/sizes the buffer "particles" by "POPULATION - POPULATION", which comes to 0, which is no whole number of one or more/);
  });

  it('reads a value handed in by its own key only, never one an object inherits', () => {
    const code = FIELD_OF('1536.0').replace('const CHANNELS = 4u;', 'const CHANNELS = 4u;\noverride toString: u32 = 4u;');
    const made = declaredFrame('field', code, {
      ...FIELD_FRAME,
      buffers: [{ name: 'particles', bytes: 'POPULATION * toString' }, FIELD_FRAME.buffers![1]!],
    });
    expect(bytesOf(made)[0]).toBe(786432 * 4);
  });
});

// One texture, stored into by the compute stage as `field` and sampled by the
// fragment stage as `painted`, at a size the source declares.
const STORE_THEN_SAMPLE = `struct Uniforms { u_time: f32, u_resolution: vec2<f32> };
@binding(0) @group(0) var<uniform> uniforms: Uniforms;
@binding(1) @group(0) var field: texture_storage_2d<rgba8unorm, write>;
const FIELD = 256u;

@compute @workgroup_size(8, 8)
fn fill(@builtin(global_invocation_id) pixel: vec3<u32>) {
  if (pixel.x >= FIELD || pixel.y >= FIELD) { return; }
  textureStore(field, vec2<i32>(pixel.xy), vec4<f32>(uniforms.u_time));
}

@binding(2) @group(0) var painted: texture_2d<f32>;
@binding(3) @group(0) var smoothing: sampler;

@fragment
fn fragMain(@builtin(position) fragCoord: vec4<f32>) -> @location(0) vec4<f32> {
  return textureSample(painted, smoothing, fragCoord.xy / uniforms.u_resolution);
}`;

const STORE_THEN_SAMPLE_FRAME: DeclaredFrame = {
  textures: [{ name: 'field', aliases: ['painted'], size: { width: 'FIELD', height: 'FIELD' } }],
  samplers: [{ name: 'smoothing', filter: 'linear', wrap: 'clamp' }],
  passes: [{ pipeline: 'fill', groups: { cover: ['FIELD', 'FIELD'] } }, { pipeline: 'fragMain' }],
};

// The graph the declaration above stands for, written out by hand: one texture
// carrying both uses, bound for storing at 1 and for sampling at 2.
const STORE_THEN_SAMPLE_GRAPH: FrameGraph = {
  authored: 'wgsl',
  resources: [
    { kind: 'uniform' },
    { kind: 'texture', size: { width: 256, height: 256 }, format: 'rgba8unorm', use: ['storage', 'sample'] },
    { kind: 'sampler', filter: 'linear', wrap: 'clamp' },
  ],
  modules: [{ name: 'wgsl', wgsl: '' }],
  pipelines: [
    {
      kind: 'compute',
      compute: { module: moduleHandle(0), entry: 'fill' },
      bindings: [
        { group: 0, binding: 0, resource: uniform(0), visibility: ['compute'] },
        { group: 0, binding: 1, resource: texture(1), visibility: ['compute'], reads: 'storage' },
      ],
      workgroup: [8, 8, 1],
    },
    {
      kind: 'render',
      source: { wgsl: { vertex: '', fragment: '' } },
      fragment: { document: 'wgsl', entry: 'fragMain' },
      bindings: [
        { group: 0, binding: 0, resource: uniform(0), visibility: ['fragment'] },
        { group: 0, binding: 2, resource: texture(1), visibility: ['fragment'], reads: 'sample' },
        { group: 0, binding: 3, resource: sampler(2), visibility: ['fragment'] },
      ],
    },
  ],
  passes: [
    { pipeline: pipelineHandle(0), groups: [32, 32, 1] },
    { pipeline: pipelineHandle(1), draws: [{ vertices: 3 }] },
  ],
};

// A buffer a compute stage writes and a fragment stage reads through a read-only
// declaration of its own, which WGSL needs since a binding has one access.
const RECORDS = `struct Uniforms { u_time: f32, u_resolution: vec2<f32> };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
const TEXELS = 4096u;
@group(0) @binding(1) var<storage, read_write> written: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> records: array<vec4<f32>>;

@compute @workgroup_size(64)
fn place(@builtin(global_invocation_id) at: vec3<u32>) {
  if (at.x >= TEXELS) { return; }
  written[at.x] = vec4<f32>(fract(uniforms.u_time));
}

@fragment
fn shade(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  return records[u32(at.x) % TEXELS];
}`;

const RECORDS_FRAME: DeclaredFrame = {
  buffers: [{ name: 'written', aliases: ['records'], bytes: 'TEXELS * 16' }],
  passes: [{ pipeline: 'place', groups: { cover: ['TEXELS'] } }, { pipeline: 'shade' }],
};

/** The description with every document filled by the one source, which is what a
 * loader does before a backend is handed it. */
const filled = (frame: FrameGraph, code: string): FrameGraph =>
  ({
    ...frame,
    modules: frame.modules.map((one) => ({ ...one, wgsl: code })),
    pipelines: frame.pipelines.map((one) =>
      one.kind === 'render' ? { ...one, source: { wgsl: { vertex: code, fragment: code } } } : one
    ),
  }) as FrameGraph;

function backendOver() {
  const gpu = createFakeGPU();
  const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true });
  if (!backend) throw new Error('the fake canvas gave no WebGPU context');
  backend.resize(800, 600);
  return { gpu, backend };
}

describe('one texture bound under two names', () => {
  it('is one resource carrying both uses, each binding saying which it does', () => {
    expect(declaredFrame('fixture', STORE_THEN_SAMPLE, STORE_THEN_SAMPLE_FRAME)).toEqual(STORE_THEN_SAMPLE_GRAPH);
  });

  it('sizes a texture off a name, so a fixed size follows the source', () => {
    const frame = declaredFrame('field', STORE_THEN_SAMPLE.replace('256u', '512u'), STORE_THEN_SAMPLE_FRAME);
    expect((frame.resources[1] as TextureResource).size).toEqual({ width: 512, height: 512 });
    expect(groupsOf(frame)[0]).toEqual([64, 64, 1]);
  });


  it('is refused where an alias is a name the source binds as no texture', () => {
    const frame: DeclaredFrame = {
      ...STORE_THEN_SAMPLE_FRAME,
      textures: [{ name: 'field', aliases: ['smoothing'], size: { width: 8, height: 8 } }],
      samplers: [],
    };
    expect(() => declaredFrame('fixture', STORE_THEN_SAMPLE, frame)).toThrow(
      /binds "field" as "smoothing", which its source binds as no texture/
    );
  });

  it('is refused where contents are given and one of its names is stored into', () => {
    const frame: DeclaredFrame = {
      ...STORE_THEN_SAMPLE_FRAME,
      textures: [
        { name: 'painted', aliases: ['field'], size: { width: 8, height: 8 }, sampled: { format: 'rgba8unorm', source: 'x.bin' } },
      ],
    };
    expect(() => declaredFrame('fixture', STORE_THEN_SAMPLE, frame)).toThrow(
      /gives "painted" contents and binds it as "field", which its source never samples/
    );
  });

  it('is refused where a name is declared twice, since one binding would answer to two resources', () => {
    const frame: DeclaredFrame = {
      ...STORE_THEN_SAMPLE_FRAME,
      textures: [
        { name: 'field', aliases: ['painted'], size: { width: 8, height: 8 } },
        { name: 'painted', size: { width: 8, height: 8 }, sampled: { format: 'rgba8unorm', source: 'x.bin' } },
      ],
    };
    expect(() => declaredFrame('fixture', STORE_THEN_SAMPLE, frame)).toThrow(/declares "painted" twice/);
  });

  it('is refused where one pipeline reaches it through both names and one of them writes', () => {
    const both = STORE_THEN_SAMPLE.replace(
      'textureStore(field, vec2<i32>(pixel.xy), vec4<f32>(uniforms.u_time));',
      'textureStore(field, vec2<i32>(pixel.xy), textureSampleLevel(painted, smoothing, vec2<f32>(0.5), 0.0));'
    );
    expect(() => declaredFrame('fixture', both, STORE_THEN_SAMPLE_FRAME)).toThrow(
      /runs "fill" over "field" through both "field" and "painted", and one of them writes it/
    );
  });
});

describe('one buffer bound under two names', () => {
  const frame = () => declaredFrame('records', RECORDS, RECORDS_FRAME);

  it('is one writable resource, read-only on the binding whose declaration is', () => {
    const made = frame();
    expect(made.resources[1]).toEqual({ kind: 'buffer', name: 'written', bytes: 4096 * 16, access: 'read-write' });
    expect(made.pipelines[0]!.bindings).toEqual([
      { group: 0, binding: 0, resource: uniform(0), visibility: ['compute'] },
      { group: 0, binding: 1, resource: buffer(1), visibility: ['compute'] },
    ]);
    expect(made.pipelines[1]!.bindings).toEqual([
      { group: 0, binding: 2, resource: buffer(1), visibility: ['fragment'], access: 'read' },
    ]);
  });

  it('reaches the WebGPU layout as read-only storage for the reader and writable storage for the writer', () => {
    const { gpu, backend } = backendOver();
    backend.program(filled(frame(), RECORDS));
    const layouts = gpu.calls('createBindGroupLayout').map((call) => call.entries);
    expect(layouts).toContainEqual([
      { binding: 0, visibility: GPUShaderStage.COMPUTE, kind: 'buffer:uniform' },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, kind: 'buffer:storage' },
    ]);
    expect(layouts).toContainEqual([
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, kind: 'buffer:read-only-storage' },
    ]);
    // One buffer is made for the two names.
    expect(gpu.calls('createBuffer').filter((call) => call.label === 'buffer1')).toHaveLength(1);
    expect(gpu.calls('createBuffer').filter((call) => call.label === 'buffer2')).toHaveLength(0);
  });

  it('is refused where an alias is no storage buffer the source declares', () => {
    expect(() =>
      declaredFrame('records', RECORDS, { ...RECORDS_FRAME, buffers: [{ name: 'written', aliases: ['uniforms'], bytes: 64 }] })
    ).toThrow(/binds the buffer "written" as "uniforms", which its source declares as no storage buffer/);
  });

  it('is refused by the graph where a binding would write a buffer the frame declares read-only', () => {
    const made = frame();
    const widened: FrameGraph = {
      ...made,
      resources: made.resources.map((one) => (one.kind === 'buffer' ? { ...one, access: 'read' as const } : one)),
      pipelines: made.pipelines.map((one, at) =>
        at === 0 ? { ...one, bindings: one.bindings.map((b) => (b.binding === 1 ? { ...b, access: 'read-write' as const } : b)) } : one
      ),
    };
    expect(() => validate(widened)).toThrow(/writes resource 1 through binding 1, and it declares that buffer read-only/);
  });

  it('is found by any of its names where a pass reads its counts from it', () => {
    const counted = RECORDS.replace(
      '@group(0) @binding(2) var<storage, read> records: array<vec4<f32>>;',
      '@group(0) @binding(2) var<storage, read> records: array<vec4<f32>>;\n@group(0) @binding(3) var<storage, read_write> counts: array<u32>;\n@group(0) @binding(4) var<storage, read> tally: array<u32>;'
    )
      .replace('if (at.x >= TEXELS) { return; }', 'if (at.x >= TEXELS) { return; }\n  counts[0] = 3u;')
      .replace('return records[u32(at.x) % TEXELS];', 'return records[(u32(at.x) + tally[0]) % TEXELS];');
    const made = declaredFrame('records', counted, {
      ...RECORDS_FRAME,
      buffers: [...RECORDS_FRAME.buffers!, { name: 'counts', aliases: ['tally'], bytes: 16 }],
      passes: [RECORDS_FRAME.passes[0]!, { pipeline: 'shade', indirect: 'tally' }],
    });
    expect(made.passes[1]).toMatchObject({ draws: [{ indirect: buffer(2) }] });
  });
});

// A splat: a compute stage writes one record per texel into a buffer, and a drawn
// pass places one quad per record, read back by instance through a read-only
// declaration of the same buffer, over a depth attachment.
const SPLAT = `struct Uniforms { u_time: f32, u_resolution: vec2<f32> };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
struct Splat { at: vec2<f32>, size: f32, shade: f32 };
const TEXELS = 4096u;
@group(0) @binding(1) var<storage, read_write> written: array<Splat>;
@group(0) @binding(2) var<storage, read> splats: array<Splat>;

@compute @workgroup_size(64)
fn place(@builtin(global_invocation_id) at: vec3<u32>) {
  if (at.x >= TEXELS) { return; }
  let cell = vec2<f32>(f32(at.x % 64u), f32(at.x / 64u));
  written[at.x] = Splat(cell / 64.0, 1.0 / 64.0, fract(uniforms.u_time));
}

struct Corner { @builtin(position) at: vec4<f32>, @location(0) shade: f32 };

@vertex
fn corner(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Corner {
  let splat = splats[i];
  let quad = array<vec2<f32>, 6>(vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, 1.0), vec2(1.0, 0.0), vec2(1.0, 1.0));
  let at = (splat.at + quad[v] * splat.size) * 2.0 - 1.0;
  return Corner(vec4<f32>(at, splat.shade, 1.0), splat.shade);
}

@fragment
fn shade(in: Corner) -> @location(0) vec4<f32> {
  return vec4<f32>(in.shade, in.shade, in.shade, 1.0);
}`;

const SPLAT_FRAME: DeclaredFrame = {
  buffers: [{ name: 'written', aliases: ['splats'], bytes: 'TEXELS * 16' }],
  attachments: [
    { name: 'picture', size: { scale: 1 }, format: 'rgba8unorm' },
    { name: 'depth', size: { scale: 1 }, format: 'depth24plus' },
  ],
  passes: [
    { pipeline: 'place', groups: { cover: ['TEXELS'] } },
    {
      pipeline: 'shade',
      vertex: 'corner',
      vertices: 6,
      instances: 'TEXELS',
      colour: [{ resource: 'picture', clear: [0, 0, 0, 1] }],
      depth: { resource: 'depth', clear: 1, compare: 'less', write: true },
    },
  ],
  present: 'picture',
};

describe('a vertex stage drawing with no geometry', () => {
  it('runs the shader’s own vertex stage, binds no geometry and draws its corners once per instance', () => {
    const made = declaredFrame('splat', SPLAT, SPLAT_FRAME);
    const pipeline = made.pipelines[1] as RenderPipelineSpec;
    expect(pipeline.vertex).toEqual({ document: 'wgsl', entry: 'corner' });
    expect(pipeline.geometry).toBeUndefined();
    expect(pipeline.depth).toEqual({ format: 'depth24plus', compare: 'less', write: true });
    expect(made.passes[0]).toEqual({ pipeline: pipelineHandle(0), groups: [64, 1, 1] });
    expect(made.passes[1]).toMatchObject({ pipeline: pipelineHandle(1), draws: [{ vertices: 6, instances: 4096 }] });
    expect(made.pipelines[1]!.bindings).toEqual([
      { group: 0, binding: 2, resource: buffer(1), visibility: ['vertex'], access: 'read' },
    ]);
    expect(() => validate(made)).not.toThrow();
  });

  it('reaches the card as six corners four thousand and ninety-six times over, with no vertex buffer', () => {
    const { gpu, backend } = backendOver();
    backend.program(filled(declaredFrame('splat', SPLAT, SPLAT_FRAME), SPLAT)).draw();
    expect(gpu.calls('draw')[0]).toMatchObject({ count: 6, instances: 4096 });
    expect(gpu.calls('setVertexBuffer')).toHaveLength(0);
    const descriptor = gpu.calls('createRenderPipeline')[0]?.descriptor as GPURenderPipelineDescriptor;
    expect(descriptor.vertex.entryPoint).toBe('corner');
    expect(descriptor.vertex.buffers).toBeUndefined();
  });

  it('may read its counts from a buffer instead of naming them', () => {
    const counted = SPLAT.replace(
      '@group(0) @binding(2) var<storage, read> splats: array<Splat>;',
      '@group(0) @binding(2) var<storage, read> splats: array<Splat>;\n@group(0) @binding(3) var<storage, read_write> counts: array<u32>;'
    ).replace('if (at.x >= TEXELS) { return; }', 'if (at.x >= TEXELS) { return; }\n  counts[0] = 6u;');
    const shade = SPLAT_FRAME.passes[1]!;
    const made = declaredFrame('splat', counted, {
      ...SPLAT_FRAME,
      buffers: [...SPLAT_FRAME.buffers!, { name: 'counts', bytes: 16 }],
      passes: [SPLAT_FRAME.passes[0]!, { ...shade, vertices: undefined, instances: undefined, indirect: 'counts' }],
    });
    expect(made.passes[1]).toMatchObject({ draws: [{ indirect: buffer(2) }] });
  });

  it('hands the face it culls and its winding to the pipeline it becomes', () => {
    const faced = (pass: Partial<DeclaredFrame['passes'][number]>) =>
      declaredFrame('splat', SPLAT, { ...SPLAT_FRAME, passes: [SPLAT_FRAME.passes[0]!, { ...SPLAT_FRAME.passes[1]!, ...pass }] });
    const { pipelines } = faced({ cullMode: 'back', frontFace: 'cw' });
    expect(pipelines.find((one) => one.kind === 'render')).toMatchObject({ cullMode: 'back', frontFace: 'cw' });
    const bare = faced({}).pipelines.find((one) => one.kind === 'render')!;
    expect('cullMode' in bare || 'frontFace' in bare).toBe(false);
  });

  it('is refused where a face is named and no triangle is placed, or two passes disagree on it', () => {
    refused({ vertex: undefined, vertices: undefined, instances: undefined, cullMode: 'back' }, /names a cullMode and places no triangle of its own/);
    refused({ vertex: undefined, vertices: undefined, instances: undefined, frontFace: 'cw' }, /names a frontFace and places no triangle of its own/);
    const [place, shade] = SPLAT_FRAME.passes as [DeclaredFrame['passes'][number], DeclaredFrame['passes'][number]];
    const passes = (first: typeof shade, then: typeof shade) => () => declaredFrame('splat', SPLAT, { ...SPLAT_FRAME, passes: [first, then] });
    expect(passes({ ...place, cullMode: 'back' }, shade)).toThrow(/names a cullMode and places no triangle of its own/);
    expect(() =>
      declaredFrame('splat', SPLAT, { ...SPLAT_FRAME, passes: [place, { ...shade, cullMode: 'back' }, shade] })
    ).toThrow(/runs "shade" under two different faces/);
  });

  const refused = (pass: Partial<DeclaredFrame['passes'][number]>, pattern: RegExp, code = SPLAT) =>
    expect(() =>
      declaredFrame('splat', code, { ...SPLAT_FRAME, passes: [SPLAT_FRAME.passes[0]!, { ...SPLAT_FRAME.passes[1]!, ...pass }] })
    ).toThrow(pattern);

  it('is refused where it says neither how many corners it places nor where it reads them', () => {
    refused({ vertices: undefined }, /says neither how many corners it places nor where it reads its counts/);
  });

  it('is refused where a count of corners is named with no vertex stage to place them', () => {
    refused({ vertex: undefined }, /places 6 corners and names no vertex stage to place them/);
  });

  it('is refused where the vertex stage is not one the source declares', () => {
    refused({ vertex: 'shade' }, /draws through "shade", which its source declares as no vertex stage/);
  });

  it('never drops an instance count: the backend’s own corners refuse one, and so does a dispatch', () => {
    refused(
      { vertex: undefined, vertices: undefined },
      /draws the backend's own corners and names TEXELS instances, which they carry to no stage of the shader/
    );
    expect(() =>
      declaredFrame('splat', SPLAT, {
        ...SPLAT_FRAME,
        passes: [{ ...SPLAT_FRAME.passes[0]!, instances: 2 }, SPLAT_FRAME.passes[1]!],
      })
    ).toThrow(/dispatches "place" and counts what it draws, which a dispatch has no use for/);
  });
});

describe('a vertex stage drawing with no geometry, as review found it', () => {
  it('reads a vertex stage’s struct parameter, so a stage reading a location through one needs geometry', () => {
    const code = SPLAT.replace(
      '@vertex\nfn corner(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Corner {',
      'struct VIn { @builtin(vertex_index) v: u32, @builtin(instance_index) i: u32, @location(0) pos: vec2<f32> };\n@vertex\nfn corner(input: VIn) -> Corner {\n  let v = input.v;\n  let i = input.i;'
    );
    expect(code).toContain('fn corner(input: VIn)');
    expect(() => declaredFrame('splat', code, SPLAT_FRAME)).toThrow(
      /the vertex stage "corner" of "splat" reads a vertex at location 0 and the pass on "shade" names no geometry/
    );
  });

  it('refuses a pass naming no vertex stage on a pipeline another pass draws through its own', () => {
    const again = { pipeline: 'shade', colour: [{ resource: 'picture' }], depth: { resource: 'depth', compare: 'less' as const, write: true } };
    expect(() => declaredFrame('splat', SPLAT, { ...SPLAT_FRAME, passes: [...SPLAT_FRAME.passes, again] })).toThrow(
      /the pass on "shade" of "splat" names no vertex stage, and another pass draws that pipeline through "corner"/
    );
    expect(() =>
      declaredFrame('splat', SPLAT, { ...SPLAT_FRAME, passes: [SPLAT_FRAME.passes[0]!, again, SPLAT_FRAME.passes[1]!] })
    ).toThrow(/names no vertex stage, and another pass draws that pipeline through "corner"/);
  });

  it('refuses a pass placing no corners', () => {
    expect(() =>
      declaredFrame('splat', SPLAT, { ...SPLAT_FRAME, passes: [SPLAT_FRAME.passes[0]!, { ...SPLAT_FRAME.passes[1]!, vertices: 0 }] })
    ).toThrow(/sizes the corners "corner" places by "0", which is no whole number of one or more/);
  });
});
