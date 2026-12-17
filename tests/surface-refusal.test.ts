// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSurface, glslFrame, openRenderer, type FrameGraph, type SurfaceOptions } from '@altpsyche/engine';
import { WEBGL2_CEILINGS_READ } from '../graph/limits.js';
import { buffer } from '../graph/handles.js';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';
import { COUNTER, NINE } from '../fixtures/counter';

/**
 * A surface says that the machine cannot draw a graph, in the words `openRenderer` uses
 * (ROADMAP item 39). Before it did, two of the four rows below reached nobody in a browser.
 *
 * `gates/surface.mjs` asks a real browser the same of a first graph.
 */

const plain = (id = 'plain') =>
  glslFrame(
    id,
    '#version 300 es\nin vec3 position;\nvoid main(){gl_Position=vec4(position,1.0);}',
    '#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main(){c=vec4(1.0);}'
  );
const wide = (): FrameGraph => {
  const frame = plain('wide');
  const strip = { kind: 'texture', size: { width: 2 ** 20, height: 1 }, format: 'rgba8unorm', use: ['sample'] };
  return { ...frame, resources: [...frame.resources, strip] } as FrameGraph;
};
const computing = (): FrameGraph => ({ ...COUNTER, id: 'computing', authored: 'glsl' }) as FrameGraph;
const timed = (): FrameGraph => ({ ...COUNTER, id: 'timed', requires: ['timestamp'] });

const CASES: [string, 'webgpu' | 'webgl2', () => FrameGraph, RegExp][] = [
  ['past a limit on WebGPU', 'webgpu', () => ({ ...NINE }), /binds 9 storage buffers in its compute stage, and maxStorageBuffersPerShaderStage is 8/],
  ['without a capability on WebGPU', 'webgpu', timed, /"timed" needs timestamp; webgpu does not have it/],
  ['past a limit on WebGL 2', 'webgl2', wide, /a texture of 1048576 by 1, and MAX_TEXTURE_SIZE is \d+/],
  ['without a capability on WebGL 2', 'webgl2', computing, /needs storage-buffer-readwrite and compute; webgl2 has neither/],
];

const settle = () => new Promise((done) => setTimeout(done, 5));
const getContext = HTMLCanvasElement.prototype.getContext;
let ticks: ((now: number) => void)[] = [];
beforeEach(() => {
  ticks = [];
  vi.stubGlobal('requestAnimationFrame', (tick: (now: number) => void) => ticks.push(tick));
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  HTMLCanvasElement.prototype.getContext = getContext;
  vi.unstubAllGlobals();
});

/** A machine of one backend: a canvas that answers from a double, with what it was asked. */
function machine(backend: 'webgpu' | 'webgl2') {
  const canvas = document.createElement('canvas');
  const gpu = createFakeGPU({ over: canvas });
  gpu.features.delete('timestamp-query');
  gpu.limits.maxStorageBuffersPerShaderStage = 8;
  const gl = createFakeGL();
  if (backend === 'webgl2') {
    // The throwaway canvas `openRenderer` asks and the one drawn into answer alike.
    HTMLCanvasElement.prototype.getContext = gl.canvas.getContext as typeof getContext;
    delete (canvas as { getContext?: unknown }).getContext;
  }
  const onRefused = vi.fn();
  const onError = vi.fn();
  const surface = (graph: FrameGraph, over: Partial<SurfaceOptions> = {}) =>
    createSurface(canvas, graph, { backend, device: backend === 'webgpu' ? gpu.device : undefined, uniforms: () => ({}), onRefused, onError, ...over });
  /** What a program leaves behind, so nothing made for a refused graph goes unseen. */
  const made = () =>
    backend === 'webgpu'
      ? ['createBuffer', 'createShaderModule', 'createRenderPipeline', 'createComputePipeline', 'submit'].map((call) => gpu.calls(call as 'submit').length)
      : ['createBuffer', 'createTexture', 'linkProgram', 'drawArrays', 'drawArraysInstanced'].map((call) => gl.of(call as 'linkProgram').length);
  const drawn = () => (backend === 'webgpu' ? gpu.calls('submit').length : gl.of('drawArrays').length + gl.of('drawArraysInstanced').length);
  const good = (): FrameGraph => (backend === 'webgpu' ? { ...COUNTER } : plain());
  const device = backend === 'webgpu' ? { device: gpu.device } : {};
  return { canvas, gpu, gl, surface, made, drawn, good, device, onRefused, onError };
}

describe('a graph this machine cannot draw', () => {
  for (const [name, backend, bad, said] of CASES) {
    it(`is refused in one sentence by all three ways in, ${name}`, async () => {
      const { surface, good, device, onRefused } = machine(backend);
      const opened = (await openRenderer(document.createElement('canvas'), bad(), { backend, ...device })) as { refusal: string };
      expect(opened.refusal).toMatch(said);

      const first = bad();
      const refusedFirst = (await surface(first))!;
      await settle();
      expect(onRefused.mock.calls).toEqual([[opened.refusal, first]]);
      refusedFirst.dispose();

      const later = (await surface(good()))!;
      expect(later.setGraph(bad())).toBe(opened.refusal);
    });

    it(`makes nothing from setGraph, and the one before goes on drawing, ${name}`, async () => {
      const { surface, good, made, drawn, onRefused, onError } = machine(backend);
      const held = (await surface(good()))!;
      held.seek(0);
      const before = made();
      expect(held.setGraph(bad())).toMatch(said);
      expect(made()).toEqual(before);

      const at = drawn();
      held.seek(1);
      expect(drawn()).toBeGreaterThan(at);
      await settle();
      expect(onRefused).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    });

    it(`draws nothing as a first graph until it is given another, ${name}`, async () => {
      const { surface, good, made, drawn, onError } = machine(backend);
      const graph = bad();
      const held = (await surface(graph))!;
      const opened = made();
      held.start();
      ticks.shift()?.(16);
      held.resize(40, 20);
      held.seek(2);
      expect(made()).toEqual(opened);
      expect(drawn()).toBe(0);
      await expect(held.read()).rejects.toThrow(said);
      await expect(held.readBuffer(buffer(0))).rejects.toThrow(said);
      // The same object again is the same answer, and not the null of a graph already showing.
      expect(held.setGraph(graph)).toMatch(said);

      expect(held.setGraph(good())).toBeNull();
      expect(drawn()).toBeGreaterThan(0);
      expect(held.running).toBe(true);
      expect(onError).not.toHaveBeenCalled();
    });
  }

  it('is told through onError where there is no onRefused, and once', async () => {
    const { surface, onError } = machine('webgl2');
    await surface(wide(), { onRefused: undefined });
    await settle();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]![0]).toMatch(/MAX_TEXTURE_SIZE/);
  });

  it('is told once the caller has the surface, so a handler may give it another graph', async () => {
    const { surface, good, drawn } = machine('webgl2');
    let held: Awaited<ReturnType<typeof createSurface>> = null;
    held = await surface(wide(), { onRefused: () => expect(held!.setGraph(good())).toBeNull() });
    expect(drawn()).toBe(0);
    await settle();
    expect(drawn()).toBeGreaterThan(0);
  });

  it('is not told of after the surface is disposed', async () => {
    const { surface, onRefused } = machine('webgl2');
    (await surface(wide()))!.dispose();
    await settle();
    expect(onRefused).not.toHaveBeenCalled();
  });

  it('is never gone back to when the next is refused late', async () => {
    const { surface, gpu, onRefused, drawn } = machine('webgpu');
    const held = (await surface({ ...NINE }))!;
    await settle();
    gpu.invalid.set('createRenderPipeline', 'no');
    expect(held.setGraph({ ...COUNTER })).toBeNull();
    gpu.invalid.clear();
    await settle();
    expect(onRefused.mock.calls.map(([, graph]) => (graph as FrameGraph).id)).toEqual(['nine-buffers', 'counter']);
    const at = drawn();
    held.seek(1);
    // Still the second, which is what a surface with nothing to go back to has always done.
    expect(drawn()).toBe(at + 1);
  });
});

describe('null from createSurface', () => {
  it('means the canvas gave no context, and a graph that cannot be drawn is not that', async () => {
    const empty = document.createElement('canvas');
    empty.getContext = (() => null) as typeof getContext;
    const onRefused = vi.fn();
    expect(await createSurface(empty, plain(), { backend: 'webgl2', uniforms: () => ({}), onRefused })).toBeNull();
    expect(onRefused).not.toHaveBeenCalled();

    expect(await machine('webgl2').surface(wide())).not.toBeNull();
  });
});

describe('a card that comes back with less', () => {
  const cycle = async (canvas: HTMLCanvasElement, during: () => void) => {
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    during();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    await settle();
  };
  const strip = (width: number): FrameGraph => {
    const frame = wide();
    return { ...frame, id: `strip-${width}`, resources: frame.resources.map((one) => (one.kind === 'texture' ? { ...one, size: { width, height: 1 } } : one)) } as FrameGraph;
  };

  it('refuses the graph it was drawing and goes back to one it can', async () => {
    const { canvas, gl, surface, good, drawn, onRefused } = machine('webgl2');
    gl.limits.MAX_TEXTURE_SIZE = 8192;
    const held = (await surface(good()))!;
    const large = strip(4096);
    expect(held.setGraph(large)).toBeNull();
    await cycle(canvas, () => (gl.limits.MAX_TEXTURE_SIZE = 2048));

    expect(onRefused.mock.calls).toEqual([[expect.stringMatching(/4096 by 1, and MAX_TEXTURE_SIZE is 2048/), large]]);
    const at = drawn();
    held.seek(0);
    ticks.pop()!(16);
    expect(drawn()).toBeGreaterThan(at);
  });

  it('asks of a graph it was handed while the card was away', async () => {
    const { canvas, surface, good, onRefused } = machine('webgl2');
    const held = (await surface(good()))!;
    const bad = wide();
    await cycle(canvas, () => expect(held.setGraph(bad)).toBeNull());
    expect(onRefused.mock.calls.map(([, graph]) => graph)).toEqual([bad]);
  });
});

it('a renderer reports every ceiling a refusal reads on WebGL 2', async () => {
  const gl = createFakeGL();
  const { webgl2Report } = await import('../gpu/report.js');
  const reported = Object.keys(webgl2Report(gl.canvas.getContext('webgl2') as unknown as WebGL2RenderingContext).limits);
  const asked = WEBGL2_CEILINGS_READ.filter((name) => name in (gl.canvas.getContext('webgl2') as object));
  expect(asked.filter((name) => !reported.includes(name))).toEqual([]);
  expect(asked.length).toBeGreaterThan(0);
});
