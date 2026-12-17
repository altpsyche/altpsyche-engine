struct GlobalParams_std140_0
{
    @align(16) u_light_0 : f32,
    @align(4) u_light_2_0 : f32,
};

@binding(0) @group(0) var<uniform> globalParams_0 : GlobalParams_std140_0;
struct vertexOutput_0
{
    @builtin(position) output_0 : vec4<f32>,
};

@vertex
fn cover(@builtin(vertex_index) which_0 : u32) -> vertexOutput_0
{
    var _S1 : vertexOutput_0 = vertexOutput_0( vec4<f32>(f32(i32((which_0 & (u32(1)))) * i32(4) - i32(1)), f32(i32((which_0 >> (u32(1)))) * i32(4) - i32(1)), 0.5f, 1.0f) );
    return _S1;
}

struct pixelOutput_0
{
    @location(0) output_1 : vec4<f32>,
};

@fragment
fn shade() -> pixelOutput_0
{
    var _S2 : pixelOutput_0 = pixelOutput_0( vec4<f32>(globalParams_0.u_light_0, globalParams_0.u_light_2_0, 0.0f, 1.0f) );
    return _S2;
}

