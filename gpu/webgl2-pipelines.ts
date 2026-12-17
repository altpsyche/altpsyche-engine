/**
 * A render pipeline as WebGL 2 has it: a linked program, the points its blocks are bound
 * to and the uniforms it keeps outside them (item 36 step 2).
 */
import type { FrameGraph, GlslRenderSource, RenderPipelineSpec, UniformValue } from '../graph/types.js';
import { fedName, perDrawBinding } from '../graph/types.js';
import { indexOf } from '../graph/handles.js';
import { wholeBuffers } from '../graph/purposes.js';
import { PipelineCache, pipelineStructureOf } from '../pipeline/cache.js';

export function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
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
export const PER_DRAW_POINT = 1;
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
  named: (member: string) => string
): { layout: Map<string, Placed> | null; size: number } {
  const blocks = gl.getProgramParameter(program, gl.ACTIVE_UNIFORM_BLOCKS) as number;
  if (blocks === 0) return { layout: null, size: 0 };
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  const indices = Array.from({ length: count }, (_, i) => i);
  const names = indices.map((i) => gl.getActiveUniform(program, i)?.name ?? '');
  const offsets = (gl.getActiveUniforms(program, indices, gl.UNIFORM_OFFSET) as number[]) ?? [];
  const blockOf = (gl.getActiveUniforms(program, indices, gl.UNIFORM_BLOCK_INDEX) as number[]) ?? [];
  // A tagged block is one holding a member whose name carries that binding's tag. There is
  // one for each stage that reads it, since the translator writes the block once a stage
  // (item 40), and all of them are bound to the point the binding was assigned. GLSL ES
  // 3.00 has no binding qualifier, so each block is told its point here.
  const taggedBlocks = new Set<number>();
  for (const { tag, point } of tagged) {
    // The whole number, so binding 1 does not answer to binding 10's block.
    const carries = new RegExp(`${tag}(?!\\d)`);
    for (let i = 0; i < count; i++) {
      if ((blockOf[i] ?? -1) >= 0 && !taggedBlocks.has(blockOf[i] as number) && carries.test(names[i] ?? '')) {
        const block = blockOf[i] as number;
        gl.uniformBlockBinding(program, block, point);
        taggedBlocks.add(block);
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
        layout.set(named((names[i] as string).replace(/^.*\./, '')), { at: offset / 4, type: typeName(gl, types[i]) });
      }
    }
    size = gl.getActiveUniformBlockParameter(program, sharedBlock, gl.UNIFORM_BLOCK_DATA_SIZE) as number;
  }
  return { layout, size };
}

/** Where one member of the shared block sits, in words, and what the shader declared it
 * as. The type is the linked program's answer, because a value's own shape cannot say:
 * 3 is 3 whether the shader wants a float or an integer. */
export interface Placed {
  at: number;
  type: string;
}

/** A uniform outside every block, which a GLSL source may declare and WGSL cannot. */
export interface Loose {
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
function looseUniforms(gl: WebGL2RenderingContext, program: WebGLProgram, named: (name: string) => string): Map<string, Loose> {
  const found = new Map<string, Loose>();
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const uniform = gl.getActiveUniform(program, i);
    // A block's member has no location, so this is also what leaves those out.
    const location = uniform && gl.getUniformLocation(program, uniform.name);
    if (location) found.set(named(uniform.name.replace(/\[0\]$/, '')), { location, type: typeName(gl, uniform.type) });
  }
  return found;
}

/** Hands one loose uniform its value through the call its type has. The context refuses
 * any other call and leaves the uniform at what it was. */
export function setLoose(gl: WebGL2RenderingContext, { location, type }: Loose, value: UniformValue): void {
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
export function storageBindings(
  spec: RenderPipelineSpec,
  frame: FrameGraph
): { resource: number; tag: TaggedBlock }[] {
  return wholeBuffers(spec, frame.resources).map((binding, at) => ({
    resource: indexOf(binding.resource),
    tag: { tag: `_group_${binding.group}_binding_${binding.binding}`, point: STORAGE_POINT_BASE + at },
  }));
}

/** One pipeline linked: the program, the shared block's layout where it has that block,
 * its loose uniforms, and the attribute slot the corners are read from. */
export interface LinkedProgram {
  program: WebGLProgram;
  layout: Map<string, Placed> | null;
  size: number;
  loose: Map<string, Loose>;
  attribute: number;
}

/**
 * Links a frame's pipelines as each is asked for, once for each structure, so two passes
 * drawing one pipeline link no second program.
 *
 * The frame's one uniform block is bound to point 0 here, once per linked program rather
 * than every frame, so every pass reading it shares the one buffer `setUniforms` writes —
 * the WGSL model of one uniform buffer read by each pipeline. `frees` takes how each
 * program is given back.
 */
export function pipelinesOf(
  gl: WebGL2RenderingContext,
  frame: FrameGraph,
  translated: boolean,
  frees: (() => void)[]
): (spec: RenderPipelineSpec) => LinkedProgram {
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
  const programCache = new PipelineCache<LinkedProgram>();
  // A uniform keeps the name its source gave it, but for what a translator added, which a
  // caller never wrote: a number where the frame says its names have one, and otherwise this
  // package's own mark, an underscore after a name that ends in a digit or that GLSL keeps
  // for itself. A number used to be dropped from every name, so `u_light_2` was written into
  // `u_light` (item 31 step 4).
  const named = (name: string) =>
    frame.numberedNames || !translated ? fedName(frame, name) : name.replace(/_$/, '');
  return (spec) => {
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
        const resolved = resolveBlocks(gl, linked, tagged, named);
        return {
          program: linked,
          layout: resolved.layout,
          size: resolved.size,
          loose: looseUniforms(gl, linked, named),
          attribute: gl.getAttribLocation(linked, 'position'),
        };
      })
    );
  };
}
