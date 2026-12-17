// Two uniforms whose names differ by a number, through a translator that numbers every name.
uniform float u_light;
uniform float u_light_2;

[shader("vertex")]
float4 cover(uint which : SV_VertexID) : SV_Position {
    float x = float(int(which & 1u) * 4 - 1);
    float y = float(int(which >> 1u) * 4 - 1);
    return float4(x, y, 0.5, 1.0);
}

[shader("fragment")]
float4 shade() : SV_Target { return float4(u_light, u_light_2, 0.0, 1.0); }
