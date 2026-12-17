import { describe, expect, it } from 'vitest';
import { createFrameRenderer, type FrameGraph } from '@altpsyche/engine';
import { indices, pipelineHandle, texture, uniform, vertices } from '../graph/handles.js';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';

/**
 * A build that throws gives back everything it had made (ROADMAP item 29, step 1).
 *
 * A caller is handed no program by a build that threw, so nothing outside the build
 * can free what it made. Each refusal below is reached after card resources exist,
 * which is checked rather than assumed: a build that threw before making anything
 * would pass every one of these and prove nothing.
 */

const REFUSALS = 100;

const WGSL = `@group(0) @binding(0) var<uniform> u_time: f32;
@vertex fn place(@location(0) at: vec2<f32>) -> @builtin(position) vec4<f32> { return vec4<f32>(at, 0.0, 1.0); }
@fragment fn shade() -> @location(0) vec4<f32> { return vec4<f32>(u_time); }`;
const GLSL_VERTEX = '#version 300 es\nin vec2 position;\nvoid main(){gl_Position=vec4(position,0.0,1.0);}';
const GLSL_FRAGMENT = '#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main(){c=vec4(1.0);}';

/** Two passes over two geometries, the first writing two colours and a depth, so a
 * build of it makes every kind of resource a program owns. `second` is whether the
 * second geometry arrived with its bytes: without them the build is refused once the
 * first pass is already made. */
function frameOver(authored: 'wgsl' | 'glsl', { second = true, over = {} as Partial<FrameGraph> } = {}): FrameGraph {
  const source =
    authored === 'wgsl'
      ? { wgsl: { vertex: WGSL, fragment: WGSL } }
      : { glsl: { vertex: GLSL_VERTEX, fragment: GLSL_FRAGMENT } };
  const geometry = (held: boolean) => ({
    kind: 'vertices' as const,
    stride: 8,
    attributes: [{ location: 0, offset: 0, format: 'float32x2' as const }],
    topology: 'triangle-list' as const,
    count: 3,
    indices: indices(5),
    ...(held ? { data: new Uint8Array(24) } : {}),
  });
  const pipeline = (from: number) => ({
    kind: 'render' as const,
    source,
    vertex: { document: 'vertex', entry: authored === 'wgsl' ? 'place' : 'main' },
    fragment: { document: 'fragment', entry: authored === 'wgsl' ? 'shade' : 'main' },
    bindings: [{ group: 0, binding: 0, resource: uniform(0), visibility: ['fragment' as const] }],
    geometry: vertices(from),
  });
  const colour = { kind: 'texture' as const, size: { scale: 1 }, format: 'rgba8unorm' as const };
  return {
    id: 'refused',
    authored,
    modules: [],
    resources: [
      { kind: 'uniform', block: [{ name: 'u_time', offset: 0, size: 4 }] },
      { ...colour, use: ['attachment'] },
      { ...colour, use: ['attachment'] },
      geometry(true),
      geometry(second),
      { kind: 'indices', format: 'uint16', count: 3, data: new Uint8Array(8) },
      { ...colour, format: 'depth24plus', use: ['attachment'] },
    ],
    pipelines: [
      {
        ...pipeline(3),
        targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }],
        depth: { format: 'depth24plus', compare: 'less', write: true },
      },
      pipeline(4),
    ],
    passes: [
      {
        pipeline: pipelineHandle(0),
        draws: [{ instances: 1 }],
        colour: [{ resource: texture(1), clear: [0, 0, 0, 1] }, { resource: texture(2), clear: [0, 0, 0, 1] }],
        depth: { resource: texture(6), clear: 1 },
      },
      { pipeline: pipelineHandle(1), draws: [{ instances: 1 }] },
    ],
    ...over,
  } as FrameGraph;
}

async function webgl2(prepare: (gl: ReturnType<typeof createFakeGL>) => void = () => {}) {
  const gl = createFakeGL();
  prepare(gl);
  const renderer = await createFrameRenderer(gl.canvas, { backend: 'webgl2' });
  if (!renderer) throw new Error('the fake canvas gave no WebGL 2 renderer');
  return { gl, renderer };
}

async function webgpu() {
  const gpu = createFakeGPU();
  const renderer = await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device });
  if (!renderer) throw new Error('the fake canvas gave no WebGPU renderer');
  return { gpu, renderer };
}

describe('a build WebGL 2 refuses', () => {
  const refusals: [string, (gl: ReturnType<typeof createFakeGL>) => void, FrameGraph, RegExp][] = [
    ['a stage that will not compile', (gl) => (gl.compileLog = 'ERROR: 0:8'), frameOver('glsl'), /ERROR: 0:8/],
    ['a pair that will not link', (gl) => (gl.linkLog = 'varyings'), frameOver('glsl'), /varyings/],
    ['a later pass with no vertices', () => {}, frameOver('glsl', { second: false }), /arrived with no vertices/],
  ];

  it.each(refusals)('leaves nothing alive after a hundred of them: %s', async (_name, prepare, frame, said) => {
    const { gl, renderer } = await webgl2(prepare);
    const before = gl.alive();
    for (let at = 0; at < REFUSALS; at++) expect(() => renderer.draw(frame, {})).toThrow(said);

    // Refused after the textures were made, or there was nothing to leak.
    expect(gl.of('texImage2D').length).toBeGreaterThanOrEqual(REFUSALS);
    expect(gl.alive()).toEqual(before);
  });

  it('keeps the shader it could compile from outliving the one it could not', async () => {
    const { gl, renderer } = await webgl2();
    const before = gl.alive();
    // The vertex stage compiles and the fragment stage does not.
    let asked = 0;
    Object.defineProperty(gl, 'compileLog', { get: () => (asked++ === 0 ? null : 'ERROR: fragment') });
    expect(() => renderer.draw(frameOver('glsl'), {})).toThrow('ERROR: fragment');
    expect(gl.alive()).toEqual(before);
  });

  it('gives back every object of a build that stood, once it is disposed', async () => {
    const { gl, renderer } = await webgl2();
    renderer.draw(frameOver('glsl'), {});
    expect(gl.alive().texture).toBeGreaterThan(0);
    renderer.dispose();
    expect(gl.alive()).toEqual({ buffer: 0, sampler: 0, texture: 0, framebuffer: 0, renderbuffer: 0, program: 0, shader: 0 });
  });
});

describe('a build WebGPU refuses', () => {
  const swapped = frameOver('wgsl');
  const refusals: [string, FrameGraph, RegExp, string][] = [
    ['a later geometry with no bytes', frameOver('wgsl', { second: false }), /carries no bytes/, 'createBuffer'],
    [
      'a swap of two textures that differ',
      { ...swapped, swap: [[texture(1), texture(6)]] },
      /not the same texture/,
      'createBuffer',
    ],
    // `validate` is reached through the pass plan, which comes after the textures.
    [
      'a description `validate` refuses',
      { ...swapped, present: texture(40) } as FrameGraph,
      /40/,
      'createTexture',
    ],
  ];

  it.each(refusals)('leaves nothing alive after a hundred of them: %s', async (_name, frame, said, made) => {
    const { gpu, renderer } = await webgpu();
    const before = gpu.lifetimes.leaked();
    for (let at = 0; at < REFUSALS; at++) expect(() => renderer.draw(frame, {})).toThrow(said);

    expect(gpu.calls(made).length).toBeGreaterThanOrEqual(REFUSALS);
    expect(gpu.lifetimes.leaked()).toEqual(before);
  });

  it('gives back every resource of a build that stood, once it is disposed', async () => {
    const { gpu, renderer } = await webgpu();
    renderer.draw(frameOver('wgsl'), {});
    expect(gpu.lifetimes.leaked().length).toBeGreaterThan(0);
    renderer.dispose();
    expect(gpu.lifetimes.leaked()).toEqual([]);
  });
});
