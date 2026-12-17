/**
 * What WebGL 2 can hold a texture or a vertex in, as data (item 31 step 3).
 *
 * `refusal` reads it to name a format the backend has no place for, and
 * `gpu/webgl2-resources.ts` reads the same rows to make the texture, so the two cannot come to
 * disagree about what is drawn. The enums are written by name because `graph/` touches
 * no context: the backend looks each up on the one it holds.
 *
 * **To reverse**, give the backend a table of its own again and drop the reading in
 * `refusal`. **What would change a row** is named beside the row.
 */

/** One colour format as the three enums `texImage2D` takes, and the width of a pixel. */
export interface WebGL2Texture {
  internal: 'R8' | 'RG8' | 'RGBA8' | 'SRGB8_ALPHA8' | 'RGB10_A2' | 'R11F_G11F_B10F' | 'R16F' | 'RG16F' | 'RGBA16F' | 'R32F' | 'RG32F' | 'RGBA32F';
  format: 'RED' | 'RG' | 'RGB' | 'RGBA';
  type: 'UNSIGNED_BYTE' | 'UNSIGNED_INT_2_10_10_10_REV' | 'UNSIGNED_INT_10F_11F_11F_REV' | 'HALF_FLOAT' | 'FLOAT';
}

/**
 * The colour formats this package draws on WebGL 2.
 *
 * Integer formats are left out although WebGL 2 has them. A pass clears one through a
 * call of its own and a shader samples one through another kind of sampler, and WebGPU's
 * side here declares every sampled texture as a float, so neither backend reads one yet.
 * The signed normalised ones are left out because neither API draws into them.
 *
 * `bgra8unorm` is kept as `RGBA8`. A shader names channels and never their order, so the
 * picture is the same, and the order shows only in bytes uploaded from outside, which
 * `refusal` names.
 */
export const WEBGL2_TEXTURES: Partial<Record<GPUTextureFormat, WebGL2Texture>> = {
  r8unorm: { internal: 'R8', format: 'RED', type: 'UNSIGNED_BYTE' },
  rg8unorm: { internal: 'RG8', format: 'RG', type: 'UNSIGNED_BYTE' },
  rgba8unorm: { internal: 'RGBA8', format: 'RGBA', type: 'UNSIGNED_BYTE' },
  'rgba8unorm-srgb': { internal: 'SRGB8_ALPHA8', format: 'RGBA', type: 'UNSIGNED_BYTE' },
  bgra8unorm: { internal: 'RGBA8', format: 'RGBA', type: 'UNSIGNED_BYTE' },
  'bgra8unorm-srgb': { internal: 'SRGB8_ALPHA8', format: 'RGBA', type: 'UNSIGNED_BYTE' },
  rgb10a2unorm: { internal: 'RGB10_A2', format: 'RGBA', type: 'UNSIGNED_INT_2_10_10_10_REV' },
  rg11b10ufloat: { internal: 'R11F_G11F_B10F', format: 'RGB', type: 'UNSIGNED_INT_10F_11F_11F_REV' },
  r16float: { internal: 'R16F', format: 'RED', type: 'HALF_FLOAT' },
  rg16float: { internal: 'RG16F', format: 'RG', type: 'HALF_FLOAT' },
  rgba16float: { internal: 'RGBA16F', format: 'RGBA', type: 'HALF_FLOAT' },
  r32float: { internal: 'R32F', format: 'RED', type: 'FLOAT' },
  rg32float: { internal: 'RG32F', format: 'RG', type: 'FLOAT' },
  rgba32float: { internal: 'RGBA32F', format: 'RGBA', type: 'FLOAT' },
};

/** One depth or stencil format as the renderbuffer WebGL 2 keeps it in. All of them are
 * core there. They are renderbuffers, so no shader can sample one. */
export interface WebGL2Depth {
  internal: 'DEPTH_COMPONENT16' | 'DEPTH_COMPONENT24' | 'DEPTH_COMPONENT32F' | 'DEPTH24_STENCIL8' | 'DEPTH32F_STENCIL8' | 'STENCIL_INDEX8';
  point: 'DEPTH_ATTACHMENT' | 'STENCIL_ATTACHMENT' | 'DEPTH_STENCIL_ATTACHMENT';
}

export const WEBGL2_DEPTHS: Partial<Record<GPUTextureFormat, WebGL2Depth>> = {
  depth16unorm: { internal: 'DEPTH_COMPONENT16', point: 'DEPTH_ATTACHMENT' },
  depth24plus: { internal: 'DEPTH_COMPONENT24', point: 'DEPTH_ATTACHMENT' },
  depth32float: { internal: 'DEPTH_COMPONENT32F', point: 'DEPTH_ATTACHMENT' },
  'depth24plus-stencil8': { internal: 'DEPTH24_STENCIL8', point: 'DEPTH_STENCIL_ATTACHMENT' },
  'depth32float-stencil8': { internal: 'DEPTH32F_STENCIL8', point: 'DEPTH_STENCIL_ATTACHMENT' },
  stencil8: { internal: 'STENCIL_INDEX8', point: 'STENCIL_ATTACHMENT' },
};

/** One vertex attribute as `vertexAttribPointer` takes it. `whole` is an attribute the
 * shader declares as an integer, which goes through `vertexAttribIPointer` instead. */
export interface WebGL2Attribute {
  components: number;
  type: 'BYTE' | 'UNSIGNED_BYTE' | 'SHORT' | 'UNSIGNED_SHORT' | 'INT' | 'UNSIGNED_INT' | 'HALF_FLOAT' | 'FLOAT' | 'UNSIGNED_INT_2_10_10_10_REV';
  normalized: boolean;
  whole: boolean;
}

const TYPES: Record<string, WebGL2Attribute['type']> = {
  snorm8: 'BYTE',
  sint8: 'BYTE',
  unorm8: 'UNSIGNED_BYTE',
  uint8: 'UNSIGNED_BYTE',
  snorm16: 'SHORT',
  sint16: 'SHORT',
  unorm16: 'UNSIGNED_SHORT',
  uint16: 'UNSIGNED_SHORT',
  sint32: 'INT',
  uint32: 'UNSIGNED_INT',
  float16: 'HALF_FLOAT',
  float32: 'FLOAT',
};

/** How WebGL 2 reads a vertex format, or null for the one it has no read for:
 * `unorm8x4-bgra`, whose channels it cannot reorder. The rest are read off the name,
 * which WebGPU spells as a kind, a width and a count. */
export function webgl2Attribute(format: GPUVertexFormat): WebGL2Attribute | null {
  if (format === 'unorm10-10-10-2') {
    return { components: 4, type: 'UNSIGNED_INT_2_10_10_10_REV', normalized: true, whole: false };
  }
  const parts = /^((unorm|snorm|uint|sint|float)(?:8|16|32))(?:x([234]))?$/.exec(format);
  const type = parts && TYPES[parts[1]!];
  if (!parts || !type) return null;
  return {
    components: Number(parts[3] ?? 1),
    type,
    normalized: parts[2] === 'unorm' || parts[2] === 'snorm',
    whole: parts[2] === 'uint' || parts[2] === 'sint',
  };
}
