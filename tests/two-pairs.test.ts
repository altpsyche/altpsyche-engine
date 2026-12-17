import { describe, expect, it } from 'vitest';
import { assembleFrame, cost, documentNames, refusal } from '@altpsyche/engine';
import type { Capability, DeviceCapabilities, TextureResource } from '@altpsyche/engine';
import { createWebGPUBackend } from '../gpu/webgpu';
import { texture } from '../graph/handles.js';
import { validate } from '../graph/validate';
import { createFakeGPU } from './support/fake-gpu';
import { loadFixture } from './support/fixture';

/**
 * Two pairs in one frame, which is what `DeclaredFrame.pairs` being a list
 * promises and what no fixture declared before `core-pairs`.
 *
 * The fixture's two pairs are in different formats and each pass adds its own
 * step to its own pair, so three things are held here: each pair takes the format
 * its source declares on the half it stores into, the two pairs reach the card as
 * two swaps rather than one, and on each turn of the frame every name is bound to
 * a texture of its own pair. A trace cannot say the counts come out right, since
 * nothing here draws; `gates/corpus.mjs` reads them back off a real frame.
 */

const { description, code } = loadFixture('core-pairs');

/** The frame a loader assembles from the description, with every document the
 * description names read out of the one source. */
const assembled = () =>
  assembleFrame('core-pairs', description, new Map(documentNames(description).map((name) => [name, code])), new Map());

const device = (backend: DeviceCapabilities['backend'], has: Capability[]): DeviceCapabilities => ({
  backend,
  capabilities: new Set(has),
});

function backendOver() {
  const gpu = createFakeGPU();
  const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true });
  if (!backend) throw new Error('the fake canvas gave no WebGPU context');
  backend.resize(800, 600);
  return { gpu, backend };
}

/** What each bind group points its bindings at, in the order they were made. */
const boundBy = (gpu: ReturnType<typeof createFakeGPU>) =>
  gpu.calls('createBindGroup').map((call) => (call.bindings as { resource: string }[]).map((at) => at.resource));

describe('a frame declaring two pairs', () => {
  it('gives each pair the format its source stores into, so the two pairs differ', () => {
    // Resource 0 is the uniform block; the pairs follow in the order declared,
    // read half then write half.
    const formats = description.resources.slice(1).map((resource) => (resource as TextureResource).format);
    expect(formats).toEqual(['rgba16float', 'rgba16float', 'r32float', 'r32float']);
  });

  it('declares two swaps, each between the two halves of one pair', () => {
    expect(description.swap).toEqual([
      [texture(1), texture(2)],
      [texture(3), texture(4)],
    ]);
  });

  it('passes validate, cost and refusal on a device with compute and storage textures', () => {
    const frame = assembled();
    expect(() => validate(frame)).not.toThrow();
    // Each pair priced at its own format: 16 * 16 * 8 bytes twice, then 16 * 16 * 4 twice.
    expect(cost(frame, { width: 800, height: 600 }).transientBytes).toBe(6144);
    expect(refusal(frame, device('webgpu', ['compute', 'storage-texture']))).toBeNull();
  });
});

describe('the two pairs on the WebGPU backend', () => {
  it('makes each pair in its own format, two textures apiece', () => {
    const { gpu, backend } = backendOver();
    backend.program(assembled());

    const pairs = gpu.calls('createTexture').filter((call) => JSON.stringify(call.size) === '[16,16]');
    expect(pairs.map((call) => [call.label, call.format])).toEqual([
      ['texture1', 'rgba16float'],
      ['texture2', 'rgba16float'],
      ['texture3', 'r32float'],
      ['texture4', 'r32float'],
    ]);
  });

  it('binds both pairs one way round on the first turn and the other way on the second', () => {
    const { gpu, backend } = backendOver();
    backend.program(assembled());

    // Two pipelines and two turns. The compute pass binds halfWas, halfNow,
    // fullWas and fullNow in that order; the drawing pass binds the block and the
    // two read halves.
    const made = boundBy(gpu);
    expect(made).toHaveLength(4);
    expect(made[0]).toEqual(['texture1.view', 'texture2.view', 'texture3.view', 'texture4.view']);
    expect(made[2]).toEqual(['texture2.view', 'texture1.view', 'texture4.view', 'texture3.view']);
    expect(made[1]).toEqual(['uniforms', 'texture1.view', 'texture3.view']);
    expect(made[3]).toEqual(['uniforms', 'texture2.view', 'texture4.view']);
  });

  it('never binds one pair’s texture under the other pair’s name on either turn', () => {
    const { gpu, backend } = backendOver();
    backend.program(assembled());

    // A name of the first pair reaches texture 1 or 2 and a name of the second
    // reaches 3 or 4, whichever way the frame has turned.
    const [first, , second] = boundBy(gpu);
    for (const turn of [first!, second!]) {
      expect(turn.slice(0, 2).every((view) => /^texture[12]\.view$/.test(view))).toBe(true);
      expect(turn.slice(2, 4).every((view) => /^texture[34]\.view$/.test(view))).toBe(true);
    }
  });

  it('turns both pairs every frame, so the compute pass alternates its groups', () => {
    const { gpu, backend } = backendOver();
    const program = backend.program(assembled());
    program.draw();
    program.draw();
    program.draw();
    program.draw();

    // The drawing pass is recorded into a bundle once per turn, so its two groups
    // appear when the program is built; the compute pass binds inline every frame.
    expect(gpu.calls('setBindGroup').map((call) => call.group)).toEqual([
      'pipeline1-group-0',
      'pipeline1-group-1',
      'pipeline0-group-0',
      'pipeline0-group-1',
      'pipeline0-group-0',
      'pipeline0-group-1',
    ]);
  });
});

/** A backend over a device that keeps every layout entry it is handed, since a
 * trace reads a sampled texture's entry as its kind alone. */
function layoutsOver(features: string[]) {
  const gpu = createFakeGPU();
  for (const feature of features) gpu.features.add(feature);
  const entries: GPUBindGroupLayoutEntry[][] = [];
  const device = new Proxy(gpu.device, {
    get(target, key) {
      if (key === 'createBindGroupLayout') {
        return (descriptor: GPUBindGroupLayoutDescriptor) => {
          entries.push([...descriptor.entries]);
          return target.createBindGroupLayout(descriptor);
        };
      }
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  const backend = createWebGPUBackend(gpu.canvas, device, { pixelsOnly: true });
  if (!backend) throw new Error('the fake canvas gave no WebGPU context');
  backend.resize(800, 600);
  backend.program(assembled());
  // The drawing pass's layout: the block, halfWas, fullWas.
  const drawing = entries.find((layout) => layout.some((entry) => entry.buffer?.type === 'uniform'));
  return (binding: number) => drawing?.find((entry) => entry.binding === binding)?.texture?.sampleType;
}

describe('the read half of a pair a card cannot filter', () => {
  it('is declared unfilterable on a device without float32-filterable, which is the only kind it will bind', () => {
    const sampleType = layoutsOver([]);
    expect(sampleType(1)).toBe('float');
    expect(sampleType(3)).toBe('unfilterable-float');
  });

  it('stays filterable on a device with float32-filterable, so a source may still filter it there', () => {
    const sampleType = layoutsOver(['float32-filterable']);
    expect(sampleType(1)).toBe('float');
    expect(sampleType(3)).toBe('float');
  });
});
