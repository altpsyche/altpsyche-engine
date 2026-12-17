import { describe, expect, it } from 'vitest';
import { texture } from '../graph/handles';
import { turnsOf } from '../graph/turns';
import { validate } from '../graph/validate';
import type { FrameGraph, ResourceSpec, TextureResource } from '../graph/types';

/**
 * Every rule about two resources that trade places, each refused by name (item 25).
 *
 * These are asked of `validate` alone. That neither backend states one of its own is
 * held by there being nothing in either to ask; that both reach `validate` is what
 * `tests/renderer-state.test.ts` shows for WebGPU.
 */
const half = (over: Partial<TextureResource> = {}): TextureResource => ({
  kind: 'texture',
  size: { width: 8, height: 8 },
  format: 'rgba8unorm',
  use: ['attachment', 'sample'],
  ...over,
});
const swapping = (resources: ResourceSpec[], ...pairs: [number, number][]): FrameGraph => ({
  id: 'trade',
  authored: 'wgsl',
  modules: [],
  resources,
  pipelines: [],
  passes: [],
  swap: pairs.map(([one, other]): [ReturnType<typeof texture>, ReturnType<typeof texture>] => [texture(one), texture(other)]),
});

describe('what a pair may not be', () => {
  const refused: [string, FrameGraph, string][] = [
    ['a resource paired with itself', swapping([half()], [0, 0]), 'swaps resource 0 with itself'],
    ['a resource in two pairs', swapping([half(), half(), half()], [0, 1], [1, 2]), 'swaps resource 1 in two pairs'],
    ['one pair listed both ways round', swapping([half(), half()], [0, 1], [1, 0]), 'swaps resource 1 in two pairs'],
    ['halves of two sizes', swapping([half(), half({ size: { scale: 1 } })], [0, 1]), 'which are not the same texture'],
    ['halves of two formats', swapping([half(), half({ format: 'rgba16float' })], [0, 1]), 'which are not the same texture'],
    ['halves keeping two sample counts', swapping([half({ use: ['attachment'] }), half({ use: ['attachment'], samples: 4 })], [0, 1]), 'which are not the same texture'],
    ['halves of two kinds', swapping([half(), { kind: 'sampler', filter: 'linear', wrap: 'clamp' }], [0, 1]), 'resource 1, which is a sampler'],
    ['a half nobody declared', swapping([half()], [0, 4]), 'swaps resource 4, which it does not declare'],
    ['a pair of depth textures', swapping([half({ format: 'depth24plus' }), half({ format: 'depth24plus' })], [0, 1]), 'depth does not swap'],
    ['a pair of masks', swapping([half({ format: 'stencil8' }), half({ format: 'stencil8' })], [0, 1]), 'depth does not swap'],
  ];
  it.each(refused)('%s', (_name, graph, said) => {
    expect(() => validate(graph)).toThrow(said);
    expect(() => validate(graph)).toThrow('the frame for "trade"');
  });

  it('is nothing else: two pairs of their own formats pass, and halves used two ways do', () => {
    const graph = swapping(
      [half({ use: ['sample'] }), half({ use: ['storage'] }), half({ format: 'r32float' }), half({ format: 'r32float' })],
      [0, 1],
      [3, 2]
    );
    expect(() => validate(graph)).not.toThrow();
  });
});

describe('which resource a handle means on a turn', () => {
  it('is its own on the first and its partner on the second, and its own on both where it has none', () => {
    const turns = turnsOf(swapping([half(), half(), half()], [0, 2]));
    expect(turns.count).toBe(2);
    expect([0, 1, 2].map((index) => [turns.at(index, 0), turns.at(index, 1)])).toEqual([[0, 2], [1, 1], [2, 0]]);
    expect([0, 1, 2].map((index) => turns.partner(index))).toEqual([2, undefined, 0]);
  });

  it('has one turn where nothing swaps', () => {
    const turns = turnsOf(swapping([half()]));
    expect([turns.count, turns.at(0, 0)]).toEqual([1, 0]);
  });
});
