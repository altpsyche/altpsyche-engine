import { describe, expect, it } from 'vitest';
import { refusal, webgl2Capabilities, webgpuCapabilities } from '@altpsyche/engine';
import type { BufferHandle, Capability, DeviceCapabilities, FrameGraph, PipelineHandle } from '@altpsyche/engine';
import { CAPABILITY_FIXTURES } from '../fixtures/capability-fixtures';
import { corpusFrame } from './support/fixture';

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
