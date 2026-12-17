#version 300 es
precision highp float;
precision highp int;


struct GlobalParams_0
{
    float u_light_0;
    float u_light_2_0;
};


layout(std140) uniform block_GlobalParams_0
{
    float u_light_0;
    float u_light_2_0;
}globalParams_0;

#line 13 0
layout(location = 0)
out vec4 entryPointParam_shade_0;


#line 13
void main()
{

#line 13
    entryPointParam_shade_0 = vec4(globalParams_0.u_light_0, globalParams_0.u_light_2_0, 0.0, 1.0);

#line 13
    return;
}

