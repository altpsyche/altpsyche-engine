import { describe, expect, it, vi } from 'vitest';
import { AGREEMENTS } from '../fixtures/agreement';
import { createWebGL2Backend } from '../gpu/webgl2';
import { readsOf } from '../graph/refs';
import type { RenderPipelineSpec, WgslFrameGraph } from '../graph/types';
import { glslFrameOf } from '../toy/frame';
import { samplersRead } from '../wgsl-samplers';
import { createFakeGL } from './support/fake-gl';

/** Each texture is read through its own sampler on WebGL 2 (item 31 step 4). */

const HEAD = `@group(0) @binding(0) var a: texture_2d<f32>;
@binding(3) @group(1) var b: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
@group(0) @binding(10) var t: sampler;
`;
const [A, B, S, T] = [
  { group: 0, binding: 0 },
  { group: 1, binding: 3 },
  { group: 0, binding: 2 },
  { group: 0, binding: 10 },
];

describe('the sampler a source reads each texture through', () => {
  it.each([
    ['each its own', 'textureSample(a, s, uv) + textureSampleLevel( b , t, uv, 0.0)', [{ texture: A, sampler: S }, { texture: B, sampler: T }]],
    ['a channel named first', 'textureGather(1, b, s, uv)', [{ texture: B, sampler: S }]],
    ['one read twice', 'textureSample(a, t, uv) + textureSample(a, t, uv)', [{ texture: A, sampler: T }]],
    ['one loaded', 'textureLoad(a, at, 0)', []],
    ['one named in a comment', '1.0; // textureSample(a, s, uv)', []],
    ['one handed to a helper', 'read(a, s, uv)', []],
  ])('%s', (_name, body, pairs) => {
    expect(samplersRead(`${HEAD}fn main() { let x = ${body}; }`)).toEqual(pairs);
  });
});

describe('how a binding reads its texture where it does not say', () => {
  it.each([
    [undefined, ['sample'], 'sample'],
    [undefined, ['attachment', 'sample'], 'sample'],
    [undefined, ['storage', 'sample'], 'storage'],
    ['sample', ['storage', 'sample'], 'sample'],
  ] as const)('%s over %s', (reads, use, way) => {
    expect(readsOf({ ...(reads ? { reads } : {}) }, { use: [...use] })).toBe(way);
  });
});

describe('a translated frame reading two textures', () => {
  const { frame } = AGREEMENTS.find(({ name }) => name.startsWith('two textures'))!;

  it('carries each texture with its sampler', () => {
    const [pipeline] = glslFrameOf(frame as WgslFrameGraph)!.pipelines as RenderPipelineSpec[];
    expect(pipeline!.bindings.map(({ resource, sampler }) => [resource, sampler])).toEqual([
      [0, 2],
      [1, 3],
      [2, undefined],
      [3, undefined],
    ]);
  });

  it('gives each a unit, its sampler, and the name the translation gave it', () => {
    const gl = createFakeGL();
    const program = createWebGL2Backend(gl.canvas, { pixelsOnly: true })!.program(glslFrameOf(frame as WgslFrameGraph)!);
    program.draw();
    expect(gl.of('bindSampler').map(({ unit, sampler }) => [unit, sampler])).toEqual([[0, 0], [1, 1]]);
    expect(gl.of('uniform1i').map(({ name, value }) => [name, value])).toEqual([
      ['_group_0_binding_0_vs', 0],
      ['_group_0_binding_0_fs', 0],
      ['_group_0_binding_1_vs', 1],
      ['_group_0_binding_1_fs', 1],
    ]);
  });

  it('asks the driver where each name is while it is built, and never while it draws', () => {
    const gl = createFakeGL();
    const asked = vi.spyOn(gl.canvas.getContext('webgl2') as WebGL2RenderingContext, 'getUniformLocation');
    const program = createWebGL2Backend(gl.canvas, { pixelsOnly: true })!.program(glslFrameOf(frame as WgslFrameGraph)!);
    expect(asked).toHaveBeenCalledTimes(4);
    for (let at = 0; at < 10; at++) program.draw();
    expect(asked).toHaveBeenCalledTimes(4);
  });
});
