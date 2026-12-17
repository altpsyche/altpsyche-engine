import { describe, expect, it } from 'vitest';
import { buffer, pipelineHandle, texture } from '../graph/handles';
import type { GlslFrameGraph, PassRepeat, PassSpec, RenderPipelineSpec, WgslFrameGraph } from '../graph/types';
import { validate } from '../graph/validate';
import { frameStores, mergeGroups } from '../graph/attachments';
import { cost } from '../graph/cost';
import { passOrder, repeatCounts } from '../graph/repeats';
import { declaredFrame } from '@altpsyche/engine';
import type { DeclaredFrame } from '@altpsyche/engine';
import { AGREEMENTS } from '../fixtures/agreement';
import { createFrameRenderer } from '../gpu/renderer';
import { createWebGPUBackend } from '../gpu/webgpu';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';
import { frameOf, glslFrameOf } from '../toy/frame';

/** A run of passes that goes round several times in one frame (item 26). */

/** Draws into texture `into`, keeping what is there or starting it over. */
const pass = (into: number, keeps = false): PassSpec => ({
  pipeline: pipelineHandle(0),
  draws: [{ vertices: 3 }],
  colour: [{ resource: texture(into), ...(keeps ? {} : { clear: [0, 0, 0, 1] as [number, number, number, number] }) }],
});
const graph = (passes: PassSpec[], repeat?: PassRepeat[]): WgslFrameGraph => ({
  id: 'again',
  authored: 'wgsl',
  modules: [],
  resources: [0, 1].map(() => ({ kind: 'texture', size: { scale: 1 }, format: 'rgba8unorm', use: ['attachment', 'sample'] })),
  pipelines: [
    {
      kind: 'render',
      source: { wgsl: { vertex: '', fragment: '' }, glsl: { vertex: 'void main(){}', fragment: 'void main(){}' } },
      vertex: { document: 'wgsl', entry: 'cover' },
      fragment: { document: 'wgsl', entry: 'shade' },
      targets: [{ format: 'rgba8unorm' }],
      bindings: [],
    },
  ],
  passes,
  ...(repeat ? { repeat } : {}),
});
const four = (...repeat: PassRepeat[]) => graph([pass(0), pass(0, true), pass(0, true), pass(0, true)], repeat);
const fed = (over: Partial<{ max: number; default: number }> = {}) => ({ uniform: 'u_steps', max: 8, default: 4, ...over });

describe('what a run of repeated passes may not be', () => {
  const refused: [string, PassRepeat[], string][] = [
    ['one that ends before it starts', [{ from: 2, to: 1, count: 2 }], 'repeats passes 2 to 1, which ends before it starts'],
    ['one that ends past the list', [{ from: 2, to: 4, count: 2 }], 'and it has 4 passes, counted from 0'],
    ['one that starts before it', [{ from: -1, to: 1, count: 2 }], 'and it has 4 passes, counted from 0'],
    ['one at no whole index', [{ from: 0.5, to: 1, count: 2 }], 'and it has 4 passes, counted from 0'],
    ['two that share a pass', [{ from: 0, to: 2, count: 2 }, { from: 2, to: 3, count: 2 }], 'and passes 0 to 2, which overlap'],
    ['one inside another', [{ from: 1, to: 1, count: 2 }, { from: 0, to: 3, count: 2 }], 'and passes 1 to 1, which overlap'],
    ['a fixed count of 0', [{ from: 1, to: 1, count: 0 }], 'exactly 0 times, where a whole number from 1 is wanted'],
    ['a fixed count in halves', [{ from: 1, to: 1, count: 1.5 }], 'exactly 1.5 times'],
    ['a fixed count that is no number', [{ from: 1, to: 1, count: NaN }], 'exactly NaN times'],
    ['a max below 1', [{ from: 1, to: 1, count: fed({ max: 0, default: 0 }) }], 'at most 0 times, where a whole number from 1 is wanted'],
    ['a max without end', [{ from: 1, to: 1, count: fed({ max: Infinity }) }], 'at most Infinity times'],
    ['a default below 0', [{ from: 1, to: 1, count: fed({ default: -1 }) }], 'by default -1 times, where a whole number from 0 is wanted'],
    ['a default over the max', [{ from: 1, to: 1, count: fed({ default: 9 }) }], '9 times by default, which is over its max of 8'],
  ];
  it.each(refused)('%s', (_name, repeat, said) => {
    expect(() => validate(four(...repeat))).toThrow(said);
    expect(() => validate(four(...repeat))).toThrow('the frame for "again" repeats passes');
  });

  it('is nothing else: runs side by side pass, and so does a fed one that may be skipped', () => {
    expect(() => validate(four({ from: 2, to: 3, count: fed({ default: 0 }) }, { from: 0, to: 1, count: 1 }))).not.toThrow();
  });
});

describe('a pass that keeps what a run wrote', () => {
  // The first pass starts texture 1 and the second keeps it.
  const kept = (from: number, to: number, count: PassRepeat['count']) => graph([pass(0), pass(1), pass(1, true)], [{ from, to, count }]);

  it('is refused where the feed may skip that run, and not where the run always happens', () => {
    expect(() => validate(kept(1, 1, fed()))).toThrow('keeps the colour in resource 1, which only passes the feed may skip wrote');
    expect(() => validate(kept(1, 1, 3))).not.toThrow();
  });

  it('is sound inside the same run, and after it where a pass before the run wrote it too', () => {
    expect(() => validate(kept(1, 2, fed()))).not.toThrow();
    expect(() => validate(four({ from: 1, to: 1, count: fed() }))).not.toThrow();
  });

  it('is refused in a first iteration that has nothing to keep', () => {
    expect(() => validate(graph([pass(0, true)], [{ from: 0, to: 0, count: 3 }]))).toThrow('which no earlier pass wrote');
  });
});

describe('a repeat on its way to a backend', () => {
  it('is carried by the frame a loader fills and by its translation', () => {
    const repeat: PassRepeat[] = [{ from: 1, to: 2, count: fed() }];
    const filled = frameOf('again', four(...repeat), { wgsl: 'text' });
    expect(filled.repeat).toEqual(repeat);
    expect((glslFrameOf(four(...repeat)) as GlslFrameGraph).repeat).toEqual(repeat);
  });
});

/** The frame with its runs written out as that many passes, which is what a repeat means. */
const writtenOut = (frame: WgslFrameGraph, feed: Record<string, number> = {}): WgslFrameGraph => {
  const { repeat: _repeat, ...rest } = frame;
  return { ...rest, passes: [...passOrder(frame, repeatCounts(frame, feed))].map((step) => frame.passes[step.pass]!) };
};

const SIZE = { width: 16, height: 16 };
const reads = (index: number): RenderPipelineSpec['bindings'][number] => ({
  group: 0,
  binding: 0,
  resource: texture(index),
  visibility: ['fragment'],
});

/** Texture 0 is started and then added to three times over, and nothing reads it after. */
const adding = (count: PassRepeat['count'] = 3) => graph([pass(0), pass(0, true)], [{ from: 1, to: 1, count }]);

/** A blur's two passes, from texture 0 into 1 and back, three times over. The second
 * writes what the first reads the next time round, which is before it in the list. */
const bouncing = (count: PassRepeat['count'] = 3): WgslFrameGraph => {
  const frame = graph([pass(0), { ...pass(1), pipeline: pipelineHandle(1) }, { ...pass(0), pipeline: pipelineHandle(2) }], [{ from: 1, to: 2, count }]);
  const plain = frame.pipelines[0] as RenderPipelineSpec;
  return { ...frame, pipelines: [plain, { ...plain, bindings: [reads(0)] }, { ...plain, bindings: [reads(1)] }] };
};

/** A depth that each time round tests against what the last one left. */
const testing = (): WgslFrameGraph => {
  const frame = adding();
  const depth = { resource: texture(2) };
  return {
    ...frame,
    resources: [...frame.resources, { kind: 'texture', size: { scale: 1 }, format: 'depth24plus-stencil8', use: ['attachment'] }],
    pipelines: frame.pipelines.map((spec) => ({ ...spec, depth: { format: 'depth24plus-stencil8', compare: 'less', write: true, stencil: 'mark' } }) as RenderPipelineSpec),
    passes: frame.passes.map((one, at) => ({ ...one, depth: at === 0 ? { ...depth, clear: 1, stencilClear: 0 } : depth }) as PassSpec),
  };
};

describe('what a repeated pass keeps', () => {
  const frames: [string, WgslFrameGraph][] = [
    ['a pass adding to its own target', adding()],
    ['two passes writing for each other', bouncing()],
    ['a pass testing depth and a mask', testing()],
  ];
  it.each(frames)('is what the same passes written out three times keep: %s', (_name, frame) => {
    validate(frame);
    const [last, again] = [frameStores(frame), frameStores(frame, true)];
    const order = [...passOrder(frame, repeatCounts(frame, {}))];
    expect(order.map((step) => (step.again ? again : last)[step.pass])).toEqual(frameStores(writtenOut(frame)));
    // The two differ, or a pass that threw its picture away between times would pass here.
    expect(again).not.toEqual(last);
  });

  it('costs what they cost', () => {
    for (const [, frame] of frames) expect(cost(frame, SIZE)).toEqual(cost(writtenOut(frame), SIZE));
    expect(cost(adding(), SIZE)).toMatchObject({ passes: 4, draws: 4, attachmentLoads: 3, attachmentStores: 3 });
  });

  it('is priced at the most a fed count may be, and at the count where the caller gives it', () => {
    const frame = bouncing(fed({ max: 8, default: 2 }));
    expect(cost(frame, SIZE).passes).toBe(17);
    expect(cost(frame, SIZE, { u_time: 1 }).passes).toBe(17);
    for (const steps of [1, 5]) {
      expect(cost(frame, SIZE, { u_steps: steps })).toEqual(cost(writtenOut(frame, { u_steps: steps }), SIZE));
      expect(cost(frame, SIZE, { u_steps: steps }).passes).toBe(1 + steps * 2);
    }
    // A run skipped still leaves the pass before it storing what the run would have read,
    // since the program is built once for every count.
    expect(cost(frame, SIZE, { u_steps: 0 })).toMatchObject({ passes: 1, attachmentStores: 1 });
  });
});

describe('passes sharing one render pass', () => {
  it('do not share it across the edge of a run, on either side', () => {
    expect(mergeGroups(four())).toEqual([[0, 1, 2, 3]]);
    expect(mergeGroups(four({ from: 1, to: 2, count: 3 }))).toEqual([[0], [1, 2], [3]]);
    expect(mergeGroups(four({ from: 0, to: 1, count: 3 }, { from: 2, to: 3, count: 3 }))).toEqual([[0, 1], [2, 3]]);
  });
});

describe('how many times a run goes round', () => {
  const counted = (value?: number | number[]) => repeatCounts(adding(fed()), value === undefined ? {} : { u_steps: value });

  it('is the fed number rounded down and held to the max, and the default where none is fed', () => {
    expect([0, 1, 2.9, 8, 9, -3].map((value) => counted(value)[0])).toEqual([0, 1, 2, 8, 8, 0]);
    expect(counted()).toEqual([4]);
    expect(repeatCounts(adding(3), { u_steps: 7 })).toEqual([3]);
  });

  it.each([[NaN], [Infinity], [[2, 3]]])('is refused where what was fed is %s', (value) => {
    expect(() => counted(value as number)).toThrow(RangeError);
    expect(() => counted(value as number)).toThrow('repeats passes 1 to 1 as many times as "u_steps" says');
  });
});

describe('a repeat on WebGPU', () => {
  const played = (frame: WgslFrameGraph) => {
    const gpu = createFakeGPU();
    const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true })!;
    backend.resize(16, 16);
    backend.program(frame).draw();
    return gpu;
  };
  const ops = (gpu: ReturnType<typeof createFakeGPU>) =>
    gpu.calls('beginRenderPass').map((call) => (call.colour as { loadOp: string; storeOp: string }[]).map((one) => `${one.loadOp} ${one.storeOp}`).join());

  it('opens the pass every time round, and throws its target away on the last alone', () => {
    const gpu = played(adding());
    expect(ops(gpu)).toEqual(['clear store', 'load store', 'load store', 'load discard']);
    expect(ops(played(writtenOut(bouncing())))).toEqual(ops(played(bouncing())));
    // One frame is one submission, however many times round.
    expect(gpu.calls('submit')).toHaveLength(1);
  });

  it('plays two passes that share a render pass as one, every time round', () => {
    const gpu = played({ ...four({ from: 1, to: 2, count: 3 }), passes: [pass(0), pass(0, true), pass(0, true), pass(1)] });
    expect(ops(gpu)).toEqual(['clear store', 'load store', 'load store', 'load discard', 'clear discard']);
    expect(gpu.calls('executeBundles').map((call) => (call.bundles as unknown[]).length)).toEqual([1, 2, 2, 2, 1]);
  });

  it('writes a timed and counted pass\'s answers every time, so the last one stays', () => {
    const frame = adding();
    const gpu = played({
      ...frame,
      resources: [...frame.resources, { kind: 'buffer', bytes: 16, access: 'read' }, { kind: 'buffer', bytes: 8, access: 'read' }],
      passes: [frame.passes[0]!, { ...frame.passes[1]!, timed: buffer(2), visible: buffer(3) } as PassSpec],
    });
    expect(gpu.calls('resolveQuerySet').map((call) => call.into)).toEqual(['buffer2', 'buffer3', 'buffer2', 'buffer3', 'buffer2', 'buffer3']);
  });
});

describe('a count read from what a frame is fed', () => {
  const steps: Record<string, number>[] = [{ u_steps: 3 }, { u_steps: 0 }, { u_steps: 99 }, {}];
  // Beside the passes outside the run, held to a max of 8 and a default of 4.
  const rounds = [3, 0, 8, 4];

  it('changes between frames on WebGPU and builds nothing after the first', async () => {
    const gpu = createFakeGPU();
    const renderer = (await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device, pixelsOnly: true }))!;
    renderer.resize(16, 16);
    const frame = adding(fed());
    const made = () => gpu.trace.filter((entry) => entry.call.startsWith('create') && entry.call !== 'createCommandEncoder').length;
    const seen = steps.map((feed) => {
      const before = gpu.calls('beginRenderPass').length;
      renderer.draw(frame, feed);
      return { opened: gpu.calls('beginRenderPass').length - before, made: made() };
    });
    expect(seen.map((one) => one.opened - 1)).toEqual(rounds);
    expect(new Set(seen.map((one) => one.made)).size).toBe(1);
    expect(seen[0]!.made).toBeGreaterThan(0);
  });

  it('changes between frames on WebGL 2 and links nothing after the first', async () => {
    const gl = createFakeGL();
    const renderer = (await createFrameRenderer(gl.canvas, { backend: 'webgl2', pixelsOnly: true }))!;
    renderer.resize(16, 16);
    const shown = AGREEMENTS.find((one) => one.frame.id === 'agree-repeat-fed')!.frame as WgslFrameGraph;
    const frame = glslFrameOf({ ...shown, repeat: [{ from: 1, to: 1, count: fed() }] })!;
    const seen = steps.map((feed) => {
      const before = gl.of('drawArrays').length;
      renderer.draw(frame, feed);
      return { drew: gl.of('drawArrays').length - before, linked: gl.of('linkProgram').length };
    });
    expect(seen.map((one) => one.drew - 2)).toEqual(rounds);
    expect(new Set(seen.map((one) => one.linked)).size).toBe(1);
  });

  it('is refused where it is no number, and that frame draws nothing', async () => {
    const gpu = createFakeGPU();
    const renderer = (await createFrameRenderer(gpu.canvas, { backend: 'webgpu', device: gpu.device, pixelsOnly: true }))!;
    renderer.resize(16, 16);
    expect(() => renderer.draw(adding(fed()), { u_steps: NaN })).toThrow(RangeError);
    expect(gpu.calls('submit')).toHaveLength(0);
  });
});

describe('a repeat declared beside its passes', () => {
  const SOURCE = `const ROUNDS = 6u;
@group(0) @binding(0) var<storage, read_write> sum: array<u32, 4>;
@compute @workgroup_size(1) fn add() { sum[0] += 1u; }
@fragment fn shade() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }`;
  const declared = (...repeat: NonNullable<DeclaredFrame['repeat']>) =>
    declaredFrame('added', SOURCE, {
      buffers: [{ name: 'sum', bytes: 16 }],
      passes: [{ pipeline: 'add', groups: [1, 1, 1] }, { pipeline: 'shade' }],
      repeat,
    });

  it('reaches the graph with every count worked out', () => {
    expect(declared({ from: 0, to: 0, count: 'ROUNDS * 2' }).repeat).toEqual([{ from: 0, to: 0, count: 12 }]);
    expect(declared({ from: 0, to: 0, count: { uniform: 'u_steps', max: 'ROUNDS', default: 0 } }).repeat).toEqual([
      { from: 0, to: 0, count: { uniform: 'u_steps', max: 6, default: 0 } },
    ]);
    expect('repeat' in declared()).toBe(false);
  });

  it('is refused where it is declared, in the words a graph is refused in', () => {
    expect(() => declared({ from: 0, to: 2, count: 3 })).toThrow('the frame for "added" repeats passes 0 to 2, and it has 2 passes');
    expect(() => declared({ from: 0, to: 0, count: 0 })).toThrow('exactly 0 times, where a whole number from 1 is wanted');
    expect(() => declared({ from: 0, to: 0, count: { uniform: 'u_steps', max: 'ROUNDS', default: 7 } })).toThrow('over its max of 6');
    expect(() => declared({ from: 0, to: 0, count: 'TURNS' })).toThrow('TURNS');
  });
});
