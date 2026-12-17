// One colour, for a frame whose picture is decided by its targets and not its source.
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x, y, 0.5, 1.0);
}
@fragment fn shade() -> @location(0) vec4<f32> { return vec4<f32>(0.5, 0.25, 0.0, 1.0); }
