// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameRenderer, createSurface, submit, type DrawSpec, type FrameGraph } from '@altpsyche/engine';
import { buffer, indices, pipelineHandle, texture, vertices } from '../graph/handles.js';
import { createWebGL2Backend } from '../gpu/webgl2.js';
import { createWebGPUBackend } from '../gpu/webgpu.js';
import { frameKey } from '../pipeline/cache.js';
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
const ELEMENT_ARRAY_BUFFER = 0x8893;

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

describe('twenty frames that each hold another number of objects', () => {
  const grows = TWENTY.map((objects) => ({ objects, draws: [{ instances: objects }] }));
  for (const [name, scenes] of [['more', grows], ['fewer', [...grows].reverse()]] as const) {
    it(`are one program on WebGPU where each holds ${name}, and make again only what changed`, async () => {
      const { gpu, draw } = await onGPU();
      for (const each of scenes) draw(each);

      expect(gpu.calls('createShaderModule')).toHaveLength(2);
      // Four to start with, and the one of objects at each length after.
      const made = gpu.calls('createBuffer').map((call) => [call.label, call.size]);
      expect(made).toHaveLength(4 + 19);
      expect(made.slice(4)).toEqual(scenes.slice(1).map(({ objects }) => ['buffer1', objects * RECORD]));
      // The band of objects is bound again each time, and the one of records stands.
      expect(gpu.calls('createBindGroup')).toHaveLength(2 + 19);
      expect(gpu.calls('draw').map((call) => call.instances)).toEqual(scenes.map(({ objects }) => objects));
      expect(gpu.lifetimes.leaked().filter((one) => `${one}`.includes('buffer1'))).toHaveLength(1);
    });

    it(`are one program on WebGL 2 where each holds ${name}, in the buffers it has`, async () => {
      const { gl, draw } = await onGL();
      draw(scenes[0]!);
      const made = gl.of('createBuffer').length;
      for (const each of scenes.slice(1)) draw(each);

      expect(gl.of('linkProgram')).toHaveLength(1);
      expect(gl.of('createBuffer')).toHaveLength(made);
    });
  }

  it('count the bytes of a buffer made again as first contents, and of one written again as sent', () => {
    const gpu = createFakeGPU();
    for (const [language, backend] of [
      ['wgsl', createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true })!],
      ['glsl', createWebGL2Backend(createFakeGL().canvas)!],
    ] as const) {
      backend.resize(200, 100);
      const program = backend.program(scene(language, { objects: 4 }));
      const before = { ...backend.traffic() };
      program.refill(scene(language, { objects: 9 }));
      const after = backend.traffic();
      expect(after.written - before.written).toBe(9 * RECORD);
      // The triangle and the records are other arrays of the length they were.
      expect(after.uploaded - before.uploaded).toBe(24 + 1024);
    }
  });

  it('read back as many bytes as the last of them holds', async () => {
    // WebGL 2 alone: the WebGPU double hands back the bytes a test set, and
    // `gates/surface.mjs` reads a real one at four lengths.
    const { renderer } = await onGL();
    for (const objects of [4, 9, 2]) {
      const frame = scene('glsl', { objects });
      submit(renderer, frame, {});
      expect((await renderer.readBuffer(frame, buffer(1)))?.bytes.byteLength).toBe(objects * RECORD);
    }
  });

  it('are separate programs where a pass writes the buffer, since a longer one would lose what is in it', () => {
    const written = (objects: number) => {
      const frame = scene('wgsl', { objects });
      return { ...frame, resources: frame.resources.map((one, at) => (at === 1 ? { ...one, access: 'read-write' } : one)) } as FrameGraph;
    };
    expect(frameKey(written(4))).not.toBe(frameKey(written(5)));
    expect(frameKey(scene('wgsl', { objects: 4 }))).toBe(frameKey(scene('wgsl', { objects: 5 })));
  });

  it('are refused where a shorter buffer leaves a draw past its end, and the frame before still draws', async () => {
    const shorter = (language: 'wgsl' | 'glsl') => {
      const frame = scene(language, { draws: [{ instances: 1, perDraw: 512 }] });
      return { ...frame, resources: frame.resources.map((one, at) => (at === 2 ? { ...one, bytes: 256, data: new Uint8Array(256) } : one)) } as FrameGraph;
    };
    const [{ gpu, renderer: onCard }, { gl, renderer: inGL }] = [await onGPU(), await onGL()];
    for (const [language, renderer] of [['wgsl', onCard], ['glsl', inGL]] as const) {
      const good = scene(language, { draws: [{ instances: 1, perDraw: 512 }] });
      submit(renderer, good, {});
      const made = [gpu.calls('createBuffer').length, gl.of('bufferData').length];
      expect(() => submit(renderer, shorter(language), {})).toThrow(/at offset 512 from resource 2, which holds 256/);
      expect([gpu.calls('createBuffer').length, gl.of('bufferData').length]).toEqual(made);
      submit(renderer, good, {});
    }
  });
});

it('two geometries ordered by one resource of indices share its buffer on WebGL 2', async () => {
  const gl = createFakeGL();
  const renderer = (await createFrameRenderer(gl.canvas, { backend: 'webgl2' }))!;
  const shared = (mark: number): FrameGraph => {
    const frame = scene('glsl');
    const [corners, objects, records] = frame.resources as [object, object, object];
    const ordered = { ...corners, indices: indices(3) };
    const order = { kind: 'indices', format: 'uint16', count: 3, data: new Uint8Array(6).fill(mark) };
    const [pipeline] = frame.pipelines;
    return {
      ...frame,
      resources: [ordered, objects, records, order, ordered],
      pipelines: [pipeline, { ...pipeline, geometry: vertices(4) }],
      passes: [0, 1].map((at) => ({ pipeline: pipelineHandle(at), draws: [{ instances: 1 }] })),
    } as unknown as FrameGraph;
  };
  submit(renderer, shared(0), {});
  const order = () => gl.of('bufferData').filter((call) => call.target === ELEMENT_ARRAY_BUFFER);
  expect(order()).toHaveLength(1);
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

/**
 * The table in ROADMAP item 35, a row at a time. A pair of textures is made once for a
 * program, so a second making of it is a pair that has started again. What a real pair holds
 * across a change is read by `gates/surface.mjs`.
 */
describe('what a pair keeps counting through, on both', () => {
  type Parts = { [key: string]: any };
  const paired = (language: 'wgsl' | 'glsl', change: (frame: Parts) => void = () => {}): FrameGraph => {
    const frame = structuredClone(scene(language, { draws: [{ instances: 1, perDraw: 0 }] })) as Parts;
    const half = { kind: 'texture', size: { width: 4, height: 4 }, format: 'rgba8unorm', use: ['attachment', 'sample'] };
    const shown = { ...half, size: { scale: 1 } };
    const picture = { ...half, use: ['sample'], data: new Uint8Array(64) };
    const [corners, objects, records] = frame.resources;
    frame.resources = [corners, objects, records, shown, { ...shown }, picture, { ...half, data: new Uint8Array(64) }, { ...half }];
    frame.swap = [[texture(3), texture(4)], [texture(6), texture(7)]];
    frame.passes = [
      { pipeline: pipelineHandle(0), draws: [{ instances: 1, perDraw: 0 }], colour: [{ resource: texture(4), clear: [0, 0, 0, 1] }] },
      { pipeline: pipelineHandle(0), draws: [{ instances: 1, perDraw: 0 }], colour: [{ resource: texture(7), clear: [0, 0, 0, 1] }] },
    ];
    frame.pipelines[0].targets = [{ format: 'rgba8unorm' }];
    frame.present = texture(4);
    change(frame);
    return frame as unknown as FrameGraph;
  };
  const filled = (length: number) => new Uint8Array(length).fill(9);
  const kept: [string, (frame: Parts) => void][] = [
    ['contents of geometry', (f) => (f.resources[0].data = filled(24))],
    ['contents of a buffer', (f) => (f.resources[1].data = filled(32 * RECORD))],
    ['contents of a texture only sampled', (f) => (f.resources[5].data = filled(64))],
    ['a count of copies', (f) => (f.passes[0].draws[0].instances = 2)],
    ['a range', (f) => (f.passes[0].draws[0].range = { first: 0, count: 3 })],
    ['an offset', (f) => (f.passes[0].draws[0].perDraw = 256)],
    ['the length of geometry', (f) => Object.assign(f.resources[0], { count: 6, data: filled(48) })],
    ['the length of a buffer', (f) => Object.assign(f.resources[1], { bytes: 64, data: filled(64) })],
  ];
  const begun: [string, (frame: Parts) => void][] = [
    ['shader text', (f) => {
      for (const pair of Object.values(f.pipelines[0].source) as Parts[]) pair.fragment += '\n// edited';
    }],
    ['a binding', (f) => (f.pipelines[0].bindings[0].visibility = ['vertex', 'fragment'])],
    ['how many draws a pass has', (f) => f.passes[0].draws.push({ instances: 1, perDraw: 0 })],
    ['the order of passes', (f) => f.passes.reverse()],
    ['what trades places', (f) => f.swap.reverse()],
    ['how often a run goes round', (f) => (f.repeat = [{ from: 0, to: 0, count: 2 }])],
    ['what is presented', (f) => (f.present = texture(3))],
    ['the size of a texture', (f) => Object.assign(f.resources[5], { size: { width: 2, height: 2 }, data: filled(16) })],
    ['first contents of a half', (f) => (f.resources[6].data = filled(64))],
    ['the id', (f) => (f.id = 'another')],
  ];
  const makings = async (language: 'wgsl' | 'glsl', change: (frame: Parts) => void) => {
    const { renderer, textures } =
      language === 'wgsl'
        ? await onGPU().then(({ gpu, renderer }) => ({ renderer, textures: () => gpu.calls('createTexture').filter((call) => call.label === 'texture4').length }))
        : await onGL().then(({ gl, renderer }) => ({ renderer, textures: () => gl.of('texImage2D').length }));
    const start = textures();
    submit(renderer, paired(language), {});
    const once = textures() - start;
    submit(renderer, paired(language, change), {});
    return (textures() - start) / once;
  };
  for (const [name, change] of kept) {
    it(`is kept through ${name}`, async () => {
      expect([await makings('wgsl', change), await makings('glsl', change)]).toEqual([1, 1]);
    });
  }
  for (const [name, change] of begun) {
    it(`starts again at ${name}`, async () => {
      expect([await makings('wgsl', change), await makings('glsl', change)]).toEqual([2, 2]);
    });
  }
});
