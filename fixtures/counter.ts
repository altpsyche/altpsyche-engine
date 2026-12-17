/**
 * A frame that counts its own draws in a buffer, so a buffer read back has one right
 * answer: the number of the frame it was read after (item 27).
 *
 * The second word is that number turned over, so a read that starts four bytes in has an
 * answer of its own and a read of zeros is wrong at both.
 */
import type { DeclaredFrame } from '../declare/declared-frame.js';
import { declaredFrame } from '../declare/declared.js';
import { bufferNamed } from '../graph/reading.js';
import { WGSL_DOCUMENT, assembleFrame } from '../toy/frame.js';
import { uniformBlockOf } from '../wgsl-layout.js';

const COUNTER_WGSL = `struct Uniforms { u_time: f32 };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var<storage, read_write> counts: array<u32, 4>;
@compute @workgroup_size(1)
fn plan() {
  counts[0] += 1u;
  counts[1] = ~counts[0];
  counts[2] = u32(uniforms.u_time);
}
@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(0.9, 0.3, 0.2, 1.0); }`;

const counter = (id: string, over: Partial<DeclaredFrame> = {}) =>
  assembleFrame(
    id,
    declaredFrame(id, COUNTER_WGSL, {
      buffers: [{ name: 'counts', bytes: 16 }],
      passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'shade' }],
      ...over,
    }),
    new Map([[WGSL_DOCUMENT, COUNTER_WGSL]]),
    new Map(),
    uniformBlockOf(COUNTER_WGSL)
  );

export const COUNTER = counter('counter');

export const COUNTED = bufferNamed(COUNTER, 'counts');

/**
 * The same count held by two buffers that trade places (item 25). Each frame writes one
 * more than the frame before left, so `NOW` reads the number of frames drawn and `WAS`
 * one less. A pair that stood still reads 1 and 0 for ever.
 *
 * It is also drawn, ten of 255 a frame, through the second name of each half just
 * written: red by the buffer, read in a vertex stage, and green by a pair of textures. A
 * name bound to the wrong half reads ten less.
 */
const TRADED_WGSL = `@group(0) @binding(0) var<storage, read> was: array<u32, 4>;
@group(0) @binding(1) var<storage, read_write> now: array<u32, 4>;
@group(0) @binding(2) var<storage, read> latest: array<u32, 4>;
@group(0) @binding(3) var before: texture_2d<f32>;
@group(0) @binding(4) var after: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(5) var seen: texture_2d<f32>;
@compute @workgroup_size(1)
fn plan() {
  now[0] = was[0] + 1u;
  now[1] = ~now[0];
  textureStore(after, vec2<i32>(0), textureLoad(before, vec2<i32>(0), 0) + vec4<f32>(10.0 / 255.0));
}
struct Placed { @builtin(position) at: vec4<f32>, @location(0) red: f32 };
@vertex
fn place(@builtin(vertex_index) which: u32) -> Placed {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return Placed(vec4<f32>(x, y, 0.5, 1.0), f32(latest[0]) * 10.0 / 255.0);
}
@fragment
fn shade(placed: Placed) -> @location(0) vec4<f32> {
  return vec4<f32>(placed.red, textureLoad(seen, vec2<i32>(0), 0).g, 0.0, 1.0);
}`;

export const TRADED = assembleFrame(
  'traded-counter',
  declaredFrame('traded-counter', TRADED_WGSL, {
    pairs: [
      { read: 'was', write: 'now', bytes: 16, aliases: { write: ['latest'] } },
      { read: 'before', write: 'after', size: { width: 1, height: 1 }, aliases: { write: ['seen'] } },
    ],
    passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'shade', vertex: 'place', vertices: 3 }],
  }),
  new Map([[WGSL_DOCUMENT, TRADED_WGSL]]),
  new Map()
);

export const WAS = bufferNamed(TRADED, 'was');
export const NOW = bufferNamed(TRADED, 'now');

/** The counter going round a number of times a frame that the frame is fed (item 26). The
 * shader does not declare `u_steps`, since a count is the frame's and need not be read. */
export const ROUND = counter('counter-round', {
  repeat: [{ from: 0, to: 0, count: { uniform: 'u_steps', max: 8, default: 5 } }],
});

/** Nine storage buffers in one stage, one more than a device has where nobody asked for
 * more (item 32). The first counts the frames by way of all the others. */
const ALSO = [1, 2, 3, 4, 5, 6, 7, 8];
const NINE_WGSL = `${[0, ...ALSO].map((at) => `@group(0) @binding(${at}) var<storage, read_write> b${at}: array<u32, 4>;`).join('\n')}
@compute @workgroup_size(1)
fn plan() {
  ${ALSO.map((at) => `b${at}[0] += 1u;`).join(' ')}
  b0[0] = (${ALSO.map((at) => `b${at}[0]`).join(' + ')}) / 8u;
}
@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(0.9, 0.3, 0.2, 1.0); }`;

export const NINE = assembleFrame(
  'nine-buffers',
  declaredFrame('nine-buffers', NINE_WGSL, {
    buffers: [0, ...ALSO].map((at) => ({ name: `b${at}`, bytes: 16 })),
    passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'shade' }],
  }),
  new Map([[WGSL_DOCUMENT, NINE_WGSL]]),
  new Map()
);

export const FIRST = bufferNamed(NINE, 'b0');

/** A dispatch that reads a list it is handed, whatever length that is (item 35 step 5). It
 * leaves how many dispatches this buffer has held, how long the shader says the list is and
 * the list's sum, so a program made again, a length bound wrong and contents left behind each
 * show in a word of their own. */
const TALLY_WGSL = `@group(0) @binding(0) var<storage, read> list: array<u32>;
@group(0) @binding(1) var<storage, read_write> tally: array<u32, 4>;
@compute @workgroup_size(1)
fn plan() {
  tally[0] += 1u;
  tally[1] = arrayLength(&list);
  tally[2] = 0u;
  for (var at = 0u; at < arrayLength(&list); at++) { tally[2] += list[at]; }
}
@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(0.9, 0.3, 0.2, 1.0); }`;

export const TALLY = assembleFrame(
  'tallied-list',
  declaredFrame('tallied-list', TALLY_WGSL, {
    buffers: [{ name: 'list', bytes: 16 }, { name: 'tally', bytes: 16 }],
    passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'shade' }],
  }),
  new Map([[WGSL_DOCUMENT, TALLY_WGSL]]),
  new Map()
);

export const LIST = bufferNamed(TALLY, 'list');
export const TALLIED = bufferNamed(TALLY, 'tally');
