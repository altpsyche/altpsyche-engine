// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameRenderer, createSurface, glslFrame, wgslFrame, type FrameGraph } from '@altpsyche/engine';
import { vertices } from '../graph/handles.js';
import { createFakeGPU } from './support/fake-gpu';

/**
 * A frame the card refuses reaches the caller (ROADMAP item 29, step 2).
 *
 * WebGPU reports an invalid call through the device and after the fact, so a layout
 * that disagreed with its shader was a line in the console and a blank canvas. The
 * double raises what it is told to raise; that a real device raises one for a wrong
 * layout is `gates/surface.mjs`'s to hold.
 */

const CODE = '@fragment fn fragMain() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }';

/** A frame told apart by how many vec4s its uniform block holds, so the last block
 * written says which frame was drawn last. */
const frameOf = (lumps: number): FrameGraph =>
  wgslFrame(`frame-${lumps}`, `${CODE} // ${lumps}`, [{ name: 'u_last', offset: lumps * 16 - 4, size: 4 }]);

const settle = () => new Promise((done) => setTimeout(done, 0));

async function rendererOver(onRefused?: (message: string, frame: FrameGraph) => void) {
  const gpu = createFakeGPU();
  const renderer = await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device, onRefused });
  if (!renderer) throw new Error('the fake canvas gave no WebGPU renderer');
  return { gpu, renderer };
}

describe('what the card refuses reaches onRefused', () => {
  it('names the frame and carries the card’s own words, for a pipeline made in the build', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.invalid.set('createRenderPipeline', 'binding 3 is not in the layout');
    const frame = frameOf(1);
    renderer.draw(frame, {});
    await settle();

    expect(refused.mock.calls).toEqual([
      ['the graphics card refused the frame "frame-1": binding 3 is not in the layout', frame],
    ]);
    expect(gpu.uncaptured).toEqual([]);
  });

  it('hears what only the first draw gets wrong', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.invalid.set('submit', 'the pass is invalid');
    renderer.draw(frameOf(1), {});
    await settle();

    expect(refused).toHaveBeenCalledTimes(1);
    expect(refused.mock.calls[0]![0]).toContain('the pass is invalid');
  });

  it('says the cause once where the build’s error makes the draw invalid too', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.invalid.set('createRenderPipeline', 'the cause').set('submit', 'the consequence');
    renderer.draw(frameOf(1), {});
    await settle();

    expect(refused).toHaveBeenCalledTimes(1);
    expect(refused.mock.calls[0]![0]).toContain('the cause');
  });

  it('leaves a module that did not compile to the compiler’s own words', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.compilation = [
      { type: 'error', message: 'unresolved identifier', lineNum: 3, linePos: 7 },
    ] as unknown as GPUCompilationMessage[];
    gpu.invalid.set('createRenderPipeline', 'the module is invalid');
    renderer.draw(frameOf(1), {});
    await settle();

    expect(refused.mock.calls.map(([message]) => message)).toEqual(['line 3:7: unresolved identifier']);
  });

  it('opens a scope for the build and the first draw and for no draw after', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    const frame = frameOf(1);
    for (let at = 0; at < 5; at++) renderer.draw(frame, {});
    gpu.invalid.set('submit', 'late');
    renderer.draw(frame, {});
    await settle();

    expect(gpu.calls('pushErrorScope')).toHaveLength(2);
    expect(gpu.calls('popErrorScope')).toHaveLength(2);
    expect(refused).not.toHaveBeenCalled();
    expect(gpu.uncaptured).toEqual(['late']);
  });

  it('leaves the error to the console where nobody asked to be told', async () => {
    const { gpu, renderer } = await rendererOver();
    gpu.invalid.set('createRenderPipeline', 'wrong');
    renderer.draw(frameOf(1), {});

    expect(gpu.calls('pushErrorScope')).toHaveLength(0);
    expect(gpu.uncaptured).toEqual(['wrong']);
  });

  it('closes its scope where the build throws, and leaves the throw to say why', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    const frame = frameOf(1);
    const broken = {
      ...frame,
      pipelines: frame.pipelines.map((spec) => ({ ...spec, geometry: vertices(9) })),
    } as FrameGraph;
    expect(() => renderer.draw(broken, {})).toThrow(/no geometry it declares/);
    await settle();

    expect(gpu.calls('popErrorScope')).toHaveLength(gpu.calls('pushErrorScope').length);
    expect(gpu.calls('pushErrorScope')).toHaveLength(1);
    expect(refused).not.toHaveBeenCalled();
  });

  it('does not blame a frame for a canvas with no area, and judges it once there is one', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    renderer.resize(0, 0);
    gpu.invalid.set('createTexture', 'a size of 0');
    const frame = frameOf(1);
    renderer.draw(frame, {});
    await settle();
    expect(refused).not.toHaveBeenCalled();

    renderer.resize(8, 8);
    gpu.invalid.clear();
    gpu.invalid.set('submit', 'wrong at any size');
    renderer.draw(frame, {});
    await settle();
    expect(refused).toHaveBeenCalledTimes(1);
  });
});

/**
 * A refused program is not handed back to an equal frame (ROADMAP item 38). Both the
 * program and the pipelines it was built from are cached, and keeping either one makes
 * the second refusal silent or makes it name the draw rather than what is wrong.
 */
describe('an equal frame handed in again after a refusal', () => {
  const BROKEN = [
    { type: 'error', message: 'unresolved identifier', lineNum: 3, linePos: 7 },
  ] as unknown as GPUCompilationMessage[];

  it('is refused again for a module that does not compile', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.compilation = BROKEN;
    const frames = [frameOf(1), frameOf(1)];
    for (const frame of frames) {
      renderer.draw(frame, {});
      await settle();
    }

    const said = 'line 3:7: unresolved identifier';
    expect(refused.mock.calls).toEqual([[said, frames[0]], [said, frames[1]]]);
    expect(refused.mock.calls[1]![1]).toBe(frames[1]);
  });

  it('is refused again for a layout that disagrees with its shader, and by its cause', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.invalid.set('createRenderPipeline', 'binding 3 is not in the layout').set('submit', 'the pipeline is invalid');
    for (const frame of [frameOf(1), frameOf(1)]) {
      renderer.draw(frame, {});
      await settle();
    }

    const said = 'the graphics card refused the frame "frame-1": binding 3 is not in the layout';
    expect(refused.mock.calls.map(([message]) => message)).toEqual([said, said]);
  });

  it('is refused in the compiler’s words where two frames share a pipeline nobody has heard of yet', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.compilation = BROKEN;
    gpu.invalid.set('submit', 'the pipeline is invalid');
    // One source under two ids: two programs and one pipeline, drawn before either answer.
    const frames = [frameOf(1), { ...frameOf(1), id: 'other' }];
    for (const frame of frames) renderer.draw(frame, {});
    await settle();

    expect(gpu.calls('createRenderPipeline')).toHaveLength(1);
    // The backend's own corners, and the one document.
    expect(gpu.calls('createShaderModule')).toHaveLength(2);
    const said = 'line 3:7: unresolved identifier';
    expect(refused.mock.calls).toEqual([[said, frames[0]], [said, frames[1]]]);
  });

  it('gives back the refused program it replaces', async () => {
    const { gpu, renderer } = await rendererOver(vi.fn());
    gpu.invalid.set('createRenderPipeline', 'refused');
    renderer.draw(frameOf(1), {});
    await settle();
    const alive = gpu.lifetimes.leaked().length;
    for (let at = 0; at < 10; at++) {
      renderer.draw(frameOf(1), {});
      await settle();
    }

    expect(gpu.calls('createRenderPipeline')).toHaveLength(11);
    expect(gpu.lifetimes.leaked()).toHaveLength(alive);
  });

  it('builds nothing for two equal frames a loop goes on drawing, once each has been refused', async () => {
    const refused = vi.fn();
    const { gpu, renderer } = await rendererOver(refused);
    gpu.invalid.set('createRenderPipeline', 'refused');
    const pair = [frameOf(1), frameOf(1)];
    for (let tick = 0; tick < 20; tick++) {
      for (const frame of pair) renderer.draw(frame, {});
      await settle();
    }

    expect(refused).toHaveBeenCalledTimes(2);
    expect(gpu.calls('createRenderPipeline')).toHaveLength(2);
  });
});

describe('what a surface goes back to when a refusal arrives late', () => {
  let pending: ((now: number) => void)[] = [];
  beforeEach(() => {
    pending = [];
    vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => pending.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  async function surfaceOver(first: FrameGraph, options: Record<string, unknown> = {}) {
    const canvas = document.createElement('canvas');
    const gpu = createFakeGPU({ over: canvas });
    const refused = vi.fn();
    const surface = await createSurface(canvas, first, {
      backend: 'webgpu',
      device: gpu.device,
      uniforms: () => ({}),
      onRefused: refused,
      ...options,
    });
    if (!surface) throw new Error('the canvas gave no surface');
    /** Draws one frame and says which graph it was, by the size of its block. */
    const showing = () => {
      surface.seek(0);
      const block = gpu.calls('writeBuffer').filter((entry) => entry.label === 'uniforms').at(-1)!;
      return (block.data as Float32Array).length / 4;
    };
    /** Swaps to a graph the card will refuse a moment later. */
    const swapRefused = (graph: FrameGraph) => {
      gpu.invalid.set('createRenderPipeline', 'refused');
      expect(surface.setGraph(graph)).toBeNull();
      gpu.invalid.clear();
    };
    surface.seek(0);
    return { gpu, refused, surface, showing, swapRefused };
  }

  it('goes back to the last graph where the refused one is showing, and redraws it while paused', async () => {
    const { gpu, refused, showing, swapRefused } = await surfaceOver(frameOf(1));
    swapRefused(frameOf(2));
    const drawn = gpu.calls('submit').length;
    await settle();

    expect(refused).toHaveBeenCalledTimes(1);
    expect(gpu.calls('submit')).toHaveLength(drawn + 1);
    expect(showing()).toBe(1);
  });

  it('keeps the graph the caller has since moved on to', async () => {
    const { surface, showing, swapRefused } = await surfaceOver(frameOf(1));
    swapRefused(frameOf(2));
    surface.setGraph(frameOf(3));
    await settle();

    expect(showing()).toBe(3);
  });

  it('never goes back to a graph that was itself refused', async () => {
    const { refused, showing, swapRefused } = await surfaceOver(frameOf(1));
    swapRefused(frameOf(2));
    swapRefused(frameOf(3));
    await settle();

    expect(refused).toHaveBeenCalledTimes(2);
    expect(showing()).toBe(1);
  });

  it('goes back past every graph drawn by the refused program, since a moving figure is many', async () => {
    const { surface, showing, swapRefused } = await surfaceOver(frameOf(1));
    swapRefused(frameOf(2));
    // Equal in everything the program is built from, and another object each tick.
    for (let tick = 0; tick < 40; tick++) surface.setGraph(frameOf(2));
    await settle();

    expect(showing()).toBe(1);
  });

  it('keeps its place where a swap threw and was never taken', async () => {
    const { surface, showing, swapRefused } = await surfaceOver(frameOf(1));
    swapRefused(frameOf(2));
    const threw = surface.setGraph(glslFrame('other-language', 'void main(){}', 'void main(){}'));
    expect(threw).toContain('glsl');
    await settle();

    expect(showing()).toBe(1);
  });

  it('builds one refused frame once, however many ticks redraw it', async () => {
    const canvas = document.createElement('canvas');
    const gpu = createFakeGPU({ over: canvas });
    gpu.invalid.set('createRenderPipeline', 'refused');
    const refused = vi.fn();
    const surface = await createSurface(canvas, frameOf(1), {
      backend: 'webgpu',
      device: gpu.device,
      uniforms: () => ({}),
      onRefused: refused,
    });
    surface!.start();
    for (let tick = 1; tick <= 60; tick++) {
      pending.shift()!(tick * 16);
      await settle();
    }

    expect(gpu.calls('submit')).toHaveLength(60);
    expect(gpu.calls('createRenderPipeline')).toHaveLength(1);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('refuses the same graph object again where it is handed in again, and goes back again', async () => {
    const { refused, showing, swapRefused } = await surfaceOver(frameOf(1));
    const broken = frameOf(2);
    for (let at = 1; at <= 3; at++) {
      swapRefused(broken);
      await settle();
      expect(refused).toHaveBeenCalledTimes(at);
      expect(showing()).toBe(1);
    }
  });

  it('puts a refusal in the console where the caller gave no handler at all', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { swapRefused } = await surfaceOver(frameOf(1), { onRefused: undefined });
    swapRefused(frameOf(2));
    await settle();

    expect(said.mock.calls.map(([message]) => message)).toEqual([expect.stringContaining('"frame-2": refused')]);
    said.mockRestore();
  });
});
