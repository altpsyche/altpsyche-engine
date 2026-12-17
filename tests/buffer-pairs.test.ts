import { describe, expect, it } from 'vitest';
import { bufferNamed, declaredFrame } from '@altpsyche/engine';
import type { DeclaredFrame, FrameGraph } from '@altpsyche/engine';
import { validate } from '../graph/validate';

/**
 * Two buffers that trade places, declared by name (item 25 step 4). That the pair counts
 * on a card is `gates/surface.mjs`'s; this is what the declaration becomes and refuses.
 */
const SOURCE = `const CELLS = 4u;
@group(0) @binding(0) var<storage, read> was: array<u32, CELLS>;
@group(0) @binding(1) var<storage, read_write> now: array<u32, CELLS>;
@group(0) @binding(2) var held: texture_2d<f32>;
@group(0) @binding(3) var next: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(1) fn plan() { now[0] = was[0] + 1u; }
@compute @workgroup_size(1) fn grow() { textureStore(next, vec2<i32>(0), textureLoad(held, vec2<i32>(0), 0)); }
@fragment fn shade() -> @location(0) vec4<f32> { return vec4<f32>(f32(was[0]), 0.0, 0.0, 1.0); }`;
const TEXTURES = { read: 'held', write: 'next', size: { width: 4, height: 4 } };
const BUFFERS = { read: 'was', write: 'now', bytes: 'CELLS * 4' };

const declared = (over: Partial<DeclaredFrame> = {}): FrameGraph =>
  declaredFrame('traded', SOURCE, {
    pairs: [BUFFERS, TEXTURES],
    passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'grow', groups: [1, 1, 1] }, { pipeline: 'shade' }],
    ...over,
  });

describe('a pair of buffers declared by name', () => {
  it('is two buffers the frame may write, beside a pair of textures', () => {
    const graph = declared();
    const [was, now] = [bufferNamed(graph, 'was'), bufferNamed(graph, 'now')];
    expect([was, now].map((half) => graph.resources[half])).toEqual([
      { kind: 'buffer', name: 'was', bytes: 16, access: 'read-write' },
      { kind: 'buffer', name: 'now', bytes: 16, access: 'read-write' },
    ]);
    expect(graph.swap?.[0]).toEqual([was, now]);
    expect(graph.swap?.[1]?.map((half) => graph.resources[half]?.kind)).toEqual(['texture', 'texture']);
    expect(() => validate({ ...graph, id: 'traded' } as FrameGraph)).not.toThrow();
  });

  it('binds the half it only reads as read-only, in a stage that may hold no other', () => {
    const graph = declared();
    const accesses = graph.pipelines.map((one) => one.bindings.map((at) => at.access));
    expect(accesses).toEqual([['read', undefined], [undefined, undefined], ['read']]);
  });

  it('refuses a name that is no buffer, one the source may not write, and one declared twice', () => {
    const said = (pair: { read: string; write: string }, over: Partial<DeclaredFrame> = {}) => () =>
      declared({ pairs: [{ ...pair, bytes: 16 }], ...over });
    expect(said({ read: 'held', write: 'now' })).toThrow('reads a pair of buffers through "held", which its source declares as no storage buffer');
    expect(said({ read: 'now', write: 'was' })).toThrow('writes a pair of buffers through "was", which its source declares as no storage buffer it may write');
    expect(said({ read: 'was', write: 'now' }, { buffers: [{ name: 'now', bytes: 16 }] })).toThrow('declares "now" twice');
  });

  it('binds another name of a half to that half, and refuses one no source reads', () => {
    const WITH = `${SOURCE}
@group(0) @binding(4) var<storage, read> latest: array<u32, CELLS>;
@group(0) @binding(5) var seen: texture_2d<f32>;
@fragment fn late() -> @location(0) vec4<f32> { return vec4<f32>(f32(latest[0])) + textureLoad(seen, vec2<i32>(0), 0); }`;
    const over = (buffers: object, textures: object) =>
      declaredFrame('traded', WITH, {
        pairs: [{ ...BUFFERS, aliases: buffers }, { ...TEXTURES, aliases: textures }],
        passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'grow', groups: [1, 1, 1] }, { pipeline: 'late' }],
      });
    const graph = over({ write: ['latest'] }, { write: ['seen'] });
    const bound = graph.pipelines[2]!.bindings.map(({ binding, resource, access, reads }) => ({ binding, resource, access, reads }));
    expect(bound).toEqual([
      { binding: 5, resource: graph.swap![1]![1], access: undefined, reads: 'sample' },
      { binding: 4, resource: graph.swap![0]![1], access: 'read', reads: undefined },
    ]);
    expect(() => over({ write: ['latest'] }, { write: ['seen'], read: ['next2'] })).toThrow('binds half of a pair as "next2", which its source never samples');
    expect(() => over({ write: ['latest', 'absent'] }, { write: ['seen'] })).toThrow('as "absent", which its source declares as no storage buffer');
    expect(() => over({ write: ['latest'], read: ['latest'] }, { write: ['seen'] })).toThrow('declares "latest" twice');
  });

  it('is held to what a pair may be, since each half is a buffer like another', () => {
    const graph = declared({ passes: [{ pipeline: 'plan', groups: { indirect: 'was' } }, { pipeline: 'grow', groups: [1, 1, 1] }, { pipeline: 'shade' }] });
    expect(() => validate({ ...graph, id: 'traded' } as FrameGraph)).toThrow('reads its counts from one of them');
  });
});
