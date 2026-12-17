/**
 * The first door into the engine, and the one that carries every name. A consumer
 * reaches everything the library draws with through this file and never through an
 * undeclared subpath, so the shape of what is public is decided here and in
 * `package.json`'s `exports` rather than by which file a caller happened to find.
 *
 * **A door is declared or it does not exist.** `exports` refuses a subpath nobody
 * listed, so the difference between a second door and a caller reaching into the
 * tree is enforced rather than asked for. Where a second door is declared, every
 * name behind it stays exported here too: a door is a shorter way to reach a name
 * and never the only way, which is what keeps an import line written against this
 * file correct forever. The bound on adding one is that
 * `tests/import-graph.test.ts` must be able to hold its closure to a module that
 * imports nothing — a door onto a module that reaches further would publish the
 * tree one file at a time, which is the thing the single door was protecting
 * against in the first place.
 *
 * The modules live under this package now. This entry re-exports them across the
 * package line, so a consumer names the package once and never a file inside it,
 * and the only thing left to change at publish time is the repository the files
 * sit in, with no consumer editing a single import.
 *
 * The backends are not re-exported. Loading one is `await import()` inside the
 * renderer so the bundler splits them into their own chunks, and re-exporting a
 * backend here would pull both into every consumer's first download whatever
 * card the browser has.
 */

// The renderer: choosing a backend, drawing one frame, and the live surface a
// page keeps running.
export {
  PROGRAM_CACHE_LIMIT,
  createFrameRenderer,
  submit,
} from './gpu/renderer.js';
export type {
  FrameRenderer,
  RendererOptions,
  SubmitOptions,
} from './gpu/renderer.js';
export {
  createSurface,
  resolveDensity,
} from './host/surface.js';
export type {
  Surface,
  SurfaceOptions,
} from './host/surface.js';
export { requestWebGPUDevice } from './gpu/webgpu-device.js';
export type { DeviceLimits } from './gpu/webgpu-device.js';

// The door that carries a backend selection through to a renderer (item 12). It
// gathers what the machine offers, runs the selection, asks for a card only where
// the answer wants one, translates the frame where the chosen backend speaks
// another language, and builds the renderer — or names why it could not. The four
// steps were the caller's and the fourth was unannounced, so a WGSL frame selected
// for WebGL 2 reached that backend untranslated and was thrown out of it.
// `createFrameRenderer` stays the primitive underneath, for a caller that already
// knows which backend it wants.
export { openRenderer } from './host/open.js';
export type { OpenedRenderer, RendererOpening } from './host/open.js';

// Which backend draws a frame, chosen inside the library from what the frame is
// authored in and what the device offers, rather than named by the caller. Pure
// and device-free: the offering is gathered elsewhere and handed in as data.
export { selectBackend } from './gpu/select.js';
export type { BackendSelection, DeviceOffer } from './gpu/select.js';

// Selection and refusal as one reading (item 51): `resolve(frame, device)` routes
// a graph to a backend by its language and then reads its `requires` against that
// backend's capabilities, so a WGSL compute graph on a WebGL 2 machine is told it
// needs `compute` rather than shown a black rectangle. `webgpuCapabilities` and
// `webgl2Capabilities` turn a live device's reported features into the §10 set the
// reading is against, so the capabilities are the device's own rather than guessed.
export { resolve, webgpuCapabilities, webgl2Capabilities } from './gpu/select.js';
export type { DeviceProfile } from './gpu/select.js';

// A one-shot reading of what this device is — which backend was selected, whether
// WebGPU was reported, whether an adapter was returned, whether it then survived a
// few frames of on-screen compositing, the renderer string, an assertion the
// architecture is not SwiftShader, features, limits and the tier that ran. Readings
// are published (in `docs/DEVICES.md`); a support matrix is not.
export { browserProbeHost, probe, readingOf, readingRow } from './host/probe.js';
export type { BackendFacts, DeviceReading, ProbeFacts, ProbeHost, ProbeTier } from './host/probe.js';

// The description a producer hands a backend, and the builders that make one.
// The type surface carries unions a caller has to discriminate, a pass being a
// render or a compute one and a draw being counted, instanced or indirect, so the
// guards that narrow them are exported beside them: without those a caller writes
// the same rule again as a property test and drifts from what the backends do.
export {
  ONE_PASS,
  WGSL_DOCUMENT,
  WGSL_FRAGMENT_ENTRY,
  assembleFrame,
  documentNames,
  frameOf,
  generatedResources,
  glslDescription,
  glslFrame,
  glslFrameOf,
  wgslDescription,
  wgslFrame,
} from './toy/frame.js';
// The handle of a buffer `declaredFrame` was given a name for, and what reading one
// back hands over (item 27).
export { bufferNamed } from './graph/reading.js';
export type { BufferReading } from './graph/reading.js';
export { reflect, missing, type Uniform } from './toy/reflect.js';
export {
  componentsOf,
  drawsCorners,
  drawsIndirectly,
  groupsIndirectly,
  isRenderPass,
  moduleOf,
  perDrawBinding,
  resourceOf,
  uniformResourceOf,
} from './graph/types.js';
export type {
  Backend,
  BackendName,
  BindingSpec,
  BufferResource,
  ComputePassSpec,
  ComputePipelineSpec,
  DeviceReport,
  DrawSpec,
  GlslFrameGraph,
  GlslModule,
  GlslPair,
  GlslRenderSource,
  Groups,
  IndexResource,
  ModuleSpec,
  PassRepeat,
  PassSpec,
  PipelineSpec,
  RenderPassSpec,
  RenderPipelineSpec,
  RenderSource,
  RenderStage,
  ResourceSpec,
  SamplerResource,
  ScissorRect,
  FrameGraph,
  ShaderTarget,
  StencilMode,
  TextureResource,
  UniformResource,
  UniformSlot,
  UniformValue,
  VertexResource,
  WgslFrameGraph,
  WgslModule,
  WgslPair,
  WgslRenderSource,
} from './graph/types.js';

// The authoring handles a graph is written in terms of (§8, item 87): a resource
// is named by its index in `FrameGraph.resources`, a module by its index in
// `modules`, a pipeline by its index in `pipelines`, each under a kind-branded
// integer so a texture handle where a buffer one was wanted is a compile error
// rather than a map miss at draw time. The constructors brand a plain index; the
// types are what a reference field carries. This is the graph's own authoring
// handle, not the arena's runtime `Handle` (below), which carries a generation.
export {
  buffer,
  indices,
  moduleHandle,
  pipelineHandle,
  sampler,
  texture,
  uniform,
  vertices,
} from './graph/handles.js';
export type {
  BufferHandle,
  IndexHandle,
  ModuleHandle,
  PipelineHandle,
  ResourceHandle,
  SamplerHandle,
  TextureHandle,
  UniformHandle,
  VertexHandle,
} from './graph/handles.js';

// A texture's size is a whole-size descriptor rather than a per-axis pair, the
// §14 shape that replaced `Extent` (item 71). `{ scale: 1 }` follows the frame,
// `{ scale: 0.5 }` is a half-resolution target, `{ width, height }` a fixed one.
export type { TransientSize } from './graph/refs.js';

// How many workgroups cover a size, which is what a compute pass's `groups` holds.
// A dispatch count is the one number in a frame that is neither in the source nor a
// free choice: it is the size being covered divided by the `@workgroup_size` the
// entry point declares, rounded up, and getting it wrong leaves the edge of a
// picture unwritten with nothing to say so. `ComputePassSpec.groups` and a frame
// declaration's `passes[].groups` both carry the result, so the arithmetic is here
// rather than written out at each call. A producer covering the whole frame passes
// `sizeAt({ scale: 1 }, frame)`; one covering a texture of its own passes that
// texture's size.
export { groupsToCover } from './graph/refs.js';

// The uniform block a WGSL source lays out, computed off its struct because
// nothing here compiles WGSL.
export { uniformBlockOf } from './wgsl-layout.js';

// The pure-computation helpers a description builder leans on: the vertex layout
// a primitive generates, the bindings an entry point reaches, and the uniform
// binding a source declares. A producer that builds its own descriptions reaches
// these through the door like everything else. The query-buffer sizes and
// word-alignment a graph is held to are no longer among them: they moved into the
// renderer's own `validate`, which every draw runs, and are not a producer's to
// call (item 19).
// The blends worth a name, as the card's own fields. It is a table to read from
// and not a vocabulary to declare in: everything carrying a blend carries a
// `GPUBlendState`, so a consumer writes any blend the card expresses and reaches
// for a name here only because the common ones are easy to spell wrongly and the
// mistake is silent (item 1 step 3, and the reason is at the table itself).
export {
  BLEND_MODE,
} from './graph/blend.js';
export type {
  BlendMode,
} from './graph/blend.js';
export {
  GEOMETRY_PRIMITIVE,
} from './shader-geometry.js';
export type {
  GeneratedGeometry,
  GeometryLayout,
  GeometryPrimitive,
} from './shader-geometry.js';
export {
  namesReachedBy,
} from './wgsl-references.js';
export {
  uniformBindingOf,
} from './wgsl-binding.js';

// The frame declaration reader (item 1). `assembleFrame` and the handle
// constructors build a `FrameGraph` by hand, which means allocating every handle in
// the order the arrays are built and repeating every binding number the WGSL already
// declares, with nothing checking that the two agree. `declaredFrame` reads the
// source for every entry point, storage texture, storage buffer, uniform block,
// sampler and vertex input, checks what the declaration says against what the file
// says, and stops with a sentence naming any disagreement. Each of those
// disagreements is silent on the card: a dispatch of an entry point the file does
// not declare is a pipeline the driver refuses after the fact, a texture nothing
// binds is a picture that stays whatever the memory held, and a `present` naming
// nothing copies out the wrong texture.
//
// It is not a second way to describe a frame. It produces the same `FrameGraph` the
// builders do and everything downstream — `cost`, `validate`, `refusal`, both
// backends — reads that one type, so a frame is still described, costed and refused
// before a driver sees it whichever way it was written.
export {
  declaredFrame,
} from './declare/declared.js';
export type {
  DeclaredCount,
  DeclaredFrame,
  DeclaredSize,
} from './declare/declared-frame.js';

// The engine above the renderer: the maths, the scene, and a scene becoming a
// list of draws with the values each object feeds its material.
export {
  mat3,
  mat4,
  vec3,
} from './scene/maths.js';
export type {
  Mat3,
  Mat4,
  Vec3,
} from './scene/maths.js';
export {
  localMatrix,
  viewProjection,
  worldMatrix,
} from './scene/scene.js';
export type {
  Camera,
  Entity,
  Scene,
  Transform,
} from './scene/scene.js';
export {
  batchOnePipeline,
  batchScene,
} from './scene/material.js';
export type {
  Batch,
  Material,
  MaterialDraw,
} from './scene/material.js';
export {
  drawList,
} from './scene/draw-list.js';
export type {
  Draw,
} from './scene/draw-list.js';

// The scene tier's producer: a world and the cameras watching it become a frame,
// per §17 decision 7 and Stage 4. Handed an arena for the resident buffers it
// fills from the scene, taking `views: Camera[]` rather than one camera, and
// reaching no device — the picture is a function of the world and the views alone.
export {
  sceneView,
} from './scene/scene-view.js';
export type {
  ScenePipeline,
  SceneView,
  SceneViewOptions,
} from './scene/scene-view.js';

// The resident lifetime: the arena that allocates, resizes and frees what a caller
// keeps between frames, addressing each by a branded `Handle` a stale reference
// cannot forge. It is public because `sceneView` takes one and a consumer authoring
// a scene must be able to build it through the door rather than reaching a folder
// for it (item 35).
export { Arena } from './resource/arena.js';
export type { Handle, Range } from './resource/arena.js';

// What one frame costs by its structure alone — passes, draws, dispatches,
// pipeline and bind switches, attachment loads and stores, transient bytes.
// Pure and device-free, asserted per preset in CI and only ever reported by
// hardware, per §17 decision 9 (item 21).
export { cost } from './graph/cost.js';
export type { FrameCost } from './graph/cost.js';

// Whether a graph may run on a device, answered by naming every capability it
// needs and the device lacks, or null where the device has them all. The third
// pure function beside `cost` and the renderer's `validate`, read after selection
// came back empty rather than as a gate every graph passes, per §10 (item 24). A
// capability lives in `graph.requires` and `device.capabilities` as data, never
// as a method a backend throws from.
export { refusal } from './graph/refusal.js';
export type { DeviceCapabilities } from './graph/refusal.js';
export type { DeviceCeilings } from './graph/limits.js';
export type { Capability } from './graph/capability.js';

// How much of a frame carries a picture, which is one reading rather than one per
// caller: a run refusing a capture and a gate passing a resized surface are the
// same claim about the same kind of buffer, and two versions of the arithmetic
// would drift with nobody reading the one that drifted.
export {
  describeFrameCoverage,
  isFullyPainted,
  readFrameCoverage,
} from './trace/frame-coverage.js';
export type {
  FrameCoverage,
  FrameCoverageInput,
} from './trace/frame-coverage.js';

// The recording double: a caller wraps a device to collect what it was asked,
// projects a trace down to the calls worth comparing, and compares two of them.
// The tables the comparison reads, which calls touch a canvas and which fields
// each call is compared on, are how it decides rather than anything to call, so
// they are named out here instead of starred in.
// `Lifetimes` is the ledger `wrapDevice` writes resource births and deaths into:
// a use of a freed resource is refused and a resource never freed is named, so a
// use-after-free and a leak are visible to the fast suite rather than only to a
// driver (item 20).
export { compareTraces, Lifetimes, projectTrace, wrapDevice } from './trace/trace.js';
export type { TraceEntry } from './trace/trace.js';
