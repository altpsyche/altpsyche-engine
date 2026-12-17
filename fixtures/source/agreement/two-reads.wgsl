// Two pictures through two samplers, read halfway between two pixels: the nearest one
// gives a pixel and the smooth one gives their mix.
@group(0) @binding(0) var first: texture_2d<f32>;
@group(0) @binding(1) var second: texture_2d<f32>;
@group(0) @binding(2) var smoothly: sampler;
@group(0) @binding(3) var nearest: sampler;
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x, y, 0.5, 1.0);
}
@fragment fn shade() -> @location(0) vec4<f32> {
  let a = textureSample(first, smoothly, vec2<f32>(0.5, 0.5));
  let b = textureSample(second, nearest, vec2<f32>(0.45, 0.5));
  return vec4<f32>(a.r, b.g, b.b, 1.0);
}
