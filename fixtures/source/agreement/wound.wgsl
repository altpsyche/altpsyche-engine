// Two triangles that each cover the frame, the first wound counter-clockwise and the
// second clockwise, so which of them is drawn says which face was thrown away. The block
// is written with WGSL's short names, which nothing else here is.
struct Wound {
  u_on: f32,
  u_first: vec3f,
  u_second: vec4f,
  u_turn: mat4x4f,
  u_cell: vec2i,
};
@group(0) @binding(0) var<uniform> wound: Wound;
fn corner(which: u32) -> vec4f {
  let x = f32(i32(which & 1u) * 4 - 1);
  let y = f32(i32(which >> 1u) * 4 - 1);
  return wound.u_turn * vec4f(x, y, 0.5, 1.0);
}
@vertex fn first(@builtin(vertex_index) which: u32) -> @builtin(position) vec4f { return corner(which); }
@vertex fn second(@builtin(vertex_index) which: u32) -> @builtin(position) vec4f { return corner(2u - which); }
// Blue is added by the first alone, and only where the card calls it a front.
@fragment fn red(@builtin(front_facing) front: bool) -> @location(0) vec4f {
  let seen = select(vec3f(1.0, 1.0, 0.0), vec3f(1.0), front);
  return vec4f(wound.u_first * seen, 1.0) * wound.u_on;
}
@fragment fn green() -> @location(0) vec4f { return wound.u_second * f32(wound.u_cell.x * wound.u_cell.y); }
