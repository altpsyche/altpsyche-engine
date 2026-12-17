/**
 * A frame that counts its own draws in a buffer, so a buffer read back has one right
 * answer: the number of the frame it was read after (item 27).
 *
 * The second word is that number turned over, so a read that starts four bytes in has an
 * answer of its own and a read of zeros is wrong at both.
 */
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

export const COUNTER = assembleFrame(
  'counter',
  declaredFrame('counter', COUNTER_WGSL, {
    buffers: [{ name: 'counts', bytes: 16 }],
    passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'shade' }],
  }),
  new Map([[WGSL_DOCUMENT, COUNTER_WGSL]]),
  new Map(),
  uniformBlockOf(COUNTER_WGSL)
);

export const COUNTED = bufferNamed(COUNTER, 'counts');

/**
 * The same count held by two buffers that trade places (item 25). Each frame writes one
 * more than the frame before left, so `NOW` reads the number of frames drawn and `WAS`
 * one less. A pair that stood still reads 1 and 0 for ever.
 */
const TRADED_WGSL = `@group(0) @binding(0) var<storage, read> was: array<u32, 4>;
@group(0) @binding(1) var<storage, read_write> now: array<u32, 4>;
@compute @workgroup_size(1)
fn plan() {
  now[0] = was[0] + 1u;
  now[1] = ~now[0];
}
@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(0.2, 0.3, 0.9, 1.0); }`;

export const TRADED = assembleFrame(
  'traded-counter',
  declaredFrame('traded-counter', TRADED_WGSL, {
    pairs: [{ read: 'was', write: 'now', bytes: 16 }],
    passes: [{ pipeline: 'plan', groups: [1, 1, 1] }, { pipeline: 'shade' }],
  }),
  new Map([[WGSL_DOCUMENT, TRADED_WGSL]]),
  new Map()
);

export const WAS = bufferNamed(TRADED, 'was');
export const NOW = bufferNamed(TRADED, 'now');
