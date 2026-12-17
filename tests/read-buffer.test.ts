// @vitest-environment jsdom
//
// A surface listens on its canvas, so it needs an element a document made.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buffer, bufferNamed, createFrameRenderer, createSurface, declaredFrame, glslFrame, texture, uniform } from '@altpsyche/engine';
import type { BufferHandle, FrameGraph, FrameRenderer, WgslFrameGraph } from '@altpsyche/engine';
import { AGREEMENTS } from '../fixtures/agreement';
import { glslFrameOf } from '../toy/frame';
import { corpusFrame } from './support/fixture';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';

/**
 * A buffer read back through the door (item 27).
 *
 * What the doubles can say is when the copy is asked for, what is refused and what a read
 * comes to when the card goes away while it waits. They move no bytes between buffers, so
 * that the number read is the number written is a browser's to say: `gates/surface.mjs`.
 */

const COUNTS = `struct Uniforms { u_time: f32 };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var<storage, read_write> counts: array<u32, 4>;
@compute @workgroup_size(1) fn plan() { counts[0] += u32(uniforms.u_time); }`;

const counting = (id = 'counting'): FrameGraph => ({
  ...declaredFrame(id, COUNTS, {
    buffers: [{ name: 'counts', bytes: 16 }],
    passes: [{ pipeline: 'plan', groups: [1, 1, 1] }],
  }),
  id,
  modules: [{ name: 'wgsl', wgsl: COUNTS }],
} as FrameGraph);

const COUNTED = bufferNamed(counting(), 'counts');

async function rendererOver(options = {}) {
  const gpu = createFakeGPU();
  const renderer = (await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device, pixelsOnly: true, ...options }))!;
  renderer.resize(16, 16);
  gpu.mapped = new Uint8Array(new Uint32Array([7, 8, 9, 10]).buffer);
  return { gpu, renderer };
}

async function surfaceOver(graph: FrameGraph = counting()) {
  const canvas = document.createElement('canvas');
  const gpu = createFakeGPU({ over: canvas });
  const surface = (await createSurface(canvas, graph, {
    backend: 'webgpu',
    device: gpu.device,
    uniforms: () => ({ u_time: 1 }),
    pixelsOnly: true,
  }))!;
  surface.resize(16, 16);
  gpu.mapped = new Uint8Array(16);
  return { canvas, gpu, surface };
}

describe('a buffer read back from a renderer', () => {
  it('hands over the bytes and the number of the last frame that drew the graph', async () => {
    const { renderer } = await rendererOver();
    const graph = counting();
    renderer.draw(graph, {});
    renderer.draw(graph, {});
    renderer.draw(counting('another'), {});

    const read = (await renderer.readBuffer(graph, COUNTED))!;
    expect([...new Uint32Array(read.bytes)]).toEqual([7, 8, 9, 10]);
    expect(read.frame).toBe(2);
    expect((await renderer.readBuffer(counting('another'), COUNTED))!.frame).toBe(3);
  });

  it('asks for the copy during the call, and draws nothing', async () => {
    const { gpu, renderer } = await rendererOver();
    renderer.draw(counting(), {});
    const submitted = gpu.calls('submit').length;

    const read = renderer.readBuffer(counting(), COUNTED, { offset: 4, length: 8 });
    expect(gpu.calls('submit')).toHaveLength(submitted + 1);
    expect(gpu.calls('copyBufferToBuffer').at(-1)).toMatchObject({ from: `buffer${COUNTED}`, size: 8 });
    await read;
    expect(gpu.calls('dispatchWorkgroups')).toHaveLength(1);
  });

  it('refuses what the graph says it cannot hand over', async () => {
    const { renderer } = await rendererOver();
    const graph = counting();
    renderer.draw(graph, {});
    const said = (handle: BufferHandle, range?: object) => renderer.readBuffer(graph, handle, range).catch((cause: Error) => cause.message);

    expect(await said(uniform(0) as never)).toBe('the graph "counting" was asked for the bytes of resource 0, which is no buffer it declares');
    expect(await said(buffer(9))).toMatch(/resource 9, which is no buffer it declares/);
    expect(await said(texture(0) as never)).toMatch(/which is no buffer/);
    const past = 'of buffer 1, which holds 16 and is read in whole fours';
    expect(await said(COUNTED, { offset: 2 })).toBe(`the graph "counting" was asked for 14 bytes at 2 ${past}`);
    expect(await said(COUNTED, { length: 6 })).toBe(`the graph "counting" was asked for 6 bytes at 0 ${past}`);
    expect(await said(COUNTED, { offset: 8, length: 12 })).toBe(`the graph "counting" was asked for 12 bytes at 8 ${past}`);
    expect(await said(COUNTED, { offset: 20 })).toBe(`the graph "counting" was asked for -4 bytes at 20 ${past}`);
    expect(await said(COUNTED, { offset: NaN })).toMatch(/whole fours/);
  });

  it('refuses a per-draw slice, whose records came from the page', async () => {
    const { renderer } = await rendererOver();
    const graph = corpusFrame('core-perdraw-uniform');
    const slice = graph.pipelines.flatMap((one) => one.bindings).find((one) => one.perDraw)!.resource as BufferHandle;
    renderer.draw(graph, {});
    await expect(renderer.readBuffer(graph, slice)).rejects.toThrow(/read a slice at a time and nothing on the card writes/);
  });

  it('refuses a graph it holds no drawn frame of', async () => {
    const { renderer } = await rendererOver();
    await expect(renderer.readBuffer(counting(), COUNTED)).rejects.toThrow(
      'the graph "counting" was asked for the bytes of buffer 1, and this renderer holds no frame of it drawn'
    );
  });

  it('refuses a graph the card refused, whose zeros would read as an answer', async () => {
    const onRefused = vi.fn();
    const { gpu, renderer } = await rendererOver({ onRefused });
    gpu.invalid.set('createComputePipeline', 'the layout disagrees');
    const graph = counting();
    renderer.draw(graph, {});
    await vi.waitFor(() => expect(onRefused).toHaveBeenCalled());
    await expect(renderer.readBuffer(graph, COUNTED)).rejects.toThrow(/the graphics card refused it/);
  });

  it('refuses one more than sixteen waiting, and takes another once they have answered', async () => {
    const { gpu, renderer } = await rendererOver();
    renderer.draw(counting(), {});
    gpu.hold();
    const waiting = Array.from({ length: 16 }, () => renderer.readBuffer(counting(), COUNTED));
    await expect(renderer.readBuffer(counting(), COUNTED)).rejects.toThrow(/with 16 reads still waiting on the card/);
    gpu.release();
    expect((await Promise.all(waiting)).every((one) => one?.frame === 1)).toBe(true);
    expect((await renderer.readBuffer(counting(), COUNTED))!.frame).toBe(1);
  });

  it('answers null where the card went while it waited, and after', async () => {
    const { gpu, renderer } = await rendererOver();
    renderer.draw(counting(), {});
    gpu.hold();
    const read = renderer.readBuffer(counting(), COUNTED);
    gpu.lose();
    expect(await read).toBeNull();
    expect(await renderer.readBuffer(counting(), COUNTED)).toBeNull();
  });

  it('passes on a refusal that is not a lost card', async () => {
    const { gpu, renderer } = await rendererOver();
    renderer.draw(counting(), {});
    gpu.mapRefusal = new Error('something else');
    await expect(renderer.readBuffer(counting(), COUNTED)).rejects.toThrow('something else');
  });

  it('answers null once disposed, and answers one that was waiting', async () => {
    const { gpu, renderer } = await rendererOver();
    renderer.draw(counting(), {});
    gpu.hold();
    const read = renderer.readBuffer(counting(), COUNTED);
    renderer.dispose();
    gpu.release();
    expect((await read)?.frame).toBe(1);
    expect(await renderer.readBuffer(counting(), COUNTED)).toBeNull();
    expect(gpu.lifetimes.leaked()).toEqual([]);
  });
});

describe('a buffer read back from a surface', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is the showing graph’s, and a surface that has drawn nothing refuses', async () => {
    const canvas = document.createElement('canvas');
    const gpu = createFakeGPU({ over: canvas });
    const surface = (await createSurface(canvas, counting(), { backend: 'webgpu', device: gpu.device, uniforms: () => ({}) }))!;
    await expect(surface.readBuffer(COUNTED)).rejects.toThrow(/holds no frame of it drawn/);
    surface.seek(1);
    surface.seek(2);
    expect((await surface.readBuffer(COUNTED))!.frame).toBe(2);
  });

  it.each([
    ['resized', (surface: Awaited<ReturnType<typeof surfaceOver>>['surface']) => surface.resize(32, 32)],
    ['given another graph', (surface: Awaited<ReturnType<typeof surfaceOver>>['surface']) => surface.setGraph(counting('another'))],
    ['disposed', (surface: Awaited<ReturnType<typeof surfaceOver>>['surface']) => surface.dispose()],
  ])('still answers for a read waiting when it is %s', async (_what, happen) => {
    const { gpu, surface } = await surfaceOver();
    gpu.hold();
    const read = surface.readBuffer(COUNTED);
    happen(surface);
    gpu.release();
    expect((await read)?.frame).toBe(1);
  });

  it('answers null where the device was lost while it waited, where the context was, and once disposed', async () => {
    const lost = await surfaceOver();
    lost.gpu.hold();
    const read = lost.surface.readBuffer(COUNTED);
    lost.gpu.lose();
    expect(await read).toBeNull();
    expect(await lost.surface.readBuffer(COUNTED)).toBeNull();

    const taken = await surfaceOver();
    taken.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(await taken.surface.readBuffer(COUNTED)).toBeNull();

    const done = await surfaceOver();
    done.surface.dispose();
    expect(await done.surface.readBuffer(COUNTED)).toBeNull();
  });
});

describe('a buffer read back on WebGL 2', () => {
  const over = async (frame: FrameGraph): Promise<{ gl: ReturnType<typeof createFakeGL>; renderer: FrameRenderer; graph: FrameGraph }> => {
    const gl = createFakeGL();
    const renderer = (await createFrameRenderer(gl.canvas, { backend: 'webgl2', pixelsOnly: true }))!;
    const graph = frame.authored === 'glsl' ? frame : glslFrameOf(frame as WgslFrameGraph)!;
    renderer.draw(graph, {});
    return { gl, renderer, graph };
  };
  const data = new Uint8Array(32).map((_, at) => at + 1);
  const index = 0;
  const plain = glslFrame('filled', '#version 300 es\nvoid main() {}', '#version 300 es\nvoid main() {}');
  const filled: FrameGraph = {
    ...plain,
    resources: [{ kind: 'buffer', bytes: 32, access: 'read', data }],
    pipelines: [
      { ...plain.pipelines[0]!, bindings: [{ group: 0, binding: 0, resource: buffer(index), visibility: ['fragment'] }] },
    ],
  } as FrameGraph;

  it('is what the buffer was filled with, whole or in part', async () => {
    const { renderer, graph } = await over(filled);
    expect(new Uint8Array((await renderer.readBuffer(graph, buffer(index)))!.bytes)).toEqual(new Uint8Array(data));
    const part = (await renderer.readBuffer(graph, buffer(index), { offset: 8, length: 12 }))!;
    expect(new Uint8Array(part.bytes)).toEqual(new Uint8Array(data.slice(8, 20)));
  });

  it('is zeros for a buffer only a timed pass names, which nothing here can write', async () => {
    const { renderer, graph } = await over(AGREEMENTS.find((one) => one.name.startsWith('a timed pass'))!.frame);
    expect(new Uint8Array((await renderer.readBuffer(graph, buffer(0)))!.bytes)).toEqual(new Uint8Array(16));
  });

  it('is null where the context has gone', async () => {
    const { gl, renderer, graph } = await over(filled);
    gl.lostContext = 1;
    expect(await renderer.readBuffer(graph, buffer(index))).toBeNull();
  });
});

describe('the handle of a buffer a declaration named', () => {
  it('is refused where the graph names none by it, with the names it has', () => {
    expect(() => bufferNamed(counting(), 'spent')).toThrow('the graph "counting" names no buffer "spent"; it names "counts"');
    expect(() => bufferNamed({ ...counting(), resources: [] }, 'counts')).toThrow(/it names none/);
  });
});
