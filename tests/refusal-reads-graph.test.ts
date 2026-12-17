import { describe, expect, it } from 'vitest';
import { refusal, webgl2Capabilities, webgpuCapabilities } from '@altpsyche/engine';
import type { BufferHandle, Capability, DeviceCapabilities, FrameGraph, PipelineHandle, TextureHandle, WgslFrameGraph } from '@altpsyche/engine';
import { AGREEMENTS } from '../fixtures/agreement';
import { createWebGL2Backend } from '../gpu/webgl2';
import { createWebGPUBackend } from '../gpu/webgpu';
import { glslFrameOf } from '../toy/frame';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';
import { webgl2Attribute } from '../graph/webgl2-formats';
import { CAPABILITY_FIXTURES } from '../fixtures/capability-fixtures';
import { corpusFrame, withBake } from './support/fixture';

/**
 * `refusal` reads a capability off the graph that shows it, whatever `requires` says.
 *
 * Every graph here declares nothing in `requires`, because `declaredFrame` never sets
 * it and a caller who has to remember is one who forgets. Each case holds the graph
 * against a device with every capability but the one under test, so the message can
 * name that one alone, and against a device with all of them, so the refusal is the
 * device's and not the graph's.
 */

const EVERY: readonly Capability[] = [
  'compute',
  'storage-buffer',
  'storage-buffer-readwrite',
  'storage-texture',
  'indirect',
  'timestamp',
  'occlusion',
  'msaa',
  'float-blend',
  'float-target',
  'depth-clamp',
  'bgra-storage',
  'dual-source-blend',
  'per-target-blend',
];

const all: DeviceCapabilities = { backend: 'webgpu', capabilities: new Set(EVERY) };
const without = (one: Capability): DeviceCapabilities => ({
  backend: 'webgpu',
  capabilities: new Set(EVERY.filter((name) => name !== one)),
});

type Read = Parameters<typeof refusal>[0];

const PIPELINE = 0 as PipelineHandle;
const BUFFER = 0 as BufferHandle;

const render = (more: object = {}) =>
  ({
    kind: 'render',
    source: { wgsl: { vertex: '', fragment: '' } },
    fragment: { document: 'a', entry: 'f' },
    bindings: [],
    ...more,
  }) as unknown as FrameGraph['pipelines'][number];

const compute = {
  kind: 'compute',
  compute: { module: 0, entry: 'c' },
  bindings: [],
  workgroup: [8, 8, 1],
} as unknown as FrameGraph['pipelines'][number];

const words = { kind: 'buffer' as const, bytes: 16, access: 'read' as const };

const CASES: [Capability, string, Omit<Read, 'id'>][] = [
  ['compute', 'a compute pipeline', { pipelines: [compute] }],
  [
    'storage-texture',
    'a texture used as storage',
    { resources: [{ kind: 'texture', size: { scale: 1 }, format: 'rgba8unorm', use: ['storage'] }] },
  ],
  [
    'bgra-storage',
    'a bgra8unorm texture used as storage',
    { resources: [{ kind: 'texture', size: { scale: 1 }, format: 'bgra8unorm', use: ['storage'] }] },
  ],
  [
    'indirect',
    'a draw counted by a buffer',
    { resources: [words], pipelines: [render()], passes: [{ pipeline: PIPELINE, draws: [{ indirect: BUFFER }] }] },
  ],
  [
    'indirect',
    'a dispatch counted by a buffer',
    { resources: [words], pipelines: [compute], passes: [{ pipeline: PIPELINE, groups: { indirect: BUFFER } }] },
  ],
  [
    'occlusion',
    'a pass whose samples are counted',
    {
      resources: [words],
      pipelines: [render()],
      passes: [{ pipeline: PIPELINE, draws: [{ vertices: 3 }], visible: BUFFER }],
    },
  ],
  [
    'msaa',
    'a texture keeping four samples',
    {
      resources: [{ kind: 'texture', size: { scale: 1 }, format: 'rgba8unorm', use: ['attachment'], samples: 4 }],
    },
  ],
  ['msaa', 'a pipeline drawing four samples', { pipelines: [render({ samples: 4 })] }],
  [
    'float-target',
    'a pass drawing into a 16-bit float texture',
    { resources: [{ kind: 'texture', size: { scale: 1 }, format: 'rgba16float', use: ['attachment'] }] },
  ],
  [
    'float-blend',
    'a blend into a 32-bit float target',
    {
      pipelines: [
        render({
          targets: [
            {
              format: 'rgba32float',
              blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } },
            },
          ],
        }),
      ],
    },
  ],
];

describe('refusal reads a capability off the graph that shows it', () => {
  it.each(CASES)('%s, from %s', (capability, _shown, graph) => {
    expect(refusal({ id: 'g', ...graph }, without(capability))).toBe(
      `the graph "g" needs ${capability}; webgpu does not have it`
    );
    expect(refusal({ id: 'g', ...graph }, all)).toBeNull();
  });

  it('asks nothing for the same shapes one step short of the capability', () => {
    const none: DeviceCapabilities = { backend: 'webgl2', capabilities: new Set() };
    // A 32-bit float target written straight in, and a 16-bit one blended.
    const blend = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
    expect(refusal({ id: 'g', pipelines: [render({ targets: [{ format: 'rgba32float' }] })] }, none)).toBeNull();
    expect(refusal({ id: 'g', pipelines: [render({ targets: [{ format: 'rgba16float', blend }] })] }, none)).toBeNull();
    expect(
      refusal(
        { id: 'g', resources: [{ kind: 'texture', size: { scale: 1 }, format: 'bgra8unorm', use: ['sample'] }] },
        none
      )
    ).toBeNull();
  });

  it('does not refuse a timed pass, which a device without the feature draws untimed', () => {
    expect(
      refusal(
        {
          id: 'g',
          resources: [words],
          pipelines: [render()],
          passes: [{ pipeline: PIPELINE, draws: [{ vertices: 3 }], timed: BUFFER }],
        },
        without('timestamp')
      )
    ).toBeNull();
  });
});

/**
 * What the corpus gets from a plain WebGL 2 context. Every preset here was already a
 * skip in `gates/corpus.mjs`, so a preset that drew there and turns up in this list is
 * one `refusal` took away. The gate's seventh skip is `core-perdraw`, whose vertex stage
 * bakes no GLSL: that is a fact about its translation, which `selectBackend` reads and
 * this does not.
 */
describe('the corpus, with nothing declared', () => {
  const answered = (capabilities: ReadonlySet<Capability>, backend: DeviceCapabilities['backend']) =>
    Object.fromEntries(
      CAPABILITY_FIXTURES.map((one) => {
        const frame = { ...corpusFrame(one.id), requires: undefined };
        return [one.id, refusal(frame, { backend, capabilities })] as const;
      }).filter(([, said]) => said !== null)
    );

  it('refuses on WebGL 2 the presets that have no path there, and no other', () => {
    expect(answered(webgl2Capabilities([]), 'webgl2')).toEqual({
      'core-compute': 'the graph "core-compute" needs storage-texture and compute; webgl2 has neither',
      'core-state': 'the graph "core-state" needs storage-texture and compute; webgl2 has neither',
      'core-depth': 'the graph "core-depth" needs per-target-blend; webgl2 does not have it',
      'core-indirect':
        'the graph "core-indirect" needs storage-texture, storage-buffer-readwrite, indirect and compute; webgl2 has none of them',
      'core-pairs': 'the graph "core-pairs" needs storage-texture and compute; webgl2 has neither',
      'core-report': 'the graph "core-report" needs occlusion; webgl2 does not have it',
    });
  });

  it('refuses none of it on a WebGPU device with no optional feature', () => {
    expect(answered(webgpuCapabilities([]), 'webgpu')).toEqual({});
  });
});

/** The claim itself: a graph `refusal` is silent about is one the backend builds and
 * draws. Both doubles accept every call, so what this holds is the throws this package
 * makes for itself. What the pixels come to is `gates/agree.mjs`'s and the corpus's. */
describe('a graph that refusal is silent about builds', () => {
  const FRAMES: [string, FrameGraph][] = [
    ...CAPABILITY_FIXTURES.map((one) => [one.id, withBake(one.id, corpusFrame(one.id))] as [string, FrameGraph]),
    ...AGREEMENTS.map(({ name, frame }) => [name, frame] as [string, FrameGraph]),
  ];

  // Built once with no GLSL on it, every preset here skipped its WebGL 2 half and passed.
  // These are the seven `gates/corpus.mjs` skips too, so a name more is a preset that
  // stopped being asked.
  it('asks WebGL 2 about every preset but the seven with no path there', () => {
    const capabilities = webgl2Capabilities(['EXT_color_buffer_float']);
    const unasked = CAPABILITY_FIXTURES.map((one) => one.id).filter((id) => {
      const frame = withBake(id, corpusFrame(id));
      return refusal(frame, { backend: 'webgl2', capabilities }) !== null || !glslFrameOf(frame as WgslFrameGraph);
    });
    expect([...unasked].sort()).toEqual(['core-compute', 'core-depth', 'core-indirect', 'core-pairs', 'core-perdraw', 'core-report', 'core-state']);
  });

  it.each(FRAMES)('%s', (_name, frame) => {
    const gpu = createFakeGPU();
    if (refusal(frame, { backend: 'webgpu', capabilities: webgpuCapabilities([]) }) === null) {
      const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true })!;
      expect(() => backend.program(frame).draw()).not.toThrow();
    }
    const gl = createFakeGL();
    const capabilities = webgl2Capabilities(['EXT_color_buffer_float']);
    // A frame with no translation is `selectBackend`'s to refuse, which is not asked here.
    const translated = glslFrameOf(frame as WgslFrameGraph);
    if (refusal(frame, { backend: 'webgl2', capabilities }) === null && translated) {
      const backend = createWebGL2Backend(gl.canvas, { pixelsOnly: true })!;
      expect(() => backend.program(translated).draw()).not.toThrow();
    }
  });
});

/** What no WebGL 2 device has a place for, named off the graph. WebGPU is asked the same
 * question each time, so a refusal here is the backend's. */
describe('refusal names what WebGL 2 has no place for', () => {
  const webgl2: DeviceCapabilities = { backend: 'webgl2', capabilities: new Set(EVERY) };
  const held = (format: GPUTextureFormat, more: object = {}) => ({
    kind: 'texture' as const,
    size: { scale: 1 } as const,
    format,
    use: ['attachment' as const],
    ...more,
  });
  const draws = [{ vertices: 3 }];
  const colour = (index: number) => ({ resource: index as TextureHandle });

  const ASKS: [string, Omit<Read, 'id'>][] = [
    ['a texture in rgba8uint (resource 0)', { resources: [held('rgba8uint')] }],
    ['a texture in bc1-rgba-unorm (resource 0)', { resources: [held('bc1-rgba-unorm', { use: ['sample'] })] }],
    [
      'contents for a texture in bgra8unorm (resource 0)',
      { resources: [held('bgra8unorm', { use: ['sample'], size: { width: 1, height: 1 }, source: 'a' })] },
    ],
    [
      'to read a depth texture (resource 0 on pipeline 0)',
      {
        resources: [held('depth32float')],
        pipelines: [render({ bindings: [{ group: 0, binding: 0, resource: 0, visibility: ['fragment'] }] })],
      },
    ],
    [
      'a depth test on a pass that draws the frame itself (pipeline 0)',
      {
        resources: [held('depth24plus')],
        pipelines: [render()],
        passes: [{ pipeline: PIPELINE, draws, depth: { resource: 0 as TextureHandle, clear: 1 } }],
      },
    ],
    [
      'several samples a pixel in several colours (pipeline 0)',
      {
        resources: [held('rgba8unorm', { samples: 4 }), held('rgba8unorm', { samples: 4 })],
        pipelines: [render({ samples: 4 })],
        passes: [{ pipeline: PIPELINE, draws, colour: [colour(0), colour(1)] }],
      },
    ],
    [
      'a vertex attribute in unorm8x4-bgra (resource 0)',
      {
        resources: [
          {
            kind: 'vertices',
            stride: 4,
            attributes: [{ location: 0, offset: 0, format: 'unorm8x4-bgra' }],
            topology: 'triangle-list',
            count: 3,
          },
        ],
      },
    ],
  ];

  it.each(ASKS)('%s', (words, graph) => {
    expect(refusal({ id: 'g', ...graph }, webgl2)).toBe(`the graph "g" needs ${words}; webgl2 does not have it`);
    expect(refusal({ id: 'g', ...graph }, all)).toBeNull();
  });

  it('is silent for every depth format, and for a bgra8unorm texture that a pass fills', () => {
    for (const format of ['depth16unorm', 'depth24plus', 'depth32float', 'depth24plus-stencil8', 'depth32float-stencil8', 'stencil8', 'bgra8unorm'] as const) {
      expect(refusal({ id: 'g', resources: [held(format)] }, webgl2)).toBeNull();
    }
  });
});

describe('the vertex formats WebGL 2 reads', () => {
  it.each([
    ['float32x3', 3, 'FLOAT', false, false],
    ['float32', 1, 'FLOAT', false, false],
    ['float16x2', 2, 'HALF_FLOAT', false, false],
    ['unorm8x4', 4, 'UNSIGNED_BYTE', true, false],
    ['snorm16x2', 2, 'SHORT', true, false],
    ['uint8', 1, 'UNSIGNED_BYTE', false, true],
    ['sint32x4', 4, 'INT', false, true],
    ['unorm10-10-10-2', 4, 'UNSIGNED_INT_2_10_10_10_REV', true, false],
  ] as const)('%s', (format, components, type, normalized, whole) => {
    expect(webgl2Attribute(format)).toEqual({ components, type, normalized, whole });
  });
});
