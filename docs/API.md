# API

Every name `@altpsyche/engine` exports, with its signature, grouped by what you are doing
and not by which file it lives in. Nothing you import moves when the files inside are
rearranged.

```js
import { createSurface, submit, wgslFrame, resolve, vec3, mat4 } from '@altpsyche/engine';
```

**Sixty-nine names leave the package at run time through that one import path, and the types
come with them.** Every signature below is printed from the compiler's own reading of the
source, and a gate fails if one drifts from it. What is written here is what you will get.

**There is a second import path and it adds nothing.** `@altpsyche/engine/maths` carries
three of the 74 — `vec3`, `mat3` and `mat4`, with the types `Vec3`, `Mat3` and `Mat4`
— and all three stay on the main path as well, so an import line you have already written
stays correct. What the second path is for is the closure behind it: reaching `mat4` through
the package name means loading the renderer with it, which is 42 files where the
maths path is one. A bundler shakes the difference back off and the two come out within 40
gzipped bytes of each other, so this matters only where there is no bundler — a page on an
import map, a CDN, Deno, plain node. Everyone else should keep using the one path.

```js
// The same three names, and the same objects: importing both paths gives you one copy.
import { vec3, mat4, mat3 } from '@altpsyche/engine/maths';
```

Those two are the only import paths, and a subpath neither of them names does not resolve —
`exports` refuses it. See [ARCHITECTURE.md](ARCHITECTURE.md#declared-entry-points).

For a page that runs, see [EXAMPLES.md](EXAMPLES.md); for the reasoning under the shapes, see
[ARCHITECTURE.md](ARCHITECTURE.md); for what changes between releases and why `^0.3.0` will not
pick up `0.4.0`, see the [CHANGELOG](../CHANGELOG.md).

---

## Getting something on the screen

```ts
openRenderer(canvas: HTMLCanvasElement | OffscreenCanvas, frame: FrameGraph, options?: RendererOptions): Promise<RendererOpening>
createSurface(canvas: HTMLCanvasElement, graph: FrameGraph, options: SurfaceOptions): Promise<Surface | null>
createFrameRenderer(canvas: HTMLCanvasElement | OffscreenCanvas, options?: RendererOptions): Promise<FrameRenderer | null>
submit(renderer: FrameRenderer, graph: FrameGraph, uniforms: Record<string, UniformValue>, options?: SubmitOptions): void
requestWebGPUDevice(options?: { limits?: DeviceLimits; }): Promise<GPUDevice | null>
resolveDensity(dpr: [number, number] | undefined, offered: number): number
PROGRAM_CACHE_LIMIT: 16
```

**`openRenderer` is the one to reach for first.** It works out which backend should draw this
frame on this machine, asks the browser for a card only where that answer wants one,
translates the frame where the chosen backend speaks another language, asks `refusal` whether
the machine has the capabilities and the limits the frame needs, and builds the renderer. It answers `{ renderer, frame }` or `{ refusal }` — one sentence naming why no
renderer could be opened — in the same two-armed shape `selectBackend` and `resolve` use.

**Submit the `frame` it hands back, not the one you passed in.** A WGSL frame drawn on
WebGL 2 is drawn as its GLSL translation, so the frame that comes back is the one the renderer
actually draws. Where no translation was needed it is the same object.

`createSurface` is a running loop on a canvas: it draws, resizes, pauses and recovers a lost
card. **It asks `refusal` too, and so does `setGraph`.** A graph this machine cannot draw gets one sentence,
the one `openRenderer` answers. `setGraph` returns it and leaves the graph before it drawing. `createSurface`
hands it to `onRefused`, or to `onError` where there is none, just after it gives you the surface. That
surface draws nothing until `setGraph` gives it a graph the machine can draw, and `read` and `readBuffer`
reject with the sentence until then. `createFrameRenderer` is the primitive under `openRenderer` — one renderer and no loop,
building the backend it is told to build — for a caller that already knows which one it wants;
`submit` draws one frame through it, and `SubmitOptions.into` says where the frame lands: a WebGPU
texture at least the frame's size, in `rgba8unorm` or `rgba8unorm-srgb`, or the draw throws a
sentence naming both.
`resolveDensity` is the device-pixel-ratio arithmetic a surface does, exposed so a caller can
do the same sum. `PROGRAM_CACHE_LIMIT` is how many built programs a renderer keeps before
evicting the stalest.

Both factories return `null` where no backend would give the canvas a context — a fact about
the machine, which is all `null` ever means here. **They do throw for an argument that is not a
canvas**: something with no `getContext` is a bug in the calling code rather than a device that
cannot draw, and folding it into the `null` would have this package report a capability absence
that is not true. A TypeScript caller cannot reach that throw; it is written for the JavaScript
one. All three are **asynchronous** because each backend loads by dynamic import; see
[ARCHITECTURE.md](ARCHITECTURE.md#declared-entry-points) for what that buys.

**`dispose` releases what the renderer allocated and leaves your canvas alone.** That is true on
both backends and it is the same sentence for both, which it was not until 2026-09-11: WebGL 2's
`dispose` used to call `WEBGL_lose_context.loseContext()`, and a lost context cannot be undone —
a canvas hands back the same context for as long as it exists, so the next `getContext('webgl2')`
returns the dead one and accepts draw calls while the picture stops moving. WebGPU's called the
reversible `context.unconfigure()`. **So you may build a second renderer or surface over a canvas
you disposed one on**, on either backend.

The canvas is yours throughout. It is handed in as a parameter and is not one of the three
lifetimes a renderer owns — [ARCHITECTURE.md](ARCHITECTURE.md) has those — so nothing here
destroys it, and if you do want the context gone that is one line on an object you already hold:
`canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()`.

`Surface.setGraph` is still the way to change a shader on a running page, now for the plain
reason that tearing a surface down and building another rebuilds the backend, recompiles every
program and drops the frame loop. It is no longer a workaround for a destroyed context.

**`RendererOptions.onRefused(message, frame)` is where a WebGPU refusal that arrives late is
heard.** WebGPU takes an invalid call and reports it afterwards, so a frame can be accepted and then
refused: a module that does not compile, in the compiler's words with a line and column, or anything
the card finds invalid while the program is built or first drawn, such as a pipeline whose layout
disagrees with its shader. `frame` is the one refused, which may no longer be the one you are drawing.
Each frame object is told once, so a loop redrawing a refused one builds it once, and an equal frame
handed in later is refused again. Later draws are not watched, since watching one costs a promise
every frame, and an error heard here does not also reach the device's `uncapturederror`. A surface
whose showing graph is refused goes back to the last one that was not, and leaves the picture alone
where you have already moved on. WebGL 2 answers from the call itself and never uses this,
so there only a surface calls it, for a graph the machine cannot draw.

**Every frame is drawn on the canvas it was given, whatever kind of canvas that is**: one on the
page, one not on it yet, or an `OffscreenCanvas` in a worker. **`RendererOptions.pixelsOnly: true`
says you only read pixels**, so the canvas is left alone and `FrameRenderer.frame` hands back the
same bytes. Say it when collecting WebGPU frames from a headless browser: one that draws in software
may give back no pixels once a canvas has been drawn to, and the read is refused in a sentence naming
this option. Both backends honour it.

**`Surface.read(): Promise<Uint8Array | null>` gives back the pixels the surface is showing** —
RGBA, top row first, the same bytes and the same order `FrameRenderer.frame` hands back, because
that is what it calls. It draws one frame at the clock's current value and reads that one, so what
comes back is the picture as of the call rather than whatever the last tick left; it does not stop
the loop or re-enter it. **It costs a stall you wait on**: on one full-screen shader at 1200x750,
drawing is 1.9 to 2.5 ms a frame and drawing then reading is 5.0, so this does not belong in a loop.
That reading is dated — 2026-09-11 — and is quoted rather than re-taken.

`null` means the graphics card has been taken back or the surface has been disposed, so there are no
pixels to give. A black frame is a different answer and comes back as bytes.

**It is a method and not the renderer underneath, on purpose.** A surface replaces the renderer it
holds when a context is lost and restored, so an accessor would hand you a reference that goes stale
without saying so — disposed after the loss, and the wrong one after the restore. Reading through
the method cannot be stale. It also means **no second canvas and no second renderer**, which used to
be the only way to get these pixels and is not available at all on WebGL 2, where a canvas that has
given one context gives the same one back.

**`readBuffer` gives back the bytes of a buffer the graph names**, which is how a pass's times, a
count of samples or anything a compute pass worked out reaches the page. A renderer's takes the graph,
since a handle belongs to one. A surface's reads the graph it is showing:

```ts
FrameRenderer.readBuffer(shader: FrameGraph, buffer: BufferHandle, range?: Range): Promise<BufferReading | null>
Surface.readBuffer(buffer: BufferHandle, range?: Range): Promise<BufferReading | null>
```

`BufferReading` is `{ bytes, frame }`. `bytes` is an `ArrayBuffer` laid out as the shader wrote it,
and `frame` is the number of the last frame that drew this graph before you asked, counted from 1
over every frame the renderer has drawn. A surface whose card was lost and came back counts from 1
again. `range` is `{ offset, length }` in bytes, both whole fours, and leaving it out reads all of it.
`bufferNamed` finds the handle where `declaredFrame` made the graph.

**Unlike `Surface.read`, it draws nothing and can be called from a running page.** Drawing a frame to
read a time would time that frame instead. The bytes arrive some frames later, so do not wait for one
inside your loop; `frame` says which frame they belong to.

| what comes back | what it means |
| --- | --- |
| `null` | the card has gone, or the surface or renderer was disposed before you asked |
| a thrown sentence | the call was wrong: the graph has not been drawn or was refused, the handle is no buffer of it, the buffer holds per-draw slices, the range does not fit, or 16 reads are waiting already |
| zeros | the bytes are zero. A buffer nothing has written yet reads this way, and so does one a pass names in `timed` on a device that takes no times |

A read already waiting when the surface is disposed, resized or given another graph still answers, for
the graph it was asked of. **Both backends answer.** WebGL 2 has no shader that writes a buffer, so
there it hands back what the buffer was filled with, or zeros.
[GUIDE-frame-graph.md](GUIDE-frame-graph.md#reading-a-buffer-back) times a pass this way.

**`Surface.seek(seconds)` moves the clock, and `Surface.elapsed` reads it.** The clock is the value
`uniforms` is handed each frame; it advances only while the surface runs, and `stop()` holds it.
One frame moves it by a quarter of a second at most, so a page left in a hidden tab, where a browser
asks for no frames, carries on from where it was rather than jumping by the time away.
Seeking a stopped surface draws one frame at the new time straight away, so a paused picture
scrubbed along a timeline shows each time it is moved to. Seeking a running one draws nothing of its
own, and the next tick carries on from the time sought. A time that is not finite throws a
`RangeError` and leaves the clock where it was; a negative time is taken. Keep no clock of your own
beside it: one fed through `uniforms` in place of `elapsed` keeps counting while a stopped surface
holds its own still, and the two part.

**`createFrameRenderer` draws through WebGL 2 unless you hand it a WebGPU device**, which is
`RendererOptions.backend` and `RendererOptions.device` together. That is the primitive's
contract and not this package's answer to which backend should draw — `openRenderer` is that
answer. **The card is still yours to own**: hand `openRenderer` a `device` and it uses it,
leave it out and it asks for one, and a page with more than one canvas should ask once and
hand the same device to each, because `requestWebGPUDevice` spends a fresh adapter every call. It asks for every feature the card has
and for no limit, so a device has the specification's. `limits` is a `DeviceLimits` and asks for more by
WebGPU's own names. One the card has not got throws a `RangeError` with both numbers, and so does a name
the browser does not know.

`RendererOptions.backend` works through `openRenderer` as a narrowing rather than an override:
the named backend is the only one offered to the selection, so a frame it cannot draw is
refused by name instead of throwing inside it later.

Types: `OpenedRenderer`, `RendererOpening`, `Surface`, `SurfaceOptions`, `FrameRenderer`,
`RendererOptions`, `SubmitOptions`, `DeviceReport`, `BufferReading`.

## Describing a frame

A frame graph says what resources exist, what pipelines run, and in what order the passes go.
[GUIDE-frame-graph.md](GUIDE-frame-graph.md) authors one; this is the list of names.

**The shortcuts**, for a single fragment shader over the whole canvas:

```ts
wgslFrame(id: string, code: string, block: UniformSlot[], constants?: Record<string, number>): FrameGraph
glslFrame(id: string, vertex: string, fragment: string): FrameGraph
wgslDescription(code: string): FrameGraph
glslDescription(): FrameGraph
ONE_PASS: "frame"
WGSL_DOCUMENT: "wgsl"
WGSL_FRAGMENT_ENTRY: "fragMain"
```

`wgslFrame` expects two things of its source. The fragment entry point is called `fragMain`,
which is what `WGSL_FRAGMENT_ENTRY` holds, and the uniforms are one struct at group 0, binding
0. `uniformBlockOf(code)` gives you the `block` argument without writing the layout out a
second time. **`ONE_PASS` is deprecated**: a pass names its pipeline by handle, so nothing reads it.
`glslFrame` takes a pair, because WebGL 2 links two documents. The two
`…Description` functions build the same one-pass shape with no text in it, for when you want
the shape and not a finished frame.

**Declaring a frame of more than one pass**, which is the alternative to building one by hand:

```ts
declaredFrame(id: string, code: string, declared: DeclaredFrame, values?: Readonly<Record<string, number>>): FrameGraph
```

A `DeclaredFrame` says the handful of things a WGSL source cannot say about itself — how big
each resource is, how much of a pipeline to run, which resource is the picture — and nothing
else. Everything the file already declares is read off the file: every compute entry point,
storage texture, storage buffer, uniform block, sampler and vertex input, with the stage each
entry point is at. Build a graph by hand and you allocate every handle in the order the arrays
are built and repeat every binding number your own WGSL already carries, and nothing tells you
when the two disagree. `declaredFrame` checks them against each other and **stops with a
sentence naming the disagreement**, which matters because every one of them is silent on the
card: a dispatch of an entry point the file does not declare is a pipeline the driver refuses
after the fact, a texture nothing binds is a picture that stays whatever the memory held, and a
`present` naming nothing copies out the wrong texture.

What `present` names is copied onto the frame, so it is declared at `{ scale: 1 }` in `rgba8unorm` or
`rgba8unorm-srgb`, and `validate` refuses any other size or format. A picture of another size is
drawn to the frame by a pass that samples it.

A count in a declaration, whether a size, a byte count, a group count or an instance count, may be a
number or a name the source declares with `const` or `override`, or `+ - * /` and brackets over
those: `bytes: 'POPULATION * 32'`. `groups: { cover: ['FIELD', 'FIELD'] }` is that work in whole
blocks of the entry point's own `@workgroup_size`. `values` hands in the number a caller gives a
pipeline for an `override`, since the text still carries the source's own; it sizes the frame and
is not passed on to the pipeline. Types: `DeclaredCount`, `DeclaredSize`.

A texture or buffer bound under several names in the source is one resource, declared once with
`aliases` naming the rest. Each binding keeps the access of its own declaration, which is how a
buffer a compute stage writes reaches a vertex stage as read-only storage. A drawn pass may name a
`vertex` entry point and no `geometry`, saying `vertices` and `instances`, and its stage places its
corners from its builtins with no vertex buffer bound.

It is not a second way to describe a frame. It returns the same `FrameGraph` the builders
return, so `cost`, `validate`, `refusal` and both backends read it the same way.
[GUIDE-frame-graph.md](GUIDE-frame-graph.md) works an example of two passes end to end. Type:
`DeclaredFrame`.

A sampled texture and a pre-filled buffer name their own format and their own fetch address —
`sampled: { format, source }` and `source` — rather than naming a generator this package holds.
Generated geometry is the exception and names a `GeometryPrimitive`, because
`GEOMETRY_PRIMITIVE` is on the door: a generator you can already reach is one a declaration may
name.

**A buffer's handle, from the name you declared it under:**

```ts
bufferNamed(frame: FrameGraph, name: string): BufferHandle
```

`declaredFrame` takes names and hands back handles, and `readBuffer` wants a handle. Only the
buffer's own name answers, not one of its `aliases`, and a name the graph does not hold throws with
the ones it does. A graph built by hand may set `name` on a buffer and be asked the same way.

**`pairs` are two textures or two buffers that trade places after every frame**, so a frame reads what
the last one wrote. `{ read, write, size }` is a pair of textures and `{ read, write, bytes }` a pair of
buffers, which become the same thing on the graph: one `[handle, handle]` in `swap`. A pair of textures
draws on both backends. A pair of buffers is WebGPU's alone, since WebGL 2 has no shader that writes one.
Both halves of either start empty. `readBuffer` follows the trade, so the `write` name reads what the
last frame wrote and the `read` name what that frame started from. `aliases: { read, write }` lists the
other names the source binds each half under, which is how a later pass of the same frame reads what was
just written. `swap` on a graph built by hand takes
two handles of one kind, and `validate` refuses by name a pair whose halves differ in size, format or
length, a resource in two pairs or paired with itself, a depth texture, and a buffer that has contents or
that a pass names in `timed`, `visible` or `indirect`.

A pair of textures declares no format. **Both halves take the format the source declares on the half it
stores into**, since a `texture_2d<f32>` names none. `pairs` is a list and each entry becomes
one swap on the graph, so a frame may carry several pairs in different formats, and each pair
trades places only with its own other half. On WebGPU the read half of an `r32float`,
`rg32float` or `rgba32float` pair is bound as unfilterable on a device without
`float32-filterable`, so read it there with `textureLoad`.

**`repeat` goes through a run of passes several times in one frame**, for a solver's iterations, a blur or a
simulation that takes several steps:

```ts
FrameGraph.repeat?: PassRepeat[]      // { from, to, count }
```

`from` and `to` are places in `passes`, counted from 0 and both included. `count` is a whole number, or
`{ uniform, max, default }` for one read every frame from the uniforms you feed. A fed count is rounded
down and held between 0 and `max`, 0 skips the run, and a feed that leaves the name out gets `default`. A
value that is no finite number throws a `RangeError` and that frame is not drawn. The shader need not
declare the name, and changing the number compiles nothing. Both backends play it, and a declaration
takes the same field with counts that may name a `const`. `validate` refuses by name a range that is
reversed or outside the list, two that overlap, a fixed count of 0, and a pass that keeps what only a run
the feed may skip wrote. A pass's `timed` and `visible` hold the last time round. A pair in `pairs` trades
places once a frame and not once an iteration.

**The dispatch count a compute pass carries:**

```ts
groupsToCover(pixels: { width: number; height: number; }, workgroup: readonly [number, number, number]): [number, number, number]
```

The size being covered divided by the `@workgroup_size` the entry point declares, rounded up.
It is the one number in a frame that is neither in the source nor a free choice, and getting it
wrong leaves the edge of a picture unwritten with nothing to say so. Both
`ComputePassSpec.groups` and a declaration's `passes[].groups` carry the result. Covering the
whole frame is `groupsToCover(sizeAt({ scale: 1 }, frame), …)`; covering a texture of your own
is that texture's size.

**Clipping a pass to a rectangle:**

```ts
RenderPassSpec.scissor?: ScissorRect      // { x, y, width, height }
```

A pass names the rectangle it may write into, in pixels **from the top-left** of its attachment.
Core on both backends — `setScissorRect` and `gl.scissor` — so it is pass state rather than a
capability and no frame is refused for asking; the WebGL 2 backend flips to that API's
bottom-left origin for you. It goes on the pass and not on a draw because `setScissorRect` is a
call on the render-pass encoder.

It clips, it does not transform. A fragment outside the rectangle is discarded **after** it is
shaded, so `@builtin(position)` is unaffected and a scissor makes nothing cheaper — `cost`
reports the same figures with one as without, deliberately. Draw less to pay less.

`validate` refuses a rectangle that is not one: a fractional edge, a corner outside the
attachment, or an extent of zero, that last because a pass that may write nothing is a pass left
out. Whether the rectangle *fits* is not checkable from a graph — a texture may follow the frame,
so there is no pixel size until one is resolved — and both backends clamp to the attachment they
are given. Type: `ScissorRect`.

**Filling a description in**, which is what a loader does:

```ts
frameOf(id: string, description: FrameGraph, texts: Record<string, string>, block?: UniformSlot[], constants?: Record<string, number>, generated?: Map<number, Uint8Array<ArrayBuffer>>): FrameGraph
assembleFrame(id: string, description: FrameGraph, texts: Map<string, string>, generated: Map<number, Uint8Array<ArrayBuffer>>, block?: UniformSlot[], constants?: Record<string, number>): FrameGraph
glslFrameOf(frame: WgslFrameGraph): GlslFrameGraph | null
documentNames(description: FrameGraph): string[]
generatedResources(description: FrameGraph): { index: number; source: string; }[]
```

`documentNames` says which document texts a description still wants; `generatedResources`
says which resources still want bytes. `glslFrameOf` turns a WGSL frame into the GLSL frame
WebGL 2 draws, reading the translation a build baked into the source, and returns `null`
where no bake is there. `npx @altpsyche/engine translate` makes that translation in a build, and
[GUIDE-backends.md](GUIDE-backends.md) says how it goes on the frame.

**Handles.** Every resource in a graph is addressed by a kind-branded integer, its index in
the graph's resource list. No strings:

```ts
buffer(index: number): BufferHandle
texture(index: number): TextureHandle
sampler(index: number): SamplerHandle
uniform(index: number): UniformHandle
vertices(index: number): VertexHandle
indices(index: number): IndexHandle
moduleHandle(index: number): ModuleHandle
pipelineHandle(index: number): PipelineHandle
```

Passing a texture where a buffer belongs is a compile error, not a lookup that returns
`undefined` at draw time. Why an integer and not a name is in
[ARCHITECTURE.md](ARCHITECTURE.md#handles-not-names). Types: `BufferHandle`, `TextureHandle`,
`SamplerHandle`, `UniformHandle`, `VertexHandle`, `IndexHandle`, `ModuleHandle`,
`PipelineHandle`, and the union `ResourceHandle`.

**Reading a graph**, all pure:

```ts
isRenderPass(pass: PassSpec): pass is RenderPassSpec
drawsCorners(draw: DrawSpec): draw is { vertices: number; instances?: number; perDraw?: number; }
drawsIndirectly(draw: DrawSpec): draw is { indirect: BufferHandle; perDraw?: number; }
groupsIndirectly(groups: Groups): groups is { indirect: BufferHandle; }
moduleOf(frame: FrameGraph, handle: ModuleHandle): ModuleSpec | undefined
resourceOf(frame: FrameGraph, handle: ResourceHandle): ResourceSpec | undefined
uniformResourceOf(frame: FrameGraph): UniformResource | undefined
perDrawBinding(spec: PipelineSpec): BindingSpec | undefined
componentsOf(type: string): number
```

**`DrawSpec`'s three forms are not interchangeable, and which one a pass may use is decided
by its pipeline.** The type allows every pairing and only two of them draw:

| the pipeline | the form | what it means |
| --- | --- | --- |
| names `geometry` | `{ instances }` | draw that geometry, that many times over. The count of vertices is the resource's |
| names no `geometry` | `{ vertices }` | the backend's own corners, that many of them |
| either | `{ indirect }` | the counts come out of a buffer an earlier pass wrote |

`{ instances, range: { first, count } }` draws a part of that geometry, counted in indices where
it has them and in vertices where it does not. One past its end is refused with both numbers, and so
is a `range` on either of the other two forms.

The two pairings left are refused by name, before any backend is built. `{ vertices }` on a
pipeline that reads geometry never binds the vertex buffer — the card refuses that after the
fact with a message naming neither the draw nor the pipeline. `{ instances }` on a pipeline
that reads none has no count of vertices from anywhere, and draws nothing at all in silence.
Both refusals come from the same `validate` on both backends and in one wording.

The first four are type guards, so reading a graph narrows a type instead of casting it.

**The graph's own types**: `FrameGraph`, `WgslFrameGraph`, `GlslFrameGraph`, `ModuleSpec`,
`WgslModule`, `GlslModule`, `WgslPair`, `GlslPair`, `RenderSource`, `WgslRenderSource`,
`GlslRenderSource`, `RenderStage`, `PipelineSpec`, `RenderPipelineSpec`,
`ComputePipelineSpec`, `PassSpec`, `RenderPassSpec`, `ComputePassSpec`, `PassRepeat`, `DrawSpec`,
`BindingSpec`, `ResourceSpec`, `BufferResource`, `TextureResource`, `SamplerResource`,
`UniformResource`, `VertexResource`, `IndexResource`, `UniformSlot`, `UniformValue`, `Groups`,
`StencilMode`, `ShaderTarget`, `Backend`, `BackendName`, `TransientSize`.

`StencilMode` is what a pipeline does to the mask a stencil keeps, named rather than spelled
as the card's own comparison, three operations and two masks per face. There are four and they
are two pairs. **`mark`** passes always and leaves the reference behind everywhere it draws,
writing every bit, and **`inside`** draws only where the reference is already there and writes
nothing — a boolean mask, one pass cutting the shape and the next drawn through it, and because
the second writes nothing a third pass can be cut by the same shape. **`count`** passes always
and moves the mask like a counter, one on for every front-facing fragment and one off for every
back-facing one, both wrapping rather than clamping, and **`nonzero`** draws where that counter
did not come back to zero and writes nothing. The counting pair is the one that needs the two
faces to differ, which is what `GPUDepthStencilState` carries `stencilFront` and `stencilBack`
separately to express: a filled path with a hole, or one that crosses itself, has its interior
decided by a winding number, and a winding number is counted by letting the faces of the path's
triangles cancel. A mask cannot — it marks the hole as solidly as the ring.

The value the mask is written with and compared against belongs to the mode rather than being
declared beside it, so nothing can carry a number that disagrees with the mode it sits next to:
the mask pair works against every bit and the counting pair against zero. Both backends read one
table for all of this, and `core-count` is the corpus preset the two are compared over channel
for channel.

## Asking questions without touching a device

```ts
resolve(frame: Pick<FrameGraph, "id" | "authored" | "requires" | "translated"> & { resources?: readonly ResourceSpec[]; pipelines?: readonly PipelineSpec[]; passes?: readonly PassSpec[]; }, device: DeviceProfile): BackendSelection
selectBackend(frame: Pick<FrameGraph, "authored" | "translated">, offer: DeviceOffer): BackendSelection
refusal(graph: Pick<FrameGraph, "id" | "requires"> & { resources?: readonly ResourceSpec[]; pipelines?: readonly PipelineSpec[]; passes?: readonly PassSpec[]; }, device: DeviceCapabilities): string | null
cost(graph: FrameGraph, size: { width: number; height: number; }, counts?: Record<string, UniformValue>): FrameCost
webgpuCapabilities(features: Iterable<string>): ReadonlySet<Capability>
webgl2Capabilities(extensions: Iterable<string>): ReadonlySet<Capability>
```

All six are pure functions over data, so they answer in a test, in a worker, or on a machine
with no graphics card. **`resolve` is the one to reach for**: selection first, then the
capability check, in one reading. `selectBackend` is the first half on its own. It says which
backend will draw a frame, from the language it is authored in and what the device offers.
`refusal` is the second half, and it names what a device has not got. The two `…Capabilities`
functions turn what a device reported into the capability set both readings take.

Both take `limits` as well, a `DeviceCeilings` by the API's own names, such as `device.limits`. A graph
past one is refused with the limit's name and both numbers. Left out, none is compared.
[GUIDE-backends.md](GUIDE-backends.md) lists which are read.

`cost` gives `passes`, `draws`, `dispatches`, `pipelineSwitches`, `bindSwitches`,
`attachmentLoads`, `attachmentStores` and `transientBytes` at a size, before a pixel is drawn.
A run in `repeat` with a fed count is priced at its `max`. Pass the feed as the third argument to price
the count it carries. `transientBytes` is what the frame's own scratch targets allocate; uploaded bytes are
`Arena.traffic()`'s to report.

`Capability` is fourteen names: `compute`, `storage-buffer`, `storage-buffer-readwrite`,
`storage-texture`, `indirect`, `timestamp`, `occlusion`, `msaa`, `float-blend`, `float-target`, `depth-clamp`,
`bgra-storage`, `dual-source-blend`, `per-target-blend`. A graph shows which it needs; a
device reports which it has. See [GUIDE-backends.md](GUIDE-backends.md), which shows all of this
in use.

**Eleven of them are read off the graph**, so a caller cannot forget to ask. `requires` is for the
other three: `depth-clamp`, which no field shows, `storage-buffer`, which every device has, and
`timestamp`, since a pass naming `timed` may draw untimed.

| capability | what shows it |
| --- | --- |
| `compute` | a compute pipeline |
| `storage-texture` | a texture whose `use` includes `storage`; in `bgra8unorm` it needs `bgra-storage` too |
| `storage-buffer-readwrite` | a buffer whose `access` is `read-write` |
| `indirect` | a draw or a dispatch counted by a buffer |
| `occlusion` | a pass naming `visible` |
| `msaa` | `samples` on a texture or a pipeline |
| `float-blend` | a blend into `r32float`, `rg32float` or `rgba32float` |
| `float-target` | an attachment in a 16 or 32-bit float format, or `rg11b10ufloat` |

The two blend names come from a render pipeline's `targets`:

- **`dual-source-blend`** — some factor is one of `src1`, `one-minus-src1`, `src1-alpha`,
  `one-minus-src1-alpha`, which blend against a fragment stage's second output. Optional on
  WebGPU (`dual-source-blending`) and absent from WebGL 2.
- **`per-target-blend`** — the pass's targets do not all draw under the **same** blend. A target
  naming no blend counts as a state of its own, since a colour written straight in is not the
  same as one mixed with what was there. Core on WebGPU, absent from WebGL 2, which has one blend
  state for every draw buffer at once.

**An ordinary blend needs neither.** One target naming a blend, or several naming the same one,
draws on both backends: the WebGL 2 backend applies it through `blendFuncSeparate`,
`blendEquationSeparate` and `blendColor`.

**Reading a device, for a row and not for a decision:**

```ts
probe(host?: ProbeHost): Promise<DeviceReading>
browserProbeHost(): ProbeHost
readingOf(facts: ProbeFacts, date: string): DeviceReading
readingRow(reading: DeviceReading): string
```

`probe` draws a frame and returns a dated `DeviceReading`: what was reported, whether an
adapter came back, whether the device survived being composited, what the adapter says it is.
It is a diagnostic, and a row for [DEVICES.md](DEVICES.md). It is **not** the input to
selection, which is a `DeviceProfile`. `browserProbeHost` is the browser half, injected so
`readingOf` can be tested without a browser.

**`readingRow` is deprecated.** It prints the layout of this repository's own table and warns the first
time it is called. Print the fields of the reading instead.

Types: `BackendSelection`, `DeviceLimits`, `DeviceOffer`, `DeviceProfile`, `DeviceCapabilities`, `DeviceCeilings`, `Capability`,
`FrameCost`, `DeviceReading`, `ProbeFacts`, `ProbeHost`, `ProbeTier`, `BackendFacts`.

## Reflection, over the source and not the built program

```ts
reflect(frame: FrameGraph): Uniform[]
missing(frame: FrameGraph, names: string[]): string[]
uniformBlockOf(source: string): UniformSlot[]
uniformBindingOf(source: string): { group: number; binding: number; name: string; } | undefined
namesReachedBy(source: string, entry: string): Set<string>
```

These read the **source**, not a compiled program, so they work before a device exists and
give the same answer on both backends. A type may be written by either of its WGSL names, so
`vec3f` and `vec3<f32>` lay out and reflect alike.

```ts
import { missing, reflect, uniformBlockOf, wgslFrame } from '@altpsyche/engine';

const code = `
struct Uniforms {
  u_time: f32,
  u_resolution: vec2<f32>,
};
@group(0) @binding(0) var<uniform> uniforms: Uniforms;

@fragment
fn fragMain() -> @location(0) vec4<f32> {
  return vec4<f32>(sin(uniforms.u_time), 0.0, 0.0, 1.0);
}
`;

// The block this source lays out: name, offset and size, in declaration order.
const block = uniformBlockOf(code); // [{ name: 'u_time', offset: 0, size: 4 }, …]

const frame = wgslFrame('reflected', code, block);
const uniforms = reflect(frame); // what the frame declares
const unread = missing(frame, uniforms.map((one) => one.name));
if (unread.length) console.warn('declared and never read:', unread);
```

`missing` is how you catch a uniform you are still feeding that the shader stopped reading.
Nothing fails when that happens, so the waste is silent until you ask. `namesReachedBy` answers
which declarations one entry point actually reaches. Type: `Uniform`.

## The scene tier

```ts
sceneView<V>(arena: Arena<Uint8Array>, options: SceneViewOptions<V>): SceneView
batchScene<V>(scene: Scene, materials: Record<string, Material<V>>): Batch<V>[]
batchOnePipeline<V>(scene: Scene, materials: Record<string, Material<V>>): Batch<V>
drawList(scene: Scene): Draw[]
worldMatrix(scene: Scene, id: string): Mat4
localMatrix(t: Transform): Mat4
viewProjection(camera: Camera): Mat4
```

`sceneView` is the producer: a world and the cameras watching it go in, a `FrameGraph` comes
out. It packs each drawn object's record into a read-only storage buffer and the view-projection
matrices into another, so the shader indexes by instance and the page does not re-upload a
uniform per object.

**Changed bytes are a new array.** A renderer uploads a resource's `data` again only when the
graph you draw carries a different array from the one it last wrote. It compares the arrays by
identity and never reads their contents, so writing into an array you have already submitted
changes nothing on the card and reports nothing. This holds for every `vertices`, `indices`,
`buffer` and `texture` resource in any graph you build. `sceneView` keeps to it: each call to `graph` hands back
new arrays, so a moved camera or object is drawn. The other half is that an array you hand back
unchanged costs no upload, so keep one for geometry that does not move.

```ts
import {
  Arena, buffer, mat4, sceneView, vec3, vertices,
  type Camera, type Material, type MaterialDraw, type RenderPipelineSpec, type Scene,
} from '@altpsyche/engine';

// What one object feeds the shader beside its transform. Yours to choose.
type Panel = { tint: [number, number, number] };

const SCENE_WGSL = '…your scene shader, with a `project` and a `shade` entry…';

// `sceneView` lays the buffers out after `options.resources`: the shared views buffer
// first, then one object buffer per pipeline in list order. With one geometry resource
// at index 0, views is 1 and this pipeline's objects are 2.
const lit: RenderPipelineSpec = {
  kind: 'render',
  source: { wgsl: { vertex: SCENE_WGSL, fragment: SCENE_WGSL } },
  vertex: { document: 'scene', entry: 'project' },
  fragment: { document: 'scene', entry: 'shade' },
  geometry: vertices(0),
  bindings: [
    { group: 0, binding: 0, resource: buffer(1), visibility: ['vertex'] },
    { group: 0, binding: 1, resource: buffer(2), visibility: ['vertex'] },
  ],
};

// One object's record: its world matrix, then its material's values.
const pack = (draw: MaterialDraw<Panel>): Uint8Array => {
  const record = new Uint8Array(80);
  record.set(new Uint8Array(mat4.pack(draw.world).buffer), 0);
  record.set(new Uint8Array(Float32Array.from([...draw.values.tint, 0]).buffer), 64);
  return record;
};

const materials: Record<string, Material<Panel>> = {
  red: { pipeline: 'lit', values: { tint: [1, 0.2, 0.2] } },
};

// `sceneView` adds the bytes of each graph to this arena's `traffic()` and stores nothing in
// it, so there is nothing for `disposeOf` to free.
const arena = new Arena<Uint8Array>(() => {});

const view = sceneView(arena, {
  id: 'my-scene',
  authored: 'wgsl',
  pipelines: [{ name: 'lit', pipeline: lit, objects: { buffer: 'objects', pack } }],
  materials,
  views: { buffer: 'views' },
  requires: ['storage-buffer'],
  resources: [
    {
      kind: 'vertices',
      stride: 24,
      attributes: [
        { location: 0, offset: 0, format: 'float32x3' },
        { location: 1, offset: 12, format: 'float32x3' },
      ],
      topology: 'triangle-list',
      count: 36,
      data: new Uint8Array(24 * 36),
    },
  ],
});

const scene: Scene = {
  entities: [
    {
      id: 'box',
      transform: { position: vec3(0, 0, 0), rotation: mat4.IDENTITY, scale: vec3(1, 1, 1) },
      material: 'red',
    },
  ],
};

const camera: Camera = {
  eye: vec3(0, 2, 5),
  target: vec3(0, 0, 0),
  up: vec3(0, 1, 0),
  fovY: Math.PI / 4,
  aspect: 16 / 9,
  near: 0.1,
  far: 100,
};

// One frame's graph. Build it again next frame; each one carries its own bytes.
const graph = view.graph(scene, [camera]);
```

`batchScene` groups a world by pipeline into draws. `batchOnePipeline` refuses a scene whose
objects do not all share one pipeline, because grouping across pipelines decides which pipeline
runs first, and that is a scheduling choice you make with knowledge the library has not got.
`drawList` is the flat list of what to draw, in draw order, each entity's world matrix already
worked out. `worldMatrix`, `localMatrix` and `viewProjection` are that same arithmetic exposed.

A rotation is a `Mat4` and never three angles. Euler orders disagree between codebases, nothing
tells you when they do, and the library will not guess: you compose the rotation you meant.

Types: `SceneView`, `SceneViewOptions`, `ScenePipeline`, `Scene`, `Entity`, `Transform`,
`Camera`, `Material`, `MaterialDraw`, `Batch`, `Draw`.

## Maths

**The one group behind two doors.** Every name here comes from `@altpsyche/engine` like the
rest of this document, and the same three come from `@altpsyche/engine/maths` on their own.
The names, signatures and objects are identical either way; only the closure differs.

```ts
vec3(x: number, y: number, z: number): Vec3
```

`vec3` is both a constructor and the namespace of operations on a vector:

```ts
vec3.add(a: Vec3, b: Vec3): Vec3
vec3.sub(a: Vec3, b: Vec3): Vec3
vec3.scale(v: Vec3, s: number): Vec3
vec3.dot(a: Vec3, b: Vec3): number
vec3.cross(a: Vec3, b: Vec3): Vec3
vec3.magnitude(v: Vec3): number
vec3.normalize(v: Vec3): Vec3
```

`mat4` and `mat3` are namespaces only. A matrix comes from one of their functions, since
neither namespace is callable itself:

```ts
mat4.IDENTITY: Mat4
mat4.multiply(a: Mat4, b: Mat4): Mat4
mat4.translation(v: Vec3): Mat4
mat4.scaling(v: Vec3): Mat4
mat4.rotationX(radians: number): Mat4
mat4.rotationY(radians: number): Mat4
mat4.rotationZ(radians: number): Mat4
mat4.transformPoint(m: Mat4, v: Vec3): Vec3
mat4.lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4
mat4.perspective(fovY: number, aspect: number, near: number, far: number): Mat4
mat4.pack(m: Mat4): Float32Array
mat3.IDENTITY: Mat3
mat3.fromMat4(m: Mat4): Mat3
mat3.pack(m: Mat3): Float32Array
```

Column major, depth zero to one, which is what WebGPU expects. `pack` gives the
`Float32Array` a uniform buffer wants. The magnitude is **not** called `length`: a function's
`length` in JavaScript is its argument count and cannot be replaced. Types: `Vec3`, `Mat3`,
`Mat4`.

**These three names and these three types are the whole of `@altpsyche/engine/maths`.** The
module behind that path imports nothing at all, which is not an accident and is held by a
gate: a door past the first is declared only where `tests/import-graph.test.ts` can hold its
closure to the one module it points at. So an import added to the maths module fails a gate
rather than quietly putting the renderer back behind the arithmetic.

## The blends worth a name

```ts
BLEND_MODE: Record<"over", GPUBlendState>
```

A table to read from, not a vocabulary to declare in. Everything that carries a blend carries
a `GPUBlendState` — `RenderPipelineSpec.targets[].blend` and a frame declaration's
`colour[].blend` both — so write any blend the card expresses and let the backends refuse by
named capability what they cannot draw (`per-target-blend`, `dual-source-blend`). Reach here
because the common blends are easy to spell wrongly and the mistake is silent: `over` written
with `src-alpha` over an already-premultiplied picture doubles the alpha and darkens every
edge, and four valid factors are four valid factors, so nothing refuses it. Spread an entry to
vary it — `{ ...BLEND_MODE.over, alpha: … }` — to reach a blend that has no name yet. Type:
`BlendMode`, the key type, which grows as entries do and bounds nothing.

## Geometry the build generates

```ts
GEOMETRY_PRIMITIVE: Record<"quad-grid", GeometryLayout & { bytes: (across: number, down: number) => GeneratedGeometry; }>
```

A buffer's contents are numbers and no source file holds them, so the build generates them and
the layout travels with the bytes. Types: `GeometryPrimitive`, `GeometryLayout`,
`GeneratedGeometry`.

## Resources, by hand

`Arena` owns the resident lifetime: buffers, textures, samplers and query sets, addressed by a
branded integer handle with a generation packed above the index. A handle handed out after a
free never equals the one before it, so a stale handle is detectable instead of silently
valid.

```ts
new Arena<T>(disposeOf: (resource: T) => void, readBack?: (resource: T, range: Range | undefined) => Promise<ArrayBuffer>)
allocate(make: () => T): Handle
resolve(handle: Handle): T
live(handle: Handle): boolean
read(handle: Handle, range?: Range): Promise<ArrayBuffer>
upload(handle: Handle, bytes: number, run: (resource: T) => void): void
flush(): void
resize(handle: Handle, make: () => T): Handle
free(handle: Handle): void
traffic(): FrameTraffic
resetTraffic(): void
wrote(bytes: number): void
sent(bytes: number): void
```

```ts
import { Arena } from '@altpsyche/engine';

// The arena calls no graphics API itself: what a resource is, how it is thrown away and
// how its bytes come back are handed in here. This one holds plain byte arrays.
const arena = new Arena<Uint8Array>((bytes) => bytes.fill(0));

const handle = arena.allocate(() => new Uint8Array(1024));
arena.upload(handle, 1024, (bytes) => bytes.set(new Uint8Array(1024), 0));
arena.flush(); // one pass over everything queued

if (arena.live(handle)) {
  const bytes = arena.resolve(handle);
  console.log(bytes.byteLength, arena.traffic());
}

arena.free(handle); // the next allocate may reuse the slot
console.log(arena.live(handle)); // false: the generation moved on
```

`read` brings back the bytes of a resource **you** allocated, through the `readBack` you handed in. An
arena built without one says so when you call it, and never answers with empty bytes. For a buffer a
graph names, use `readBuffer` on the renderer or the surface. `traffic()` reports
what was written and sent. Its `FrameTraffic` type is not exported yet, so read it inline for
now. Types: `Handle`, `Range`.

## Checking what your shader asked the device

```ts
wrapDevice(device: GPUDevice, trace: TraceEntry[], lifetimes?: Lifetimes): GPUDevice
projectTrace(trace: TraceEntry[]): TraceEntry[]
compareTraces(expected: TraceEntry[], actual: TraceEntry[]): string[]
new Lifetimes()
readFrameCoverage(pixels: Uint8Array | Uint8ClampedArray, { width, height, channels }: FrameCoverageInput): FrameCoverage
isFullyPainted(coverage: FrameCoverage): boolean
describeFrameCoverage(coverage: FrameCoverage): string
```

The recording double is part of the package. It is the same mechanism this repository uses on
its own two backends.

```ts
import { compareTraces, projectTrace, requestWebGPUDevice, wrapDevice, type TraceEntry } from '@altpsyche/engine';

function drawWith(device: GPUDevice): void {
  // …make buffers, build pipelines, submit a frame…
  void device;
}

const device = await requestWebGPUDevice();
if (device) {
  // Every call made on the wrapper lands in the array, in order.
  const before: TraceEntry[] = [];
  drawWith(wrapDevice(device, before));

  // Change the shader, draw again, and compare what the card was asked to do. The
  // projection drops the calls that carry no meaning for a comparison.
  const after: TraceEntry[] = [];
  drawWith(wrapDevice(device, after));

  const differences = compareTraces(projectTrace(before), projectTrace(after));
  if (differences.length) console.warn('the device was asked something new:', differences);
}
```

`Lifetimes` is the optional ledger. Pass one to `wrapDevice` and `leaked()` names every
resource created and never destroyed, with `born` and `died` recording each. The three
`…FrameCoverage` functions read a frame's pixels and answer which rows and columns hold
something other than the frame's commonest colour. That is one reading of "is there a picture
here", shared by every caller who needs it. Types: `TraceEntry`, `FrameCoverage`,
`FrameCoverageInput`.
