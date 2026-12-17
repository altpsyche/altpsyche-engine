/**
 * The WebGL 2 backend.
 *
 * WebGL 2 rather than WebGL 1, and that is forced rather than preferred: a
 * compiler gathers every uniform into one block and WebGL 1 has no uniform
 * blocks at all. Nothing that runs today needs WebGL 1 either, since the
 * capability probe has always asked for `webgl2` first and recorded the answer
 * without anything reading it.
 *
 * `preserveDrawingBuffer` is deliberately off. It makes the browser keep every
 * finished frame in case something reads it back later, which costs a copy per
 * frame on every reader's device so that a build script can screenshot after the
 * fact. A caller that wants pixels draws and reads in the same step instead.
 */
import type {
  Backend,
  BindingSpec,
  DeviceReport,
  FrameTraffic,
  FrameGraph,
  GlslRenderSource,
  PipelineSpec,
  RenderPipelineSpec,
  SamplerResource,
  ScissorRect,
  StencilMode,
  TextureResource,
  UniformValue,
} from '../graph/types.js';
import {
  STENCIL_STATES,
  drawsCorners,
  drawsIndirectly,
  isRenderPass,
  perDrawBinding,
  resourceOf,
} from '../graph/types.js';
import type { RendererOptions } from './renderer.js';
import type { BufferHandle, ResourceHandle, TextureHandle, VertexHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { passOrder, repeatCounts } from '../graph/repeats.js';
import { turnsOf } from '../graph/turns.js';

/** The blend one pass draws under, in the card's own fields (item 11). One state
 * for the whole pass rather than one per target: WebGL 2 has a single blend state
 * for every draw buffer at once, and a pass whose targets name different blends
 * needs the `per-target-blend` capability this backend has not got. */
interface PassPlanBlend {
  colour: { op: number; src: number; dst: number };
  alpha: { op: number; src: number; dst: number };
  constant?: [number, number, number, number];
}
import { Arena } from '../resource/arena.js';
import { refillBuffers } from '../resource/refill.js';
import type { Handle } from '../resource/arena.js';
import type { WebGL2Texture } from '../graph/webgl2-formats.js';
import type { GL2Geometry, GL2PerDraw } from '../submit/gl2.js';
import { drawGL2Frame } from '../submit/gl2.js';
import { PipelineCache, pipelineStructureOf } from '../pipeline/cache.js';
import { FRAME_CLEAR } from '../graph/attachments.js';
import { readsOf, sizeAt, followsFrame } from '../graph/refs.js';
import { WEBGL2_DEPTHS, WEBGL2_TEXTURES, webgl2Attribute } from '../graph/webgl2-formats.js';
import { validate } from '../graph/validate.js';
import { blockWords, writeUniform } from '../graph/uniforms.js';

/** A single triangle covering the frame. Two triangles would draw the diagonal
 * twice, and there is no geometry here beyond filling the screen. */
const FULLSCREEN_TRIANGLE = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

/**
 * The GL draw mode a declared `topology` steps the vertices through (item 83),
 * so the WebGL 2 backend draws the shape the geometry declares rather than a
 * triangle list of whatever it was handed. WebGPU passes `topology` straight to
 * the pipeline (`primitive.topology`, [gpu/webgpu.ts](./webgpu.ts)); this is
 * WebGL 2's side of the same fact, and every member of `GPUPrimitiveTopology`
 * maps to one GL constant, so there is nothing this backend refuses here. The
 * `default` throws by name rather than silently drawing triangles, which is the
 * refusal the item allows for a topology this backend could not draw — a guard
 * that only fires if the union grows a member with no GL mode.
 */
function modeOfTopology(gl: WebGL2RenderingContext, topology: GPUPrimitiveTopology, frameId: string | undefined, geometryIndex: number): number {
  switch (topology) {
    case 'point-list':
      return gl.POINTS;
    case 'line-list':
      return gl.LINES;
    case 'line-strip':
      return gl.LINE_STRIP;
    case 'triangle-list':
      return gl.TRIANGLES;
    case 'triangle-strip':
      return gl.TRIANGLE_STRIP;
    default:
      throw new Error(`the geometry ${geometryIndex} on "${frameId}" declares topology "${topology as string}", which this backend does not draw`);
  }
}

/** The pair an sRGB picture is shown through: the three corners worked out from the vertex
 * number, and the texel under each pixel encoded the way the format stores it. */
const ENCODE_VERTEX = `#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID & 1) * 4 - 1), float((gl_VertexID >> 1) * 4 - 1), 0.0, 1.0); }`;
const ENCODE_FRAGMENT = `#version 300 es
precision highp float;
uniform highp sampler2D u_shown;
uniform vec2 u_scale;
out vec4 stored;
void main() {
  vec4 light = texelFetch(u_shown, ivec2(gl_FragCoord.xy * u_scale), 0);
  stored = vec4(mix(light.rgb * 12.92, 1.055 * pow(light.rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, light.rgb)), light.a);
}`;

/** A texture's contents in the array WebGL asks for with each type. The bytes are copied
 * only where they start off the boundary that array needs. */
function viewOf(type: WebGL2Texture['type'], bytes: Uint8Array<ArrayBuffer>): ArrayBufferView<ArrayBuffer> {
  if (type === 'UNSIGNED_BYTE') return bytes;
  const Kind = type === 'FLOAT' ? Float32Array : type === 'HALF_FLOAT' ? Uint16Array : Uint32Array;
  const held = bytes.byteOffset % Kind.BYTES_PER_ELEMENT === 0 ? bytes : bytes.slice();
  return new Kind(held.buffer, held.byteOffset, held.byteLength / Kind.BYTES_PER_ELEMENT);
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('the context refused to make a shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log ?? 'the shader failed to compile and the driver said nothing');
  }
  return shader;
}

/** Takes a resource the build just made under the program's ownership: how it is freed
 * is recorded in the same call that makes it. */
type Own = <T>(arena: Arena<T>, make: () => T) => Handle;

/**
 * Runs the build of one program, and frees what the build had made where it throws.
 *
 * A caller is handed no program by a build that threw, so nothing outside the build can
 * free its textures, and an editor compiling on every keystroke kept a frame's targets
 * for each refusal (item 29). The frees are the list `dispose` runs as well, so a
 * resource one of the two gives back the other does too.
 *
 * `release` empties the list, so a second dispose frees nothing twice. **To reverse**:
 * call the build directly and have `dispose` name each resource. **What would change the
 * answer**: a backend that could refuse a frame before making anything for it, which
 * needs the compiler's answer first and a driver gives that only by compiling.
 */
function freeingOnThrow<P>(build: (own: Own, frees: (() => void)[], release: () => void) => P): P {
  const frees: (() => void)[] = [];
  const release = () => {
    for (const free of frees.splice(0)) free();
  };
  const own: Own = (arena, make) => {
    const handle = arena.allocate(make);
    frees.push(() => arena.free(handle));
    return handle;
  };
  try {
    return build(own, frees, release);
  } catch (cause) {
    release();
    throw cause;
  }
}

/** The block binding point the frame's one shared uniform block is bound to, where
 * `setUniforms` writes its buffer; the point a per-draw slice's block is bound to,
 * where each draw binds one record's range (item 27); and the first point a
 * read-only storage buffer's block is bound to (item 92), where a whole buffer is
 * bound once per pass. GLSL ES 3.00 declares no binding number for a block — the
 * linked program answers with a block index — so the points are assigned here
 * rather than read off the source. Storage points run upward from their base, one
 * per read-only buffer a pipeline binds; they start above the per-draw point so a
 * pipeline that somehow bound both would not collide, though no frame does. */
const SHARED_POINT = 0;
const PER_DRAW_POINT = 1;
const STORAGE_POINT_BASE = 2;

/** One uniform block a pipeline binds that is not the shared block: the member-name
 * tag the build's GLSL qualifies it with (`_group_G_binding_B`, the binding's own
 * group and binding), and the point this backend binds it to. A per-draw slice
 * (item 27) and each read-only storage buffer (item 92) arrive as one of these, so
 * `resolveBlocks` can tell every non-shared block from the shared one and from
 * each other by the tag its members carry. */
interface TaggedBlock {
  tag: string;
  point: number;
}

/**
 * The frame's shared uniform block resolved off the linked program, and every
 * tagged block — a per-draw slice (item 27), a read-only storage buffer (item 92) —
 * bound beside it to the point it was assigned.
 *
 * The driver decides where each block's members sit and which block index each is,
 * so guessing from the declaration order produces a frame that renders and is
 * wrong. A pipeline binding tagged blocks links them beside the frame's shared
 * uniforms, and they are told apart by the member name the build's GLSL carries: a
 * block whose member is qualified with a binding's `_group_G_binding_B` is that
 * binding's block. Each block is bound to its own point, and the shared block's
 * members alone become the layout `setUniforms` writes, so a tagged member cannot
 * land in the buffer the frame's values fill.
 */
function resolveBlocks(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  tagged: readonly TaggedBlock[],
  translated: boolean
): { layout: Map<string, Placed> | null; size: number } {
  const blocks = gl.getProgramParameter(program, gl.ACTIVE_UNIFORM_BLOCKS) as number;
  if (blocks === 0) return { layout: null, size: 0 };
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  const indices = Array.from({ length: count }, (_, i) => i);
  const names = indices.map((i) => gl.getActiveUniform(program, i)?.name ?? '');
  const offsets = (gl.getActiveUniforms(program, indices, gl.UNIFORM_OFFSET) as number[]) ?? [];
  const blockOf = (gl.getActiveUniforms(program, indices, gl.UNIFORM_BLOCK_INDEX) as number[]) ?? [];
  // Each tagged block is the one holding a member whose name carries that binding's
  // tag, bound to the point the binding was assigned. GLSL ES 3.00 has no binding
  // qualifier, so each block is told its point here.
  const taggedBlocks = new Set<number>();
  for (const { tag, point } of tagged) {
    // The whole number, so binding 1 does not answer to binding 10's block.
    const carries = new RegExp(`${tag}(?!\\d)`);
    for (let i = 0; i < count; i++) {
      if ((blockOf[i] ?? -1) >= 0 && carries.test(names[i] ?? '')) {
        const block = blockOf[i] as number;
        gl.uniformBlockBinding(program, block, point);
        taggedBlocks.add(block);
        break;
      }
    }
  }
  // The shared block is any block none of the tags claimed. A frame with no tagged
  // block — a plain fullscreen toy — has only this one.
  let sharedBlock = -1;
  for (let i = 0; i < count; i++) {
    const block = blockOf[i] ?? -1;
    if (block >= 0 && !taggedBlocks.has(block)) {
      sharedBlock = block;
      break;
    }
  }
  if (sharedBlock >= 0) gl.uniformBlockBinding(program, sharedBlock, SHARED_POINT);
  let layout: Map<string, Placed> | null = null;
  let size = 0;
  if (sharedBlock >= 0) {
    layout = new Map();
    const types = gl.getActiveUniforms(program, indices, gl.UNIFORM_TYPE) as number[];
    for (let i = 0; i < count; i++) {
      // A member not in the shared block, or one the driver did not place (-1), is
      // not a value `setUniforms` writes into the shared buffer.
      if (blockOf[i] !== sharedBlock) continue;
      const offset = offsets[i];
      if (offset !== undefined && offset >= 0) {
        // A member keeps the name its source gave it. The one exception is the
        // translator's own mark, an underscore after a name that ends in a digit or
        // that GLSL keeps for itself, which a translated frame's caller never wrote.
        // A number used to be dropped from every name, so `u_light_2` was written into
        // `u_light` (item 31 step 4). **To reverse**, drop it again. **What would change
        // the answer**: a translator that numbers its names, whose frames would say so.
        const member = (names[i] as string).replace(/^.*\./, '');
        layout.set(translated ? member.replace(/_$/, '') : member, { at: offset / 4, type: typeName(gl, types[i]) });
      }
    }
    size = gl.getActiveUniformBlockParameter(program, sharedBlock, gl.UNIFORM_BLOCK_DATA_SIZE) as number;
  }
  return { layout, size };
}

/** Where one member of the shared block sits, in words, and what the shader declared it
 * as. The type is the linked program's answer, because a value's own shape cannot say:
 * 3 is 3 whether the shader wants a float or an integer. */
interface Placed {
  at: number;
  type: string;
}

/** A uniform outside every block, which a GLSL source may declare and WGSL cannot. */
interface Loose {
  location: WebGLUniformLocation;
  type: string;
}

/** A uniform's type in the words `reflect` answers in, off the number the context gives. */
function typeName(gl: WebGL2RenderingContext, type: number | undefined): string {
  switch (type) {
    case gl.FLOAT_VEC2: return 'vec2';
    case gl.FLOAT_VEC3: return 'vec3';
    case gl.FLOAT_VEC4: return 'vec4';
    case gl.INT: return 'int';
    case gl.INT_VEC2: return 'ivec2';
    case gl.INT_VEC3: return 'ivec3';
    case gl.INT_VEC4: return 'ivec4';
    case gl.UNSIGNED_INT: return 'uint';
    case gl.UNSIGNED_INT_VEC2: return 'uvec2';
    case gl.UNSIGNED_INT_VEC3: return 'uvec3';
    case gl.UNSIGNED_INT_VEC4: return 'uvec4';
    case gl.BOOL: return 'bool';
    case gl.FLOAT_MAT2: return 'mat2';
    case gl.FLOAT_MAT3: return 'mat3';
    case gl.FLOAT_MAT4: return 'mat4';
    default: return 'float';
  }
}

/** Every loose uniform a linked program kept, by name. An array is under the name its
 * source gives it, without the `[0]` the context adds. */
function looseUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Map<string, Loose> {
  const found = new Map<string, Loose>();
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const uniform = gl.getActiveUniform(program, i);
    // A block's member has no location, so this is also what leaves those out.
    const location = uniform && gl.getUniformLocation(program, uniform.name);
    if (location) found.set(uniform.name.replace(/\[0\]$/, ''), { location, type: typeName(gl, uniform.type) });
  }
  return found;
}

/** Hands one loose uniform its value through the call its type has. The context refuses
 * any other call and leaves the uniform at what it was. */
function setLoose(gl: WebGL2RenderingContext, { location, type }: Loose, value: UniformValue): void {
  if (!Array.isArray(value)) {
    if (type === 'int' || type === 'bool') gl.uniform1i(location, value);
    else if (type === 'uint') gl.uniform1ui(location, value);
    else gl.uniform1f(location, value);
    return;
  }
  switch (type) {
    case 'vec2': return gl.uniform2fv(location, value);
    case 'vec3': return gl.uniform3fv(location, value);
    case 'vec4': return gl.uniform4fv(location, value);
    case 'int': return gl.uniform1iv(location, value);
    case 'ivec2': return gl.uniform2iv(location, value);
    case 'ivec3': return gl.uniform3iv(location, value);
    case 'ivec4': return gl.uniform4iv(location, value);
    case 'uint': return gl.uniform1uiv(location, value);
    case 'uvec2': return gl.uniform2uiv(location, value);
    case 'uvec3': return gl.uniform3uiv(location, value);
    case 'uvec4': return gl.uniform4uiv(location, value);
    case 'mat2': return gl.uniformMatrix2fv(location, false, value);
    case 'mat3': return gl.uniformMatrix3fv(location, false, value);
    case 'mat4': return gl.uniformMatrix4fv(location, false, value);
    default: return gl.uniform1fv(location, value);
  }
}

/** The read-only storage buffers a render pipeline binds (item 92): each binding
 * that names a `buffer` resource and is not a per-draw slice, paired with the
 * `_group_G_binding_B` tag its block carries and the point this backend binds it
 * to. A scene pipeline binds two — its per-object records and the shared views —
 * so the points run from `STORAGE_POINT_BASE` in binding order. Pure over the
 * frame, so the compile step and the draw step derive the same points from it. */
function storageBindings(
  spec: RenderPipelineSpec,
  frame: FrameGraph
): { resource: number; tag: TaggedBlock }[] {
  const out: { resource: number; tag: TaggedBlock }[] = [];
  for (const binding of spec.bindings) {
    if (binding.perDraw !== undefined) continue;
    const index = indexOf(binding.resource);
    const resource = frame.resources[index];
    if (resource?.kind !== 'buffer') continue;
    out.push({
      resource: index,
      tag: { tag: `_group_${binding.group}_binding_${binding.binding}`, point: STORAGE_POINT_BASE + out.length },
    });
  }
  return out;
}

/** The ceilings this report reads, by the names the specification gives them.
 * WebGL has nothing to enumerate the way WebGPU does: every ceiling is a name a
 * caller has to ask for, so the list is the question and what the gate prints
 * beside it is the answer. A name this context does not carry is left out rather
 * than reported as a zero, which would read as a device that can do nothing.
 *
 * They are read through the context by name rather than by number, so nothing
 * here depends on a hexadecimal value being transcribed correctly. */
const CEILINGS = [
  'MAX_TEXTURE_SIZE',
  'MAX_3D_TEXTURE_SIZE',
  'MAX_ARRAY_TEXTURE_LAYERS',
  'MAX_CUBE_MAP_TEXTURE_SIZE',
  'MAX_RENDERBUFFER_SIZE',
  'MAX_COLOR_ATTACHMENTS',
  'MAX_DRAW_BUFFERS',
  'MAX_SAMPLES',
  'MAX_VERTEX_ATTRIBS',
  'MAX_TEXTURE_IMAGE_UNITS',
  'MAX_VERTEX_TEXTURE_IMAGE_UNITS',
  'MAX_UNIFORM_BUFFER_BINDINGS',
  'MAX_UNIFORM_BLOCK_SIZE',
  'MAX_VERTEX_UNIFORM_COMPONENTS',
  'MAX_FRAGMENT_UNIFORM_COMPONENTS',
  'MAX_VARYING_COMPONENTS',
  'MAX_ELEMENTS_INDICES',
  'MAX_ELEMENTS_VERTICES',
  'UNIFORM_BUFFER_OFFSET_ALIGNMENT',
];

export function createWebGL2Backend(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  { pixelsOnly = false }: Pick<RendererOptions, 'pixelsOnly'> = {}
): Backend | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false }) as WebGL2RenderingContext | null;
  if (!gl) return null;

  // WebGL gives a context an extension only once it is asked for by name, and
  // `gpu/select.ts` reads `float-target` and `float-blend` off the list of what it could
  // have. Asking here is what makes that answer true. A context with none of them
  // answers null and draws everything else.
  for (const name of ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear']) gl.getExtension(name);

  // One arena for the backend's whole life. Every buffer this backend allocates —
  // the quad it shares across programs, the uniform block each program owns, the
  // per-draw slices (item 27) and the read-only storage buffers (item 92) — is
  // allocated and freed through here, so a handle to a deleted buffer is caught
  // rather than naming whatever the context hands back next.
  const arena = new Arena<WebGLBuffer>((buffer) => gl.deleteBuffer(buffer));

  const quadHandle = arena.allocate(() => gl.createBuffer() as WebGLBuffer);
  const quad = arena.resolve(quadHandle);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_TRIANGLE, gl.STATIC_DRAW);
  arena.wrote(FULLSCREEN_TRIANGLE.byteLength);

  // A depth or a stencil is kept in a renderbuffer rather than a sampled texture,
  // since nothing here reads one between its pixels (item 48). The rows are
  // `graph/webgl2-formats.ts`'s, which `refusal` reads too, and a colour format has none.
  const depthStencilOf = (format: GPUTextureFormat) => {
    const row = WEBGL2_DEPTHS[format];
    if (!row) return null;
    return {
      internal: gl[row.internal],
      point: gl[row.point],
      depth: format.startsWith('depth'),
      stencil: format.includes('stencil'),
    };
  };

  /** The three enums a colour format comes to on this context. `graph/webgl2-formats.ts`
   * holds the rows and `refusal` names a format outside them, so the throw is reached by
   * a caller that skipped it. */
  const colourOf = (frame: FrameGraph, index: number, format: GPUTextureFormat) => {
    const row = WEBGL2_TEXTURES[format];
    if (!row) throw new Error(`the frame for "${frame.id}" keeps resource ${index} in ${format}, which this backend has no texture for`);
    return { internal: gl[row.internal], format: gl[row.format], type: gl[row.type], view: row.type };
  };

  // The comparison a depth test runs, by the name §8's `compare` gives it: a
  // fragment nearer than what is already there passes `less`, and so on. WebGPU
  // reads these names straight through; WebGL 2 wants the card's own enum.
  const COMPARE: Record<string, number> = {
    never: gl.NEVER,
    less: gl.LESS,
    equal: gl.EQUAL,
    'less-equal': gl.LEQUAL,
    greater: gl.GREATER,
    'not-equal': gl.NOTEQUAL,
    'greater-equal': gl.GEQUAL,
    always: gl.ALWAYS,
  };

  // What a stencil mode does to the mask, in the card's own enums, translated
  // from the one table in `graph/types.ts` that says what a mode means (item 2).
  // This backend kept its own copy of that meaning until then, with a comment
  // asserting the WebGPU backend's table agreed with it; the assertion was false
  // — the reference was `0xff` here and `1` there — and each backend being
  // self-consistent is why both drew the same picture and no gate could see it.
  // Only the enums are this file's business now, and `graph/` owns the meaning.
  const STENCIL_OP: Record<GPUStencilOperation, number> = {
    keep: gl.KEEP,
    zero: gl.ZERO,
    replace: gl.REPLACE,
    invert: gl.INVERT,
    'increment-clamp': gl.INCR,
    'decrement-clamp': gl.DECR,
    'increment-wrap': gl.INCR_WRAP,
    'decrement-wrap': gl.DECR_WRAP,
  };

  /** One face's state in the card's own enums. The two faces are translated
   * separately and spent through `stencilFuncSeparate` and `stencilOpSeparate`,
   * because `count` gives the front and the back opposite operations and the
   * single-face `stencilFunc` and `stencilOp` set both at once. */
  const stencilFace = (face: GPUStencilFaceState): { func: number; fail: number; zfail: number; zpass: number } => ({
    func: COMPARE[face.compare ?? 'always'] as number,
    fail: STENCIL_OP[face.failOp ?? 'keep'] as number,
    zfail: STENCIL_OP[face.depthFailOp ?? 'keep'] as number,
    zpass: STENCIL_OP[face.passOp ?? 'keep'] as number,
  });

  /**
   * `GPUBlendState` in the card's own fields (item 11).
   *
   * **This backend applied no blend at all until item 11**, and could always have
   * done so: `blendFuncSeparate`, `blendEquationSeparate` and `blendColor` are core
   * WebGL 2. The word `blend` appeared nowhere in this file, so a pipeline naming
   * `targets[].blend` drew it on WebGPU and drew it unblended here, with nothing in
   * the data saying the two differed and `refusal` returning null for both.
   *
   * The mapping is direct for every factor but the `src1` family, which reads a
   * fragment stage's second output and which GLSL ES 3.00 has none of. Those four
   * are the `dual-source-blend` capability instead, refused by name before a
   * pipeline is built, so nothing here has to have an answer for them.
   *
   * The two `undefined` arms are WebGPU's own defaults for a `GPUBlendComponent`:
   * `add` for the operation, `one` for the source factor and `zero` for the
   * destination. They are written out rather than left to the card, because a
   * component that names only its operation must still blend the way WebGPU says
   * and GL's own defaults are not the same numbers.
   */
  const BLEND_OP: Record<string, number> = {
    add: gl.FUNC_ADD,
    subtract: gl.FUNC_SUBTRACT,
    'reverse-subtract': gl.FUNC_REVERSE_SUBTRACT,
    min: gl.MIN,
    max: gl.MAX,
  };
  const BLEND_FACTOR: Record<string, number> = {
    zero: gl.ZERO,
    one: gl.ONE,
    src: gl.SRC_COLOR,
    'one-minus-src': gl.ONE_MINUS_SRC_COLOR,
    'src-alpha': gl.SRC_ALPHA,
    'one-minus-src-alpha': gl.ONE_MINUS_SRC_ALPHA,
    dst: gl.DST_COLOR,
    'one-minus-dst': gl.ONE_MINUS_DST_COLOR,
    'dst-alpha': gl.DST_ALPHA,
    'one-minus-dst-alpha': gl.ONE_MINUS_DST_ALPHA,
    'src-alpha-saturated': gl.SRC_ALPHA_SATURATE,
    constant: gl.CONSTANT_COLOR,
    'one-minus-constant': gl.ONE_MINUS_CONSTANT_COLOR,
  };
  /** One `GPUBlendComponent` as the three numbers a card takes, with WebGPU's own
   * defaults filled in for whatever the component left out. */
  const blendPart = (part: GPUBlendComponent | undefined) => ({
    op: BLEND_OP[part?.operation ?? 'add'] as number,
    src: BLEND_FACTOR[part?.srcFactor ?? 'one'] as number,
    dst: BLEND_FACTOR[part?.dstFactor ?? 'zero'] as number,
  });

  /** The blend one render pipeline draws under, or null where it names none. The
   * first target's, since a pass whose targets disagree needs `per-target-blend`
   * and is refused before it reaches here. A `constant` colour is carried only
   * where some factor actually reads one, so a card is not told a colour nothing
   * uses. */
  const blendOf = (spec: PipelineSpec): PassPlanBlend | null => {
    if (spec.kind !== 'render') return null;
    // A pass whose targets do not all draw under the same blend cannot be drawn
    // here, and this is the backstop rather than the load-bearing refusal: the
    // capability is `per-target-blend`, `refusal()` names it before any backend is
    // built, and `impliedCapabilities` reads it off the pipeline so a caller never
    // has to declare it. **A target naming no blend counts**, because a colour
    // written straight in is a different state from one mixed with what was there,
    // and `gl.enable(BLEND)` covers every draw buffer at once. Reached only by a
    // caller that took this backend directly and skipped `resolve`.
    const states = new Set((spec.targets ?? []).map((target) => JSON.stringify(target.blend ?? null)));
    if (states.size > 1) {
      throw new Error(
        `a pass draws its ${spec.targets!.length} colours under different blends, and WebGL 2 has one blend state for all of them`
      );
    }
    const blend = spec.targets?.find((target) => target.blend !== undefined)?.blend;
    if (!blend) return null;
    const reads = [blend.color?.srcFactor, blend.color?.dstFactor, blend.alpha?.srcFactor, blend.alpha?.dstFactor];
    const usesConstant = reads.some((factor) => factor === 'constant' || factor === 'one-minus-constant');
    return {
      colour: blendPart(blend.color),
      alpha: blendPart(blend.alpha),
      ...(usesConstant ? { constant: [0, 0, 0, 0] as [number, number, number, number] } : {}),
    };
  };

  /** The face one pipeline throws away, or null where it draws both (item 33). */
  const cullOf = (spec: PipelineSpec): number | null => {
    if (spec.kind !== 'render' || spec.cullMode === undefined || spec.cullMode === 'none') return null;
    return spec.cullMode === 'front' ? gl.FRONT : gl.BACK;
  };

  let width = canvas.width;
  let height = canvas.height;

  /**
   * The colour target every frame lands in, and the blit that puts it on the
   * screen — the presentation step this backend owns (item 20, decided 2026-09-12).
   *
   * **A pass naming no colour target used to draw the default framebuffer
   * directly and now draws this**, and the last thing `draw` does is blit this
   * onto the canvas. Nothing in the frame reaches the canvas any other way: a
   * frame that presents a texture blits it into here rather than onto the canvas,
   * so `readPixels` has one source whatever the frame did.
   *
   * **Why a backend that draws into the caller's canvas needs one anyway.** The
   * two backends disagree about `@builtin(position)` — WebGPU counts its y from
   * the top of the target and `gl_FragCoord` counts from the bottom — and the fix
   * the specification names for OpenGL is to negate y in the vertex stage and
   * invert the winding, which lands the whole pipeline in WebGPU's orientation.
   * Two attempts on 2026-09-12 proved that is the only fix that leaves render-to-
   * texture and the coordinate agreeing with each other, and that it cannot work
   * while the canvas is drawn directly: a WebGL canvas displays its default
   * framebuffer bottom row first and there is no step in between to turn the
   * picture back over. wgpu and ANGLE both do this flip and both own a
   * presentation step; this is that step. The flip itself is the step after this
   * one, which is why nothing here turns anything over yet.
   *
   * **Always, not only for a frame that needed translating.** Measured on an RTX
   * 5080 at 800x600, 200 frames a round over five interleaved rounds: 0.0020 ms a
   * frame straight to the canvas, 0.0125 offscreen and copied, 0.0148 offscreen
   * and copied turned over. Against the same gate's 1.10-1.30 ms scene frame that
   * is about 1% of a frame, which is too little to buy a second mode with — and a
   * second mode is what made conditioning `readPixels` on how a frame was drawn
   * uncomfortable in the first attempt. The cost scales with pixels rather than
   * with the scene, so a 3840x2160 frame is about 17 times the area and near
   * 0.22 ms, which is arithmetic off one card rather than a reading.
   *
   * **Not through an arena**, unlike everything else this file allocates. An arena
   * catches a handle naming an object that was freed, and this object is named by
   * no handle: it is reached through this closure alone and lives exactly as long
   * as the backend. It is deleted in the backend's own `dispose` beside the quad.
   *
   * **To reverse**: bind `null` for a pass with no targets, point the present blit
   * at `null` again, and drop the blit at the end of `draw`. **What would change
   * the answer**: `layout(origin_upper_left)` reaching GLSL ES, which would make
   * the fragment say what it means and leave nothing for the flip to fix.
   */
  let surface: { texture: WebGLTexture; framebuffer: WebGLFramebuffer; width: number; height: number } | null = null;

  /**
   * Which way up the last draw left the rows on the surface (item 20, step 2d).
   *
   * A frame translated from WGSL carries the build-time translation's clip-space y
   * negation, so it rasterises the same way up as WebGPU does and its rows land
   * top-first. A hand-authored GLSL frame carries no such negation and lands
   * GL-native, bottom row first. **Exactly one of the two conversions out of the
   * surface is a flip, and which one it is is this fact**: the readback turns a
   * bottom-first surface over to hand rows back top-first, and the blit onto the
   * canvas turns a top-first surface over because the canvas displays its own row
   * 0 at the bottom.
   *
   * **It is backend state rather than a parameter because `readPixels` takes no
   * frame.** It reads what is on the surface, and what is on the surface is
   * whatever last drew — so the draw is the only place that knows, and this is
   * where it says so. It starts `false`, the GL-native answer, which is what a
   * readback before any draw should get.
   */
  let framebufferTopFirst = false;

  /**
   * The surface at the canvas's current size, built on the first call and
   * respecified where the canvas has changed size since.
   *
   * **Called once when the backend is built and again from `resize`**, so by the
   * time a frame draws the surface is already the right size and `draw` issues no
   * build calls — the first frame costs what every later frame costs. It is called
   * from `draw` and `readPixels` as well, where it is a size comparison and
   * nothing more, so neither depends on a resize having happened first. The price
   * of building it eagerly is one canvas-sized colour texture for a backend that
   * is built and never drawn — `probe` builds one per backend it trials — which is
   * 180 KB at a default 300x150 canvas and is freed by that backend's `dispose`.
   */
  const surfaceOf = () => {
    if (surface !== null && surface.width === width && surface.height === height) return surface;
    if (surface === null) {
      surface = { texture: gl.createTexture() as WebGLTexture, framebuffer: gl.createFramebuffer() as WebGLFramebuffer, width, height };
    }
    surface.width = width;
    surface.height = height;
    gl.bindTexture(gl.TEXTURE_2D, surface.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    // Nothing ever samples between this texture's pixels: it is blitted at its own
    // size onto a canvas of the same size, so the filter is the plain one and the
    // wrap never comes up. A texture with no ladder and no filter set is incomplete
    // on some drivers, so both are set rather than left at their defaults.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, surface.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, surface.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return surface;
  };

  /**
   * Puts the surface on the screen: one blit of the whole frame onto the default
   * framebuffer, at the end of every draw. Both read and draw bindings are
   * restored to the canvas afterwards, so a caller finding the context between
   * frames finds it as it was — and so `readPixels` reads what it binds rather
   * than whatever the last blit happened to leave bound, which is what it read
   * before this step.
   */
  const present = (from: { framebuffer: WebGLFramebuffer; width: number; height: number }) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    // **The y flip lives here** (item 20, step 2d). The default framebuffer
    // displays its row 0 at the bottom of the window, so a surface whose row 0 is
    // the top of the picture — which is what a frame translated from WGSL leaves,
    // since its vertex stages negate y — has to be turned over on the way to the
    // screen or the reader sees it upside down. The source y range is reversed
    // rather than the destination's, which is the same blit either way and reads
    // as "take the surface from the top".
    //
    // A hand-authored GLSL frame is stored GL-native and goes straight across.
    // This is the reason the presentation step had to land first: a frame drawing
    // the default framebuffer directly has no blit, so there was nowhere to put
    // this, which is what the two reverted attempts of 2026-09-12 proved between
    // them.
    const [top, bottom] = framebufferTopFirst ? [from.height, 0] : [0, from.height];
    gl.blitFramebuffer(0, top, from.width, bottom, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  };

  /** The program an sRGB picture is shown through, made for the first frame that shows
   * one and deleted with the backend. */
  let encoder: { program: WebGLProgram; scale: WebGLUniformLocation | null } | null = null;

  /**
   * Lands a picture kept in an sRGB format on the surface as the bytes it was stored in.
   *
   * **A blit cannot do it.** WebGL 2 turns an sRGB source back to light on the way
   * through a blit and stores that in a surface that is not sRGB, so every shade came
   * out darker than WebGPU's, whose copy moves bytes. This reads the light and encodes it
   * again. **To reverse**, send these formats through the blit with the rest. **What
   * would change the answer**: a surface that is itself sRGB, which would need the canvas
   * to be one too.
   */
  const showEncoded = (texture: WebGLTexture, across: number, down: number, onto: { framebuffer: WebGLFramebuffer; width: number; height: number }) => {
    if (encoder === null) {
      const program = gl.createProgram() as WebGLProgram;
      for (const [type, source] of [[gl.VERTEX_SHADER, ENCODE_VERTEX], [gl.FRAGMENT_SHADER, ENCODE_FRAGMENT]] as const) {
        const shader = compile(gl, type, source);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      encoder = { program, scale: gl.getUniformLocation(program, 'u_scale') };
    }
    // Every test is off by here: the frame turns off what its passes left on first.
    gl.bindFramebuffer(gl.FRAMEBUFFER, onto.framebuffer);
    gl.viewport(0, 0, onto.width, onto.height);
    gl.useProgram(encoder.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindSampler(0, null);
    gl.uniform2fv(encoder.scale, [across / onto.width, down / onto.height]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  surfaceOf();

  const backend = {
    name: 'webgl2' as const,
    target: 'glsl' as const,

    report(): DeviceReport {
      const named = gl as unknown as Record<string, unknown>;
      const limits: Record<string, number> = {};
      for (const name of CEILINGS) {
        const pname = named[name];
        if (typeof pname !== 'number') continue;
        const value = gl.getParameter(pname);
        if (typeof value === 'number') limits[name] = value;
      }
      // An extension is what WebGL calls an optional part of its API, so the
      // extension list is what stands where WebGPU's features are. A context
      // that supports none answers with nothing rather than throwing.
      return { limits, features: [...(gl.getSupportedExtensions() ?? [])].sort() };
    },

    // The resident traffic this backend's arena has seen since the last reset,
    // bytes written and uploaded reported apart (item 22). Answered from the
    // arena on this backend exactly as on WebGPU, so a caller reads it without
    // knowing which backend it holds.
    traffic(): FrameTraffic {
      return arena.traffic();
    },
    resetTraffic(): void {
      arena.resetTraffic();
    },

    program: (frame: FrameGraph) => freeingOnThrow((own, frees, release) => {
      // An unreachable backstop rather than the load-bearing refusal, which moved
      // out to the door with item 12. `openRenderer` runs the selection and then
      // translates a WGSL frame through `glslFrameOf` before any backend is built,
      // and where no translation can be had it refuses by name — saying which of
      // the three causes it was — rather than letting a WGSL frame arrive here. So
      // this throw is reached only by a caller that took the primitive
      // (`createFrameRenderer`) and skipped the translation itself, which is the
      // same arrangement `gpu/select.ts` describes for the read-write storage
      // buffer: the refusal lives in the data and the throw is what is left.
      if (frame.authored !== 'glsl') throw new Error(`WebGL 2 was handed a ${frame.authored} frame to draw`);
      // Every rule about the graph is checked in one place; the WebGL 2 path does
      // not reach `submit/plan.ts`, so it reads the same function directly (item
      // 19). It is a no-op for the fullscreen GLSL frames this backend draws today
      // and refuses any graph carrying the faults it names.
      validate(frame);

      // Whether this frame's GLSL came out of WGSL through `glslFrameOf`, which is what
      // sets the field. It decides which way up the frame draws and how its source names
      // what it binds.
      const translated = frame.framebufferOrigin === 'top-left';

      // The per-draw uniform buffers this frame's pipelines slice, one record a
      // draw reached by the byte offset it names (item 27). A per-draw slice is a
      // uniform bound with a dynamic offset, which GLSL ES 3.00 has where it has no
      // storage buffer, so it is the one buffer kind this backend keeps: every
      // other buffer is a storage buffer refused below. The size is one record's,
      // fixed for the binding; the group and binding are what tell the linked
      // program's per-draw block apart from the shared one.
      const perDrawResources = new Map<number, { size: number; group: number; binding: number }>();
      for (const spec of frame.pipelines) {
        const slice = perDrawBinding(spec);
        if (slice?.perDraw) {
          perDrawResources.set(indexOf(slice.resource), { size: slice.perDraw.size, group: slice.group, binding: slice.binding });
        }
      }
      // The alignment this device takes a dynamic offset at, read rather than
      // assumed: `bindBufferRange` fails on an offset that is not a whole number of
      // it, so an offset the graph carries that this device cannot honour is refused
      // by name below rather than dropped silently.
      const perDrawAlignment = gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT) as number;

      // The read-only storage buffers this frame's render pipelines bind — the scene
      // tier's per-object records and its shared views, each authored as a
      // `{ kind: 'buffer', access: 'read' }` a WGSL shader indexes by
      // `instance_index` (item 92). GLSL ES 3.00 has no storage buffer, so each one
      // takes the raster path of a uniform block indexed by `gl_InstanceID`: the
      // whole buffer is bound once per pass, and the shader reads its own record out
      // of the array. It is a second buffer kind this backend keeps beside the
      // per-draw slice; a *read-write* storage buffer stays refused by name below,
      // since only a compute or fragment stage this backend has not got fills one.
      const storageResources = new Set<number>();
      for (const spec of frame.pipelines) {
        if (spec.kind !== 'render') continue;
        for (const { resource } of storageBindings(spec, frame)) storageResources.add(resource);
      }

      // The resource kinds this backend keeps: the frame's one uniform block, the
      // samplers that say how a texture is read between its pixels, a colour texture
      // a pass draws and a later pass samples (the multi-pass shape of item 46), and
      // a depth or stencil attachment a pass tests against (item 48), a resident
      // texture arriving with contents of its own, uploaded once (item 78), a
      // ladder generated off those contents (item 50), and a colour attachment
      // keeping several samples a pixel, averaged into a single-sample target
      // (item 80), and a depth keeping as many of them as the colour beside it
      // (item 21). The one narrower texture kind still refused here is a storage
      // texture, a compute output this backend has no compute stage to fill.
      for (const [index, resource] of frame.resources.entries()) {
        // The uniform block, the samplers, and the vertex/index buffers of the
        // shader's own geometry (item 77) are the resource kinds this backend keeps.
        if (resource.kind === 'uniform' || resource.kind === 'sampler') continue;
        if (resource.kind === 'vertices' || resource.kind === 'indices') continue;
        // A buffer is kept where it is one a raster path can read: a per-draw slice
        // bound by a dynamic offset (item 27), or a read-only storage buffer bound
        // whole as a uniform block a shader indexes by `gl_InstanceID` (item 92). A
        // read-write storage buffer is a compute or fragment-stage output this
        // backend has no stage to fill: it needs the write arm `storage-buffer-readwrite`,
        // which WebGL 2 does not have, so `refusal()` refuses such a graph before a
        // program is ever asked for (item 97). The capability model is the refusal
        // now; this throw is the unreachable backstop that guards a caller who built
        // without consulting it, rather than the load-bearing refusal item 92 left it
        // as.
        //
        // **A buffer no pipeline reads is left alone** (item 31 step 4). A pass names one
        // in `timed` for the two times it took, and that field promises the picture
        // untimed where a device takes no times, which is every WebGL 2 one. It was
        // refused here, so such a frame was answered null by `refusal` and then thrown on.
        // The one unread buffer still refused is a pass's `visible`, whose count is the
        // `occlusion` capability this backend does not have.
        if (resource.kind === 'buffer') {
          if (perDrawResources.has(index)) continue;
          if (frame.passes.some((pass) => isRenderPass(pass) && pass.visible !== undefined && indexOf(pass.visible) === index)) {
            throw new Error(`the frame for "${frame.id}" counts samples into resource ${index}, and this backend counts none`);
          }
          if (resource.access === 'read-write') {
            throw new Error(
              `the frame for "${frame.id}" writes resource ${index} as a storage buffer, and this backend has no compute to fill one`
            );
          }
          continue;
        }
        // Everything but a texture has been kept or refused by name above, so what
        // remains here is a texture the frame draws, samples or tests against — the
        // narrower texture refusals follow.
        if (resource.use.includes('storage')) {
          throw new Error(
            `the frame for "${frame.id}" writes resource ${index} as a storage texture, and this backend has no compute to fill one`
          );
        }
        // **Everything else a declared texture may and may not be is
        // `graph/validate.ts`'s** (item 4). Six rules stood here and are one wording
        // there now — a ladder over a texture a pass writes, a ladder with no contents
        // to build it from, contents against several samples a pixel, a multisample
        // texture bound to a shader or shown, and contents against the frame's own
        // size — refused before either backend builds anything: `validate(frame)` runs
        // above and the WebGPU path reaches the same function through
        // `submit/plan.ts`. A seventh, that a shown resource is a texture the frame
        // declares, was deleted rather than moved: `validate`'s handle safety net had
        // been refusing it all along and this was a second wording of it.
      }
      const shown = frame.present;
      const shownSpec = shown === undefined ? undefined : resourceOf(frame, shown);
      // A texture declared in a depth or stencil format is a renderbuffer this
      // backend tests against rather than a colour texture it draws into or samples
      // (item 48), so the two are built through different arenas. A colour texture
      // keeping several samples a pixel is a third: a multisample renderbuffer
      // averaged into a single-sample resolve target (item 80). A frame the reader
      // sees is never a depth format and never multisampled, so the present above
      // is a single-sample colour texture. Each kind carries the index it sits at in
      // `frame.resources`, so a handle a pass or a present names resolves to the
      // record built for it (item 87).
      const colourSpecs: { index: number; spec: TextureResource }[] = [];
      const multisampleSpecs: { index: number; spec: TextureResource }[] = [];
      const depthSpecs: { index: number; spec: TextureResource }[] = [];
      for (const [index, resource] of frame.resources.entries()) {
        if (resource.kind !== 'texture') continue;
        if (depthStencilOf(resource.format) !== null) depthSpecs.push({ index, spec: resource });
        else if (resource.samples) multisampleSpecs.push({ index, spec: resource });
        else colourSpecs.push({ index, spec: resource });
      }

      // The static lifetime of §5: the linked program a shader compiles to, keyed
      // on the structure of its documents, so two passes drawing one pipeline link
      // it once and this program disposes it once. Scoped to this program — an
      // unbounded `PipelineCache`, living and dying with it — the same bound the
      // backend held before multi-pass. Item 63 shares WebGPU's cache across
      // programs for the scene tier's many pipelines; this stays program-scoped,
      // since a shared WebGLProgram would need a reference count before an eviction
      // could `deleteProgram` it out from under a live program that still draws
      // with it. What it caches is the compilation alone; the uniform buffer the
      // passes feed is resident.
      const programCache = new PipelineCache<{
        program: WebGLProgram;
        layout: Map<string, Placed> | null;
        size: number;
        loose: Map<string, Loose>;
        attribute: number;
      }>();

      // The linked program, the block layout the driver reported and the attribute
      // slot the corners are read from, for one render pipeline. Cached by the
      // structure of its documents, so two passes drawing one pipeline link no
      // second program. The frame's one uniform block is bound to point 0 here,
      // once per linked program rather than every frame, so every pass reading it
      // shares the one buffer `setUniforms` writes — the WGSL model of one uniform
      // buffer read by each pipeline.
      const compileSpec = (spec: RenderPipelineSpec) => {
        if (spec.vertex === undefined) throw new Error(`the frame for "${frame.id}" carries no vertex document`);
        // A render pipeline carries its two stage texts on its own source pair (item
        // 99/103), so the GLSL the program links from is read straight off the source
        // rather than resolved through a shared module pool. The backend guarded a
        // non-GLSL frame above, so this arm's pair is the authored GLSL of each stage.
        const pair = (spec.source as GlslRenderSource).glsl;
        const vertexGlsl = pair.vertex;
        const fragmentGlsl = pair.fragment;
        return programCache.resolve(
          programCache.request(pipelineStructureOf(frame, spec), () => {
            const linked = gl.createProgram();
            if (!linked) throw new Error('the context refused to make a program');
            // Owned before it is linked, so a stage that will not compile or a pair that
            // will not link gives it back with everything else the build made.
            frees.push(() => gl.deleteProgram(linked));
            const vertex = compile(gl, gl.VERTEX_SHADER, vertexGlsl);
            let fragment: WebGLShader;
            try {
              fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentGlsl);
            } catch (cause) {
              gl.deleteShader(vertex);
              throw cause;
            }
            gl.attachShader(linked, vertex);
            gl.attachShader(linked, fragment);
            gl.linkProgram(linked);
            gl.deleteShader(vertex);
            gl.deleteShader(fragment);
            if (!gl.getProgramParameter(linked, gl.LINK_STATUS)) {
              const log = gl.getProgramInfoLog(linked);
              throw new Error(log ?? 'the program failed to link and the driver said nothing');
            }
            // Which door the values go through is decided by what the program has,
            // not by what the frame claims, so a compiler that changes its mind
            // about emitting a block cannot leave a shader silently unfed. A
            // pipeline slicing a per-draw buffer (item 27) or binding a read-only
            // storage buffer (item 92) links a block beside the shared one, told
            // apart by the `_group_G_binding_B` its member name carries for that
            // binding's group and binding.
            const slice = perDrawBinding(spec);
            const tagged: TaggedBlock[] = [];
            if (slice) tagged.push({ tag: `_group_${slice.group}_binding_${slice.binding}`, point: PER_DRAW_POINT });
            for (const storage of storageBindings(spec, frame)) tagged.push(storage.tag);
            const resolved = resolveBlocks(gl, linked, tagged, translated);
            return {
              program: linked,
              layout: resolved.layout,
              size: resolved.size,
              loose: looseUniforms(gl, linked),
              attribute: gl.getAttribLocation(linked, 'position'),
            };
          })
        );
      };

      // Every texture the frame declares, allocated through an arena of its own so
      // a freed slot cannot resolve to its successor (item 10's stale-handle
      // safety, kept per resource kind because WebGL 2 frees a texture, a
      // framebuffer and a buffer through three different context calls where WebGPU
      // frees one union through the object). A texture a pass draws into carries a
      // framebuffer; one only sampled needs none. A frame-following texture is
      // remade at the new size on a resize.
      const textureArena = new Arena<WebGLTexture>((texture) => gl.deleteTexture(texture));
      const framebufferArena = new Arena<WebGLFramebuffer>((framebuffer) => gl.deleteFramebuffer(framebuffer));
      interface TextureRecord {
        spec: TextureResource;
        /** The format it is kept in, in this context's own enums. */
        kept: ReturnType<typeof colourOf>;
        handle: Handle;
        fboHandle: Handle | null;
        follows: boolean;
        width: number;
        height: number;
      }
      const textures = new Map<number, TextureRecord>();
      // Which half of a swapped pair the next frame reads and which it writes (item 25
      // step 2). A multisample attachment is not turned: nothing reads one between
      // frames, so which of two a pass draws in is not a thing a picture can show.
      const turns = turnsOf(frame);
      let counts = repeatCounts(frame, {});
      let turn = 0;
      /** The texture a handle means on a turn. */
      const textureAt = (handle: ResourceHandle, on: number) => textures.get(turns.at(indexOf(handle), on)) as TextureRecord;
      /** Whether either half of a pair is put to a use, since each is in turn. */
      const usedAs = (index: number, use: TextureResource['use'][number]) =>
        [index, turns.partner(index) ?? index].some((half) => (frame.resources[half] as TextureResource).use.includes(use));
      const WRAPS: Record<SamplerResource['wrap'], number> = {
        clamp: gl.CLAMP_TO_EDGE,
        repeat: gl.REPEAT,
        mirror: gl.MIRRORED_REPEAT,
      };
      // One sampler object for each sampler the frame declares, bound beside the texture
      // it reads (item 31 step 4). Every texture used to carry the first sampler's
      // filter and wrap on itself, so a second sampler changed nothing. The min filter
      // climbs the ladder where the texture has one: a texture with a single level is
      // told so below, and then the climb has nowhere to go and the read is the plain one.
      const samplerArena = new Arena<WebGLSampler>((sampler) => gl.deleteSampler(sampler));
      const samplers = new Map<number, WebGLSampler>();
      for (const [index, spec] of frame.resources.entries()) {
        if (spec.kind !== 'sampler') continue;
        const sampler = samplerArena.resolve(own(samplerArena, () => gl.createSampler() as WebGLSampler));
        const linear = spec.filter === 'linear';
        gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST);
        gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
        gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, WRAPS[spec.wrap]);
        gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, WRAPS[spec.wrap]);
        samplers.set(index, sampler);
      }
      /** The sampler one texture is read through: the one its binding names, then the
       * first its pipeline binds, then the first the frame declares for a hand-written
       * GLSL frame, whose pipelines list none. A translated pipeline that binds none
       * loads its textures a texel at a time, so it gets none. */
      const samplerOf = (binding: BindingSpec, spec: RenderPipelineSpec): WebGLSampler | null => {
        const isSampler = (index: number) => frame.resources[index]?.kind === 'sampler';
        const index =
          binding.sampler !== undefined
            ? indexOf(binding.sampler)
            : (spec.bindings.map((at) => indexOf(at.resource)).find(isSampler) ??
              (translated ? -1 : frame.resources.findIndex((resource) => resource.kind === 'sampler')));
        return samplers.get(index) ?? null;
      };
      const buildTexture = (record: TextureRecord) => {
        const { width: across, height: down } = sizeAt(record.spec.size, { width, height });
        record.width = across;
        record.height = down;
        const texture = textureArena.resolve(record.handle);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        // A texture arriving with contents is uploaded at level 0 as the frame's one
        // resident image (item 78); a scratch attachment starts empty (null pixels)
        // and is filled by the pass that draws it. The bytes are the first contents
        // of a resident resource, so they are counted through `arena.wrote` the way
        // the geometry (item 77) and the WebGPU backend count theirs (item 22). A
        // content texture does not follow the frame — refused above where it would —
        // so `buildTexture` runs once for it and the bytes are counted once.
        const contents = record.spec.data ?? null;
        const { internal, format, type, view } = record.kept;
        // Rows arrive packed, and the context takes them padded to four bytes unless it
        // is told, which matters to every format narrower than that.
        if (contents) gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, internal, across, down, 0, format, type, contents && viewOf(view, contents));
        if (contents) {
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
          arena.wrote(contents.byteLength);
        }
        // A ladder is generated off the level-0 contents (item 50): the card averages
        // every level below the first down to a single pixel, the steps the WebGPU
        // backend draws by hand, and how many there are it works out from the size. It
        // runs when the contents arrive rather than every frame, since a content
        // texture does not follow the frame — refused above where it would — so
        // `buildTexture` runs once for it. A texture with no ladder keeps its one level.
        const laddered = record.spec.mips === 'generate';
        if (laddered && contents) gl.generateMipmap(gl.TEXTURE_2D);
        // How a texture is read between its pixels is its sampler's. What the texture
        // keeps is the plain read, for a shader that loads texels and binds no sampler,
        // and how many levels it has, since a sampler that climbs a ladder reads black
        // from a texture whose ladder is missing.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, laddered ? gl.NEAREST_MIPMAP_NEAREST : gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        if (!laddered) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 0);
        if (record.fboHandle !== null) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, framebufferArena.resolve(record.fboHandle));
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
      };
      for (const { index, spec } of colourSpecs) {
        const record: TextureRecord = {
          spec,
          kept: colourOf(frame, index, spec.format),
          handle: own(textureArena, () => gl.createTexture() as WebGLTexture),
          fboHandle: usedAs(index, 'attachment')
            ? own(framebufferArena, () => gl.createFramebuffer() as WebGLFramebuffer)
            : null,
          follows: followsFrame(spec.size),
          width: 0,
          height: 0,
        };
        textures.set(index, record);
        buildTexture(record);
      }

      // The depth and stencil attachments the frame declares (item 48), each a
      // renderbuffer through an arena of its own — a fourth resource kind beside the
      // buffers, textures and framebuffers, freed through its own context call — so
      // item 10's stale-handle safety covers it too. A depth or stencil follows the
      // frame like the colour targets beside it, so it is remade at the new size on a
      // resize; a distance kept at one size and tested at another would decide which
      // surface is in front out of the wrong pixels. One renderbuffer stands for the
      // resource however many passes attach it, so the second pass tests against the
      // depth the first pass left behind.
      const renderbufferArena = new Arena<WebGLRenderbuffer>((buffer) => gl.deleteRenderbuffer(buffer));

      /**
       * How many samples of a pixel this device will keep in a renderbuffer, which
       * bounds the colour attachments and the depth alike. **It is read from the
       * device rather than assumed**: three devices were measured on 2026-09-14 and
       * SwiftShader answers 4 where both cards answer 8, refusing an eight-sample
       * attachment as `FRAMEBUFFER_INCOMPLETE_ATTACHMENT` and raising a GL error on
       * the allocation. `docs/DEVICES.md` carries the row.
       *
       * `MAX_SAMPLES` and not `getInternalformatParameter(RENDERBUFFER, f, SAMPLES)`,
       * though the per-format call is the sharper question. On all three devices every
       * format `depthStencilOf` maps offers exactly the counts `RGBA8` offers, so the
       * per-format answer would be the same answer three times — and that is an
       * observation on one machine rather than a guarantee, so reading it here would
       * be spending a call to look general while resting on the same evidence.
       * `MAX_SAMPLES` is the bound the specification gives for every renderbuffer
       * format, which is the honest one to hold a description to. What would change
       * this is a device whose depth formats offer fewer counts than its colour ones,
       * which would make the per-format call load-bearing rather than tidier.
       */
      const maxSamples = gl.getParameter(gl.MAX_SAMPLES) as number;

      /** How many samples of a pixel an attachment asks for against what the device
       * keeps, refused by name here rather than at a framebuffer that comes back
       * incomplete with nothing naming the resource. The colour and depth paths ask
       * it in the same words, because it is one question. */
      const withinDevice = (index: number, samples: number) => {
        if (samples > maxSamples) {
          throw new Error(`the frame for "${frame.id}" keeps ${samples} samples of resource ${index}, and this device keeps ${maxSamples}`);
        }
        return samples;
      };

      interface DepthRecord {
        spec: TextureResource;
        handle: Handle;
        internal: number;
        point: number;
        depth: boolean;
        stencil: boolean;
        /** How many samples of the depth this renderbuffer keeps, 1 for the one a
         * single-sample pass tests against. A pass's attachments all keep the same
         * count — `graph/validate.ts` refuses a description where they do not, and
         * every device refuses such a framebuffer as
         * `FRAMEBUFFER_INCOMPLETE_MULTISAMPLE` — so this is the count of the colour
         * beside it whenever there is one. */
        samples: number;
        follows: boolean;
        width: number;
        height: number;
      }
      const depthTargets = new Map<number, DepthRecord>();
      const buildDepth = (record: DepthRecord) => {
        const { width: across, height: down } = sizeAt(record.spec.size, { width, height });
        record.width = across;
        record.height = down;
        gl.bindRenderbuffer(gl.RENDERBUFFER, renderbufferArena.resolve(record.handle));
        // The same renderbuffer either way, allocated by the call that takes a sample
        // count or the one that does not (item 21). `renderbufferStorageMultisample`
        // takes the depth-renderable internal formats in WebGL 2 core, no extension,
        // and it is the call this backend already makes for a multisample colour
        // attachment a few lines below. **Nothing resolves a multisampled depth**: a
        // `PassSpec` depth attachment carries no `resolve`, and the samples are
        // discarded at the end of the pass, which is what WebGPU does with one too.
        if (record.samples > 1) {
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, record.samples, record.internal, across, down);
        } else {
          gl.renderbufferStorage(gl.RENDERBUFFER, record.internal, across, down);
        }
      };
      for (const { index, spec } of depthSpecs) {
        const kind = depthStencilOf(spec.format) as NonNullable<ReturnType<typeof depthStencilOf>>;
        const record: DepthRecord = {
          spec,
          handle: own(renderbufferArena, () => gl.createRenderbuffer() as WebGLRenderbuffer),
          internal: kind.internal,
          point: kind.point,
          depth: kind.depth,
          stencil: kind.stencil,
          samples: withinDevice(index, spec.samples ?? 1),
          follows: followsFrame(spec.size),
          width: 0,
          height: 0,
        };
        depthTargets.set(index, record);
        buildDepth(record);
      }

      // The multisample colour attachments the frame declares (item 80): each a
      // multisample renderbuffer through the same arena the depth targets use — a
      // renderbuffer is a renderbuffer whatever it holds — carrying a framebuffer
      // of its own so a pass draws into it and the resolve blit reads out of it.
      // The card keeps several samples of every pixel here and averages them into
      // the single-sample resolve target the pass names, which is the
      // `resolveTarget` the WebGPU backend hands its colour attachment. A
      // multisampled attachment follows the frame like the colour and depth
      // targets beside it, remade at the new size on a resize, since an average
      // and the samples it came from have to be the same picture. How many a device
      // keeps is `withinDevice`'s question, asked above and asked of the depth in the
      // same words.
      interface MultisampleRecord {
        spec: TextureResource;
        internal: number;
        handle: Handle;
        fboHandle: Handle;
        samples: number;
        follows: boolean;
        width: number;
        height: number;
      }
      const multisampleColours = new Map<number, MultisampleRecord>();
      const buildMultisample = (record: MultisampleRecord) => {
        const { width: across, height: down } = sizeAt(record.spec.size, { width, height });
        record.width = across;
        record.height = down;
        gl.bindRenderbuffer(gl.RENDERBUFFER, renderbufferArena.resolve(record.handle));
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, record.samples, record.internal, across, down);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebufferArena.resolve(record.fboHandle));
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, renderbufferArena.resolve(record.handle));
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      };
      for (const { index, spec } of multisampleSpecs) {
        const samples = withinDevice(index, spec.samples as number);
        const record: MultisampleRecord = {
          spec,
          internal: colourOf(frame, index, spec.format).internal,
          handle: own(renderbufferArena, () => gl.createRenderbuffer() as WebGLRenderbuffer),
          fboHandle: own(framebufferArena, () => gl.createFramebuffer() as WebGLFramebuffer),
          samples,
          follows: followsFrame(spec.size),
          width: 0,
          height: 0,
        };
        multisampleColours.set(index, record);
        buildMultisample(record);
      }
      // Whether any pass tests depth or masks with a stencil, so a frame with none —
      // every fullscreen toy the backend drew before item 48 — sets no depth/stencil
      // state at all and its call stream is exactly what it was.
      const hasDepthStencil = depthTargets.size > 0;
      // The same question for blend (item 11), asked of the frame's pipelines rather
      // than of its plans because a frame where one pass blends and another does not
      // must turn it off for the second. A frame where no pipeline names a blend
      // touches no blend state at all, so every fixture that drew before item 11
      // has the call stream it had.
      const hasBlend = frame.pipelines.some((spec) => blendOf(spec) !== null);

      // The same question for the face a pipeline culls and for the winding it calls the
      // front (item 33). A frame that names neither sets its winding once, as it did.
      const hasCull = frame.pipelines.some((spec) => cullOf(spec) !== null);
      const hasWinding = frame.pipelines.some((spec) => spec.kind === 'render' && spec.frontFace !== undefined);

      // The same question for the scissor (item 16), asked of the frame's passes
      // because a scissor is pass state: a frame where one pass scissors and another
      // does not must turn the test off for the second, since WebGL 2 keeps one
      // scissor on the context rather than one per pass. A frame where no pass names
      // one touches no scissor state at all, so every fixture that drew before item
      // 16 has the call stream it had — which is the rule item 11 set for blend and
      // is held by the same executor test.
      const hasScissor = frame.passes.some((pass) => isRenderPass(pass) && pass.scissor !== undefined);

      // The size the textures were last built at, so a resize between build and
      // draw remakes the frame-following ones before a pass reads a target of the
      // wrong size.
      const built = { width, height };

      // The vertex and index buffers of the shader's own geometry (item 77), each
      // allocated through the backend's buffer arena so a freed handle is caught
      // rather than naming whatever the context hands back next (item 10), and
      // freed on dispose. Its bytes are the first contents of a resident resource,
      // so they are counted through `arena.wrote` the way WebGPU counts geometry
      // (item 22). Cached by the geometry's index (item 87), so two passes drawing
      // one primitive upload it once. A geometry the frame does not declare, or one
      // whose index buffer it names but does not carry, is refused by name.
      const geometryPlans = new Map<number, GL2Geometry>();
      /**
       * Every buffer whose contents came from a resource's `data`, by the
       * resource's index and with the length it was built for, so a program can be
       * drawn with a frame other than the one it was built from (item 18, step 3).
       * The WebGPU backend keeps the same map for the same reason; the rule about
       * which resources go in it and what a changed length means is shared, at
       * `resource/refill.ts`, rather than written twice.
       *
       * Each slot carries its binding target because `bufferSubData` needs the
       * buffer bound and GL binds by target, which is the one thing that does not
       * generalise across the two backends.
       */
      const refillable = new Map<
        number,
        { buffer: { target: number; buffer: WebGLBuffer }; bytes: number; last?: Uint8Array<ArrayBuffer> }
      >();
      const buildGeometry = (handle: VertexHandle): GL2Geometry => {
        const key = indexOf(handle);
        const cached = geometryPlans.get(key);
        if (cached) return cached;
        const vertices = resourceOf(frame, handle);
        if (!vertices || vertices.kind !== 'vertices') throw new Error(`the frame for "${frame.id}" draws resource ${key}, which is no geometry it declares`);
        if (!vertices.data) throw new Error(`the geometry ${key} on "${frame.id}" arrived with no vertices to draw`);
        const vertexHandle = own(arena, () => gl.createBuffer() as WebGLBuffer);
        const vertexBuffer = arena.resolve(vertexHandle);
        gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices.data, gl.STATIC_DRAW);
        arena.wrote(vertices.data.byteLength);
        refillable.set(key, {
          buffer: { target: gl.ARRAY_BUFFER, buffer: vertexBuffer },
          bytes: vertices.data.byteLength,
          last: vertices.data,
        });
        let index: GL2Geometry['index'];
        if (vertices.indices !== undefined) {
          const indices = resourceOf(frame, vertices.indices);
          if (!indices || indices.kind !== 'indices') {
            throw new Error(`the geometry ${key} on "${frame.id}" orders itself by resource ${indexOf(vertices.indices)}, which it does not declare`);
          }
          if (!indices.data) throw new Error(`the geometry ${key} on "${frame.id}" arrived with no indices to order it`);
          const indexHandle = own(arena, () => gl.createBuffer() as WebGLBuffer);
          const indexBuffer = arena.resolve(indexHandle);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices.data, gl.STATIC_DRAW);
          arena.wrote(indices.data.byteLength);
          refillable.set(indexOf(vertices.indices), {
            buffer: { target: gl.ELEMENT_ARRAY_BUFFER, buffer: indexBuffer },
            bytes: indices.data.byteLength,
            last: indices.data,
          });
          index = {
            buffer: indexBuffer,
            type: indices.format === 'uint32' ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
            count: indices.count,
          };
        }
        const plan: GL2Geometry = {
          buffer: vertexBuffer,
          stride: vertices.stride,
          attributes: vertices.attributes.map(({ location, offset, format }) => {
            const read = webgl2Attribute(format);
            if (!read) throw new Error(`the geometry ${key} on "${frame.id}" has an attribute in ${format}, which this backend has no read for`);
            return { location, offset, ...read, type: gl[read.type] };
          }),
          vertexCount: vertices.count,
          index,
          mode: modeOfTopology(gl, vertices.topology, frame.id, key),
        };
        geometryPlans.set(key, plan);
        return plan;
      };

      // Each pass resolved to what it draws with: its linked program, the corners
      // and instances of its draws, the texture it draws into (or the canvas), the
      // colour it clears to, and the textures it samples bound to units. The frame
      // loop reads these rather than the description (item 16's discipline). The
      // frame's one uniform block layout is the first block a pipeline reports;
      // every pipeline shares the frame's one block, so its members sit alike.
      if (frame.passes.length === 0) {
        throw new Error(`the frame for "${frame.id}" describes no pass this backend can draw`);
      }
      interface Sampled {
        unit: number;
        /** The texture this binding samples, by its handle: the record it binds is
         * `textures.get(indexOf(texture))` (item 87). */
        texture: ResourceHandle;
        /** How it is read, or null for a shader that only loads texels. */
        sampler: WebGLSampler | null;
        /** The GLSL variables this binding feeds. The name is a shader fact rather than
         * resource identity, so it comes from the binding's own group and binding
         * (item 87): `_group_G_binding_B`, and in a translated source the same name
         * once for each stage that reads it, ending `_vs` or `_fs`. */
        locations: WebGLUniformLocation[];
      }
      interface PassPlan {
        program: WebGLProgram;
        loose: Map<string, Loose>;
        attribute: number;
        /** The rectangle this pass may write into, from the top-left of its
         * attachment, or null where it may write the whole of it (item 16). */
        scissor: ScissorRect | null;
        vertices: number[];
        instances: (number | undefined)[];
        // The part of the geometry each draw covers, aligned the same way and undefined
        // where it covers all of it (item 33).
        ranges: ({ first: number; count: number } | undefined)[];
        // The colours this pass writes, in the fragment stage's output order:
        // empty for a pass drawing the canvas, one for a single attachment, several
        // for multiple render targets (item 47). `clear` is what each is emptied
        // to. `resolve` names the single-sample target a multisample attachment's
        // samples are averaged into at the end of the pass (item 80), absent for a
        // single-sample attachment.
        targets: { resource: TextureHandle; clear?: [number, number, number, number]; resolve?: TextureHandle }[];
        // The framebuffers of this pass's own, one a turn where what it draws into
        // swaps (item 25) and one where it does not. A pass writing several colours has
        // them, and so has one that draws into half of a pair and tests depth. Null for
        // any other, which draws through its one target's own framebuffer or the frame.
        ownFbos: Handle[] | null;
        sampled: Sampled[];
        // The vertex buffer of the shader's own geometry this pass draws, resolved
        // off the pipeline's `geometry` (item 77); null for a pass covering the
        // frame with the backend's own corners, which reads the shared quad.
        geometry: GL2Geometry | null;
        // The depth/stencil state this pass draws under (item 48); null for a pass
        // that tests neither. `compare` and `write` are the depth half — the card's
        // own compare enum and the write flag — absent for a stencil-only mask.
        // `stencil` is the mode a mask is marked or read under. `clearDepth`/
        // `clearStencil` are what the attachment is emptied to first, absent where
        // the pass keeps what an earlier pass left. `fbos` are the framebuffers the
        // renderbuffer is attached to, re-attached beside the colour targets on a
        // resize.
        depth: {
          compare?: number;
          write: boolean;
          stencil?: StencilMode;
          clearDepth?: number;
          clearStencil?: number;
          record: DepthRecord;
          fbos: Handle[];
        } | null;
        // The per-draw uniform buffer this pass slices, one record a draw bound by
        // `bindBufferRange` at the offset the draw names (item 27); null for a pass
        // whose draws read the same records. It carries the resolved GL buffer, the
        // point its block is bound to, one record's width, and the offset each draw
        // reads its slice from.
        perDraw: GL2PerDraw | null;
        // The read-only storage buffers this pass binds whole before its draw
        // (item 92): each the resolved GL buffer and the point its uniform-block
        // form is bound to with `bindBufferBase`, so the shader reads its record out
        // of the array by `gl_InstanceID`. Empty for a pass reading no storage
        // buffer, which is every fullscreen toy.
        storage: { buffer: WebGLBuffer; point: number }[];
        // The blend this pass draws under (item 11), already in the card's own
        // fields; null for a pipeline naming none, which draws its fragments
        // straight in. One state for the whole pass rather than one per target,
        // because WebGL 2 has one blend state for every draw buffer at once — a
        // pass whose targets name *different* blends needs `per-target-blend`,
        // which this backend does not have and `refusal` names before a build.
        // `constant` is the colour the `constant` factors read, absent where no
        // factor reads one.
        blend: PassPlanBlend | null;
        // The face this pass throws away, in the card's own number, or null where it
        // draws both, and whether its front is wound clockwise (item 33).
        cull: number | null;
        clockwise: boolean;
      }

      // The per-draw uniform buffers, each allocated through the backend's buffer
      // arena so a freed handle is caught rather than naming whatever the context
      // hands back next (item 10), uploaded once with the records the build wrote,
      // and freed on dispose. Its bytes are the first contents of a resident
      // resource, so they are counted through `arena.wrote` the way the geometry
      // (item 77) and the WebGPU backend count theirs (item 22).
      const perDrawGLBuffers = new Map<number, WebGLBuffer>();
      for (const index of perDrawResources.keys()) {
        const spec = frame.resources[index];
        if (!spec || spec.kind !== 'buffer') continue;
        const handle = own(arena, () => gl.createBuffer() as WebGLBuffer);
        const buffer = arena.resolve(handle);
        gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
        if (spec.data) {
          gl.bufferData(gl.UNIFORM_BUFFER, spec.data, gl.STATIC_DRAW);
          arena.wrote(spec.data.byteLength);
          refillable.set(index, {
            buffer: { target: gl.UNIFORM_BUFFER, buffer },
            bytes: spec.data.byteLength,
            last: spec.data,
          });
        }
        perDrawGLBuffers.set(index, buffer);
      }

      // The read-only storage buffers (item 92), allocated and uploaded exactly the
      // way the per-draw buffers above are — through the backend's buffer arena
      // (item 10), once with the records the producer packed, their bytes counted
      // through `arena.wrote` as the first contents of a resident resource (item 22).
      // A scene's per-object buffer carries a record per copy the shader reads by
      // `gl_InstanceID`, the shared views buffer one matrix per view; both reach the
      // card as bytes here, bound whole per pass below.
      const storageGLBuffers = new Map<number, WebGLBuffer>();
      for (const index of storageResources) {
        const spec = frame.resources[index];
        if (!spec || spec.kind !== 'buffer') continue;
        const handle = own(arena, () => gl.createBuffer() as WebGLBuffer);
        const buffer = arena.resolve(handle);
        gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
        if (spec.data) {
          gl.bufferData(gl.UNIFORM_BUFFER, spec.data, gl.STATIC_DRAW);
          arena.wrote(spec.data.byteLength);
          refillable.set(index, {
            buffer: { target: gl.UNIFORM_BUFFER, buffer },
            bytes: spec.data.byteLength,
            last: spec.data,
          });
        }
        storageGLBuffers.set(index, buffer);
      }

      const plans: PassPlan[] = [];
      let blockLayoutMap: Map<string, Placed> | null = null;
      let blockSize = 0;
      // The most colour attachments this device draws to at once — the smaller of
      // the two ceilings that bound it, since drawing to N attachments needs both N
      // draw buffers and N colour attachment points. A pass writing more than this
      // is refused by name with the ceiling it broke (item 47); a single-attachment
      // or canvas pass never approaches it. Read here rather than cached so a device
      // reporting a lower ceiling than the specification's floor is honoured.
      const targetLimit = Math.min(
        gl.getParameter(gl.MAX_DRAW_BUFFERS) as number,
        gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) as number
      );
      // A multiple-target pass draws through a framebuffer carrying all its
      // colours, each texture attached at a successive colour point so the fragment
      // stage's output i lands in attachment i. Its textures are respecified at the
      // new size on a resize, so this is called again beside them there.
      const attachTargets = (fbo: Handle, targets: { resource: TextureHandle }[], on: number) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebufferArena.resolve(fbo));
        targets.forEach((target, at) => {
          const record = textureAt(target.resource, on);
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0 + at,
            gl.TEXTURE_2D,
            textureArena.resolve(record.handle),
            0
          );
        });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      };
      // A depth or stencil renderbuffer attached to the framebuffer a pass draws
      // through, at the point its format keeps (item 48). Called again on a resize
      // beside the colour re-attach, since the renderbuffer is respecified at the
      // new size there. One renderbuffer serves every pass that names the resource,
      // so a second pass tests against the depth the first pass left.
      const attachDepth = (fbo: Handle, record: DepthRecord) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebufferArena.resolve(fbo));
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, record.point, gl.RENDERBUFFER, renderbufferArena.resolve(record.handle));
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      };
      for (const pass of frame.passes) {
        const spec = frame.pipelines[indexOf(pass.pipeline)];
        if (!spec) throw new Error(`the frame for "${frame.id}" describes no pass this backend can draw`);
        // Compute is the reason WebGPU is here, so it is refused by name rather
        // than approximated. The pipeline is asked as well as the pass, because a
        // pass reading as a draw while naming a compute pipeline would otherwise
        // reach the compiler as a program with no vertex half.
        if (spec.kind === 'compute' || !isRenderPass(pass)) {
          throw new Error(`the frame for "${frame.id}" runs compute work, and WebGL 2 has no compute stage`);
        }
        // Which positions this pass draws: the shader's own geometry where its
        // pipeline names a `geometry` (item 77), or the backend's fullscreen corners
        // where it names none. A pipeline reading geometry draws its vertex buffer,
        // one `drawArrays`/`drawElements` per draw counting instances alone; one
        // reading none covers the frame with the shared quad, and a draw walking a
        // buffer beside it is refused for want of geometry to walk.
        const geometryHandle = spec.kind === 'render' ? spec.geometry : undefined;
        if (geometryHandle === undefined) {
          // Every draw is asked, since one that walks a buffer is refused however
          // many corners-draws sit beside it (item 26).
          // Half a backstop since item 10. The instances-alone half moved to
          // `validate`, which refuses it for both backends in `submit/plan.ts`'s
          // wording; what is still reachable here is the indirect draw, which this
          // backend has no call for and which is a capability rather than a shape.
          if (!pass.draws.every(drawsCorners)) {
            throw new Error(`the frame for "${frame.id}" draws geometry of its own, and this backend has no buffer for it`);
          }
        } else {
          // A geometry pass reads its counts off the vertex buffer, so a draw
          // carrying its own corner count, or one reading its counts out of a
          // buffer (item 28's indirect), has no place in it.
          // An unreachable backstop since item 10: `validate` refuses a corners draw
          // on a geometry pipeline before either backend is built, in one wording
          // both give. It was this backend's rule alone before that, which is what
          // made it a defect — WebGPU built the same description and let the card
          // refuse it after the fact.
          if (pass.draws.some(drawsCorners)) {
            throw new Error(`the frame for "${frame.id}" mixes its own corners into the geometry ${indexOf(geometryHandle)}, which it draws from one buffer`);
          }
          // This one is **not** a backstop and stays load-bearing: an indirect draw
          // reads its vertex count out of the buffer, which WebGPU draws correctly
          // and WebGL 2 has no call for. It is a capability this backend lacks
          // rather than a shape the graph got wrong, so it did not move.
          if (pass.draws.some(drawsIndirectly)) {
            throw new Error(`the frame for "${frame.id}" reads resource ${indexOf(geometryHandle)}'s draw counts out of a buffer, which this backend does not`);
          }
        }
        const compiled = compileSpec(spec);
        if (compiled.layout && !blockLayoutMap) {
          blockLayoutMap = compiled.layout;
          blockSize = compiled.size;
        }
        // The colours this pass writes, in the fragment stage's output order: the
        // textures it draws into, or the frame the reader sees where it names none
        // (item 46). More than the device draws to at once is refused by name with
        // the ceiling it broke, rather than every colour past the first being
        // thrown away, which draws and is wrong (item 47).
        const colour = (isRenderPass(pass) ? pass.colour : undefined) ?? [];
        const wanted = Math.max(colour.length, spec.targets?.length ?? 0);
        if (wanted > targetLimit) {
          throw new Error(
            `the frame for "${frame.id}" writes ${wanted} colours at once, and this device draws to ${targetLimit}`
          );
        }
        const sampled: Sampled[] = spec.bindings
          .filter((binding: BindingSpec) => {
            const resource = frame.resources[indexOf(binding.resource)];
            return resource?.kind === 'texture' && readsOf(binding, resource) === 'sample';
          })
          .map((binding, unit) => {
            const record = textures.get(indexOf(binding.resource));
            if (!record || !record.spec.use.includes('sample')) {
              throw new Error(`the frame for "${frame.id}" samples resource ${indexOf(binding.resource)}, which is no texture it reads`);
            }
            const name = `_group_${binding.group}_binding_${binding.binding}`;
            const locations = (translated ? [`${name}_vs`, `${name}_fs`] : [name])
              .map((variable) => gl.getUniformLocation(compiled.program, variable))
              .filter((location) => location !== null);
            return { unit, texture: binding.resource, sampler: samplerOf(binding, spec), locations };
          });
        // A pass writing several colours draws through a framebuffer of its own
        // carrying all of them; one or none keeps the single-texture framebuffer or
        // the canvas it had (item 46), so only a multiple-target pass allocates one.
        const targets = colour.map((attachment) => ({ resource: attachment.resource, clear: attachment.clear, resolve: attachment.resolve }));
        // Averaging several samples across the many targets of one pass is not in item
        // 80's scope and is refused by name. Everything else a resolve may and may not be
        // is `graph/validate.ts`'s (item 31 step 2).
        if (targets.length > 1 && targets.some((target) => multisampleColours.has(indexOf(target.resource)))) {
          throw new Error(`the frame for "${frame.id}" keeps several samples in one of a pass's several targets, which this backend does not average`);
        }
        //
        // A pass that draws into half of a pair and tests depth gets its own as well. The
        // half's framebuffer is whichever pass's turn it is to draw there, and two passes
        // may test against two depths. One framebuffer a turn where a target turns, since
        // what is attached to one is fixed when it is made.
        const turning = targets.some((target) => turns.partner(indexOf(target.resource)) !== undefined);
        const multisampled = targets.length === 1 ? multisampleColours.get(indexOf(targets[0].resource)) : undefined;
        let ownFbos: Handle[] | null = null;
        if (targets.length > 1 || (turning && pass.depth && !multisampled)) {
          ownFbos = (turning ? [0, 1] : [0]).map((on) => {
            const fbo = own(framebufferArena, () => gl.createFramebuffer() as WebGLFramebuffer);
            attachTargets(fbo, targets, on);
            return fbo;
          });
        }
        // The depth or stencil this pass tests against (item 48). The pass names the
        // attachment and what to clear it to; the pipeline says how to test — the
        // compare and write of the depth half, the mode of the mask — because the
        // card compiles the test into the pipeline (§8, the reason `spec.depth`
        // holds it). The renderbuffer attaches to the framebuffer the pass draws
        // through: a single target's own, or the multiple-target framebuffer above.
        // A depth pass drawing the frame directly is refused by name.
        //
        // **The reason for that refusal changed under item 20 and the refusal did
        // not.** It was that a depth buffer cannot attach to the default
        // framebuffer, and a pass with no colour target drew the default
        // framebuffer. It now draws the surface, which is a framebuffer of this
        // backend's own and could take a depth attachment — so what stands in the
        // way is only that no depth renderbuffer is attached to it, which is a
        // capability this backend could grow and an item of its own rather than a
        // side effect of a presentation step. WebGPU draws a depth attachment
        // alongside the canvas texture, so the two backends differ here until it is
        // taken; `docs/ROADMAP.md` carries it.
        let depthPlan: PassPlan['depth'] = null;
        if (isRenderPass(pass) && pass.depth) {
          // `validate` holds the attachment to a depth or stencil format, and every one of
          // those has a row in the table the records are built from.
          const record = depthTargets.get(indexOf(pass.depth.resource)) as DepthRecord;
          if (targets.length === 0) {
            throw new Error(`the frame for "${frame.id}" tests depth while drawing the frame directly, and this backend attaches no depth buffer to the target it presents from`);
          }
          // Which framebuffer the depth attaches to, and a multisample target has one
          // of its own (item 21). A pass keeping several samples of its colour draws
          // into the multisample renderbuffer's framebuffer rather than the resolve
          // target's, so the depth has to join *that* one: a framebuffer whose
          // attachments disagree on their sample count is
          // `FRAMEBUFFER_INCOMPLETE_MULTISAMPLE` on every device read on 2026-09-14,
          // and attaching the depth to the resolve target's framebuffer would leave
          // the pass drawing with no depth at all. The counts agree by the time a
          // pass reaches here — `graph/validate.ts` holds every attachment of a pass
          // to its pipeline's count — so what is chosen here is which framebuffer and
          // never whether.
          //
          // **This is where a refusal used to be**, and it said that this backend does
          // not test depth against a multisample target. It was this backend's own
          // capability answer, it became unreachable at step 1, and step 3 replaced it
          // with the lookup it was standing in front of.
          //
          // Only one target can keep several samples: a pass whose *several* targets
          // include a multisample one is refused by name above, so there is no
          // multiple-target framebuffer carrying a multisample attachment to consider.
          const fbos = ownFbos ?? [(multisampled ?? textureAt(targets[0].resource, 0)).fboHandle as Handle];
          for (const fbo of fbos) attachDepth(fbo, record);
          const tested = spec.kind === 'render' ? spec.depth : undefined;
          depthPlan = {
            ...(tested?.compare !== undefined ? { compare: COMPARE[tested.compare] } : {}),
            write: tested?.write ?? false,
            ...(tested?.stencil !== undefined ? { stencil: tested.stencil } : {}),
            ...(record.depth && pass.depth.clear !== undefined ? { clearDepth: pass.depth.clear } : {}),
            ...(record.stencil && pass.depth.stencilClear !== undefined ? { clearStencil: pass.depth.stencilClear } : {}),
            record,
            fbos,
          };
        }
        // The per-draw slice this pass binds a range of before each draw (item 27):
        // the resolved GL buffer, the point its block was bound to, one record's
        // width, and the byte offset each draw reads its record from. Each offset is
        // a whole number of the device's alignment or `bindBufferRange` would refuse
        // it, so an offset this device cannot honour is refused by name here rather
        // than dropped silently. `validate` has already checked the offsets against
        // core WebGPU's 256, which every device's alignment divides, so this fires
        // only where a device reports a coarser one.
        const slice = perDrawBinding(spec);
        let perDrawPlan: GL2PerDraw | null = null;
        if (slice?.perDraw) {
          const buffer = perDrawGLBuffers.get(indexOf(slice.resource)) as WebGLBuffer;
          const offsets = pass.draws.map((draw) => (draw as { perDraw?: number }).perDraw ?? 0);
          for (const offset of offsets) {
            if (offset % perDrawAlignment !== 0) {
              throw new Error(
                `the frame for "${frame.id}" reads a per-draw slice at offset ${offset}, which this device's ${perDrawAlignment}-byte alignment does not allow`
              );
            }
          }
          perDrawPlan = { buffer, binding: PER_DRAW_POINT, size: slice.perDraw.size, offsets };
        }
        // The read-only storage buffers this pass binds whole before its draw
        // (item 92), each resolved to its GL buffer and the point `resolveBlocks`
        // bound its uniform-block form to at compile — the same points
        // `storageBindings` derives here, so the two steps agree. A pass reading
        // none (every fullscreen toy) carries an empty list and binds nothing.
        const storagePlan =
          spec.kind === 'render'
            ? storageBindings(spec, frame).map((storage) => ({
                buffer: storageGLBuffers.get(storage.resource) as WebGLBuffer,
                point: storage.tag.point,
              }))
            : [];
        plans.push({
          program: compiled.program,
          loose: compiled.loose,
          attribute: compiled.attribute,
          // The corner count of each draw the pass carries, one draw apiece (item
          // 26), and the instance count aligned to it (item 28): a draw covering
          // many instances is one `drawArraysInstanced`, one covering a single
          // instance a plain `drawArrays`.
          vertices: pass.draws.map((draw) => (draw as { vertices?: number }).vertices ?? 0),
          instances: pass.draws.map((draw) => (draw as { instances?: number }).instances),
          ranges: pass.draws.map((draw) => ('range' in draw ? draw.range : undefined)),
          targets,
          ownFbos,
          sampled,
          // The vertex buffer of the shader's own geometry, built once and shared by
          // two passes drawing one primitive; null for a fullscreen corners pass.
          geometry: geometryHandle === undefined ? null : buildGeometry(geometryHandle),
          depth: depthPlan,
          perDraw: perDrawPlan,
          storage: storagePlan,
          // The blend the pipeline's first target names. Every target of one pass
          // carries the same blend here by construction: two that differ imply
          // `per-target-blend`, which this backend has not got, so `refusal` has
          // already turned such a frame away.
          blend: blendOf(spec),
          cull: cullOf(spec),
          clockwise: spec.frontFace === 'cw',
          // The rectangle this pass may write into, carried in the top-left origin
          // it is declared in; `drawGL2Frame` owns the flip to this API's
          // bottom-left one (item 16). It is the pass's own rather than the
          // pipeline's, so it reads off `pass` and not `spec`.
          scissor: pass.scissor ?? null,
        });
      }

      // The resident lifetime: one uniform buffer the passes write their values
      // into, allocated through the backend's buffer arena and freed on dispose.
      // The scratch it is filled from is this program's too, and the layout is the
      // first block a pipeline reported, shared because every pipeline of a frame
      // reads the frame's one block.
      const words = blockLayoutMap ? blockWords(blockSize) : null;
      const uboHandle = blockLayoutMap ? own(arena, () => gl.createBuffer() as WebGLBuffer) : null;
      const ubo = uboHandle === null ? null : arena.resolve(uboHandle);

      return {
        refill(next: FrameGraph) {
          return refillBuffers(next, refillable, (slot, data) => {
            gl.bindBuffer(slot.target, slot.buffer);
            // `bufferSubData` rather than a second `bufferData`: the buffer is
            // already the right size — `refillBuffers` refuses a length that moved
            // — and respecifying it would drop the store the driver has placed and
            // ask for another, which is the allocation this whole item is about
            // avoiding.
            gl.bufferSubData(slot.target, 0, data);
            arena.sent(data.byteLength);
          });
        },

        setUniforms(values: Record<string, UniformValue>) {
          counts = repeatCounts(frame, values);
          if (blockLayoutMap && words && ubo) {
            for (const [name, value] of Object.entries(values)) {
              const placed = blockLayoutMap.get(name);
              if (placed) writeUniform(words, placed.at, placed.type, value);
            }
            gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
            gl.bufferData(gl.UNIFORM_BUFFER, words.floats, gl.DYNAMIC_DRAW);
            // Respecified every frame rather than queued, so it is counted here
            // where it lands rather than through `upload`/`flush`: this backend's
            // uniform block is uploaded, not written once (item 22).
            arena.sent(words.floats.byteLength);
            // Bound to point 0, which every pipeline's block was bound to at build.
            gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
            return;
          }
          for (const plan of plans) {
            gl.useProgram(plan.program);
            for (const [name, value] of Object.entries(values)) {
              const loose = plan.loose.get(name);
              if (loose) setLoose(gl, loose, value);
            }
          }
        },

        draw(into?: GPUTexture) {
          // `into` is a WebGPU texture, and a caller holding one has chosen the
          // backend it came from. Handing it here is the same class of caller
          // mistake as a frame of the wrong target, so it is refused by name
          // rather than dropped into a picture nobody captured (item 29).
          if (into !== undefined) {
            throw new Error('WebGL 2 was handed a WebGPU texture to draw into, which it cannot land a frame in');
          }
          // A size change since the last build remakes every frame-following
          // texture and its framebuffer at the new size, since what was in one is
          // gone when it is rebuilt and a later pass would otherwise sample a
          // target of the wrong size.
          if (built.width !== width || built.height !== height) {
            for (const record of textures.values()) if (record.follows) buildTexture(record);
            // A texture respecified at the new size is re-attached to its own
            // framebuffer inside `buildTexture`; a multiple-target pass's framebuffer
            // holds the same textures at several points, so it is re-attached here
            // beside them (item 47).
            for (const plan of plans) plan.ownFbos?.forEach((fbo, on) => attachTargets(fbo, plan.targets, on));
            // A depth or stencil follows the frame the same way, so it is respecified
            // at the new size and re-attached to the framebuffer it tests against
            // beside the colour targets (item 48).
            for (const record of depthTargets.values()) if (record.follows) buildDepth(record);
            for (const { depth } of plans) depth?.fbos.forEach((fbo) => attachDepth(fbo, depth.record));
            // A multisample attachment follows the frame the same way, so its
            // renderbuffer is respecified at the new size and re-attached to its
            // framebuffer beside the colour targets (item 80); `buildMultisample`
            // does both. An average and the samples it came from stay the same
            // picture across a resize this way.
            for (const record of multisampleColours.values()) if (record.follows) buildMultisample(record);
            built.width = width;
            built.height = height;
          }
          // Which way up this frame rasterises, and the three things that follow
          // from it (item 20, step 2d). A frame translated from WGSL carries the
          // build's clip-space y negation, which is half of the only way WebGL 2
          // has of giving WGSL its own top-left framebuffer origin — the WebGPU
          // specification's own coordinate-system discussion names both halves for
          // OpenGL, "flip Y in vertex shader and invert winding direction", and the
          // winding is the second.
          //
          // **Negating y reverses the order a triangle's corners are traversed
          // in**, so a shape wound counter-clockwise in clip space arrives
          // clockwise. Left alone, every front face becomes a back face:
          // `core-count` cancels one square against another by winding to cut a
          // hole with the stencil, and it would cut the hole in the wrong square.
          //
          // Set every draw rather than once at build, because a context draws more
          // than one program and the two kinds of frame want opposite answers.
          const topFirst = translated;
          gl.frontFace(topFirst ? gl.CW : gl.CCW);
          framebufferTopFirst = topFirst;
          // The surface every frame lands in, at the canvas's current size (item
          // 20). Taken before the passes run, since a pass naming no colour target
          // draws into it and the blit at the end of this method reads it.
          const onto = surfaceOf();
          // Each pass in turn draws into its target — a texture's framebuffer, the
          // surface where it names none, or its own framebuffer carrying several
          // colours (item 47) — clearing it first where the pass says so, and
          // sampling any earlier pass's texture bound to a unit. This is the
          // multi-pass loop items 48 to 52 extend (item 46).
          //
          // A repeated run is walked as often as it goes round. Whether another time
          // follows is not asked, since this backend throws no attachment away (item 26).
          for (const step of passOrder(frame, counts)) {
            const plan = plans[step.pass]!;
            // The pass's first target is a single-sample colour texture or a
            // multisample renderbuffer (item 80); both carry a framebuffer and a
            // size, so the draw reads either through the one `primary`.
            const primaryHandle = plan.targets[0]?.resource;
            const primaryMultisample = primaryHandle === undefined ? undefined : multisampleColours.get(indexOf(primaryHandle));
            const primary =
              primaryHandle === undefined ? null : primaryMultisample ?? textureAt(primaryHandle, turn);
            const framebuffer =
              plan.targets.length === 0
                ? onto.framebuffer
                : framebufferArena.resolve(
                    plan.ownFbos ? (plan.ownFbos[turn] ?? plan.ownFbos[0])! : (primary as { fboHandle: Handle }).fboHandle
                  );
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
            const passWidth = primary ? primary.width : width;
            const passHeight = primary ? primary.height : height;
            // **A clear is clipped by the scissor test**, and the pass before this one may
            // have left a rectangle on. WebGPU clears the whole attachment whatever the
            // pass scissors, so the test is off until the draws set it.
            if (hasScissor) gl.disable(gl.SCISSOR_TEST);
            // A pass that draws the frame itself starts it black, which is what WebGPU
            // does with it. Left alone, a pass that covers only part of the frame showed
            // the frame before it through the rest (item 31 step 4). **To reverse**, drop
            // the arm. **What would change the answer**: a pass that could say it keeps
            // the frame, which no field says on either backend.
            if (plan.targets.length === 0) {
              gl.clearColor(...FRAME_CLEAR);
              gl.clear(gl.COLOR_BUFFER_BIT);
            } else if (plan.targets.length > 1) {
              // The fragment stage's output i is written to colour point i, and each
              // attachment is cleared through its own point so two targets can clear
              // to different colours where one `clearColor` could not.
              gl.drawBuffers(plan.targets.map((_target, at) => gl.COLOR_ATTACHMENT0 + at));
              plan.targets.forEach((target, at) => {
                if (target.clear) gl.clearBufferfv(gl.COLOR, at, target.clear);
              });
            } else if (plan.targets[0]?.clear) {
              const clear = plan.targets[0].clear;
              gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
              gl.clear(gl.COLOR_BUFFER_BIT);
            }
            // The depth or stencil this pass empties first, through the buffer kind
            // its format keeps (item 48). A clear writes past whatever mask a later
            // pipeline sets, so the write masks are opened here and the per-pass state
            // below sets them to what the pipeline tests under.
            if (plan.depth) {
              const d = plan.depth;
              if (d.clearDepth !== undefined && d.clearStencil !== undefined) {
                gl.depthMask(true);
                gl.stencilMask(0xff);
                gl.clearBufferfi(gl.DEPTH_STENCIL, 0, d.clearDepth, d.clearStencil);
              } else if (d.clearDepth !== undefined) {
                gl.depthMask(true);
                gl.clearBufferfv(gl.DEPTH, 0, [d.clearDepth]);
              } else if (d.clearStencil !== undefined) {
                gl.stencilMask(0xff);
                gl.clearBufferiv(gl.STENCIL, 0, [d.clearStencil]);
              }
            }
            // The depth and stencil test state this pass draws under (item 48), set
            // every pass of a depth frame because a real context leaks it between
            // them: the depth test on with its compare and write where the pipeline
            // tests distances, the stencil test on with the mode's func, ops and
            // write mask where it masks, and each turned off where the pass tests
            // neither. A frame that tests nothing at all sets none of this, so its
            // call stream is what it was before item 48.
            if (hasDepthStencil) {
              if (plan.depth?.compare !== undefined) {
                gl.enable(gl.DEPTH_TEST);
                gl.depthFunc(plan.depth.compare);
                gl.depthMask(plan.depth.write);
              } else {
                gl.disable(gl.DEPTH_TEST);
                gl.depthMask(false);
              }
              if (plan.depth?.stencil !== undefined) {
                // Per face, since the specification's two face states are the
                // point of the counting modes (item 2): one `stencilFunc` and
                // one `stencilOp` set both faces at once and cannot express a
                // front that adds and a back that takes away.
                const state = STENCIL_STATES[plan.depth.stencil];
                const front = stencilFace(state.front);
                const back = stencilFace(state.back);
                gl.enable(gl.STENCIL_TEST);
                gl.stencilFuncSeparate(gl.FRONT, front.func, state.reference, state.readMask);
                gl.stencilFuncSeparate(gl.BACK, back.func, state.reference, state.readMask);
                gl.stencilOpSeparate(gl.FRONT, front.fail, front.zfail, front.zpass);
                gl.stencilOpSeparate(gl.BACK, back.fail, back.zfail, back.zpass);
                gl.stencilMask(state.writeMask);
              } else {
                gl.disable(gl.STENCIL_TEST);
              }
            }
            // The blend this pass draws under (item 11), set every pass for the
            // same reason the depth and stencil state above it is: a real context
            // leaks blend state between passes, so a pass that names none must turn
            // it off rather than inherit whatever the last one left on. A frame
            // where no pipeline names a blend sets none of this and its call stream
            // is what it was before item 11.
            if (hasBlend) {
              if (plan.blend) {
                gl.enable(gl.BLEND);
                gl.blendEquationSeparate(plan.blend.colour.op, plan.blend.alpha.op);
                gl.blendFuncSeparate(
                  plan.blend.colour.src,
                  plan.blend.colour.dst,
                  plan.blend.alpha.src,
                  plan.blend.alpha.dst
                );
                if (plan.blend.constant) gl.blendColor(...plan.blend.constant);
              } else {
                gl.disable(gl.BLEND);
              }
            }
            // The face this pass throws away and which winding is its front (item 33).
            // A pass that names none turns the one before it off, as a blend does. A
            // translated frame's clip space is the other way up, so what it calls
            // clockwise is counter-clockwise by the time it is here.
            if (hasCull) {
              if (plan.cull === null) gl.disable(gl.CULL_FACE);
              else {
                gl.enable(gl.CULL_FACE);
                gl.cullFace(plan.cull);
              }
            }
            if (hasWinding) gl.frontFace(plan.clockwise === topFirst ? gl.CCW : gl.CW);
            gl.useProgram(plan.program);
            for (const read of plan.sampled) {
              const source = textureAt(read.texture, turn);
              gl.activeTexture(gl.TEXTURE0 + read.unit);
              gl.bindTexture(gl.TEXTURE_2D, textureArena.resolve(source.handle));
              gl.bindSampler(read.unit, read.sampler);
              for (const location of read.locations) gl.uniform1i(location, read.unit);
            }
            // The read-only storage buffers this pass reads (item 92), each bound
            // whole to the point its uniform-block form was linked at, so the shader
            // reads its per-instance record out of the array by `gl_InstanceID`. The
            // whole buffer is bound once here, unlike the per-draw slice the executor
            // binds a range of before each draw (item 27).
            for (const store of plan.storage) gl.bindBufferBase(gl.UNIFORM_BUFFER, store.point, store.buffer);
            drawGL2Frame({
              gl,
              program: plan.program,
              quad,
              attribute: plan.attribute,
              vertices: plan.vertices,
              instances: plan.instances,
              ranges: plan.ranges,
              width: passWidth,
              height: passHeight,
              // The rectangle the pass may write into, handed over in the top-left
              // origin it is declared in; `drawGL2Frame` owns the flip (item 16),
              // and skips it for a frame whose framebuffer is already top-first
              // (item 20).
              ...(hasScissor ? { scissor: plan.scissor } : {}),
              framebufferTopFirst: topFirst,
              ...(plan.geometry ? { geometry: plan.geometry } : {}),
              ...(plan.perDraw ? { perDraw: plan.perDraw } : {}),
            });
            // A pass drawing a multisample attachment averages its samples into the
            // single-sample resolve target by blitting the multisample framebuffer
            // onto the resolve target's, the same average WebGPU takes through a
            // `resolveTarget` on its colour attachment (item 80). Same size and
            // format either side, so the blit resolves rather than scales, and the
            // resolve target — a single-sample colour texture — is what the frame
            // then shows.
            const resolveOut = plan.targets[0]?.resolve;
            if (primaryMultisample && resolveOut !== undefined) {
              const into = textureAt(resolveOut, turn);
              gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebufferArena.resolve(primaryMultisample.fboHandle));
              gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebufferArena.resolve(into.fboHandle as Handle));
              gl.blitFramebuffer(0, 0, primaryMultisample.width, primaryMultisample.height, 0, 0, into.width, into.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            }
          }
          // **A blit is clipped by the scissor test and the passes have just been
          // setting it**, so it is turned off before the two blits below (item 20).
          // This cost a reading to find: the presentation step took `core-scissor`
          // from 11 differing channels of 1,440,000 to 1,213,207, because that
          // preset's last pass leaves a rectangle enabled and the frame then
          // reached the canvas through it. Nothing before this step noticed,
          // because the frame was already on the canvas by the time the pass ended.
          //
          // It is left off rather than restored, which is the state a frame should
          // start from: `submit/gl2.ts` leaves the scissor state alone for a frame
          // where no pass names one, so a frame that scissors used to clip the next
          // frame that does not. Ending every frame with the test off closes that
          // without a second rule.
          gl.disable(gl.SCISSOR_TEST);
          // **Blend, depth, the mask and the culled face end off for the same reason.** A frame that names
          // none of them touches none of them, so one drawn next on this backend was mixed
          // by this one's blend. They go off here, in the frame that turned them on, and
          // not at the start of every frame, which would cost a frame that never blends
          // three calls. **To reverse**, drop the lines and have `showEncoded` turn
          // them off for itself again. **What would change the answer**: a backend that
          // remembers what is on and sets only what differs.
          if (hasBlend) gl.disable(gl.BLEND);
          if (hasCull) gl.disable(gl.CULL_FACE);
          if (hasDepthStencil) for (const test of [gl.DEPTH_TEST, gl.STENCIL_TEST]) gl.disable(test);
          // The picture the frame names is landed on the surface by blitting its
          // texture onto it, where the passes drew into textures rather than the
          // frame's own target. A frame whose last pass drew the frame directly
          // names no present and has already written the surface itself.
          //
          // **This used to blit onto the canvas and now blits onto the surface**
          // (item 20), which costs a presenting frame a second full-frame copy —
          // measured at 0.0125 ms a frame at 800x600 on an RTX 5080 — and buys the
          // thing the step is for: the frame's picture is in one place whatever the
          // frame did, so the blit below and `readPixels` each have one source
          // rather than two. Blitting the present texture at the canvas directly
          // would save the copy and put the condition back.
          if (shown !== undefined) {
            const record = textureAt(shown, turn);
            if (record.kept.internal === gl.SRGB8_ALPHA8) {
              showEncoded(textureArena.resolve(record.handle), record.width, record.height, onto);
            } else if (record.fboHandle !== null) {
              gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebufferArena.resolve(record.fboHandle));
              gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, onto.framebuffer);
              gl.blitFramebuffer(0, 0, record.width, record.height, 0, 0, onto.width, onto.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
            }
          }
          // The presentation step (item 20): whatever the frame did, the surface
          // now holds it and this is the one place it reaches the screen. A caller
          // that only reads pixels reads the surface, so its canvas is left alone.
          if (!pixelsOnly) present(onto);
          if (turns.count === 2) turn = 1 - turn;
        },

        async readBuffer(buffer: BufferHandle, { offset, length }: { offset: number; length: number }) {
          // Nothing on this card writes a buffer, so what one holds is what it was filled
          // with, and one that was handed nothing reads as zeros. That is what WebGPU
          // answers for a buffer no pass has written, such as one only `timed` names.
          const bytes = new ArrayBuffer(length);
          const held = storageGLBuffers.get(indexOf(buffer));
          const filled = refillable.get(indexOf(buffer))?.bytes ?? 0;
          const there = Math.min(length, filled - offset);
          if (held && there > 0) {
            // A target no draw binds to, so no draw's own binding is moved.
            gl.bindBuffer(gl.COPY_READ_BUFFER, held);
            gl.getBufferSubData(gl.COPY_READ_BUFFER, offset, new Uint8Array(bytes, 0, there));
            gl.bindBuffer(gl.COPY_READ_BUFFER, null);
          }
          // A lost context writes nothing into those bytes and raises nothing.
          return gl.isContextLost() ? null : bytes;
        },

        dispose() {
          // Every buffer, texture, framebuffer and renderbuffer this program owns goes
          // back to its arena, and each linked program is deleted once however many
          // passes drew with it. The list is the one a build that threw runs.
          release();
        },
      };
    }),

    resize(w: number, h: number) {
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
      // The surface follows the canvas, so it is respecified here rather than on
      // the next draw (item 20). Its contents are gone when it is respecified, the
      // same as every frame-following texture a program holds, and every frame
      // writes it whole before it is read.
      surfaceOf();
    },

    async readPixels(from?: GPUTexture) {
      // The same caller mistake as `draw`'s `into`: a WebGPU texture read back
      // through the WebGL 2 backend is refused by name rather than silently
      // read as this backend's own framebuffer (item 29).
      if (from !== undefined) {
        throw new Error('WebGL 2 was handed a WebGPU texture to read back, which it cannot read a frame from');
      }
      // The frame's picture is on the surface whatever the frame did — a pass with
      // no colour target drew it and a present blitted it there — so the readback
      // binds that and reads it (item 20). **It used to read whatever framebuffer
      // was left bound**, which was the canvas for a frame drawing it directly and
      // the present texture's own framebuffer for a frame presenting one, since the
      // present blit left its read binding behind. The two agreed, so nothing was
      // wrong with the bytes; what was wrong is that the source depended on what the
      // frame happened to be, which is the condition the presentation step removes.
      const shownSurface = surfaceOf();
      const raw = new Uint8Array(width * height * 4);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, shownSurface.framebuffer);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      // A frame whose vertex stages negated y is already stored top-first, so
      // turning it over here would mirror it (item 20, step 2d). That pairing —
      // the negation kept and the flip kept — is what item 107 measured as a mirror
      // at 344,146 of 1,440,000 channels and wrongly blamed on the negation. The
      // blit onto the canvas takes the opposite branch of the same fact, which is
      // why neither is a mode: one conversion out of the surface is a flip and the
      // other is not, whichever kind of frame drew.
      if (framebufferTopFirst) return raw;
      const rows = new Uint8Array(raw.length);
      const stride = width * 4;
      for (let y = 0; y < height; y++) {
        rows.set(raw.subarray((height - 1 - y) * stride, (height - y) * stride), y * stride);
      }
      return rows;
    },

    /**
     * Releases what this backend allocated and leaves the caller's canvas alone
     * (decided 2026-09-11, item 14).
     *
     * **It used to call `gl.getExtension('WEBGL_lose_context')?.loseContext()` here
     * and that has been removed.** A canvas hands back the same graphics context for
     * as long as it exists, so losing it is not a thing the caller can undo: the next
     * `getContext('webgl2')` on that canvas returns the lost one, where every
     * `getParameter` answers null and draw calls are accepted while the picture stops
     * moving. The WebGPU backend's `dispose` calls `context.unconfigure()`, which is
     * reversible. So one name on one interface meant two different things, and the
     * one a caller could not recover from was the unannounced one.
     *
     * **The canvas is not this renderer's to destroy.** `docs/ARCHITECTURE.md`'s three
     * lifetimes say what a renderer owns, and the canvas is not among them — it is
     * handed in as a parameter. `host/surface.ts`'s `setGraph` exists because of the
     * old behaviour, and a workaround is where that fact used to be written.
     *
     * **The cost that was argued for keeping it does not exist here, and this was
     * measured rather than assumed.** The reason to lose a context is to hand card
     * memory back promptly in a backend with no explicit free. This backend has one
     * and uses it everywhere: every program's own `dispose` deletes its textures,
     * framebuffers, renderbuffers and programs through `gl.delete*`, and
     * `gpu/renderer.ts`'s `dispose` runs all of those before reaching this line, which
     * then frees the quad buffer. By the time control arrived here every GL object
     * this backend created had already been deleted. What `loseContext` uniquely
     * reclaimed was the context and its drawing buffer — which belong to the caller's
     * canvas, not to this.
     *
     * **A caller who does want the context gone owns the canvas and can say so** in
     * one line: `canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()`.
     * That is the escape hatch, and it costs nothing because the object is theirs.
     *
     * **To reverse**: put the `loseContext()` call back on the line after the free.
     * **What would change the answer**: a resource this backend allocates that has no
     * `gl.delete*` of its own, which would make losing the context the only way to
     * reclaim it — there is none today.
     */
    dispose() {
      arena.free(quadHandle);
      // The surface and its framebuffer are the backend's own rather than any
      // program's (item 20), so they are deleted here beside the quad. They are
      // named by no handle and reached through the closure alone, which is why
      // there is a `gl.delete*` here and no arena free — and why the paragraph
      // above still holds: every object this backend allocates has a delete of its
      // own, so losing the context reclaims nothing extra.
      if (surface !== null) {
        gl.deleteFramebuffer(surface.framebuffer);
        gl.deleteTexture(surface.texture);
        surface = null;
      }
      if (encoder !== null) {
        gl.deleteProgram(encoder.program);
        encoder = null;
      }
    },
  };
  return backend;
}
