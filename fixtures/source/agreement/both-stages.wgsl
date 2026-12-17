// A slice of a buffer read by both stages of one draw, beside a block they share with the
// frame. A slice with no reach draws nothing, so a vertex stage left on another one shows.
struct Slice { reach: vec4<f32>, tint: vec4<f32> };
struct Lit { u_lit: f32 };
@group(0) @binding(0) var<uniform> lit: Lit;
@group(1) @binding(0) var<uniform> slice: Slice;
@vertex fn place(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x * slice.reach.x, y * slice.reach.x, 0.5, 1.0);
}
@fragment fn shade() -> @location(0) vec4<f32> { return vec4<f32>(slice.tint.rgb * lit.u_lit, 1.0); }
