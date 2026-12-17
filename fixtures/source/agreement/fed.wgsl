// One uniform of each kind a page can feed, under names that differ by a number.
struct Fed {
  u_light: f32,
  u_light_2: f32,
  u_count: i32,
  u_mask: u32,
  u_cell: vec2<i32>,
  u_turn: mat3x3<f32>,
};
@group(0) @binding(0) var<uniform> fed: Fed;
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return vec4<f32>(x, y, 0.5, 1.0);
}
@fragment fn names() -> @location(0) vec4<f32> { return vec4<f32>(fed.u_light, fed.u_light_2, 0.0, 1.0); }
@fragment fn whole() -> @location(0) vec4<f32> {
  return vec4<f32>(f32(fed.u_count + 5) / 10.0, f32(fed.u_mask) / 10.0, f32(fed.u_cell.x * fed.u_cell.y) / 10.0, 1.0);
}
@fragment fn turned() -> @location(0) vec4<f32> { return vec4<f32>(fed.u_turn * vec3<f32>(0.0, 1.0, 0.0), 1.0); }
