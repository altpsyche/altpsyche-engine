// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameRenderer, createSurface, submit, type DrawSpec, type FrameGraph } from '@altpsyche/engine';
import { buffer, pipelineHandle, vertices } from '../graph/handles.js';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';

/**
 * One program draws every frame that differs from the first only in what a caller hands
 * over each time (ROADMAP item 35).
 *
 * A scene that drew one more object was another program, with every buffer made again. The
 * numbers here are calls on the doubles, so they say what was asked of a card and not
 * what it cost. What a moved number draws is `gates/agree.mjs`'s to hold.
 */

const WGSL = `struct Slice { at: vec4<f32> };
@group(0) @binding(0) var<storage, read> objects: array<vec4<f32>>;
@group(1) @binding(0) var<uniform> slice: Slice;
@vertex fn v(@location(0) at: vec2<f32>, @builtin(instance_index) i: u32) -> @builtin(position) vec4<f32> { return objects[i] + slice.at + vec4<f32>(at, 0.0, 1.0); }
@fragment fn f() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }`;
const GL_VERTEX = '#version 300 es\nlayout(location=0) in vec2 position;\nvoid main(){gl_Position=vec4(position,0.0,1.0);}';
const GL_FRAGMENT = '#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main(){c=vec4(1.0);}';
const RECORD = 16;

interface Scene {
  draws?: DrawSpec[];
  /** How many objects the scene's own buffer holds. */
  objects?: number;
  mark?: number;
}

/** A triangle, a buffer of objects read by the copy, and one of records read a slice a draw. */
function scene(language: 'wgsl' | 'glsl', { draws = [{ instances: 1 }], objects = 32, mark = 1 }: Scene = {}): FrameGraph {
  return {
    id: 'scene',
    authored: language,
    modules: [],
    resources: [
      {
        kind: 'vertices',
        stride: 8,
        count: 3,
        topology: 'triangle-list',
        attributes: [{ location: 0, offset: 0, format: 'float32x2' }],
        data: new Uint8Array(24).fill(mark),
      },
      { kind: 'buffer', bytes: objects * RECORD, access: 'read', data: new Uint8Array(objects * RECORD).fill(mark) },
      { kind: 'buffer', bytes: 1024, access: 'read', data: new Uint8Array(1024) },
    ],
    pipelines: [
      {
        kind: 'render',
        source: { wgsl: { vertex: WGSL, fragment: WGSL }, glsl: { vertex: GL_VERTEX, fragment: GL_FRAGMENT } },
        vertex: { document: 'scene', entry: 'v' },
        fragment: { document: 'scene', entry: 'f' },
        geometry: vertices(0),
        bindings: [
          { group: 0, binding: 0, resource: buffer(1), visibility: ['vertex'] },
          { group: 1, binding: 0, resource: buffer(2), visibility: ['vertex'], perDraw: { size: RECORD } },
        ],
      },
    ],
    passes: [{ pipeline: pipelineHandle(0), draws }],
  } as unknown as FrameGraph;
}

const settle = () => new Promise((done) => setTimeout(done, 0));
const TWENTY = Array.from({ length: 20 }, (_, at) => at + 1);

async function onGPU(onRefused?: (message: string, frame: FrameGraph) => void) {
  const gpu = createFakeGPU();
  const renderer = (await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device, onRefused }))!;
  return { gpu, renderer, draw: (over: Scene) => submit(renderer, scene('wgsl', over), {}) };
}
async function onGL() {
  const gl = createFakeGL();
  const renderer = (await createFrameRenderer(gl.canvas, { backend: 'webgl2' }))!;
  return { gl, renderer, draw: (over: Scene) => submit(renderer, scene('glsl', over), {}) };
}

describe('twenty frames whose draws have other numbers', () => {
  it('are one program on WebGPU, which records its draws again and makes nothing else', async () => {
    const { gpu, draw } = await onGPU();
    for (const instances of TWENTY) draw({ draws: [{ instances }] });

    expect(gpu.calls('createBuffer')).toHaveLength(4);
    expect(gpu.calls('createBindGroup')).toHaveLength(2);
    expect(gpu.calls('createShaderModule')).toHaveLength(2);
    expect(gpu.calls('createRenderBundleEncoder')).toHaveLength(20);
    expect(gpu.calls('draw').map((call) => call.instances)).toEqual(TWENTY);
  });

  it('are one program on WebGL 2, which draws them as they come', async () => {
    const { gl, draw } = await onGL();
    draw({});
    const made = gl.of('createBuffer').length;
    for (const instances of TWENTY.slice(1)) draw({ draws: [{ instances }] });

    expect(gl.of('linkProgram')).toHaveLength(1);
    expect(gl.of('createBuffer')).toHaveLength(made);
    expect(gl.of('drawArraysInstanced').map((call) => call.instances).slice(-19)).toEqual(TWENTY.slice(1));
  });

  it('record nothing again where only contents move', async () => {
    const { gpu, draw } = await onGPU();
    for (const mark of TWENTY) draw({ mark, draws: [{ instances: 3 }] });

    expect(gpu.calls('createRenderBundleEncoder')).toHaveLength(1);
    expect(gpu.calls('createBuffer')).toHaveLength(4);
  });

  it('move the slice each draw reads, on both', async () => {
    const at = (first: number, second: number): DrawSpec[] => [{ instances: 1, perDraw: first }, { instances: 1, perDraw: second }];
    const { gpu, draw } = await onGPU();
    const { gl, draw: drawGL } = await onGL();
    for (const each of [draw, drawGL]) {
      each({ draws: at(0, 256) });
      each({ draws: at(512, 768) });
    }
    expect(gpu.calls('setBindGroup').map((call) => call.dynamicOffsets).filter(Boolean)).toEqual([[0], [256], [512], [768]]);
    expect(gl.of('bindBufferRange').map((call) => call.offset)).toEqual([0, 256, 512, 768]);
  });
});

describe('a frame with a number that breaks a rule, where its program is held already', () => {
  const broken: [string, DrawSpec[], RegExp][] = [
    ['a range past the end of the geometry', [{ instances: 1, range: { first: 1, count: 3 } }], /draws 3 from 1, and its geometry holds 3 vertices/],
    ['a slice past the end of its buffer', [{ instances: 1, perDraw: 1024 }], /reads 16 bytes of per-draw slice at offset 1024/],
    ['a slice off its alignment', [{ instances: 1, perDraw: 100 }], /no whole number of 256 bytes/],
  ];
  for (const [name, draws, said] of broken) {
    it(`is refused by name for ${name}, and the frame before it still draws`, async () => {
      const { gpu, draw } = await onGPU();
      const { gl, draw: drawGL } = await onGL();
      for (const each of [draw, drawGL]) {
        each({ draws: [{ instances: 2 }] });
        expect(() => each({ draws })).toThrow(said);
        each({ draws: [{ instances: 2 }] });
      }
      // Neither drew the refused one, and neither had anything to make again for the last.
      expect(gpu.calls('submit')).toHaveLength(2);
      expect(gpu.calls('createRenderBundleEncoder')).toHaveLength(1);
      expect(gl.of('drawArraysInstanced').map((call) => call.instances)).toEqual([2, 2]);
    });
  }

  it('is told to the caller where the card is what refuses it, and the next is drawn', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await onGPU(refused);
    const [good, bad, after] = [1, 2, 3].map((instances) => scene('wgsl', { draws: [{ instances }] })) as [FrameGraph, FrameGraph, FrameGraph];
    submit(renderer, good, {});
    gpu.invalid.set('submit', 'too many copies');
    submit(renderer, bad, {});
    gpu.invalid.clear();
    await settle();
    expect(refused.mock.calls).toEqual([['the graphics card refused the frame "scene": too many copies', bad]]);

    submit(renderer, after, {});
    await settle();
    expect(refused).toHaveBeenCalledTimes(1);
    expect(gpu.calls('draw').at(-1)).toMatchObject({ instances: 3 });
  });

  it('is told once for each frame object, however a loop goes back and forth between two', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await onGPU(refused);
    gpu.invalid.set('submit', 'no');
    const pair = [1, 2].map((instances) => scene('wgsl', { draws: [{ instances }] }));
    for (let tick = 0; tick < 10; tick++) {
      for (const frame of pair) submit(renderer, frame, {});
      await settle();
    }
    expect(refused.mock.calls.map(([, frame]) => frame)).toEqual(pair);
  });

  it('answers no read for a graph whose program has since drawn other numbers', async () => {
    const { renderer } = await onGL();
    const [first, second] = [1, 2].map((instances) => scene('glsl', { draws: [{ instances }] })) as [FrameGraph, FrameGraph];
    submit(renderer, first, {});
    submit(renderer, second, {});
    await expect(renderer.readBuffer(first, buffer(1))).rejects.toThrow(/holds no frame of it drawn/);
    expect(await renderer.readBuffer(second, buffer(1))).toMatchObject({ frame: 2 });
  });
});

describe('a surface handed a count the card refuses a moment later', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('goes back to the count before it, though both are one program', async () => {
    const canvas = document.createElement('canvas');
    const gpu = createFakeGPU({ over: canvas });
    const refused = vi.fn();
    const surface = (await createSurface(canvas, scene('wgsl', { draws: [{ instances: 4 }] }), {
      backend: 'webgpu',
      device: gpu.device,
      uniforms: () => ({}),
      onRefused: refused,
    }))!;
    surface.seek(0);
    gpu.invalid.set('submit', 'too many copies');
    expect(surface.setGraph(scene('wgsl', { draws: [{ instances: 5 }] }))).toBeNull();
    gpu.invalid.clear();
    await settle();

    expect(refused).toHaveBeenCalledTimes(1);
    expect(gpu.calls('draw').at(-1)).toMatchObject({ instances: 4 });
  });
});
