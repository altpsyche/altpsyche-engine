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
