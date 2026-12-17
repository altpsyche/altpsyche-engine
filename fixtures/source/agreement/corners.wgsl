// Positions and colours out of a buffer, at a depth of their own.
struct Out { @builtin(position) at: vec4<f32>, @location(0) shade: vec4<f32> };
@vertex fn place(@location(0) at: vec3<f32>, @location(1) shade: vec4<f32>) -> Out {
  var out: Out;
  out.at = vec4<f32>(at, 1.0);
  out.shade = shade;
  return out;
}
@fragment fn shade(seen: Out) -> @location(0) vec4<f32> { return seen.shade; }
