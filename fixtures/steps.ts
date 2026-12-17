/**
 * One simulation that takes several steps a frame, written the two ways it could be
 * (item 37 step 1). A pair does not turn inside a repeated run, and this is what that was
 * decided over. The decision is at `PassRepeat` in `graph/types.ts`.
 *
 * It is Gray and Scott's reaction: one substance used up by another that feeds on it, each
 * spreading as it goes. `x` is how much of the first is gone and `y` how much of the second
 * there is, so a texture of zeros is the field at rest. A square in the middle is kept full
 * of the second, which is what starts it.
 *
 * `BY_PAIR` declares a pair and takes one step a frame, which draws today. It is also the
 * whole source a pair turning once an iteration would need, so it stands for that way.
 * `BY_TURNS` takes any number of steps a frame with what `repeat` already does.
 *
 * Both draw the second substance's own 32 bits as a pixel, so two fields compare exactly
 * where a picture of them would compare to one part in 255.
 */
import type { DeclaredFrame } from '../declare/declared-frame.js';
import { declaredFrame } from '../declare/declared.js';
import type { UniformValue } from '../graph/types.js';
import { WGSL_DOCUMENT, assembleFrame } from '../toy/frame.js';

/** The side of the field, and of the frame that shows it. */
export const FIELD = 64;

/** The reaction, which neither way changes. It takes the half it reads, so a source whose
 * steps read two different halves still says this once. */
const REACTION = `const FIELD = ${FIELD}u;
fn near(field: texture_2d<f32>, at: vec2<i32>) -> vec2<f32> {
  let edge = i32(FIELD) - 1;
  return textureLoad(field, clamp(at, vec2<i32>(0), vec2<i32>(edge)), 0).xy;
}
fn react(field: texture_2d<f32>, at: vec2<i32>) -> vec4<f32> {
  let here = near(field, at);
  let beside = near(field, at + vec2<i32>(1, 0)) + near(field, at - vec2<i32>(1, 0))
    + near(field, at + vec2<i32>(0, 1)) + near(field, at - vec2<i32>(0, 1));
  let spread = (beside - 4.0 * here) * vec2<f32>(0.2, 0.1);
  let eaten = (1.0 - here.x) * here.y * here.y;
  let next = here + spread + vec2<f32>(eaten - 0.037 * here.x, eaten - 0.097 * here.y);
  let fed = all(abs(at - vec2<i32>(i32(FIELD) / 2)) < vec2<i32>(3));
  return vec4<f32>(next.x, select(next.y, 1.0, fed), 0.0, 1.0);
}
`;

export const BY_PAIR_WGSL = `${REACTION}@group(0) @binding(0) var was: texture_2d<f32>;
@group(0) @binding(1) var now: texture_storage_2d<rgba32float, write>;
@group(0) @binding(2) var latest: texture_2d<f32>;
@compute @workgroup_size(8, 8)
fn advance(@builtin(global_invocation_id) at: vec3<u32>) {
  textureStore(now, at.xy, react(was, vec2<i32>(at.xy)));
}
@fragment
fn shade(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  return unpack4x8unorm(bitcast<u32>(near(latest, vec2<i32>(at.xy)).y));
}`;

/** Each half under two names, since a name is bound one way, and a step for each direction.
 * `home` copies, which is what an odd count ends with. */
export const BY_TURNS_WGSL = `${REACTION}@group(0) @binding(0) var a: texture_2d<f32>;
@group(0) @binding(1) var b: texture_2d<f32>;
@group(0) @binding(2) var into_a: texture_storage_2d<rgba32float, write>;
@group(0) @binding(3) var into_b: texture_storage_2d<rgba32float, write>;
@compute @workgroup_size(8, 8)
fn there(@builtin(global_invocation_id) at: vec3<u32>) {
  textureStore(into_b, at.xy, react(a, vec2<i32>(at.xy)));
}
@compute @workgroup_size(8, 8)
fn back(@builtin(global_invocation_id) at: vec3<u32>) {
  textureStore(into_a, at.xy, react(b, vec2<i32>(at.xy)));
}
@compute @workgroup_size(8, 8)
fn home(@builtin(global_invocation_id) at: vec3<u32>) {
  textureStore(into_a, at.xy, textureLoad(b, at.xy, 0));
}
@fragment
fn shade(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  return unpack4x8unorm(bitcast<u32>(near(a, vec2<i32>(at.xy)).y));
}`;

const size = { width: 'FIELD', height: 'FIELD' } as const;
const groups = { cover: ['FIELD', 'FIELD'] as [string, string] };

const assembled = (id: string, code: string, declared: DeclaredFrame) =>
  assembleFrame(id, declaredFrame(id, code, declared), new Map([[WGSL_DOCUMENT, code]]), new Map());

export const BY_PAIR = assembled('steps-by-pair', BY_PAIR_WGSL, {
  pairs: [{ read: 'was', write: 'now', size, aliases: { write: ['latest'] } }],
  passes: [{ pipeline: 'advance', groups }, { pipeline: 'shade' }],
});

export const BY_TURNS = assembled('steps-by-turns', BY_TURNS_WGSL, {
  textures: [
    { name: 'a', aliases: ['into_a'], size },
    { name: 'b', aliases: ['into_b'], size },
  ],
  passes: [
    { pipeline: 'there', groups },
    { pipeline: 'back', groups },
    { pipeline: 'there', groups },
    { pipeline: 'home', groups },
    { pipeline: 'shade' },
  ],
  repeat: [
    { from: 0, to: 1, count: { uniform: 'u_twos', max: 8, default: 0 } },
    { from: 2, to: 3, count: { uniform: 'u_odd', max: 1, default: 0 } },
  ],
});

/** What `BY_TURNS` is fed to take this many steps. */
export const stepping = (steps: number): Record<string, UniformValue> => ({ u_twos: steps >> 1, u_odd: steps & 1 });
