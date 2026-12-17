/**
 * What a WebGL 2 program keeps on the card: its samplers, the textures and renderbuffers
 * its passes draw into, and its buffers (item 36 step 2).
 *
 * Every one is taken under the program's ownership by the call that makes it, so a build
 * that throws halfway gives back what it had made.
 */
import type { BindingSpec, FrameGraph, RenderPipelineSpec, SamplerResource, TextureResource, UniformValue } from '../graph/types.js';
import { resourceOf } from '../graph/types.js';
import type { ResourceHandle, TextureHandle, VertexHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import type { bufferPurposes } from '../graph/purposes.js';
import { followsFrame, sizeAt } from '../graph/refs.js';
import type { turnsOf } from '../graph/turns.js';
import { fedTextures } from '../graph/fed.js';
import { blockWords, writeUniform } from '../graph/uniforms.js';
import type { WebGL2Texture } from '../graph/webgl2-formats.js';
import { WEBGL2_DEPTHS, WEBGL2_TEXTURES, webgl2Attribute } from '../graph/webgl2-formats.js';
import { Arena } from '../resource/arena.js';
import type { Handle } from '../resource/arena.js';
import type { Refillable } from '../resource/refill.js';
import type { GL2Geometry } from '../submit/gl2.js';
import type { Placed } from './webgl2-pipelines.js';
import { modeOfTopology } from './webgl2-state.js';

/** A texture's contents in the array WebGL asks for with each type. The bytes are copied
 * only where they start off the boundary that array needs. */
function viewOf(type: WebGL2Texture['type'], bytes: Uint8Array<ArrayBuffer>): ArrayBufferView<ArrayBuffer> {
  if (type === 'UNSIGNED_BYTE') return bytes;
  const Kind = type === 'FLOAT' ? Float32Array : type === 'HALF_FLOAT' ? Uint16Array : Uint32Array;
  const held = bytes.byteOffset % Kind.BYTES_PER_ELEMENT === 0 ? bytes : bytes.slice();
  return new Kind(held.buffer, held.byteOffset, held.byteLength / Kind.BYTES_PER_ELEMENT);
}

/** Takes a resource the build just made under the program's ownership: how it is freed
 * is recorded in the same call that makes it. */
export type Own = <T>(arena: Arena<T>, make: () => T) => Handle;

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
export function freeingOnThrow<P>(build: (own: Own, frees: (() => void)[], release: () => void) => P): P {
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

/** What the build of one program is handed wherever it makes something. */
export interface Building {
  gl: WebGL2RenderingContext;
  frame: FrameGraph;
  /** The backend's own arena, which every buffer comes out of. */
  arena: Arena<WebGLBuffer>;
  own: Own;
  /** The frame's size now, which a resize changes in place. */
  size: Readonly<{ width: number; height: number }>;
  /** What a later frame may write again, which each resource with contents joins as it is
   * made. */
  refillable: Refillable;
}

/** The enums a depth or a stencil format comes to, or null for a colour format. Either is
 * kept in a renderbuffer rather than a sampled texture, since nothing here reads one
 * between its pixels (item 48). The rows are `graph/webgl2-formats.ts`'s, which `refusal`
 * reads too. */
function depthStencilOf(gl: WebGL2RenderingContext, format: GPUTextureFormat) {
  const row = WEBGL2_DEPTHS[format];
  if (!row) return null;
  return {
    internal: gl[row.internal],
    point: gl[row.point],
    depth: format.startsWith('depth'),
    stencil: format.includes('stencil'),
  };
}

/** The three enums a colour format comes to on this context. `graph/webgl2-formats.ts`
 * holds the rows and `refusal` names a format outside them, so the throw is reached by
 * a caller that skipped it. */
function colourOf(gl: WebGL2RenderingContext, frame: FrameGraph, index: number, format: GPUTextureFormat) {
  const row = WEBGL2_TEXTURES[format];
  if (!row) throw new Error(`the frame for "${frame.id}" keeps resource ${index} in ${format}, which this backend has no texture for`);
  return { internal: gl[row.internal], format: gl[row.format], type: gl[row.type], view: row.type };
}

/**
 * Refuses by name a resource this backend cannot keep.
 *
 * It keeps the frame's one uniform block, the samplers that say how a texture is read
 * between its pixels, a colour texture a pass draws and a later pass samples (the
 * multi-pass shape of item 46), a depth or stencil attachment a pass tests against (item
 * 48), a resident texture arriving with contents of its own, uploaded once (item 78), a
 * ladder generated off those contents (item 50), a colour attachment keeping several
 * samples a pixel, averaged into a single-sample target (item 80), and a depth keeping as
 * many of them as the colour beside it (item 21). The one narrower texture kind still
 * refused here is a storage texture, a compute output this backend has no compute stage
 * to fill.
 */
export function refuseUnkept(frame: FrameGraph, purposes: ReturnType<typeof bufferPurposes>): void {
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
      if (purposes.slices.has(index)) continue;
      if (purposes.samples.has(index)) {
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
    // before this and the WebGPU path reaches the same function through
    // `submit/plan.ts`. A seventh, that a shown resource is a texture the frame
    // declares, was deleted rather than moved: `validate`'s handle safety net had
    // been refusing it all along and this was a second wording of it.
  }
}

/** The sampler one texture is read through: the one its binding names, then the
 * first its pipeline binds, then the first the frame declares for a hand-written
 * GLSL frame, whose pipelines list none. A translated pipeline that binds none
 * loads its textures a texel at a time, so it gets none. */
export type SamplerOf = (binding: BindingSpec, spec: RenderPipelineSpec) => WebGLSampler | null;

/** One sampler object for each sampler the frame declares, bound beside the texture it
 * reads (item 31 step 4). Every texture used to carry the first sampler's filter and wrap
 * on itself, so a second sampler changed nothing. The min filter climbs the ladder where
 * the texture has one: a texture with a single level is told so when it is built, and then
 * the climb has nowhere to go and the read is the plain one. */
export function frameSamplers({ gl, frame, own }: Building, translated: boolean): SamplerOf {
  const WRAPS: Record<SamplerResource['wrap'], number> = {
    clamp: gl.CLAMP_TO_EDGE,
    repeat: gl.REPEAT,
    mirror: gl.MIRRORED_REPEAT,
  };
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
  return (binding, spec) => {
    const isSampler = (index: number) => frame.resources[index]?.kind === 'sampler';
    const index =
      binding.sampler !== undefined
        ? indexOf(binding.sampler)
        : (spec.bindings.map((at) => indexOf(at.resource)).find(isSampler) ??
          (translated ? -1 : frame.resources.findIndex((resource) => resource.kind === 'sampler')));
    return samplers.get(index) ?? null;
  };
}

/** A colour texture, and the framebuffer a pass draws into it through where one does. */
export interface TextureRecord {
  spec: TextureResource;
  /** The format it is kept in, in this context's own enums. */
  kept: ReturnType<typeof colourOf>;
  handle: Handle;
  fboHandle: Handle | null;
  follows: boolean;
  width: number;
  height: number;
}

/** A depth or a stencil, in a renderbuffer. */
export interface DepthRecord {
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

/** A colour keeping several samples of each pixel, in a renderbuffer with a framebuffer of
 * its own, so a pass draws into it and the resolve reads out of it. */
export interface MultisampleRecord {
  spec: TextureResource;
  internal: number;
  handle: Handle;
  fboHandle: Handle;
  samples: number;
  follows: boolean;
  width: number;
  height: number;
}

/** One kind of target: what was built, by the resource's index, and the rebuild of every
 * one that follows the frame. */
interface Kept<R> {
  records: Map<number, R>;
  refit(): void;
}

type Declared = { index: number; spec: TextureResource }[];

/**
 * The frame's textures by how this backend keeps each.
 *
 * A texture declared in a depth or stencil format is a renderbuffer this backend tests
 * against rather than a colour texture it draws into or samples (item 48), so the two are
 * built through different arenas. A colour texture keeping several samples a pixel is a
 * third: a multisample renderbuffer averaged into a single-sample resolve target (item
 * 80). A frame the reader sees is never a depth format and never multisampled, so what it
 * presents is a single-sample colour texture. Each carries the index it sits at in
 * `frame.resources`, so a handle a pass or a present names resolves to the record built for
 * it (item 87).
 */
function texturesByKind(gl: WebGL2RenderingContext, frame: FrameGraph): { colours: Declared; multisampled: Declared; depths: Declared } {
  const colours: Declared = [];
  const multisampled: Declared = [];
  const depths: Declared = [];
  for (const [index, resource] of frame.resources.entries()) {
    if (resource.kind !== 'texture') continue;
    if (depthStencilOf(gl, resource.format) !== null) depths.push({ index, spec: resource });
    else if (resource.samples) multisampled.push({ index, spec: resource });
    else colours.push({ index, spec: resource });
  }
  return { colours, multisampled, depths };
}

/** The arenas a program's targets come out of, one a kind of object because WebGL 2 frees
 * a texture, a framebuffer and a renderbuffer through three different calls, where WebGPU
 * frees one union through the object. Through an arena a freed slot cannot resolve to its
 * successor (item 10). */
interface TargetArenas {
  textures: Arena<WebGLTexture>;
  framebuffers: Arena<WebGLFramebuffer>;
  renderbuffers: Arena<WebGLRenderbuffer>;
}

/** The colour textures a frame declares. One a pass draws into carries a framebuffer and
 * one only sampled needs none. One that follows the frame is remade at the new size on a
 * resize. */
function colourTextures(
  { gl, frame, arena, own, size, refillable }: Building,
  { textures, framebuffers }: TargetArenas,
  declared: Declared,
  turns: ReturnType<typeof turnsOf>
): Kept<TextureRecord> {
  const records = new Map<number, TextureRecord>();
  const fed = fedTextures(frame);
  /** Whether either half of a pair is put to a use, since each is in turn. */
  const usedAs = (index: number, use: TextureResource['use'][number]) =>
    [index, turns.partner(index) ?? index].some((half) => (frame.resources[half] as TextureResource).use.includes(use));
  /** Rows arrive packed, and the context takes them padded to four bytes unless it is
   * told, which matters to every format narrower than that. */
  const packed = (send: () => void) => {
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    send();
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  };
  /** Puts other contents in a texture already made, and makes its ladder again from them
   * (item 35). Into the store it has, for the reason a buffer's are. */
  const rewrite = (record: TextureRecord, data: Uint8Array<ArrayBuffer>) => {
    const { format, type, view } = record.kept;
    gl.bindTexture(gl.TEXTURE_2D, textures.resolve(record.handle));
    packed(() => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, record.width, record.height, format, type, viewOf(view, data)));
    if (record.spec.mips === 'generate') gl.generateMipmap(gl.TEXTURE_2D);
  };
  const build = (record: TextureRecord) => {
    const { width: across, height: down } = sizeAt(record.spec.size, size);
    record.width = across;
    record.height = down;
    const texture = textures.resolve(record.handle);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // A texture arriving with contents is uploaded at level 0 as the frame's one
    // resident image (item 78); a scratch attachment starts empty (null pixels)
    // and is filled by the pass that draws it. The bytes are the first contents
    // of a resident resource, so they are counted through `arena.wrote` the way
    // the geometry (item 77) and the WebGPU backend count theirs (item 22). A
    // content texture does not follow the frame — refused by `validate` where it would —
    // so this runs once for it and the bytes are counted once.
    const contents = record.spec.data ?? null;
    const { internal, format, type, view } = record.kept;
    if (contents) packed(() => gl.texImage2D(gl.TEXTURE_2D, 0, internal, across, down, 0, format, type, viewOf(view, contents)));
    else gl.texImage2D(gl.TEXTURE_2D, 0, internal, across, down, 0, format, type, null);
    if (contents) arena.wrote(contents.byteLength);
    // A ladder is generated off the level-0 contents (item 50): the card averages
    // every level below the first down to a single pixel, the steps the WebGPU
    // backend draws by hand, and how many there are it works out from the size. It
    // runs when the contents arrive rather than every frame, since a content
    // texture does not follow the frame — refused by `validate` where it would — so
    // this runs once for it. A texture with no ladder keeps its one level.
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
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers.resolve(record.fboHandle));
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  };
  for (const { index, spec } of declared) {
    const record: TextureRecord = {
      spec,
      kept: colourOf(gl, frame, index, spec.format),
      handle: own(textures, () => gl.createTexture() as WebGLTexture),
      fboHandle: usedAs(index, 'attachment')
        ? own(framebuffers, () => gl.createFramebuffer() as WebGLFramebuffer)
        : null,
      follows: followsFrame(spec.size),
      width: 0,
      height: 0,
    };
    records.set(index, record);
    build(record);
    const { data } = spec;
    if (data && fed.has(index)) {
      refillable.set(index, { bytes: data.byteLength, last: data, write: (next) => rewrite(record, next) });
    }
  }
  return {
    records,
    refit: () => {
      for (const record of records.values()) if (record.follows) build(record);
    },
  };
}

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
function samplesWithin(gl: WebGL2RenderingContext, frame: FrameGraph): (index: number, samples: number) => number {
  const maxSamples = gl.getParameter(gl.MAX_SAMPLES) as number;
  /** How many samples an attachment asks for against what the device keeps, refused by
   * name here rather than at a framebuffer that comes back incomplete with nothing naming
   * the resource. The colour and depth paths ask it in the same words, because it is one
   * question. */
  return (index, samples) => {
    if (samples > maxSamples) {
      throw new Error(`the frame for "${frame.id}" keeps ${samples} samples of resource ${index}, and this device keeps ${maxSamples}`);
    }
    return samples;
  };
}

/** The depth and stencil attachments a frame declares (item 48). Each follows the frame
 * like the colour targets beside it, so it is remade at the new size on a resize; a
 * distance kept at one size and tested at another would decide which surface is in front
 * out of the wrong pixels. One renderbuffer stands for the resource however many passes
 * attach it, so the second pass tests against the depth the first pass left behind. */
function depthTargets(
  { gl, own, size }: Building,
  { renderbuffers }: TargetArenas,
  declared: Declared,
  within: ReturnType<typeof samplesWithin>
): Kept<DepthRecord> {
  const records = new Map<number, DepthRecord>();
  const build = (record: DepthRecord) => {
    const { width: across, height: down } = sizeAt(record.spec.size, size);
    record.width = across;
    record.height = down;
    gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffers.resolve(record.handle));
    // The same renderbuffer either way, allocated by the call that takes a sample
    // count or the one that does not (item 21). `renderbufferStorageMultisample`
    // takes the depth-renderable internal formats in WebGL 2 core, no extension,
    // and it is the call this backend already makes for a multisample colour
    // attachment. **Nothing resolves a multisampled depth**: a
    // `PassSpec` depth attachment carries no `resolve`, and the samples are
    // discarded at the end of the pass, which is what WebGPU does with one too.
    if (record.samples > 1) {
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, record.samples, record.internal, across, down);
    } else {
      gl.renderbufferStorage(gl.RENDERBUFFER, record.internal, across, down);
    }
  };
  for (const { index, spec } of declared) {
    const kind = depthStencilOf(gl, spec.format) as NonNullable<ReturnType<typeof depthStencilOf>>;
    const record: DepthRecord = {
      spec,
      handle: own(renderbuffers, () => gl.createRenderbuffer() as WebGLRenderbuffer),
      internal: kind.internal,
      point: kind.point,
      depth: kind.depth,
      stencil: kind.stencil,
      samples: within(index, spec.samples ?? 1),
      follows: followsFrame(spec.size),
      width: 0,
      height: 0,
    };
    records.set(index, record);
    build(record);
  }
  return {
    records,
    refit: () => {
      for (const record of records.values()) if (record.follows) build(record);
    },
  };
}

/** The multisample colour attachments a frame declares (item 80). The card keeps several
 * samples of every pixel here and averages them into the single-sample target the pass
 * names, which is the `resolveTarget` the WebGPU backend hands its colour attachment. One
 * follows the frame like the targets beside it, since an average and the samples it came
 * from have to be the same picture. */
function multisampleColours(
  { gl, frame, own, size }: Building,
  { framebuffers, renderbuffers }: TargetArenas,
  declared: Declared,
  within: ReturnType<typeof samplesWithin>
): Kept<MultisampleRecord> {
  const records = new Map<number, MultisampleRecord>();
  const build = (record: MultisampleRecord) => {
    const { width: across, height: down } = sizeAt(record.spec.size, size);
    record.width = across;
    record.height = down;
    gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffers.resolve(record.handle));
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, record.samples, record.internal, across, down);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers.resolve(record.fboHandle));
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, renderbuffers.resolve(record.handle));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  for (const { index, spec } of declared) {
    const samples = within(index, spec.samples as number);
    const record: MultisampleRecord = {
      spec,
      internal: colourOf(gl, frame, index, spec.format).internal,
      handle: own(renderbuffers, () => gl.createRenderbuffer() as WebGLRenderbuffer),
      fboHandle: own(framebuffers, () => gl.createFramebuffer() as WebGLFramebuffer),
      samples,
      follows: followsFrame(spec.size),
      width: 0,
      height: 0,
    };
    records.set(index, record);
    build(record);
  }
  return {
    records,
    refit: () => {
      for (const record of records.values()) if (record.follows) build(record);
    },
  };
}

/** What one pass draws into that a resize has to attach again. */
export interface Attached {
  /** The framebuffers of the pass's own, one a turn, or null where it has none. */
  ownFbos: Handle[] | null;
  targets: { resource: TextureHandle }[];
  depth: { record: DepthRecord; fbos: Handle[] } | null;
}

/** Everything a frame draws into, and the calls that join it up. */
export interface Targets {
  colours: ReadonlyMap<number, TextureRecord>;
  depths: ReadonlyMap<number, DepthRecord>;
  multisampled: ReadonlyMap<number, MultisampleRecord>;
  /** The texture a handle means on a turn. */
  textureAt(handle: ResourceHandle, on: number): TextureRecord;
  textureOf(record: TextureRecord): WebGLTexture;
  framebufferOf(handle: Handle): WebGLFramebuffer;
  /** A framebuffer carrying several colours, each at its own point. */
  framebufferFor(targets: Attached['targets'], on: number): Handle;
  attachDepth(fbo: Handle, record: DepthRecord): void;
  /** Remakes what follows the frame where the frame has changed size since it was built. */
  refit(passes: readonly Attached[]): void;
}

export function frameTargets(building: Building, turns: ReturnType<typeof turnsOf>): Targets {
  const { gl, frame, own, size } = building;
  const arenas: TargetArenas = {
    textures: new Arena<WebGLTexture>((texture) => gl.deleteTexture(texture)),
    framebuffers: new Arena<WebGLFramebuffer>((framebuffer) => gl.deleteFramebuffer(framebuffer)),
    renderbuffers: new Arena<WebGLRenderbuffer>((buffer) => gl.deleteRenderbuffer(buffer)),
  };
  const declared = texturesByKind(gl, frame);
  const colours = colourTextures(building, arenas, declared.colours, turns);
  const within = samplesWithin(gl, frame);
  const depths = depthTargets(building, arenas, declared.depths, within);
  const multisampled = multisampleColours(building, arenas, declared.multisampled, within);
  // The size the targets were last built at, so a resize between build and draw remakes
  // the ones that follow before a pass reads a target of the wrong size.
  const built = { ...size };

  const textureAt = (handle: ResourceHandle, on: number) => colours.records.get(turns.at(indexOf(handle), on)) as TextureRecord;

  /** Attaches several colours to one framebuffer, each texture at a successive colour
   * point so the fragment stage's output i lands in attachment i. Its textures are
   * respecified at the new size on a resize, so this is called again beside them there. */
  const attachTargets = (fbo: Handle, targets: { resource: TextureHandle }[], on: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, arenas.framebuffers.resolve(fbo));
    targets.forEach((target, at) => {
      const record = textureAt(target.resource, on);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0 + at,
        gl.TEXTURE_2D,
        arenas.textures.resolve(record.handle),
        0
      );
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  /** Attaches a depth or stencil renderbuffer to the framebuffer a pass draws through, at
   * the point its format keeps (item 48). Called again on a resize beside the colour
   * re-attach, since the renderbuffer is respecified at the new size there. */
  const attachDepth = (fbo: Handle, record: DepthRecord) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, arenas.framebuffers.resolve(fbo));
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, record.point, gl.RENDERBUFFER, arenas.renderbuffers.resolve(record.handle));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  return {
    colours: colours.records,
    depths: depths.records,
    multisampled: multisampled.records,
    textureAt,
    textureOf: (record) => arenas.textures.resolve(record.handle),
    framebufferOf: (handle) => arenas.framebuffers.resolve(handle),
    framebufferFor(targets, on) {
      const fbo = own(arenas.framebuffers, () => gl.createFramebuffer() as WebGLFramebuffer);
      attachTargets(fbo, targets, on);
      return fbo;
    },
    attachDepth,
    refit(passes) {
      if (built.width === size.width && built.height === size.height) return;
      colours.refit();
      // A texture respecified at the new size is re-attached to its own framebuffer as it
      // is rebuilt; a multiple-target pass's framebuffer holds the same textures at
      // several points, so it is re-attached here beside them (item 47).
      for (const { ownFbos, targets } of passes) ownFbos?.forEach((fbo, on) => attachTargets(fbo, targets, on));
      depths.refit();
      for (const { depth } of passes) depth?.fbos.forEach((fbo) => attachDepth(fbo, depth.record));
      multisampled.refit();
      built.width = size.width;
      built.height = size.height;
    },
  };
}

/** Sends a buffer its first contents, and keeps it as one a later frame may write again.
 * Its binding target goes with it, since GL writes a buffer by where it is bound. */
function fill({ gl, arena, refillable }: Building, index: number, target: number, buffer: WebGLBuffer, data: Uint8Array<ArrayBuffer>): void {
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  arena.wrote(data.byteLength);
  refillable.set(index, {
    bytes: data.byteLength,
    last: data,
    write(next) {
      gl.bindBuffer(target, buffer);
      // `bufferSubData` rather than a second `bufferData`: the buffer is already the right
      // size, since `refillContents` sends any other to `lengthen`, and respecifying it
      // would drop the store the driver has placed and ask for another.
      gl.bufferSubData(target, 0, next);
    },
    // The same buffer with a store of another length, so nothing that holds it has to be
    // told (item 35 step 5).
    lengthen(next) {
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, next, gl.STATIC_DRAW);
    },
  });
}

/** The geometry a pipeline names, built the first time it is asked for. */
export type GeometryOf = (handle: VertexHandle) => GL2Geometry;

/** The vertex and index buffers of the shader's own geometry (item 77), each allocated
 * through the backend's buffer arena so a freed handle is caught rather than naming
 * whatever the context hands back next (item 10), and freed on dispose. Its bytes are the
 * first contents of a resident resource, so they are counted through `arena.wrote` the way
 * WebGPU counts geometry (item 22). Cached by the geometry's index (item 87), so two
 * passes drawing one primitive upload it once. A geometry the frame does not declare, or
 * one whose index buffer it names but does not carry, is refused by name. */
export function geometryIn(building: Building): GeometryOf {
  const { gl, frame, arena, own } = building;
  const geometryPlans = new Map<number, GL2Geometry>();
  // One buffer for each resource of indices, however many geometries it orders, since a later
  // frame's contents are written by the resource and reach one buffer.
  const ordered = new Map<number, WebGLBuffer>();
  return (handle) => {
    const key = indexOf(handle);
    const cached = geometryPlans.get(key);
    if (cached) return cached;
    const vertices = resourceOf(frame, handle);
    if (!vertices || vertices.kind !== 'vertices') throw new Error(`the frame for "${frame.id}" draws resource ${key}, which is no geometry it declares`);
    if (!vertices.data) throw new Error(`the geometry ${key} on "${frame.id}" arrived with no vertices to draw`);
    const vertexHandle = own(arena, () => gl.createBuffer() as WebGLBuffer);
    const vertexBuffer = arena.resolve(vertexHandle);
    fill(building, key, gl.ARRAY_BUFFER, vertexBuffer, vertices.data);
    let index: GL2Geometry['index'];
    if (vertices.indices !== undefined) {
      const indices = resourceOf(frame, vertices.indices);
      if (!indices || indices.kind !== 'indices') {
        throw new Error(`the geometry ${key} on "${frame.id}" orders itself by resource ${indexOf(vertices.indices)}, which it does not declare`);
      }
      if (!indices.data) throw new Error(`the geometry ${key} on "${frame.id}" arrived with no indices to order it`);
      const at = indexOf(vertices.indices);
      let indexBuffer = ordered.get(at);
      if (!indexBuffer) {
        indexBuffer = arena.resolve(own(arena, () => gl.createBuffer() as WebGLBuffer));
        fill(building, at, gl.ELEMENT_ARRAY_BUFFER, indexBuffer, indices.data);
        ordered.set(at, indexBuffer);
      }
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
}

/**
 * The buffers a shader reads as a uniform block: the per-draw slices (item 27) and the
 * read-only storage buffers (item 92), by the resource's index.
 *
 * Each is allocated through the backend's buffer arena so a freed handle is caught rather
 * than naming whatever the context hands back next (item 10), uploaded once with the
 * records the build wrote, and freed on dispose. Its bytes are the first contents of a
 * resident resource, so they are counted through `arena.wrote` the way the geometry (item
 * 77) and the WebGPU backend count theirs (item 22). A scene's per-object buffer carries a
 * record per copy the shader reads by `gl_InstanceID`, the shared views buffer one matrix
 * per view; both reach the card as bytes here.
 */
export function blockBuffers(building: Building, indices: Iterable<number>): Map<number, WebGLBuffer> {
  const { gl, frame, arena, own } = building;
  const buffers = new Map<number, WebGLBuffer>();
  for (const index of indices) {
    const spec = frame.resources[index];
    if (!spec || spec.kind !== 'buffer') continue;
    const handle = own(arena, () => gl.createBuffer() as WebGLBuffer);
    const buffer = arena.resolve(handle);
    // Bound whatever it holds, since binding is what makes it a buffer.
    if (spec.data) fill(building, index, gl.UNIFORM_BUFFER, buffer, spec.data);
    else gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
    buffers.set(index, buffer);
  }
  return buffers;
}

/** The layout and the size of the frame's one uniform block. */
export interface Block {
  layout: Map<string, Placed>;
  size: number;
}

/** The frame's one uniform buffer, which the passes' values are written into, allocated
 * through the backend's buffer arena and freed on dispose. The scratch it is filled from is
 * this program's too. The answer writes a set of values and sends them. */
export function uniformBlock({ gl, arena, own }: Building, { layout, size }: Block): (values: Record<string, UniformValue>) => void {
  const words = blockWords(size);
  const ubo = arena.resolve(own(arena, () => gl.createBuffer() as WebGLBuffer));
  return (values) => {
    for (const [name, value] of Object.entries(values)) {
      const placed = layout.get(name);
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
  };
}
