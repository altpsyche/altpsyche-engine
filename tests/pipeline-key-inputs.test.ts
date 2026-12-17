import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFrameRenderer, type FrameGraph, type RenderPipelineSpec, submit } from '@altpsyche/engine';
import { createWebGPUBackend } from '../gpu/webgpu';
import { buffer, moduleHandle, pipelineHandle, vertices } from '../graph/handles.js';
import { PipelineCache, pipelineStructureOf, structureKey } from '../pipeline/cache';
import { createFakeGPU } from './support/fake-gpu';
import { corpusFrame, FIXTURES } from './support/fixture';

/**
 * Every input a WebGPU pipeline is made from is in the key it is cached under
 * (ROADMAP item 28, step 2).
 *
 * The cache is shared across every program a backend builds, so an input the build
 * reads and the key leaves out hands the second of two frames the first's pipeline
 * and reports nothing. A compute module's `constants` and a geometry's `topology`
 * were both left out.
 */

async function rendererOver() {
  const gpu = createFakeGPU();
  const renderer = await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device });
  if (!renderer) throw new Error('the fake canvas gave no WebGPU renderer');
  return { gpu, renderer };
}

const COMPUTE = `override N: u32 = 1;
@group(0) @binding(0) var<storage, read_write> cells: array<u32>;
@compute @workgroup_size(1) fn fill() { cells[0] = N; }`;

const computeFrame = (constants?: Record<string, number>): FrameGraph => ({
  id: 'counted',
  authored: 'wgsl',
  resources: [{ kind: 'buffer', bytes: 16, access: 'read-write' }],
  modules: [{ name: 'fill', wgsl: COMPUTE, ...(constants ? { constants } : {}) }],
  pipelines: [
    {
      kind: 'compute',
      compute: { module: moduleHandle(0), entry: 'fill' },
      workgroup: [1, 1, 1],
      bindings: [{ group: 0, binding: 0, resource: buffer(0), visibility: ['compute'] }],
    },
  ],
  passes: [{ pipeline: pipelineHandle(0), groups: [1, 1, 1] }],
});

const DRAWN = `@vertex fn place(@location(0) at: vec2<f32>) -> @builtin(position) vec4<f32> { return vec4<f32>(at, 0.0, 1.0); }
@fragment fn shade() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }`;

const drawnFrame = (topology: GPUPrimitiveTopology, faces: Pick<RenderPipelineSpec, 'cullMode' | 'frontFace'> = {}): FrameGraph => ({
  id: 'drawn',
  authored: 'wgsl',
  resources: [
    {
      kind: 'vertices',
      stride: 8,
      attributes: [{ location: 0, offset: 0, format: 'float32x2' }],
      topology,
      count: 6,
      data: new Uint8Array(48),
    },
  ],
  modules: [],
  pipelines: [
    {
      kind: 'render',
      source: { wgsl: { vertex: DRAWN, fragment: DRAWN } },
      vertex: { document: 'drawn', entry: 'place' },
      fragment: { document: 'drawn', entry: 'shade' },
      geometry: vertices(0),
      bindings: [],
      ...faces,
    },
  ],
  passes: [{ pipeline: pipelineHandle(0), draws: [{ instances: 1 }] }],
});

describe('two frames that differ in one pipeline input make two pipelines', () => {
  it('a compute constant', async () => {
    const { gpu, renderer } = await rendererOver();
    submit(renderer, computeFrame({ N: 4 }), {});
    submit(renderer, computeFrame({ N: 9 }), {});
    expect(gpu.calls('createComputePipeline').map((call) => call.constants)).toEqual([{ N: 4 }, { N: 9 }]);
  });

  it('a topology', async () => {
    const { gpu, renderer } = await rendererOver();
    submit(renderer, drawnFrame('triangle-list'), {});
    submit(renderer, drawnFrame('line-list'), {});
    expect(gpu.calls('createRenderPipeline').map((call) => call.topology)).toEqual(['triangle-list', 'line-list']);
  });

  it('the face it culls, and which winding is its front', async () => {
    const { gpu, renderer } = await rendererOver();
    for (const faces of [{}, { cullMode: 'back' }, { cullMode: 'front' }, { cullMode: 'back', frontFace: 'cw' }] as const) {
      submit(renderer, drawnFrame('triangle-list', faces), {});
    }
    const made = gpu.calls('createRenderPipeline').map((call) => (call.descriptor as GPURenderPipelineDescriptor).primitive);
    expect(made).toEqual([
      { topology: 'triangle-list' },
      { topology: 'triangle-list', cullMode: 'back' },
      { topology: 'triangle-list', cullMode: 'front' },
      { topology: 'triangle-list', cullMode: 'back', frontFace: 'cw' },
    ]);
  });

  it('and two frames that differ in neither still share one', async () => {
    const { gpu, renderer } = await rendererOver();
    // Different ids, so each is a program of its own and what they share is the pipeline.
    submit(renderer, { ...computeFrame({ N: 4 }), id: 'one' } as FrameGraph, {});
    submit(renderer, { ...computeFrame({ N: 4 }), id: 'two' } as FrameGraph, {});
    expect(gpu.calls('createComputePipeline')).toHaveLength(1);
  });
});

/**
 * The same rule, held to the code rather than to a list of fields.
 *
 * The frame is handed to the backend behind a proxy that notes every field read while
 * a pipeline is being made. Each of those fields is then changed alone, and the key
 * has to change with it. So a build that starts reading something new goes red here
 * without anybody adding a case.
 */
type Path = string[];

/** A frame whose field reads are noted while `noting` is on. Bulk bytes are handed
 * over bare, since a typed array's methods refuse a proxy. */
function watched(frame: FrameGraph) {
  const reads = new Map<string, Path>();
  const state = { noting: false };
  const proxies = new WeakMap<object, object>();
  const wrap = (value: unknown, path: Path): unknown => {
    if (typeof value !== 'object' || value === null || ArrayBuffer.isView(value)) return value;
    const held = proxies.get(value);
    if (held) return held;
    const note = (key: string | symbol) => {
      if (!state.noting || typeof key === 'symbol') return;
      if (Array.isArray(value) && !/^\d+$/.test(key)) return; // a method or a length
      reads.set([...path, key].join('.'), [...path, key]);
    };
    const proxy = new Proxy(value, {
      get(target, key, receiver) {
        note(key);
        return typeof key === 'symbol'
          ? Reflect.get(target, key, receiver)
          : wrap(Reflect.get(target, key, receiver), [...path, key]);
      },
      has(target, key) {
        note(key);
        return Reflect.has(target, key);
      },
    });
    proxies.set(value, proxy);
    return proxy;
  };
  return { frame: wrap(frame, []) as FrameGraph, reads, state };
}

const at = (frame: FrameGraph, path: Path): unknown =>
  path.reduce<unknown>((held, key) => (held as Record<string, unknown> | undefined)?.[key], frame);

/** The frame with the one field at `path` changed and every other field as it was. */
function changed(frame: FrameGraph, path: Path): FrameGraph {
  const copy = structuredClone(frame);
  const owner = at(copy, path.slice(0, -1)) as Record<string, unknown>;
  const key = path[path.length - 1]!;
  const was = owner[key];
  owner[key] = typeof was === 'number' ? was + 1 : typeof was === 'boolean' ? !was : `${String(was)}-changed`;
  return copy;
}

/** Reads a build makes that no pipeline is made from. `geometryOf` looks the index
 * buffer up beside the vertices, for the draw to bind. */
const notAnInput = (frame: FrameGraph, path: Path): boolean => {
  const [list, index, field] = path;
  if (list !== 'resources') return false;
  const kind = frame.resources[Number(index)]?.kind;
  return (kind === 'vertices' && field === 'indices') || (kind === 'indices' && field === 'kind');
};

/** Every field read while this frame's pipelines were made, that can change without
 * the key of the pipeline being made changing. */
function unkeyed(frame: FrameGraph): { read: string[]; missed: string[] } {
  const { frame: handed, reads, state } = watched(frame);
  const read = new Set<string>();
  const missed = new Set<string>();
  const request = PipelineCache.prototype.request;
  vi.spyOn(PipelineCache.prototype, 'request').mockImplementation(function (this: PipelineCache<unknown>, structure, make) {
    return request.call(this, structure, () => {
      reads.clear();
      state.noting = true;
      const made = make();
      state.noting = false;
      const index = (handed.pipelines as unknown[]).indexOf(structure.spec);
      // A change that leaves no key to take, a `kind` that is neither kind say, is one
      // the key depends on, so it counts as a different key.
      const keyOf = (one: FrameGraph) => {
        try {
          return structureKey(pipelineStructureOf(one, one.pipelines[index]!));
        } catch {
          return undefined;
        }
      };
      const before = keyOf(frame);
      if (before === undefined) throw new Error('the frame itself has no key, so nothing can be compared with it');
      for (const [name, path] of reads) {
        // A field something deeper was read out of is judged by the deeper reads.
        if ([...reads.keys()].some((other) => other.startsWith(`${name}.`))) continue;
        if (notAnInput(frame, path)) continue;
        read.add(name);
        if (keyOf(changed(frame, path)) === before) missed.add(name);
      }
      return made;
    });
  });
  const gpu = createFakeGPU();
  const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true });
  if (!backend) throw new Error('the fake canvas gave no WebGPU context');
  backend.resize(800, 600);
  backend.program(handed);
  return { read: [...read], missed: [...missed] };
}

describe('the key carries every field the code that makes a pipeline reads', () => {
  afterEach(() => vi.restoreAllMocks());

  const frames: [string, () => FrameGraph][] = [
    ...FIXTURES.map((id): [string, () => FrameGraph] => [id, () => corpusFrame(id)]),
    ['a compute constant', () => computeFrame({ N: 4 })],
    ['a topology', () => drawnFrame('line-list')],
    ['a culled face and a winding', () => drawnFrame('triangle-list', { cullMode: 'back', frontFace: 'cw' })],
  ];

  for (const [name, frame] of frames) {
    it(name, () => {
      const { read, missed } = unkeyed(frame());
      // A watcher that noted nothing would pass every frame.
      expect(read.length).toBeGreaterThan(0);
      expect(missed).toEqual([]);
    });
  }

  it('and the watcher does see the two inputs that were missing', () => {
    expect(unkeyed(computeFrame({ N: 4 })).read).toContain('modules.0.constants');
    vi.restoreAllMocks();
    expect(unkeyed(drawnFrame('line-list')).read).toContain('resources.0.topology');
  });
});
