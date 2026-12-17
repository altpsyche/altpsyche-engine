/**
 * What a backend is, stated so the two of them stay interchangeable.
 *
 * The test this interface has to pass is that a caller never has to know which
 * backend it holds. That is a live risk rather than a theoretical one, because
 * the two backends specialize a shader by different mechanisms: one hands the
 * tier numbers in when the pipeline is made, the other has a variant compiled
 * per tier. So a caller asks for a program for a shader at a tier and the
 * difference stays inside the backend. **A method one backend has to throw from
 * is the wrong method.**
 */

import type { Capability } from './capability.js';
import type { TransientSize } from './refs.js';
import type {
  BufferHandle,
  IndexHandle,
  ModuleHandle,
  PipelineHandle,
  ResourceHandle,
  SamplerHandle,
  TextureHandle,
  VertexHandle,
} from './handles.js';
import { indexOf } from './handles.js';

export type BackendName = 'webgl2' | 'webgpu';

/** Which language a backend takes its shaders in. It is not the same thing as
 * the backend's name, because it is the graph that has to be fetched for a
 * target and a reader is sent one of them rather than both. */
export type ShaderTarget = 'glsl' | 'wgsl';

export type UniformValue = number | number[];

/**
 * One shader document, carrying its source under the language it is authored in
 * rather than a bare `code` string whose language something else decides (item
 * 94). A document is named, carried and referenced by the one name it has, which a
 * role fixed to a three-value union — fragment, vertex, wgsl — could not, since two
 * WGSL documents share one role between them and carry two distinct texts.
 *
 * `modules` and this type are now a **compute stage's** carrier alone: item 99
 * moved a render pipeline's two stages onto the pipeline itself (`RenderSource`), so
 * a render frame names no module and a compute frame names one per compute stage. A
 * compute frame's modules are all `WgslModule` and a render frame carries an empty
 * `modules` list; nothing reads a language off the shape of a document (§17 decision
 * 6), it reads `frame.authored`.
 */
export interface WgslModule {
  /** The document's name — the key a loader fetches its text under and a file
   * resolves to, since a document is read from a file and a file needs a name.
   * It is not a resource identity: a compute pipeline names its module by
   * `ModuleHandle` (the index in `modules`), and a backend resolves it by that
   * handle, never by this name (item 87). */
  name: string;
  /** The WGSL text on a frame a backend draws, and an empty string on the
   * build-time shape a producer names but a loader has not filled yet. */
  wgsl: string;
  /** What this rung asks of the source, by the names it declares as overridable.
   * The text is the same at every rung, so these numbers are the only thing
   * separating a phone's picture from a desktop's, and they are spent when the
   * pipeline is made rather than written into the code. */
  constants?: Record<string, number>;
}

/** One document of a GLSL-authored shader — the authored truth on this arm, one
 * stage's text. GLSL ES 3.00 has no compute stage, so a GLSL frame names no module
 * (its render pipelines carry their own source, item 99) and this type never sits
 * in a frame's `modules`; it survives as the GLSL arm of `ModuleSpec` the union
 * keeps symmetric. */
export interface GlslModule {
  /** The document's name — the loader's fetch key, the same as a WGSL document's. */
  name: string;
  /** The authored GLSL text of one stage's document, empty at build time for the
   * reason a WGSL document's `wgsl` is. */
  glsl: string;
  constants?: Record<string, number>;
}

/** One shader document, discriminated by its frame's `authored` language, never by
 * which fields it carries. */
export type ModuleSpec = WgslModule | GlslModule;

/** One render pipeline's two stage texts under one language — a vertex and a
 * fragment — the shape §9 gives a WGSL or GLSL render source (item 102/103). A
 * render pipeline compiles from two stages, and authoring them apart — a shared
 * vertex library with a per-material fragment beside it — is ordinary practice, so
 * the pair is two texts and not one. The two may hold the same text, which is the
 * common case a fullscreen toy and every corpus preset make (one WGSL file both
 * stages compile from); item 3's two-distinct-document capability is what forbids
 * collapsing them to a single string. Empty on the build-time shape a loader has
 * not filled yet. */
export interface WgslPair {
  vertex: string;
  fragment: string;
}
/** The GLSL half of the same pair: the vertex and fragment a WebGL 2 program links
 * from — a WGSL frame's baked translation (§17 decision 2, item 41) or a GLSL
 * frame's authored truth (§17 decision 6). Named apart from `WgslPair` because §9
 * names both and the two are not the same fact. */
export interface GlslPair {
  vertex: string;
  fragment: string;
}

/** One render stage's entry point and the document key a loader fetched its text
 * under — the two facts §9's source arms leave no slot for, so item 103 relocates
 * them off the source onto the pipeline. Two render pipelines drawing one file name
 * it by the same `document` key and a loader fetches it once; each pipeline still
 * carries its own copy of the stage text on its `source` pair (item 99). */
export interface RenderStage {
  /** The document name a loader fetches this stage's text under — one WGSL file
   * (both stages share it), or one half of a GLSL pair. The loader dedups by it. */
  document: string;
  /** The entry point this stage runs inside its document. */
  entry: string;
}

/**
 * A WGSL-authored render pipeline's source (§9): the WGSL both stages compile from,
 * and — where a build baked it — the GLSL a WebGPU-less device draws it on WebGL 2
 * through (§17 decision 2, item 41). The arm a WGSL frame's render pipelines carry.
 */
export interface WgslRenderSource {
  /** The WGSL each stage compiles, a pair for the reason item 3/102 gives. */
  wgsl: WgslPair;
  /** The baked GLSL of this pipeline's two stages, a single `{ vertex; fragment }`
   * built per pipeline from the entry points it runs (item 103, collapsing item
   * 94's entry-point-keyed `Record`). Present so a device without WebGPU draws this
   * WGSL pipeline on WebGL 2 through the bake that carries it; absent where the
   * build baked no translation. Read only by `glslFrameOf`; neither backend nor the
   * pipeline cache reads it, because each draws a frame already in its own language. */
  glsl?: GlslPair;
  /** What this pipeline's source asks of its rung, by the names it declares as
   * overridable — spent when the pipeline is made rather than written into the
   * text. */
  constants?: Record<string, number>;
}

/**
 * A GLSL-authored render pipeline's source (§9): the GLSL a WebGL 2 program links
 * from, the authored truth with no translation, because GLSL selects WebGL 2
 * wherever it runs and GLSL-to-WGSL is deferred (§17 decision 6). The arm a GLSL
 * frame's render pipelines carry.
 */
export interface GlslRenderSource {
  glsl: GlslPair;
  constants?: Record<string, number>;
}

/**
 * A render pipeline's own source (item 99), in §9's two arms.
 *
 * It carries **no `authored` discriminant of its own**: which language a source is
 * read under is the frame's `authored`, its single home since item 94 (invariant
 * 5), and a second copy on the source would be two homes for one fact. §9's arms
 * list `authored` per source; item 103 reconciles that against item 94 by dropping
 * the per-source copy and letting the frame's discriminant win — a WGSL frame's
 * render pipelines carry the `WgslRenderSource` arm, a GLSL frame's the
 * `GlslRenderSource` arm. The arm is therefore selected by the frame that owns the
 * pipeline, never by which fields the source happens to carry.
 */
export type RenderSource = WgslRenderSource | GlslRenderSource;

/** Where one uniform sits in the block Slang gathers them all into. Read off the
 * reflection the compiler emits, because the layout is the compiler's to decide
 * and anything working it out from the source is a second answer that can
 * disagree with the first. */
export interface UniformSlot {
  name: string;
  offset: number;
  size: number;
}

/**
 * The block of numbers a page feeds by name. Every shader has exactly one.
 *
 * The positions are absent for a GLSL pair, and that absence is the instruction
 * to ask the linked program where its members sit. The driver decides them there
 * and it has been measured not to use the source's declaration order, while a
 * WebGPU pipeline has nothing to ask, so the build computes them and sends them.
 */
export interface UniformResource {
  kind: 'uniform';
  block?: UniformSlot[];
}

/** A texture the frame writes, reads or shows. `use` is what the usage flags are
 * built from, so a texture a pass writes and a later pass reads names both, and a
 * flag nothing asked for is a texture the driver refuses the pipeline over.
 *
 * `size` is a whole-size descriptor (`{ scale }` or `{ width, height }`), not a
 * per-axis pair: `{ scale: 1 }` follows the frame, and what was in a
 * frame-following texture is gone when it is rebuilt, because carrying the old
 * contents over means scaling them and that is a decision about a picture the
 * renderer has no business making. `{ scale: 0.5 }` is a half-resolution target
 * the old `[Extent, Extent]` pair could not say. */
export interface TextureResource {
  kind: 'texture';
  size: TransientSize;
  format: GPUTextureFormat;
  use: ('storage' | 'sample' | 'attachment')[];
  /** Where its first contents come from, absent for a texture that starts empty.
   * The whole address is written rather than the name of one of a rung's files,
   * which is how a document says where it lives, because the bytes are the same
   * at every rung and there is nothing for a rung name to choose between. */
  source?: string;
  /** Whether this texture carries a ladder of smaller copies of itself, each half
   * the size of the one above it down to a single pixel, which is what lets it be
   * read at any size without the picture sparkling as it shrinks. Nothing in
   * WebGPU makes them, so the backend draws each level from the one above it.
   *
   * Absent for a texture read at its own size only. It is a fact about the
   * texture rather than about a read, because the levels have to exist before any
   * read can name one, and which level a read lands on is in the source. */
  mips?: 'generate';
  /** How many samples of each pixel this texture keeps, absent for the one every
   * other texture keeps. Four is the only count core WebGPU guarantees, so it is
   * the only one a description may carry, and the absence of the field is one.
   *
   * A texture holding several samples of a pixel is the narrowest kind there is:
   * nothing can copy out of it, nothing can write into it from outside, it can
   * carry no ladder, and a shader reads it only through a binding declared as
   * multisampled. So it is written by a pass and averaged into a single-sampled
   * texture of the same size and format at the end of that pass, which is what
   * the resolve name on the pass's colour says.
   */
  samples?: 4;
  /** Those contents, once fetched, which is four bytes a pixel in the texture's
   * own format laid out row by row. It is absent from a description for the same
   * reason a uniform block's positions are: the build writes an address and the
   * runtime fills in what came back from it. */
  data?: Uint8Array<ArrayBuffer>;
}

/** How a texture is read when a shader samples between its pixels rather than at
 * one of them. It is a resource of its own rather than a field on the texture
 * because a sampler is bound separately in WGSL and two shaders may read one
 * texture through different ones. */
export interface SamplerResource {
  kind: 'sampler';
  filter: 'nearest' | 'linear';
  wrap: 'clamp' | 'repeat' | 'mirror';
}

/** Geometry the build generated, because a buffer's contents are numbers and no
 * source file holds them. The layout travels with the bytes rather than being
 * declared beside the pipeline, since a vertex written as four floats and read as
 * three is every vertex after the first read out of the middle of the last one.
 *
 * The topology is here for the same reason: which vertices make one triangle is a
 * fact about the order the indices were written in, so the generator that wrote
 * them is what answers it. */
export interface VertexResource {
  kind: 'vertices';
  /** Bytes from the start of one vertex to the start of the next. */
  stride: number;
  /** Each field of one vertex, at the location the source reads it at. */
  attributes: { location: number; offset: number; format: GPUVertexFormat }[];
  topology: GPUPrimitiveTopology;
  count: number;
  /** The indices that put these vertices in order, absent for geometry drawn
   * straight through in the order it was written. One handle rather than a copy of
   * the index resource, so the two cannot come apart. */
  indices?: IndexHandle;
  /** Where the bytes come from, and those bytes once fetched, which is the split
   * every generated resource carries: the build writes an address and the runtime
   * fills in what came back from it. */
  source?: string;
  data?: Uint8Array<ArrayBuffer>;
}

/** Which vertex each corner of each triangle is, as the numbers the card reads
 * them out of the vertex buffer by. It is a resource of its own rather than a
 * field on the geometry because it is a buffer of its own on the card, and the
 * vertex resource names it so the pair cannot be declared apart. */
export interface IndexResource {
  kind: 'indices';
  format: 'uint16' | 'uint32';
  count: number;
  source?: string;
  data?: Uint8Array<ArrayBuffer>;
}

/** A block of bytes a shader reads or writes, which is where a number the card
 * worked out for itself has to live. A texture holds a picture and a uniform
 * block holds what a page fed in, so neither can hold a count a compute pass
 * arrived at and a later pass has to act on.
 *
 * How big it is comes from the entry, because the type a source declares may be
 * an array with no length at all, and bytes is the number the card takes.
 *
 * Whether the shader may write into it is the declaration's own access, and it
 * decides which kind of layout entry the binding is: a card refuses a pipeline
 * whose layout says a buffer is written where the source only reads it. */
export interface BufferResource {
  kind: 'buffer';
  /** What its author calls it, which `declaredFrame` fills in and `bufferNamed` looks up.
   * Nothing draws or binds by it: a pass and a binding name a buffer by its handle. */
  name?: string;
  bytes: number;
  access: 'read' | 'read-write';
  /** Where its first contents come from, absent for a buffer that starts empty.
   * A buffer a pass fills or a query resolves into needs none, and one the shader
   * only reads carries the numbers a copy of a pipeline is handed, which no source
   * file holds. The whole address is written rather than a rung's file name for
   * the reason a texture's is: the bytes are the same at every rung. */
  source?: string;
  /** Those contents once fetched, laid out the way the shader reads them, which is
   * the same split every generated resource carries: the build writes an address
   * and the runtime fills in what came back from it. */
  data?: Uint8Array<ArrayBuffer>;
}

export type ResourceSpec =
  | UniformResource
  | TextureResource
  | SamplerResource
  | BufferResource
  | VertexResource
  | IndexResource;

/** Where a pipeline finds one of the resources it reads, written down rather than
 * asked of the driver. The numbers come off the source's own attributes, and the
 * stages are what a layout needs: a visibility narrower than the stage that reads
 * the resource is a pipeline the driver refuses, and a wider one is accepted
 * while claiming a stage reads something it does not. */
export interface BindingSpec {
  group: number;
  binding: number;
  /** The resource by its handle — the index of the resource on the frame,
   * whatever its kind, so one binding may name a uniform block, a texture, a
   * sampler or a storage buffer and the kind is the resource's own. */
  resource: ResourceHandle;
  visibility: ('vertex' | 'fragment' | 'compute')[];
  /** How this binding reads its texture, where the resource alone cannot say.
   * Both halves of a swapping pair are written by one pass and sampled by
   * another, so the resource is used both ways and the layout kind is the
   * binding's rather than the resource's. Absent for a texture used one way and
   * for everything that is not a texture. */
  reads?: 'storage' | 'sample';
  /** Which sampler this texture is read through, for a source whose language keeps the
   * two as one variable. GLSL does, so a WebGL 2 frame says it here and
   * `glslFrameOf` works it out from the WGSL it translated. WebGPU reads the pair off
   * the shader and ignores this. Absent, a WebGL 2 texture is read through the first
   * sampler its pipeline binds. */
  sampler?: SamplerHandle;
  /** How this binding reaches its buffer, where the resource alone cannot say. A
   * buffer one stage writes and another only reads is bound under two
   * declarations, and a vertex stage may hold the read-only kind alone, so the
   * resource is writable and this binding is not. Absent for a binding whose
   * access is the resource's own, and for everything that is not a buffer. It may
   * narrow the resource's access and never widen it. */
  access?: 'read' | 'read-write';
  /** That this binding reads one `size`-byte slice of its buffer chosen per
   * draw rather than the whole buffer, absent for a binding every draw reads the
   * same. The buffer it names is bound as a uniform with a dynamic offset the
   * draw supplies (`DrawSpec.perDraw`): a `hasDynamicOffset` uniform binding on
   * WebGPU, a `bindBufferRange` on WebGL 2 — the same slice either way, per
   * §8. `size` is the width of one record, fixed for the binding, so the draw
   * carries the offset alone (one field either way). A thousand draws reading a
   * thousand transforms out of one buffer is what this is for. */
  perDraw?: { size: number };
}

/** The source this pipeline draws with — its two stages and their bake, one per
 * render pipeline (item 99) — and where its resources are. The vertex stage is
 * `'fullscreen'` where the backend covers the frame with its own three corners,
 * which is what a WGSL source has no vertex document for; naming a document instead
 * is the vertex program being the shader's own. */
export interface RenderPipelineSpec {
  kind: 'render';
  /** This pipeline's own source: the pair of stage texts it compiles and, on a
   * WGSL frame, their baked GLSL (item 99). It replaces the `ModuleHandle` pair
   * that indexed a shared `modules` pool, so each render pipeline resolves to
   * exactly one source carrying its own two stage texts and no WGSL document is
   * shared across two of them. The entry points and fetch keys that name where each
   * stage's text is run and read ride the pipeline's `vertex`/`fragment` below,
   * because §9's source arms leave no slot for them (item 103). */
  source: RenderSource;
  /** The fragment stage's entry point and the document key its text was fetched
   * under. Every render pipeline has one. */
  fragment: RenderStage;
  /** The vertex stage's entry point and fetch key, **absent where the backend
   * supplies its own three fullscreen corners** and the source has no vertex half.
   * This absence is the fullscreen marker item 103 relocated off the source (it was
   * `source.vertex === 'fullscreen'`); a pipeline naming a vertex stage draws that
   * stage's own geometry. */
  vertex?: RenderStage;
  /** The geometry this pipeline reads one vertex at a time, absent where the
   * vertex stage reads no buffer at all. The pipeline names it rather than the
   * pass, because what a pipeline needs from it is the layout it was written
   * under and a layout is spent when the pipeline is made. */
  geometry?: VertexHandle;
  /** Empty where the compiled program reports its own, which is every GLSL pair:
   * GLSL ES 3.0 declares no binding number for a uniform block and the linked
   * program answers with a block index instead. */
  bindings: BindingSpec[];
  /** How this pipeline treats the depth of what it draws, absent where nothing it
   * draws can be behind anything else. `compare` is the test a fragment has to
   * pass against what is already there, and `write` is whether passing it leaves
   * the new depth behind: a surface drawn in front of another with the write off
   * lets the far one show through it rather than hiding it.
   *
   * It is the pipeline's rather than the pass's because the card takes it when
   * the pipeline is made, so two surfaces tested differently are two pipelines
   * over one attachment. */
  /** The depth and stencil state, which is one thing on the card however many
   * halves the format has. `compare` and `write` are the depth half and are
   * absent for a format that keeps no depth, and `stencil` is what this pipeline
   * does to the mask.
   *
   * It is spent here rather than on the pass for the same reason the vertex
   * layout is: the card compiles the comparison into the pipeline, so two
   * surfaces tested differently over one attachment are two pipelines rather than
   * one pipeline told twice. */
  depth?: {
    format: GPUTextureFormat;
    compare?: GPUCompareFunction;
    write?: boolean;
    stencil?: StencilMode;
  };
  /** What each colour the fragment stage returns is written into, absent where it
   * returns one and that one is the frame the reader sees.
   *
   * `blend` is how a colour is mixed with what the attachment already holds, so a
   * surface with an alpha below one lets what was drawn before it show through
   * rather than replacing it. Absent, a colour replaces.
   *
   * Naming these is all or nothing: a pipeline naming them writes only the
   * textures its pass attaches, and the frame's own attachment is not among
   * them, so the format of the frame is the backend's answer alone and is never
   * written into a description that could disagree with it. Which of the
   * textures the reader ends up seeing is what the frame's `present` says. */
  targets?: { format: GPUTextureFormat; blend?: GPUBlendState }[];
  /** Which face of a triangle is thrown away before it is shaded, absent or `'none'`
   * where both are drawn. `'back'` leaves the far side of a closed solid unshaded, and
   * draws the same picture, since nothing sees the inside of one.
   *
   * It is the pipeline's because the card takes it when the pipeline is made, and it is
   * in the card's own word for the reason `topology` is. A line and a point have no face
   * and are always drawn. */
  cullMode?: GPUCullMode;
  /** Which way a triangle's corners run on the screen where it is seen from its front,
   * absent for counter-clockwise. It decides what `cullMode` throws away, what a shader
   * is told in `front_facing`, and which face of a counting stencil a triangle is. It is
   * the same on both backends: WebGL 2 draws a translated frame the other way up, and
   * turns this round to match. */
  frontFace?: GPUFrontFace;
  /** How many samples of each pixel the attachments of this pipeline's pass keep,
   * absent where they keep one. It is the pipeline's as well as the texture's for
   * the same reason a format is both: the card takes the count when the pipeline
   * is made and again when the pass is opened, and it reports a disagreement
   * against whichever of the two arrived second. Written in both places and
   * compared where the pass is read, so the description is refused by name.
   *
   * A pipeline drawing the frame the reader sees never carries one, because the
   * frame's own target keeps a single sample. */
  samples?: 4;
}

/** How much compute work one pass runs: a whole count of workgroups, or a buffer
 * to read that count out of.
 *
 * `[n, n, n]` is the count itself. A producer works it out from the size it has —
 * `groupsToCover` in `graph/refs.ts` covers a pixel size in whole blocks of the
 * pipeline's workgroup size — so no size and no block count is written down a
 * second time where the backend could disagree with it. The runtime `'frame'` and
 * `{ over }` variants that had the backend derive the count at draw time are gone
 * (item 72): that computation lived below the §7 layer boundary and the size it
 * needs is the producer's, not the device's.
 *
 * Naming a buffer runs however much the three words at the start of it say, which
 * is the same arrangement a drawn pass has: the count arrives from a pass rather
 * than from the description. */
export type Groups = [number, number, number] | { indirect: BufferHandle };

/** A program run over a grid of work items rather than over the frame's corners.
 * The block size is read off the source's own `@workgroup_size`, because the
 * dispatch count is computed from it and a number written down twice can disagree
 * with the source while everything still compiles. */
export interface ComputePipelineSpec {
  kind: 'compute';
  compute: { module: ModuleHandle; entry: string };
  bindings: BindingSpec[];
  workgroup: [number, number, number];
}

export type PipelineSpec = RenderPipelineSpec | ComputePipelineSpec;

/** How much drawing one pass does. Counting vertices is the backend's own corners
 * covering the frame, and counting instances alone is the geometry its pipeline
 * names, as many times over as it says: the count of vertices is the resource's
 * and repeating it here is a number that could disagree with the buffer.
 *
 * Naming a buffer draws whatever the words at the start of that buffer say, which
 * is a count nothing on this side ever sees: it is what an earlier pass of the
 * same frame worked out and wrote there.
 *
 * `perDraw` is the byte offset this draw reads its slice of the pass's per-draw
 * binding from — the one field the draw carries, the size being the binding's
 * (`BindingSpec.perDraw`). Absent for a pass whose draws read the same records,
 * and meaningless where the pipeline binds no per-draw slice. The offset is a
 * whole number of 256-byte alignments, which `validate` refuses by name where it
 * is not, because the card takes a dynamic offset only at that alignment.
 *
 * `range` draws part of the geometry: `count` of what it is drawn by, from `first` on,
 * which is indices where the geometry carries them and vertices where it does not. So
 * several objects kept in one pair of buffers are drawn one at a time, each through a
 * pipeline of its own where they want different ones. Absent, the whole of it is drawn.
 * It belongs to the instances form alone, since the corners form says its own count and
 * an indirect draw reads both numbers out of its buffer. */
export type DrawSpec =
  | { vertices: number; instances?: number; perDraw?: number }
  | { instances: number; perDraw?: number; range?: { first: number; count: number } }
  | { indirect: BufferHandle; perDraw?: number };

/**
 * What a pipeline does to the mask a stencil keeps.
 *
 * Named rather than written out as the card's own fields, which are a comparison,
 * three operations and two masks for each face of a triangle. Nothing on the card
 * checks that a combination of those means anything, so a name is what can be
 * held to meaning something: `mark` leaves the reference behind everywhere it
 * draws, `inside` draws only where the reference is already there and leaves the
 * mask as it found it, `count` adds one for every front face and takes one back
 * for every back face, and `nonzero` draws where that count did not come back to
 * zero.
 *
 * `mark` and `inside` are a boolean mask and the pair `count` and `nonzero` are a
 * counter, which is the distinction `GPUDepthStencilState` carries
 * `stencilFront` and `stencilBack` separately in order to express: the only way
 * the specification offers to tell a front-facing fragment from a back-facing one
 * is to give the two faces different operations. A filled path with a hole, or one
 * that crosses itself, has its interior decided by a winding number, and a winding
 * number is counted by letting the faces of the path's triangles cancel. A
 * renderer built to the core specification either expresses that or does not claim
 * it.
 *
 * What each mode is, in the specification's own fields, is `STENCIL_STATES` below.
 */
export type StencilMode = 'mark' | 'inside' | 'count' | 'nonzero';

/** Every bit of the mask, which is what a comparison reads and what marking and
 * counting write. A mask of several layers would need its own bits and its own
 * reference, and nothing here draws one. */
const STENCIL_BITS = 0xff;

/**
 * What each `StencilMode` is, in the fields `GPUDepthStencilState` names.
 *
 * **One table rather than one per backend, decided on 2026-09-11 by item 2's
 * first step.** The audit that opened the question found the meaning of a mode
 * written once in each backend — a `GPUStencilFaceState` pair in `gpu/webgpu.ts`
 * and a `stencilOp` triple in `gpu/webgl2.ts` — each with a comment asserting the
 * other agreed with it, and the assertion was false: the reference was declared
 * three times with two values, `0xff` in both backends' tables and `1` in
 * `submit/execute.ts`, so WebGPU wrote and compared `1` where WebGL 2 wrote and
 * compared `0xff`. Each backend was self-consistent, so both drew the same picture
 * and no gate could see it.
 *
 * Two tables for two APIs was the defensible reading while a mode's meaning was
 * only a comparison and an operation, because a `GPUStencilFaceState` and a
 * `stencilOp` triple are not the same values. The counting pair ends that: the
 * reference is now part of what a mode *means* — `nonzero` compares against zero
 * and `inside` against every bit — so a number shared between two tables by
 * assertion cannot hold, and the two faces differ, which doubles what each table
 * would have to keep in step. A gate holding two tables to one another would prove
 * only what it thought to check; one table cannot disagree with itself.
 *
 * The vocabulary is the specification's because this file already speaks it —
 * `depth.compare` is a `GPUCompareFunction` and `depth.format` a
 * `GPUTextureFormat`. The WebGPU backend spends these fields as they stand and the
 * WebGL 2 backend translates each name to the card's own enum, which is the
 * direction every other name in this file already travels.
 *
 * **To reverse it**, move each mode's row back into the backend that spends it and
 * give the reference a gate holding the two to one another. **What would change the
 * answer** is a third backend whose stencil stage is not shaped like this pair's —
 * a face state, a reference and two masks — at which point the neutral row is a
 * translation layer rather than the thing itself.
 */
export const STENCIL_STATES: Record<
  StencilMode,
  {
    /** What a front-facing fragment does to the mask. */
    front: GPUStencilFaceState;
    /** What a back-facing fragment does, which is the same as the front for the
     * mask modes and the opposite direction for `count`. */
    back: GPUStencilFaceState;
    /** The value a comparison reads against and `replace` leaves behind. It
     * belongs to the mode rather than being declared beside it, so nothing can
     * carry a number that disagrees with the mode it sits next to. */
    reference: number;
    /** The bits a comparison reads, of the mask and of the reference alike. */
    readMask: number;
    /** The bits a pass may write, which is none for a mode that only tests: a
     * pass drawn inside the mask leaves it exactly as it found it, so a third
     * pass could be cut by the same shape. */
    writeMask: number;
  }
> = {
  // Replaces the reference everywhere it draws, which is what leaves a boolean
  // mask behind. Both faces alike: a mask has no front and back a picture could
  // tell apart.
  mark: {
    front: { compare: 'always', failOp: 'keep', depthFailOp: 'keep', passOp: 'replace' },
    back: { compare: 'always', failOp: 'keep', depthFailOp: 'keep', passOp: 'replace' },
    reference: STENCIL_BITS,
    readMask: STENCIL_BITS,
    writeMask: STENCIL_BITS,
  },
  // Draws only where the mark is already, and writes nothing.
  inside: {
    front: { compare: 'equal', failOp: 'keep', depthFailOp: 'keep', passOp: 'keep' },
    back: { compare: 'equal', failOp: 'keep', depthFailOp: 'keep', passOp: 'keep' },
    reference: STENCIL_BITS,
    readMask: STENCIL_BITS,
    writeMask: 0,
  },
  // The winding number itself: one on for every front face, one off for every
  // back face, so the two cancel where a path doubles back over itself. Both wrap
  // rather than clamp, because a clamp at zero would lose a back face arriving
  // before the front face it cancels and the order faces arrive in is not the
  // order they were wound. The comparison is `always` because a counting pass
  // counts every fragment it reaches rather than testing one.
  count: {
    front: { compare: 'always', failOp: 'keep', depthFailOp: 'keep', passOp: 'increment-wrap' },
    back: { compare: 'always', failOp: 'keep', depthFailOp: 'keep', passOp: 'decrement-wrap' },
    reference: 0,
    readMask: STENCIL_BITS,
    writeMask: STENCIL_BITS,
  },
  // Where the count did not come back to zero, which is the interior of a wound
  // path. The reference is zero and the comparison is `not-equal`, so what is
  // tested is the counter against nothing rather than against a mark — which is
  // why the reference belongs to the mode and not to the file.
  nonzero: {
    front: { compare: 'not-equal', failOp: 'keep', depthFailOp: 'keep', passOp: 'keep' },
    back: { compare: 'not-equal', failOp: 'keep', depthFailOp: 'keep', passOp: 'keep' },
    reference: 0,
    readMask: STENCIL_BITS,
    writeMask: 0,
  },
};

/** One run of work inside a frame, drawing into the frame's own colour target. */
/**
 * **A scissor rectangle belongs on this type and is to be built** (decided
 * 2026-09-11, item 16 step 2). It is not here yet; step 3 adds the field, the
 * refusal, the cost answer and both backends' application of it. This is the
 * decision and its reasoning, written before the build rather than after.
 *
 * **The argument is the specification and nothing else.** `setScissorRect` is core
 * WebGPU and `gl.scissor` with `gl.enable(gl.SCISSOR_TEST)` is core WebGL 2. A
 * renderer claiming the whole core specification either expresses a scissor or does
 * not claim it, and today a pass can reach neither call. The fork is therefore
 * narrower than it looks: **build it, or qualify the claim** this package makes in
 * `docs/ROADMAP.md`'s baseline and in its own README. Building it is the honest side.
 *
 * **Both backends can, so nothing grows a method the other throws from.** It needs no
 * `Capability` member and no refusal by name, which is what separates it from every
 * optional thing here — it is not a capability at all, it is core pass state the
 * frame simply never carried.
 *
 * **The weakness, answered rather than skipped.** Unlike item 2's counted winding,
 * which the specification offers exactly one way to express, a caller *can* reach the
 * same picture without a scissor: `discard` outside the rectangle in the fragment
 * shader, or drawing into a texture of its own and compositing it. Both are real. But
 * neither is an argument about whether this renderer expresses the specification —
 * by the same reasoning a viewport would not need to exist, since a caller could
 * scale its geometry instead. What a workaround argues is **priority, not belonging**,
 * and this item's own text already grades it below item 2 for that reason. The
 * workarounds also cost what a scissor is for: `discard` shades every pixel in order
 * to throw most of them away, and a texture of one's own needs a second pass, a blit,
 * re-transformed geometry, and gives the shader a different `@builtin(position)` from
 * the one it would see under a scissor.
 *
 * **It goes on the pass and not on a draw**, which is reading 6's constraint and also
 * the specification's: `setScissorRect` is a call on the render-pass encoder. Per-draw
 * scissors would be a shape neither backend has. That also means the vocabulary needs
 * no redesign — it sits beside `depth` here the way a stencil mode sits beside the
 * depth compare on a pipeline.
 *
 * **To reverse**: drop the field, its rule in `validate` and its application in both
 * backends, and qualify the core-specification claim in `docs/ROADMAP.md`'s baseline
 * so the package stops asserting something it does not do.
 *
 * **What would change the answer**, and step 3 is what tests it: WebGPU's scissor
 * origin is the top-left and WebGL 2's is the bottom-left. If the flip cannot be made
 * to agree across the two to the single channel the corpus holds every preset to —
 * the tolerance every cross-backend fixture here already meets — then a scissor draws
 * two different pictures depending on the backend, and a capability that is not the
 * same capability on both is worse than one that is absent from both. **That is the
 * one measurement that can still refuse this**, and it belongs to step 3's fixture.
 */
/**
 * The rectangle a pass is allowed to write into, in pixels from the **top-left** of
 * the attachment it draws to.
 *
 * Top-left because that is WebGPU's origin and this graph is authored in WebGPU's
 * terms; the WebGL 2 backend flips it to that API's bottom-left origin as
 * `height - y - height_of_rect`, in one place, beside the flip `readPixels` already
 * needs. The two were measured agreeing to **zero channels** over an off-centre
 * rectangle before this type existed (item 16 step 3).
 *
 * It clips; it does not transform. A scissor changes which pixels a pass may write
 * and nothing about what a pipeline computes, so a fragment outside it is discarded
 * after shading rather than never shaded, and `@builtin(position)` is unaffected.
 * That is the specification's behaviour on both backends and it is the reason a
 * scissor is not a way to make a pass cheaper.
 */
export interface ScissorRect {
  /** Pixels from the left edge of the attachment. */
  x: number;
  /** Pixels from the **top** edge of the attachment. */
  y: number;
  width: number;
  height: number;
}

export interface RenderPassSpec {
  pipeline: PipelineHandle;
  /** The rectangle this pass may write into, absent for a pass that may write the
   * whole attachment. Core on both backends — `setScissorRect` and `gl.scissor`
   * with `gl.enable(gl.SCISSOR_TEST)` — so it is pass state rather than a
   * capability, and no frame is refused for asking.
   *
   * It is on the pass and not on a draw because `setScissorRect` is a call on the
   * render-pass encoder; a per-draw scissor is a shape neither backend has. See the
   * decision above this interface for why it is here at all. */
  scissor?: ScissorRect;
  /** The draws this pass issues, in order, all against the pass's one pipeline
   * until item 33 lifts that restriction. It is a list because one pass carries
   * many draws (item 26) — the one-draw-per-pass shape is gone rather than merely
   * unused — and a fullscreen frame is the degenerate case of a list of one. */
  draws: DrawSpec[];
  /** The buffer the two times this pass took land in, absent for a pass nobody
   * timed. The card writes one time as the pass opens and one as it closes, so
   * what a caller reads is a period rather than a clock reading, and the two
   * words of each are what a difference is worked out from.
   *
   * A device without the optional feature for it draws this pass anyway and
   * leaves the buffer as it found it, since a picture that arrives untimed is
   * still the picture. In a run that repeats, the times are the last time round's. */
  timed?: BufferHandle;
  /** The buffer the count of samples this pass's draw got through lands in,
   * absent for a pass nobody counted. It is the answer to how much of what was
   * drawn came out in front of everything else, so it falls as a nearer surface
   * covers it and it is the one reading here that no picture shows. In a run that
   * repeats, the count is the last time round's.
   *
   * It sits on the drawn pass rather than beside the times, because the card
   * counts what one draw got through and takes the times over a whole pass. */
  visible?: BufferHandle;
  /** The texture this pass keeps the depth of what it drew in, and tests what it
   * draws against. `clear` is what that texture is emptied to first, and 1 is the
   * far end of the range the card normalises depth into, so a first surface at
   * any distance is nearer than an empty attachment and passes. Naming no value
   * keeps what is in it, which is what a second pass tested against the surface
   * the first one drew needs.
   *
   * It is the pass's rather than the pipeline's because a pass is where a texture
   * is attached, which is what lets one surface be tested against a surface a
   * different pipeline drew. */
  depth?: { resource: TextureHandle; clear?: number; stencilClear?: number };
  /** The textures this pass writes its colours into, in the order the fragment
   * stage returns them, absent where it writes the frame the reader sees.
   *
   * They are the pass's rather than the pipeline's because an attachment is what
   * a pass is opened with, so two passes writing one set of textures is how a
   * surface comes to be drawn over another one. `clear` is what an attachment is
   * emptied to first, and naming no value keeps what the pass before it drew. */
  colour?: { resource: TextureHandle; clear?: [number, number, number, number]; resolve?: TextureHandle }[];
}

/** One run of compute work, over as many workgroups as `groups` asks for. */
export interface ComputePassSpec {
  pipeline: PipelineHandle;
  groups: Groups;
  /** The buffer the two times this pass took land in, the same as a drawn pass.
   * There is no count of samples here, since nothing in a compute pass is drawn
   * for something else to cover. */
  timed?: BufferHandle;
}

/** A pass says which pipeline runs and how much of it. Which kind of pass it is
 * comes off that pipeline rather than being said again here, since a pass
 * claiming one kind while naming a pipeline of the other is a disagreement
 * nothing could resolve. */
export type PassSpec = RenderPassSpec | ComputePassSpec;

/**
 * A run of passes a frame goes through several times before it goes on (item 26), such
 * as a solver's iterations or a blur's.
 *
 * It is a list beside `passes` and not passes nested in a pass, so everything that reads
 * `passes` by index still does. **To reverse**: write the passes out that many times.
 * **What would change the answer**: a run inside a run, which a list of ranges that may
 * not overlap cannot say.
 *
 * A pass in a run that names `timed` or `visible` writes its answer every time round, so
 * the buffer holds the last one's. Where the count is 0 nothing runs, and the buffer
 * keeps what an earlier frame left in it.
 *
 * Two resources in `swap` trade places once a frame and not once an iteration (item 37).
 * Two passes that write for each other iterate without a trade, and a second run that
 * steps once and copies back makes the count odd. `fixtures/steps.ts` is one simulation
 * both ways: 35 lines against 26 and four pipelines against two, ending on the same bits.
 * **To reverse**: a run names the pairs it turns, and the turn is carried across frames.
 * **What would change the answer**: a step that is itself many passes, since each of them
 * is a pipeline twice here, or a field whose copy on an odd count costs time a frame lacks.
 */
export interface PassRepeat {
  /** The first pass of the run, by its index in `passes`. */
  from: number;
  /** The last pass of the run, which is in it. The same as `from` for a run of one. */
  to: number;
  /** How many times the run goes round: a whole number from 1, or a number read every
   * frame from the uniforms the frame is fed.
   *
   * A fed count is rounded down and held between 0 and `max`, since `max` is what `cost`
   * prices. 0 skips the run. `default` is what a feed that leaves the name out gets. The
   * shader may declare the name as well and need not, and a change compiles nothing. */
  count: number | { uniform: string; max: number; default: number };
}

/**
 * One shader at one rung, as the build wrote it and the manifest named it.
 *
 * It is a description of a frame rather than a source, so a capability arrives as
 * another resource, another pipeline or another pass rather than as a method one
 * backend would have to throw from. Today every shader on the site is this
 * description with one resource, one pipeline and one pass in it, which is why
 * the reshape adds nothing to what either backend does.
 *
 * One type covers a frame in either state of a fetch. The build writes it with its
 * source named rather than filled — an empty-string placeholder the loader
 * overwrites, on each render pipeline's `source` stages and on any compute module —
 * and with no `id`, because the identity is the manifest key a loader stamps on when
 * it hands the frame across (`frameOf`). A frame a backend draws is the same shape
 * with every stage's text in it and its `id` set: there is no second graph type it
 * has to be translated into, only fields that were empty becoming full. A uniform
 * resource carries no positions until then either, for the same reason — the block
 * is the shader's, the same on every target that has one, and asked of the linked
 * program on the one target that has none.
 *
 * The frame is discriminated on `authored`, the one value everything reads a
 * shader's authoring language off (item 94, §17 decision 6): `select`, both backends
 * and `reflect` narrow on `frame.authored` and never on which fields a source or
 * module carries. It replaces the old `frame.target` field, which said the same
 * thing beside a `module.code` string whose language nothing on the module named.
 */
interface FrameGraphCommon {
  /** The manifest key a loader stamps on when it fills the frame, absent on the
   * build-time shape a producer hands over — the identity is not the producer's
   * to invent, since one description is filled under whatever id a caller draws it
   * by. Every frame a backend draws has it, because `frameOf` sets it. */
  id?: string;
  /** Whether a WGSL frame carries a GLSL translation, so a device without WebGPU
   * can still draw it on WebGL 2 by that translation rather than being refused
   * (§17 decision 2). It is the one fact selection reads beyond the authoring
   * language and the device: a WGSL frame with a translation gains WebGL 2 as a
   * fallback candidate, one without it does not, and on a WebGPU-less device the
   * refusal names which of the two was missing. Absent, and meaningless, on a GLSL
   * frame — WebGL 2 speaks that language with no translation. The translation text
   * itself now travels with the source, on each `WgslModule.glsl` (item 94); this
   * is the fact that it exists, which is the whole of what `selectBackend` routes
   * by without reading the modules. */
  translated?: boolean;
  /**
   * That a translator put a number after every name in this frame's shaders, as Slang does:
   * `u_light` arrives as `u_light_0` and `u_light_2` as `u_light_2_0` (item 40).
   *
   * A caller feeds the names the source had, so one number is taken off each uniform's name
   * and `reflect` answers with what is left. **Only a frame that says so loses one**, since
   * nothing in a name tells a number its author wrote from one a translator added, and
   * taking it off every frame wrote `u_light_2` over `u_light` (item 31 step 4).
   *
   * Leave it out for GLSL from this package's own translator, which numbers nothing. On
   * WebGPU the values go where the uniform's `block` puts them, so name those as the source
   * did. **To reverse**: hand over GLSL with its names already put back. **What would change
   * the answer**: a translator whose numbers are not one at the end of every name.
   */
  numberedNames?: boolean;
  /** The names and types a caller may feed are no longer written down here: they
   * are read from the source by `reflect(frame)` (item 69), because a source and
   * a list beside it can drift, and a page draws its controls from the reading
   * rather than from a field a producer maintained by hand. */
  /** The optional device capabilities this frame depends on, absent for a frame
   * that needs only what every backend shares. `refusal(graph, device)` reads this
   * beside what the frame's own data shows, so it is for the needs no field carries:
   * `depth-clamp`, and `timestamp` where an untimed picture is no use. A capability lives here as data rather
   * than as a method a backend would throw from, per §17 decision 2. */
  requires?: readonly Capability[];
  resources: ResourceSpec[];
  pipelines: PipelineSpec[];
  /** Run in this order on one command encoder, every frame. */
  passes: PassSpec[];
  /** Runs of those passes that go round more than once before the frame goes on. They
   * neither overlap nor nest. Absent, every pass runs once. */
  repeat?: PassRepeat[];
  /** Which resource holds the picture once every pass has run, absent where a
   * pass drew into the frame's own colour target. A compute pass writes a
   * texture rather than an attachment, so the frame names the one that is the
   * picture and the backend copies it out. Saying so is what keeps the copy off
   * a guess about usage flags.
   *
   * It is made at `{ scale: 1 }` in `rgba8unorm` or its sRGB reading, since a copy
   * neither scales nor converts, and `validate` refuses any other. A picture of another
   * size or format is drawn to the frame by a pass that samples it. */
  present?: TextureHandle;
  /** Pairs of resources that trade places every frame. A shader cannot read the
   * texture it is writing, so a field that grows out of its own last state needs
   * two of them: one is read this frame and written the next. The trade is the
   * backend's rather than the shader's, so the source binds one name to read and
   * one to write and never learns which of the two it was handed.
   *
   * A pair is two textures of one size and format, or two buffers of one length that
   * are both `read-write` and start empty. A handle means what it meant in the frame
   * just drawn, so `present` and a read of a buffer get the half that was written. */
  swap?: ([TextureHandle, TextureHandle] | [BufferHandle, BufferHandle])[];
}

/** A WGSL-authored frame. Its render pipelines carry their own WGSL source, each
 * with an optional baked GLSL translation so a WebGPU-less device can draw it on
 * WebGL 2 (§17 decision 2, item 99); `modules` holds only the compute stages a frame
 * names by `ModuleHandle`, and is empty for a frame that runs none. */
export interface WgslFrameGraph extends FrameGraphCommon {
  authored: 'wgsl';
  modules: WgslModule[];
}

/** A GLSL-authored frame: its render pipelines carry the GLSL a WebGL 2 program links
 * from, the authored truth with no translation, because GLSL selects WebGL 2 wherever
 * it runs and GLSL-to-WGSL is deferred (§17 decision 6). GLSL ES 3.00 has no compute
 * stage, so `modules` is always empty (item 99). */
export interface GlslFrameGraph extends FrameGraphCommon {
  authored: 'glsl';
  modules: GlslModule[];
  /**
   * Which corner of the framebuffer this frame's vertex stages put clip-space
   * `y = +1` in, and therefore which way up the drawn rows sit in memory
   * (item 20, 2026-09-11).
   *
   * **Absent means `bottom-left`, which is OpenGL's own**, and it is what a
   * hand-authored GLSL frame gets: its author wrote GL and expects GL, so nothing
   * is done to it. `readPixels` turns such a frame over on the way out, because
   * this package hands rows back top-first whatever the source language.
   *
   * **`top-left` is what a frame translated from WGSL gets**, and it is set by
   * `glslFrameOf` rather than by a caller. WGSL's `@builtin(position)` has its
   * origin at the top left with y increasing downward, and GLSL ES 3.00's
   * `gl_FragCoord` has its origin at the bottom left — `layout(origin_upper_left)`
   * would say otherwise but exists only in desktop GLSL, and `glClipControl` is
   * not in OpenGL ES either. So the only lever WebGL 2 leaves is the one the
   * WebGPU specification's own coordinate-system discussion names for exactly this
   * case: **flip y in the vertex stage and invert the winding direction.** The
   * build-time translation emits that flip and the frame carries this field to say
   * it is there.
   *
   * **Four things read it and they must agree or the picture is wrong twice.**
   * The winding, because negating y reverses the order a triangle's corners are
   * traversed in. The scissor, because a rectangle declared in a top-left origin
   * needs no flip once the framebuffer counts rows that way. And then the two that
   * are always opposite: **the readback turns a frame over when the framebuffer is
   * bottom-first, and the blit onto the canvas turns it over when the framebuffer
   * is top-first** — the canvas displays its own row 0 at the bottom, so exactly
   * one of the two conversions is a flip whichever kind of frame drew.
   *
   * It is a fact about one frame's vertex stages, not a mode the backend is put
   * into: two frames of different origins can be drawn through one context, one
   * after the other, and each is read and shown by its own answer.
   *
   * **To reverse**: stop setting it in `glslFrameOf` and restore the strip in
   * `gates/translate.mjs`. **What would change the answer**: `origin_upper_left`
   * reaching GLSL ES, which would make the fragment say what it means and leave
   * the vertex stage and the winding alone.
   */
  framebufferOrigin?: 'top-left' | 'bottom-left';
}

export type FrameGraph = WgslFrameGraph | GlslFrameGraph;

/** The one uniform block of a frame, or undefined where it describes none. */
export function uniformResourceOf(frame: FrameGraph): UniformResource | undefined {
  return frame.resources.find((resource): resource is UniformResource => resource.kind === 'uniform');
}

/** One resource of a frame by its handle — the index the binding, pass or
 * pipeline named it by — or undefined where the handle points past the list,
 * which is a description the renderer refuses before it reaches the device. */
export function resourceOf(frame: FrameGraph, handle: ResourceHandle): ResourceSpec | undefined {
  return frame.resources[indexOf(handle)];
}

/** Whether a pass is the drawing kind, read off the pass rather than off the
 * pipeline it names, so the two are compared where the pipeline is looked up. */
export function isRenderPass(pass: PassSpec): pass is RenderPassSpec {
  return 'draws' in pass;
}

/** Whether a draw covers the frame with the backend's own corners rather than
 * with geometry of the shader's own. */
export function drawsCorners(draw: DrawSpec): draw is { vertices: number; instances?: number; perDraw?: number } {
  return 'vertices' in draw;
}

/** Whether a draw reads its own counts out of a buffer. Every number a card needs
 * is in there rather than in the description, so a frame drawing this way says how
 * much work it does only after the pass that decided it has run. */
export function drawsIndirectly(draw: DrawSpec): draw is { indirect: BufferHandle; perDraw?: number } {
  return 'indirect' in draw;
}

/** The per-draw uniform slice a pipeline binds, or undefined where it binds none.
 * One binding at most may carry it — the buffer a draw reaches a `size`-byte
 * record of by the offset it names — so this reads the first, and where two
 * carried it the card would take one dynamic offset per binding rather than the
 * one field a draw carries. Read here in the one shape both backends and
 * `validate` resolve it from, so which group takes the draw's offset is not
 * worked out three times over. */
export function perDrawBinding(spec: PipelineSpec): BindingSpec | undefined {
  return spec.bindings.find((binding) => binding.perDraw !== undefined);
}

/** Whether a group count reads out of a buffer, which is the same question asked
 * of the other kind of pass. */
export function groupsIndirectly(groups: Groups): groups is { indirect: BufferHandle } {
  return !Array.isArray(groups) && 'indirect' in groups;
}

/** One document of a frame by the handle a pipeline gave it — the index of the
 * document in the frame's `modules`, or undefined where the handle points past
 * the list. */
export function moduleOf(frame: FrameGraph, handle: ModuleHandle): ModuleSpec | undefined {
  return frame.modules[indexOf(handle)];
}

/**
 * What a device says about itself: the ceilings it will not go past, and the
 * optional pieces of its API it has.
 *
 * The names are each API's own rather than translated into one vocabulary, and
 * the numbers are the card's. Nothing here is written down against a list of
 * expected values, because a ceiling that differs between two machines is the
 * machine rather than a defect, and a report compared against a written table
 * would fail on every card but the one the table was taken off.
 */
export interface DeviceReport {
  /** Every ceiling this device reports, by the name its own API gives it. */
  limits: Record<string, number>;
  /** The optional parts of the API this device has, sorted so two runs of one
   * machine print the same order. */
  features: string[];
}

/** The two categories of resident-lifetime traffic a `Backend` reports, kept side
 * by side and never summed — a frame uploading 40 MB and drawing three things has
 * a resident problem, not a per-frame one, and one merged number would hide which.
 * This is the resident-lifetime reading the graph does not carry, but its shape is
 * part of the `Backend` contract, so it lives here in `graph/` (which imports
 * nothing, per §7 rule 1) rather than in `resource/`, and the arena imports it
 * from here. Per RoadToPureEngine.md §12 point 6
 * and §17 decision 9 (item 22). */
export interface FrameTraffic {
  /** Bytes written once into a resident resource's first contents: geometry a
   * frame carries, a buffer's initial data, the fullscreen quad. Counted where
   * the write is made, once per resource rather than per frame. */
  written: number;
  /** Bytes uploaded into a resident resource already made: a uniform block a page
   * feeds every frame, replacing what was there. Counted where the upload lands,
   * so a queued upload against a handle a resize then frees is refused and never
   * counted. */
  uploaded: number;
}

export interface Backend {
  readonly name: BackendName;
  /** The language this backend's documents are written in. A caller reads it to
   * know which target to fetch, which is the one thing about a backend a caller
   * does have to know: sending a reader both targets is a third more bytes than
   * the site sends today. */
  readonly target: ShaderTarget;
  /** The frame has to be the one this backend's target names. That is a mistake
   * in the caller rather than a difference between the backends, so it is not
   * the forbidden method that throws on one and works on the other: the renderer
   * fetches by the target it asked for, so the pairing cannot come apart without
   * something else having gone wrong first.
   *
   * What a backend cannot build it never receives, because the manifest is the
   * only thing deciding which backend a shader can be drawn by. That is what
   * keeps a capability out of this interface instead of putting it here as a
   * method one of the two would answer by throwing. */
  /** What this device will and will not do, read out of whichever API this
   * backend speaks. Both answer it, which is what keeps a caller from having to
   * know which backend it holds, and neither throws: a device with nothing
   * optional reports no features rather than refusing the question. */
  report(): DeviceReport;
  /** The bytes that have crossed into this backend's resident resources since the
   * last reset — written once into first contents, uploaded per frame into one
   * already made — read from the arena and reported apart, per §17 decision 9
   * (item 22). Both backends answer it from their own arena and neither throws:
   * the resident lifetime is the arena's on either, so this is not a capability
   * one has and the other lacks. A benchmark prints it beside `cost()` and never
   * summed with it, because a resident traffic problem and a per-frame structural
   * one are different problems one merged number would hide. */
  traffic(): FrameTraffic;
  /** Zeroes both traffic totals, so a caller measures the window it cares about.
   * `traffic()` reports since-last-reset for this reason. */
  resetTraffic(): void;
  /**
   * A frame's three lifetimes composed into one drawable: the resident resources
   * it names allocated through the arena, the pipelines it draws with taken from
   * the pipeline cache, and the passes it runs planned for the executor. It
   * replaces `createProgram`, which built all three inside one method; each
   * lifetime now lives in its own module (`resource/`, `pipeline/`, `submit/`) and
   * this only composes them, per RoadToPureEngine.md
   * §5 and the pre-0.3.0 queue's item 15.
   *
   * What it hands back is the composed frame, not a named vocabulary type: item 90
   * deleted the `ShaderProgram` interface §14 called "three lifetimes in a trench
   * coat", so the drawable is described inline here and reached only through
   * `submit`/`FrameRenderer`, never as an exported type a consumer builds against.
   * The shape is what a running frame is fed and drawn by — `setUniforms`, `draw`,
   * and `dispose`, all a frame needs on every path. Item 98 completed §14's
   * dissolution of the last two: `writeBuffer` and `setPasses` are gone from both
   * backends, and a page that changed a buffer's bytes or re-planned its pass list
   * between draws now builds the next graph and re-submits it — the graph being a
   * cheap, re-submittable value on stable handles (item 87), with the shared
   * pipeline cache (item 63) compiling nothing a re-submit already carries.
   */
  program(frame: FrameGraph): {
    /** Values by the names the shader declares. Where they land is the backend's
     * business: loose uniforms in one dialect, one block of bytes in the other,
     * and the caller writes the same call either way. */
    /**
     * Re-uploads the resource bytes of `next` into the buffers and textures this program
     * already built, so a program may be drawn with a frame other than the one it
     * was compiled from (item 18).
     *
     * **It exists so that geometry can stop identifying a program.** A picture
     * whose shape moves hands over fresh bytes every tick, and while those bytes
     * are part of the program's cache key it compiles every tick: measured on this
     * tree, sixty ticks of one 16x16 quad grid link sixty programs where the cache
     * exists to link one. Dropping the bytes from the key without this would let a
     * cache hit draw the *previous* frame's geometry in silence, which is the
     * false hit the key exists to prevent — so the two go together and this one
     * comes first.
     *
     * **A buffer whose contents changed length is made that long** (item 35 step 5), with
     * whatever binds it and nothing else. A texture's length stands for its size, so one
     * that moved is refused by name, at `resource/refill.ts`.
     *
     * **A texture the frame only samples is refilled too**, with its ladder made again
     * (item 35). Contents a pass goes on to change are what the program starts from, so
     * those still identify one. `graph/fed.ts` says which is which.
     *
     * **The numbers of its draws come with it** (item 35 step 4): a frame that draws more
     * copies, or another part of its geometry, is the same program. It is held to every
     * rule a new one is, and one that breaks a rule throws here and leaves the program
     * drawing what it drew before.
     *
     * `quiet` says the caller has been told already that the card refuses this frame, so
     * what the card says of it is not listened for.
     *
     * @returns how many resources were written.
     */
    refill(next: FrameGraph, quiet?: boolean): number;
    /** Feeds uniforms by name. A value is written as the type the shader declares, so a
     * whole number reaches an integer as one, and a matrix is its columns in order with
     * no padding: nine numbers for a three by three. */
    setUniforms(values: Record<string, UniformValue>): void;
    /** Draws the frame, and where `into` is given lands the finished picture in
     * that caller-supplied texture as well — an XR layer's target, or a texture a
     * capture reads back. Absent, the frame lands in the backend's own target and
     * the canvas. A backend whose target is not a `GPUTexture` refuses a given
     * `into` by name (§17 decision 7, item 29). */
    draw(into?: GPUTexture): void;
    /** The bytes one buffer holds after the last draw, or null where the card has gone.
     * The copy is submitted during the call and not at the next draw, since there may
     * never be one. `graph/reading.ts` has held the range to the buffer already. A
     * buffer nothing was put in reads as zeros on both backends. */
    readBuffer(buffer: BufferHandle, range: { offset: number; length: number }): Promise<ArrayBuffer | null>;
    dispose(): void;
  };
  resize(width: number, height: number): void;
  /** Reads the frame back as RGBA, top row first on both backends. WebGL hands
   * it back bottom row first and that is corrected here, because a caller
   * comparing two backends would otherwise be comparing a mirror.
   *
   * It is a promise because one of the two cannot answer any sooner: WebGPU
   * copies the frame into a buffer and waits for that buffer to be mapped,
   * where WebGL blocks the thread until the card is done. Both waits are the
   * same wait, so nothing has to be synchronised afterwards on either.
   *
   * `from` reads back a caller-supplied texture rather than the backend's own
   * target — the same texture a `draw(into)` landed the frame in — so a capture
   * reads its own texture with the row-stride arithmetic owned here rather than
   * in the consumer (§17 decision 7, item 29). Absent, it reads the backend's
   * own target, exactly as before. It is a `GPUTexture` for the same reason
   * `draw`'s `into` is: a backend whose target is not one refuses a given `from`
   * by name. */
  readPixels(from?: GPUTexture): Promise<Uint8Array>;
  dispose(): void;
}

/** How many numbers a uniform of this type is fed as, which is what a caller needs
 * to know to hand one over and all it needs to know. */
export function componentsOf(type: string): number {
  if (/^[iu]?vec2$/.test(type)) return 2;
  if (/^[iu]?vec3$/.test(type)) return 3;
  if (/^[iu]?vec4$/.test(type)) return 4;
  if (type === 'mat2') return 4;
  if (type === 'mat3') return 9;
  if (type === 'mat4') return 16;
  return 1;
}

/** The name a caller feeds a uniform by, off the one its shader declares. */
export function fedName(frame: Pick<FrameGraph, 'numberedNames'>, declared: string): string {
  return frame.numberedNames ? declared.replace(/_\d+$/, '') : declared;
}
