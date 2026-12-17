// A value outside 0 to 1 written by one pass and read by the next.
@group(0) @binding(0) var held: texture_2d<f32>;
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x, y, 0.5, 1.0);
}
@fragment fn write() -> @location(0) vec4<f32> { return vec4<f32>(2.0, -0.5, 0.25, 1.0); }
@fragment fn read(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  let kept = textureLoad(held, vec2<i32>(at.xy), 0);
  return vec4<f32>(kept.r / 4.0, -kept.g, kept.b, 1.0);
}
