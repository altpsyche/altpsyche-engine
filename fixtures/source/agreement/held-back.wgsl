// Draws everywhere or nowhere, so the second draw shows what the first one left.
struct Fed { u_on: f32 };
@group(0) @binding(0) var<uniform> fed: Fed;
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x, y, 0.5, 1.0);
}
@fragment fn shade() -> @location(0) vec4<f32> {
  if (fed.u_on < 0.5) { discard; }
  return vec4<f32>(1.0, 0.5, 0.25, 1.0);
}
