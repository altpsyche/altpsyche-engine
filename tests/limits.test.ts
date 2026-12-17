import { describe, expect, it } from 'vitest';
import { refusal, resolve, webgl2Capabilities, webgpuCapabilities } from '@altpsyche/engine';
import type { BindingSpec, DeviceCapabilities, FrameGraph, ResourceSpec, TextureResource } from '@altpsyche/engine';
import { buffer, pipelineHandle, texture } from '../graph/handles.js';
import { pastLimits } from '../graph/limits.js';
import { FIXTURES, loadFixture } from './support/fixture';

/**
 * A graph one past each limit `refusal` reads is refused by the limit's own name, with the
 * number asked for and the number there is, and one that just fits is not (item 32 step 2).
 */

const WEBGPU: DeviceCapabilities = {
  backend: 'webgpu',
  capabilities: webgpuCapabilities([]),
  limits: {
    maxStorageBuffersPerShaderStage: 8,
    maxStorageBufferBindingSize: 4096,
    maxUniformBufferBindingSize: 512,
    maxTextureDimension2D: 8192,
    maxColorAttachments: 8,
  },
};
const WEBGL2: DeviceCapabilities = {
  backend: 'webgl2',
  capabilities: webgl2Capabilities([]),
  limits: {
    MAX_UNIFORM_BLOCK_SIZE: 1024,
    MAX_TEXTURE_SIZE: 4096,
    MAX_RENDERBUFFER_SIZE: 2048,
    MAX_DRAW_BUFFERS: 4,
    MAX_COLOR_ATTACHMENTS: 6,
  },
};

const held = (bytes: number): ResourceSpec => ({ kind: 'buffer', bytes, access: 'read' });
const painted = (width: number, height: number, over: Partial<TextureResource> = {}): TextureResource => ({
  kind: 'texture',
  size: { width, height },
  format: 'rgba8unorm',
  use: ['attachment'],
  ...over,
});
const binds = (index: number, over: Partial<BindingSpec> = {}): BindingSpec => ({
  group: 0,
  binding: index,
  resource: buffer(index),
  visibility: ['fragment'],
  ...over,
});

/** A graph of one drawn pipeline over these resources, binding and drawing into these. */
const drawing = (resources: ResourceSpec[], bindings: BindingSpec[] = [], colours = 0): FrameGraph =>
  ({
    id: 'big',
    authored: 'wgsl',
    modules: [],
    resources,
    pipelines: [{ kind: 'render', source: {}, fragment: { document: 'wgsl', entry: 'shade' }, bindings }],
    passes: [
      {
        pipeline: pipelineHandle(0),
        draws: [{ vertices: 3 }],
        ...(colours ? { colour: Array.from({ length: colours }, (_, at) => ({ resource: texture(at), clear: [0, 0, 0, 1] })) } : {}),
      },
    ],
  }) as unknown as FrameGraph;

const many = (count: number, over: Partial<BindingSpec> = {}) =>
  drawing(Array.from({ length: count }, () => held(16)), Array.from({ length: count }, (_, at) => binds(at, over)));
const coloured = (count: number) => drawing(Array.from({ length: count }, () => painted(4, 4)), [], count);
const slice = (size: number) => drawing([held(65536)], [binds(0, { perDraw: { size } })]);

const CASES: [string, DeviceCapabilities, (n: number) => FrameGraph, number, string][] = [
  ['storage buffers a stage', WEBGPU, many, 8, 'pipeline 0 binds 9 storage buffers in its fragment stage, and maxStorageBuffersPerShaderStage is 8'],
  ['a storage binding', WEBGPU, (n) => drawing([held(n)], [binds(0)]), 4096, 'pipeline 0 binds the 4097 bytes of resource 0, and maxStorageBufferBindingSize is 4096'],
  ['a per-draw slice', WEBGPU, slice, 512, 'pipeline 0 binds 513 bytes a draw of resource 0, and maxUniformBufferBindingSize is 512'],
  ['a texture', WEBGPU, (n) => drawing([painted(4, n)]), 8192, 'resource 0 is a texture of 4 by 8193, and maxTextureDimension2D is 8192'],
  ['colours', WEBGPU, coloured, 8, 'pass 0 draws into 9 colours, and maxColorAttachments is 8'],
  ['a storage binding on WebGL 2', WEBGL2, (n) => drawing([held(n)], [binds(0)]), 1024, 'pipeline 0 binds the 1025 bytes of resource 0, and MAX_UNIFORM_BLOCK_SIZE is 1024'],
  ['a per-draw slice on WebGL 2', WEBGL2, slice, 1024, 'pipeline 0 binds 1025 bytes a draw of resource 0, and MAX_UNIFORM_BLOCK_SIZE is 1024'],
  ['a texture on WebGL 2', WEBGL2, (n) => drawing([painted(n, 4)]), 4096, 'resource 0 is a texture of 4097 by 4, and MAX_TEXTURE_SIZE is 4096'],
  ['a multisampled texture on WebGL 2', WEBGL2, (n) => drawing([painted(n, 4, { samples: 4 })]), 2048, 'resource 0 is a texture of 2049 by 4, and MAX_RENDERBUFFER_SIZE is 2048'],
  ['colours on WebGL 2', WEBGL2, coloured, 4, 'pass 0 draws into 5 colours, and MAX_DRAW_BUFFERS is 4'],
];

describe('a graph past what a device can hold', () => {
  it.each(CASES)('is refused for %s, and one that fits is not', (_, device, graph, most, says) => {
    expect(refusal(graph(most), device)).toBeNull();
    expect(refusal(graph(most + 1), device)).toBe(`the graph "big" goes past what ${device.backend} has here: ${says}`);
  });

  it('is none of the corpus, at the least either specification lets a device have', () => {
    // WebGPU draws every one and WebGL 2 most, so one refused here could be a picture taken away.
    const webgpu = { maxStorageBuffersPerShaderStage: 8, maxStorageBufferBindingSize: 2 ** 27, maxUniformBufferBindingSize: 65536, maxTextureDimension2D: 8192, maxColorAttachments: 8 };
    const webgl2 = { MAX_UNIFORM_BLOCK_SIZE: 16384, MAX_TEXTURE_SIZE: 2048, MAX_RENDERBUFFER_SIZE: 2048, MAX_DRAW_BUFFERS: 4, MAX_COLOR_ATTACHMENTS: 4 };
    const past = FIXTURES.flatMap((name) => {
      const { resources, pipelines, passes } = loadFixture(name).description;
      return [
        ...pastLimits('webgpu', webgpu, resources, pipelines, passes),
        ...pastLimits('webgl2', webgl2, resources, pipelines, passes),
      ].map((says) => `${name}: ${says}`);
    });
    expect(past).toEqual([]);
  });

  it('is named for each limit it goes past', () => {
    const said = refusal(drawing([held(9999), painted(9000, 4)], [binds(0)]), WEBGPU);
    expect(said).toContain('maxTextureDimension2D');
    expect(said).toContain('maxStorageBufferBindingSize');
  });

  it('counts each stage apart, and a per-draw slice as no storage buffer', () => {
    const split = many(12);
    split.pipelines[0]!.bindings.forEach((at, index) => (at.visibility = [index < 6 ? 'vertex' : 'fragment']));
    expect(refusal(split, WEBGPU)).toBeNull();
    expect(refusal(many(9, { perDraw: { size: 256 } }), WEBGPU)).toBeNull();
  });

  it('is answered as before where no limits are handed over, or the frame sizes the texture', () => {
    const { limits: _, ...bare } = WEBGPU;
    expect(refusal(many(9), bare)).toBeNull();
    expect(refusal(drawing([painted(4, 4, { size: { scale: 99 } })]), WEBGPU)).toBeNull();
  });

  it('is refused for a missing capability first, since that is the one no smaller graph mends', () => {
    const graph = drawing([painted(9000, 4, { use: ['storage'] })]);
    expect(refusal(graph, { ...WEBGPU, capabilities: new Set() })).toContain('needs storage-texture');
  });

  it('is refused by resolve from the limits of the backend it chose', () => {
    const profile = { webgpu: WEBGPU.capabilities, webgl2: WEBGL2.capabilities };
    expect(resolve(many(9), profile)).toEqual({ backend: 'webgpu' });
    expect(resolve(many(9), { ...profile, limits: { webgl2: WEBGL2.limits } })).toEqual({ backend: 'webgpu' });
    expect(resolve(many(9), { ...profile, limits: { webgpu: WEBGPU.limits } })).toEqual({
      refusal: expect.stringContaining('maxStorageBuffersPerShaderStage is 8'),
    });
  });
});
