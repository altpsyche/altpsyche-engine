/**
 * WGSL defines `vec3f` as another name for `vec3<f32>`, and the same for every
 * vector of floats and whole numbers and every matrix of floats. So a uniform
 * block written either way is one block: it lays out the same, and it reflects
 * as the same type, which is what decides whether a value is written as a whole
 * number and whether a matrix is padded a column at a time.
 */
import { describe, expect, it } from 'vitest';
import { uniformBlockOf } from '../wgsl-layout.js';
import { reflect } from '../toy/reflect.js';
import type { FrameGraph } from '../graph/types.js';

const NAMES: [short: string, long: string, common: string][] = [
  ['vec2f', 'vec2<f32>', 'vec2'],
  ['vec3f', 'vec3<f32>', 'vec3'],
  ['vec4f', 'vec4<f32>', 'vec4'],
  ['vec2i', 'vec2<i32>', 'ivec2'],
  ['vec3i', 'vec3<i32>', 'ivec3'],
  ['vec4i', 'vec4<i32>', 'ivec4'],
  ['vec2u', 'vec2<u32>', 'uvec2'],
  ['vec3u', 'vec3<u32>', 'uvec3'],
  ['vec4u', 'vec4<u32>', 'uvec4'],
  ['mat3x3f', 'mat3x3<f32>', 'mat3'],
  ['mat4x4f', 'mat4x4<f32>', 'mat4'],
];

/** The field sits between two floats, so its alignment and its size both show. */
const source = (type: string): string => `struct Uniforms { before: f32, value: ${type}, after: f32 };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@fragment fn paint() -> @location(0) vec4f { return vec4f(uniforms.before); }`;

const frame = (wgsl: string): FrameGraph =>
  ({
    id: 'names',
    authored: 'wgsl',
    resources: [],
    pipelines: [{ kind: 'render', source: { wgsl: { vertex: '', fragment: wgsl } } }],
    passes: [],
  }) as unknown as FrameGraph;

describe('the short name of a WGSL type', () => {
  it.each(NAMES)('%s lays out as %s', (short, long) => {
    const laidOut = uniformBlockOf(source(short));
    expect(laidOut).toHaveLength(3);
    expect(laidOut).toEqual(uniformBlockOf(source(long)));
  });

  it.each(NAMES)('%s reflects as %s does, which is %s', (short, long, common) => {
    expect(reflect(frame(source(short)))[1]).toEqual({ name: 'value', type: common });
    expect(reflect(frame(source(long)))[1]).toEqual({ name: 'value', type: common });
  });

  it('is refused as it was written where the long one is refused too', () => {
    expect(() => uniformBlockOf(source('mat2x2f'))).toThrow('the uniform "value" is a mat2x2f');
    expect(() => uniformBlockOf(source('mat2x2<f32>'))).toThrow('the uniform "value" is a mat2x2<f32>');
  });
});
