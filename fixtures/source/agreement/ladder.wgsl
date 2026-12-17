// The level below the first, which is the average of the whole picture.
@group(0) @binding(0) var held: texture_2d<f32>;
@group(0) @binding(1) var smoothly: sampler;
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x, y, 0.5, 1.0);
}
@fragment fn shade() -> @location(0) vec4<f32> {
  return vec4<f32>(textureSampleLevel(held, smoothly, vec2<f32>(0.5, 0.5), 1.0).rgb, 1.0);
}
