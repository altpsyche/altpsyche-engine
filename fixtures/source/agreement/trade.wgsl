// Values that grow out of the frame before, each held by a pair that trades places.
@group(0) @binding(0) var was: texture_2d<f32>;
@group(0) @binding(1) var also: texture_2d<f32>;
struct Two { @location(0) first: vec4<f32>, @location(1) second: vec4<f32> };
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x, y, 0.5, 1.0);
}
@fragment fn one(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  return vec4<f32>(textureLoad(was, vec2<i32>(at.xy), 0).r + 10.0 / 255.0, 0.0, 0.0, 1.0);
}
@fragment fn both(@builtin(position) at: vec4<f32>) -> Two {
  let first = textureLoad(was, vec2<i32>(at.xy), 0).r + 10.0 / 255.0;
  let second = textureLoad(also, vec2<i32>(at.xy), 0).r + 20.0 / 255.0;
  return Two(vec4<f32>(first, 0.0, 0.0, 1.0), vec4<f32>(second, 0.0, 0.0, 1.0));
}
// Drawn where the depth test has to turn it away, so a depth that is not there shows.
@fragment fn spoil() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }
@fragment fn spoil_both() -> Two { return Two(vec4<f32>(1.0), vec4<f32>(1.0)); }
@fragment fn show(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  let first = textureLoad(was, vec2<i32>(at.xy), 0).r;
  return vec4<f32>(first, textureLoad(also, vec2<i32>(at.xy), 0).r, 0.0, 1.0);
}
// One step of a count, for a pass that adds to what it finds.
@fragment fn step() -> @location(0) vec4<f32> { return vec4<f32>(10.0 / 255.0, 0.0, 0.0, 0.0); }
@fragment fn peek(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  return vec4<f32>(textureLoad(was, vec2<i32>(at.xy), 0).r, 0.0, 0.0, 1.0);
}
