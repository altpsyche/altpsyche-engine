import { describe, expect, it } from 'vitest';
import { declaredFrame } from '../declare/declared.js';
import { countOf } from '../declare/count.js';
import { declaredValuesOf } from '../wgsl-pipelines.js';
import { validate } from '../graph/validate.js';
import { buffer, moduleHandle, pipelineHandle, sampler, texture, uniform } from '../graph/handles.js';
import { createWebGPUBackend } from '../gpu/webgpu';
import { createFakeGPU } from './support/fake-gpu';
import type { DeclaredFrame } from '../declare/declared-frame.js';
import type { BufferResource, FrameGraph, RenderPipelineSpec, TextureResource } from '@altpsyche/engine';

/**
 * What a frame declaration reads off the names its source declares.
 *
 * A count may be a name the source declares, so a frame sized by
 * `POPULATION * 32` follows the source when a rung reduces the population. Each
 * case below is a disagreement that would otherwise reach the card silently, so
 * each is a refusal naming what disagreed.
 */

// A particle field shaped like a reduction ladder: the population is an override
// a caller may lower, the field side and the channel count are consts a build
// rewrites into the text per rung.
const FIELD_OF = (side: string) => `struct Uniforms { u_time: f32 };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
struct Particle { at: vec3<f32>, age: f32, speed: vec3<f32>, spin: f32 };
override POPULATION: u32 = 786432u;
const FIELD = ${side};
const CHANNELS = 4u;
@group(0) @binding(1) var<storage, read_write> particles: array<Particle>;
@group(0) @binding(2) var<storage, read_write> light: array<atomic<u32>>;

@compute @workgroup_size(64)
fn orbit(@builtin(global_invocation_id) which: vec3<u32>) {
  if (which.x >= POPULATION) { return; }
  particles[which.x].age = uniforms.u_time;
  atomicAdd(&light[which.x % (u32(FIELD) * u32(FIELD) * CHANNELS)], 1u);
}

@compute @workgroup_size(8, 8)
fn gather(@builtin(global_invocation_id) cell: vec3<u32>) {
  atomicStore(&light[cell.x], 0u);
}`;

const FIELD_FRAME: DeclaredFrame = {
  buffers: [
    { name: 'particles', bytes: 'POPULATION * 32' },
    { name: 'light', bytes: 'FIELD * FIELD * CHANNELS * 4' },
  ],
  passes: [
    { pipeline: 'orbit', groups: { cover: ['POPULATION'] } },
    { pipeline: 'gather', groups: { cover: ['FIELD', 'FIELD'] } },
  ],
};

const bytesOf = (frame: FrameGraph) =>
  frame.resources.filter((one): one is BufferResource => one.kind === 'buffer').map((one) => one.bytes);
const groupsOf = (frame: FrameGraph) => frame.passes.map((pass) => ('groups' in pass ? pass.groups : undefined));

describe('a value the source declares', () => {
  it('is read at module scope, as a const or an override, whatever its suffix', () => {
    const values = declaredValuesOf(`const A = 4u; const B = 1536.0; override C: u32 = 0x10u; override D: u32;
      const E = u32(A); /* const F = 9u; */ fn f() { const G = 2u; }`);
    expect(Object.fromEntries(values)).toEqual({
      A: { kind: 'const', value: 4 },
      B: { kind: 'const', value: 1536 },
      C: { kind: 'override', value: 16 },
      D: { kind: 'override' },
      E: { kind: 'const' },
    });
  });
});

describe('a count written as arithmetic', () => {
  const valueOf = (name: string) => ({ A: 3, B: 4 })[name] ?? Number.NaN;

  it('takes products before sums, and brackets before both', () => {
    expect(countOf('x', 'it', 'A + B * 2', valueOf)).toBe(11);
    expect(countOf('x', 'it', '(A + B) * 2', valueOf)).toBe(14);
    expect(countOf('x', 'it', 'B * B / 2 - A', valueOf)).toBe(5);
  });

  it('is refused where a division leaves no whole number, rather than rounded', () => {
    expect(() => countOf('x', 'it', 'A / 2', valueOf)).toThrow(/divides 3 by 2, which leaves no whole number/);
  });

  it('is refused where it is not the grammar, since nothing here is evaluated as code', () => {
    expect(() => countOf('x', 'it', 'A; B', valueOf)).toThrow(/cannot be read past ";/);
    expect(() => countOf('x', 'it', '(A + B', valueOf)).toThrow(/opens a bracket it never closes/);
    expect(() => countOf('x', 'it', 'A B', valueOf)).toThrow(/has "B" left over once read/);
    expect(() => countOf('x', 'it', 'A *', valueOf)).toThrow(/ends where a number or a name was wanted/);
  });
});

describe('a frame sized by the names its source declares', () => {
  it('sizes every buffer and covers every dispatch off the source’s own numbers', () => {
    const frame = declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME);
    expect(bytesOf(frame)).toEqual([786432 * 32, 1536 * 1536 * 4 * 4]);
    expect(groupsOf(frame)).toEqual([
      [12288, 1, 1],
      [192, 192, 1],
    ]);
  });

  it('follows each rung, from the text a build rewrote and the override a caller handed in', () => {
    const rungs: { side: string; values: Record<string, number>; bytes: number[]; groups: number[][] }[] = [
      { side: '1536.0', values: {}, bytes: [25165824, 37748736], groups: [[12288, 1, 1], [192, 192, 1]] },
      { side: '768.0', values: { POPULATION: 196608 }, bytes: [6291456, 9437184], groups: [[3072, 1, 1], [96, 96, 1]] },
      { side: '768.0', values: { POPULATION: 98304 }, bytes: [3145728, 9437184], groups: [[1536, 1, 1], [96, 96, 1]] },
    ];
    for (const rung of rungs) {
      const frame = declaredFrame('field', FIELD_OF(rung.side), FIELD_FRAME, rung.values);
      expect(bytesOf(frame)).toEqual(rung.bytes);
      expect(groupsOf(frame)).toEqual(rung.groups);
    }
  });

  it('covers a size the workgroup does not divide with a block running past it', () => {
    const frame = declaredFrame('field', FIELD_OF('100.0'), FIELD_FRAME, { POPULATION: 65 });
    expect(groupsOf(frame)).toEqual([
      [2, 1, 1],
      [13, 13, 1],
    ]);
  });

  it('refuses a name the source never declares, or declares as no number', () => {
    expect(() =>
      declaredFrame('field', FIELD_OF('1536.0'), { ...FIELD_FRAME, buffers: [{ name: 'particles', bytes: 'COUNT * 32' }, FIELD_FRAME.buffers![1]!] })
    ).toThrow(/the frame for "field" is sized by "COUNT", which its source never declares/);
    expect(() => declaredFrame('field', FIELD_OF('u32(768)'), FIELD_FRAME)).toThrow(
      /is sized by "FIELD", which its source declares as something other than a number/
    );
  });

  it('refuses an override with no number in the source when the caller hands none', () => {
    const bare = FIELD_OF('1536.0').replace('override POPULATION: u32 = 786432u;', 'override POPULATION: u32;');
    expect(() => declaredFrame('field', bare, FIELD_FRAME)).toThrow(
      /the override "POPULATION", which carries no number in its source and was handed none/
    );
    expect(bytesOf(declaredFrame('field', bare, FIELD_FRAME, { POPULATION: 10 }))[0]).toBe(320);
  });

  it('refuses a value for a const the text fixes at another number, and for a name it never declares', () => {
    expect(() => declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME, { FIELD: 768 })).toThrow(
      /is handed 768 for "FIELD", which its source fixes as a const at 1536/
    );
    expect(() => declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME, { TRAIL: 2 })).toThrow(
      /is handed a value for "TRAIL", which its source never declares/
    );
    expect(bytesOf(declaredFrame('field', FIELD_OF('1536.0'), FIELD_FRAME, { FIELD: 1536 }))[1]).toBe(37748736);
  });

  it('refuses a count that comes to no whole number', () => {
    expect(() =>
      declaredFrame('field', FIELD_OF('1536.5'), FIELD_FRAME)
    ).toThrow(/sizes the buffer "light" by "FIELD \* FIELD \* CHANNELS \* 4", which reads "FIELD" as 1536.5, which is no whole number/);
  });
});

describe('what review found the first reading let through', () => {
  it('reads every declaration of a run written on one line', () => {
    expect(Object.fromEntries(declaredValuesOf('const A = 1;const B = 2;override C = 3;'))).toEqual({
      A: { kind: 'const', value: 1 },
      B: { kind: 'const', value: 2 },
      C: { kind: 'override', value: 3 },
    });
  });

  it('refuses a literal or a value that is no safe whole number before any arithmetic', () => {
    const valueOf = (name: string) => ({ HALF: 0.5 })[name] ?? Number.NaN;
    expect(() => countOf('x', 'it', '9007199254740993 - 1', valueOf)).toThrow(/which is no whole number/);
    expect(() => countOf('x', 'it', 'HALF * 2', valueOf)).toThrow(/reads "HALF" as 0.5, which is no whole number/);
    expect(() => countOf('x', 'it', '3 / HALF', valueOf)).toThrow(/reads "HALF" as 0.5, which is no whole number/);
  });

  it('holds a count written as a number to the same rule, zero included', () => {
    const valueOf = () => Number.NaN;
    for (const bad of [1.5, -4, Number.NaN, 0]) {
      expect(() => countOf('x', 'it', bad, valueOf)).toThrow(/is no whole number of one or more/);
    }
    expect(() =>
      declaredFrame('field', FIELD_OF('1536.0'), {
        ...FIELD_FRAME,
        buffers: [{ name: 'particles', bytes: 'POPULATION - POPULATION' }, FIELD_FRAME.buffers![1]!],
      })
    ).toThrow(/sizes the buffer "particles" by "POPULATION - POPULATION", which comes to 0, which is no whole number of one or more/);
  });

  it('reads a value handed in by its own key only, never one an object inherits', () => {
    const code = FIELD_OF('1536.0').replace('const CHANNELS = 4u;', 'const CHANNELS = 4u;\noverride toString: u32 = 4u;');
    const made = declaredFrame('field', code, {
      ...FIELD_FRAME,
      buffers: [{ name: 'particles', bytes: 'POPULATION * toString' }, FIELD_FRAME.buffers![1]!],
    });
    expect(bytesOf(made)[0]).toBe(786432 * 4);
  });
});
