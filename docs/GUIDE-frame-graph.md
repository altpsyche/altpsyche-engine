# Authoring a frame graph

A **frame graph** is a plain object saying what resources exist, what pipelines run, and in
what order the passes go. You hand one to the renderer and it makes the calls.

Being an object is the point. A graph serialises, so a worker can build one and post it. Two
graphs can be compared. And `cost`, `refusal` and `selectBackend` all read a graph without
touching a device, which is why you can ask what a frame needs before you have one.

## The shortcut, for one fragment shader over the canvas

```ts
import { createSurface, glslFrame } from '@altpsyche/engine';

const VERTEX = `#version 300 es
in vec3 position;
void main() { gl_Position = vec4(position, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform float uTime;
uniform vec3 iResolution;
out vec4 fragColour;
void main() {
  fragColour = vec4(gl_FragCoord.xy / iResolution.xy, 0.5 + 0.5 * sin(uTime), 1.0);
}`;

const frame = glslFrame('fullscreen', VERTEX, FRAGMENT);

const surface = await createSurface(canvas, frame, {
  uniforms: (elapsedSeconds) => ({
    uTime: elapsedSeconds,
    iResolution: [canvas.width, canvas.height, 1],
  }),
  onError: (message) => console.error(message),
});

if (surface) surface.start();
```

`wgslFrame` is the same call for WGSL. Both build a one-pass graph whose vertex stage is
the backend's own three corners, so you supply no geometry.

`createSurface` returns `null` where no backend would give the page a context, so a real page
checks before it starts. [EXAMPLES.md](EXAMPLES.md) is the complete version of this page.

The `uniforms` callback does not have to work out the resolution. That comes off the drawing
buffer the surface sizes, so a resize needs no code of yours.

## The long form

For anything with real geometry, more than one pass, or a depth buffer, you author the
graph directly. This is `examples/instanced-cubes`, trimmed:

```ts
import { pipelineHandle, texture, uniform, vertices, WGSL_DOCUMENT } from '@altpsyche/engine';
import type { FrameGraph } from '@altpsyche/engine';

/** Position (three floats) then normal (three floats): twenty-four bytes a vertex. */
const VERTEX_STRIDE = 24;
const VERTICES = new Uint8Array(VERTEX_STRIDE * 36); // the cube's bytes, from wherever you make them
const COUNT = 1000;

const description: FrameGraph = {
  authored: 'wgsl',
  resources: [
    { kind: 'uniform' },
    {
      kind: 'vertices',
      stride: VERTEX_STRIDE,
      attributes: [
        { location: 0, offset: 0, format: 'float32x3' },
        { location: 1, offset: 12, format: 'float32x3' },
      ],
      topology: 'triangle-list',
      count: VERTICES.byteLength / VERTEX_STRIDE,
      source: 'cube',
    },
    { kind: 'texture', size: { scale: 1 }, format: 'depth24plus', use: ['attachment'] },
  ],
  modules: [],
  pipelines: [
    {
      kind: 'render',
      // The source is the *text* pair, empty until a loader fills it. Which document
      // and entry point each stage runs is a sibling field, not part of the source.
      source: { wgsl: { vertex: '', fragment: '' } },
      vertex: { document: WGSL_DOCUMENT, entry: 'cube' },
      fragment: { document: WGSL_DOCUMENT, entry: 'shade' },
      geometry: vertices(1),
      bindings: [{ group: 0, binding: 0, resource: uniform(0), visibility: ['vertex'] }],
      depth: { format: 'depth24plus', compare: 'less', write: true },
    },
  ],
  passes: [{ pipeline: pipelineHandle(0), draws: [{ instances: COUNT }], depth: { resource: texture(2), clear: 1 } }],
};
```

Five fields in there are decisions, so they are worth explaining.

**`authored: 'wgsl'`** is the discriminant. Which language a graph was written in is a fact,
and it is what sends the graph to a backend. Nothing infers it from which other fields happen
to be filled in.

**`draws: [{ instances: COUNT }]`, not `{ vertices }`, because the pipeline names `geometry`.**
The two forms are not interchangeable and the pipeline decides which one a pass may use. A
pipeline reading a vertex buffer is drawn by instances — the count of vertices is the
resource's, and repeating it in the draw is a number that could disagree with the buffer. A
pipeline reading none is drawn by `{ vertices }`, which is the backend's own corners. Pair them
the other way and the frame is refused by name before any backend is built: `{ vertices }` on
this pipeline would never bind the buffer, and `{ instances }` on a fullscreen one has no count
of vertices from anywhere. [API.md](API.md) has the table.

**A draw may cover a part of that geometry.** `{ instances: 1, range: { first: 36, count: 36 } }`
draws the second cube of a buffer that holds several, counted in indices where the geometry has
them. So many shapes share one pair of buffers, and two passes may draw parts of one shape through
different pipelines. `declaredFrame` draws the whole of what a pass names, so write the graph by
hand for this.

**Resources are addressed by handle, not by name.** `uniform(0)`, `vertices(1)` and
`texture(2)` mint kind-branded integers, the index of that resource in the list above. A
handle carries its kind, so passing a texture where a buffer belongs is a compile error
instead of a lookup that returns `undefined` at draw time.
[ARCHITECTURE.md](ARCHITECTURE.md#handles-not-names) has the reasoning.

**`size: { scale: 1 }`** means follow the frame. It is a whole-size descriptor, so
`{ scale: 0.5 }` is half resolution and `{ width, height }` is a fixed size. A resize
rebuilds a frame-following texture and its old contents are gone, so nothing may read one
across a resize.

**`use: ['attachment']`** is what the usage flags are built from. A texture that one pass
writes and a later pass reads names both. Drivers refuse a pipeline over a flag nothing asked
for, so a graph states what it intends to do with a texture and no more.

**`topology`** belongs to the geometry, not the pipeline. Which vertices make one triangle
depends on the order the indices were written in, so the generator that wrote them is what
answers for it.

**`cullMode` and `frontFace`** belong to the pipeline. `cullMode: 'back'` throws a triangle away
before it is shaded where it faces away from the camera, which is the far side of any closed solid and
changes nothing a reader sees. Both faces are drawn where you leave it out. A front is wound
counter-clockwise on the screen, and `frontFace: 'cw'` says yours are the other way round. Both
backends read them alike, and a pass given to `declaredFrame` names them under the same two names.
`cost` does not move, since it counts what is asked for and not the pixels a card shades.

## Filling in the text

The graph above has empty source text. A graph names its documents and a loader fills them
in:

```ts
// continues the block above
import { frameOf, uniformBlockOf } from '@altpsyche/engine';

const WGSL_SOURCE = '…the WGSL your build fetched or bundled…';

const frame = frameOf(
  'instanced-cubes',
  description,                              // the graph above
  { [WGSL_DOCUMENT]: WGSL_SOURCE },         // the document texts it named
  uniformBlockOf(WGSL_SOURCE),              // the uniform block the source implies
  undefined,                                // pipeline constants, where a source takes them
  new Map([[1, VERTICES]])                  // bytes for resource 1, the vertex buffer
);
```

`documentNames(description)` tells you which texts are still missing, and
`generatedResources(description)` which resources still need bytes from the build. The split
is deliberate. The build writes down an address; the runtime fills in whatever came back.

`uniformBlockOf` reads a type by either of its WGSL names, so a struct written with `vec3f` and
`mat4x4f` lays out as one written with `vec3<f32>` and `mat4x4<f32>`.

## Asking before drawing

```ts
import { cost, refusal, webgl2Capabilities } from '@altpsyche/engine';

cost(frame, { width: 800, height: 600 }); // passes, draws, transientBytes, and more

// What a device has not got, by name. The second argument says which backend it is and
// which capabilities it has. Both are data, so this answers with no device present.
const gl = document.createElement('canvas').getContext('webgl2');
const no = refusal(frame, {
  backend: 'webgl2',
  capabilities: webgl2Capabilities(gl?.getSupportedExtensions() ?? []),
});
if (no) console.error(no);
```

The renderer runs its own `validate` over every graph it draws, and that one is **not**
exported. A graph that contradicts itself is refused there, by name, and no producer can skip
the check.

`cost` is how you find out a frame is too expensive without drawing it. The package's own
budget gates use it: every corpus preset asserts an exact cost, so a change that doubles a
frame's memory shows up as a failing gate that names the preset.

## Compute

A pass either draws or dispatches. A dispatch is a compute pass, a shader that writes into
a buffer or a texture instead of painting pixels, and `groups` says how many workgroups run.
That is either a triple of numbers or `{ indirect }`, which reads the count out of a buffer.

Compute is WebGPU only. GLSL ES 3.0 has no compute stage, so WebGL 2 has none either, and a
graph with a compute pass is refused by name on that backend. See
[GUIDE-backends.md](GUIDE-backends.md).

`npm run example compute-field` is the whole of this as a page. It draws where WebGPU is
there and prints the refusal, naming `compute` and `storage-texture`, where it is not.
[EXAMPLES.md](EXAMPLES.md) has the other five, and [API.md](API.md) lists every name used
above.

## Declaring a frame instead of building one

The graph above is written by hand, and two things about that are worth noticing. Every handle
is an index into a list you are also writing, so `texture(2)` means "the third resource" and
stays correct only as long as nobody inserts one above it. And every binding number is written
twice — once in your WGSL, once in `bindings` — with nothing checking that the two agree.

`declaredFrame` reads the source instead. You declare the handful of things a WGSL file cannot
say about itself — how big each resource is, how much of a pipeline to run, which resource is
the picture — and it works out the rest from the file: every compute entry point, storage
texture, storage buffer, uniform block, sampler and vertex input, and which stage each entry
point is at.

Here is a frame of two passes. A compute pass grows a field out of the field it left last
frame, and a render pass draws what that pass left behind:

```ts
import { declaredFrame, groupsToCover } from '@altpsyche/engine';
import type { DeclaredFrame } from '@altpsyche/engine';

const CODE = `
struct Uniforms { u_time: f32, u_resolution: vec2<f32> }
@group(0) @binding(0) var<uniform> uniforms: Uniforms;

@group(0) @binding(1) var previous: texture_2d<f32>;
@group(0) @binding(2) var next: texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var fieldSampler: sampler;

@compute @workgroup_size(8, 8)
fn step(@builtin(global_invocation_id) cell: vec3<u32>) {
  let size = vec2<i32>(textureDimensions(next));
  let at = vec2<i32>(i32(cell.x), i32(cell.y));
  if (at.x >= size.x || at.y >= size.y) { return; }
  let was = textureLoad(previous, at, 0).rg;
  textureStore(next, at, vec4<f32>(was.r, was.g + uniforms.u_time * 0.0, 0.0, 1.0));
}

@fragment
fn shade(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
  let at = pixel.xy / uniforms.u_resolution;
  const level = textureSample(previous, fieldSampler, at).g;
  return vec4<f32>(level, level * 0.5, 1.0 - level, 1.0);
}
`;

const GRID = { width: 256, height: 256 };

const declared: DeclaredFrame = {
  pairs: [{ read: 'previous', write: 'next', size: GRID }],
  samplers: [{ name: 'fieldSampler', filter: 'linear', wrap: 'clamp' }],
  passes: [
    { pipeline: 'step', groups: groupsToCover(GRID, [8, 8, 1]) },
    { pipeline: 'shade' },
  ],
};

const declaredDescription = declaredFrame('field', CODE, declared);
```

That builds the same `FrameGraph` the long form does — four resources, a compute pipeline and a
render one, two passes — and everything downstream reads it identically. It is an authoring
path, not a second kind of graph.

**No handles and no binding numbers appear above.** Resources are named by the name the source
binds them under, and `declaredFrame` allocates the handles and reads the group and binding of
each one off the file. There is no index to keep in step and no number written twice.

**`pairs` is one declaration for two textures**, which is what a field growing out of its own
last state needs: a shader cannot read the texture it is writing. The source samples `previous`
and stores into `next`, and the backend hands it a different one of the two each frame. Both
halves are the same size and the same format and are used both ways, so declaring it twice
would be saying it twice.

**A pair declares no format, because the format is read off the half the source stores into.**
`next` above is `texture_storage_2d<rgba16float, write>`, so both halves of the pair are
`rgba16float`. A sampled declaration such as `texture_2d<f32>` names no format, which is why
the read half cannot be the one that decides. Change the storage declaration and the pair
changes with it, with nothing else to edit.

**`pairs` is a list, and each entry is a pair of its own.** Two fields that each grow out of
their own last state, such as a height and a trail, are two entries:

```ts
// continues the block above
const twoFields: DeclaredFrame['pairs'] = [
  { read: 'heightWas', write: 'heightNow', size: GRID },
  { read: 'trailWas', write: 'trailNow', size: GRID },
];
```

Each entry becomes its own swap on the graph. Every pair trades places on the same frame, and
each one trades only with its own other half, so a name of one pair is never handed a texture
of the other. Each pair takes its own format from its own storage declaration, so one pair can
be `rgba16float` and the other `r32float` in the same frame.

Note that a 32 bit float format such as `r32float` can be read between pixels only on a device
with the `float32-filterable` feature. On any other device the backend binds the read half as
unfilterable, which `textureLoad` reads and `textureSample` with a filtering sampler does not.
Read a 32 bit float pair with `textureLoad` unless you know the device has the feature.

**`groupsToCover` is the dispatch count**, the size being covered divided by the
`@workgroup_size` the entry point declares, rounded up. It is the one number in a frame that is
neither in the source nor a free choice, and getting it wrong leaves the edge of a picture
unwritten with nothing to say so. Note it covers the grid — 256 by 256 — and not the frame,
because that is the texture this pass writes.

**A count can be a name the source declares instead.** `size: { width: 'GRID', height: 'GRID' }`
and `groups: { cover: ['GRID', 'GRID'] }` read a `const GRID = 256u;` off the file, so the size is
written once. A count may also be arithmetic over names and whole numbers, such as
`'POPULATION * 32'`, and a division has to come out whole. The fourth argument to `declaredFrame`
hands in a value a caller gives a pipeline for an `override`.

**Which kind of work a pass is comes off the source.** `step` is declared `@compute` and
`shade` is declared `@fragment`, so the first pass is a dispatch and the second is a draw, and
neither says so in the declaration. A pass that names a group count for a fragment entry point
is refused for that reason rather than drawn as something else.

**Every disagreement stops the build with a sentence naming it**, which is the point of
declaring rather than constructing. Each one is otherwise silent on the card:

```ts
// continues the block above
try {
  declaredFrame('field', CODE, { ...declared, passes: [{ pipeline: 'absent' }] });
} catch (error) {
  // the frame for "field" runs "absent" and its source declares no such entry
  console.log((error as Error).message);
}
```

A dispatch of an entry point the file does not declare is a pipeline the driver refuses after
the fact. A texture nothing binds is a picture that stays whatever the memory held. A `present`
naming nothing copies out the wrong texture. None of those show up as an error at the point you
made the mistake; all of them show up here.

**A pair may be two buffers**, for state that is a list and not a picture: particles, a running sum, a
sort. It says how many bytes instead of how big, and the source declares the half it reads as
`var<storage, read>` and the half it writes as `var<storage, read_write>`:

```ts
import { bufferNamed, declaredFrame } from '@altpsyche/engine';

const PARTICLES = `
const COUNT = 1024u;
@group(0) @binding(0) var<storage, read> was: array<vec4<f32>, COUNT>;
@group(0) @binding(1) var<storage, read_write> now: array<vec4<f32>, COUNT>;

@compute @workgroup_size(64)
fn move_all(@builtin(global_invocation_id) at: vec3<u32>) {
  let one = was[at.x];
  now[at.x] = vec4<f32>(one.xy + one.zw, one.zw);
}

@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(was[0].xy, 0.0, 1.0); }
`;

const moving = declaredFrame('particles', PARTICLES, {
  pairs: [{ read: 'was', write: 'now', bytes: 'COUNT * 16' }],
  passes: [{ pipeline: 'move_all', groups: { cover: ['COUNT'] } }, { pipeline: 'shade' }],
});
const written = bufferNamed(moving, 'now'); // what `readBuffer` takes for the half just written
```

Both start as zeros, and neither may carry contents of its own, so a first state is written by the
shader. A pass that reads `was` after the one that wrote `now` reads the frame before, since the two
trade places once the whole frame has run. **To read what was just written, give that half a second
name**: the source declares `var<storage, read> latest` at a binding of its own, and the pair says
`aliases: { write: ['latest'] }`. A pair of textures takes the same field, naming a `texture_2d`. A pair of textures draws on both backends and a pair of
buffers on WebGPU alone.

**A run of passes may go round several times in a frame**, which is how a solver iterates and how a blur
gets wider. `repeat` says which passes, by their place in the list, and how many times:

```ts
import { cost, declaredFrame } from '@altpsyche/engine';

const RELAX = `
const CELLS = 256u;
@group(0) @binding(0) var<storage, read_write> a: array<f32, CELLS>;
@group(0) @binding(1) var<storage, read_write> b: array<f32, CELLS>;

fn beside(at: u32) -> vec2<u32> { return vec2<u32>(max(at, 1u) - 1u, min(at + 1u, CELLS - 1u)); }

@compute @workgroup_size(64)
fn there(@builtin(global_invocation_id) at: vec3<u32>) {
  let near = beside(at.x);
  let held = at.x == 0u; // one end is kept at 1, and the rest warms from it
  b[at.x] = select((a[near.x] + a[near.y]) * 0.5, 1.0, held);
}

@compute @workgroup_size(64)
fn back(@builtin(global_invocation_id) at: vec3<u32>) {
  let near = beside(at.x);
  a[at.x] = (b[near.x] + b[near.y]) * 0.5;
}

@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(a[0], a[128], a[255], 1.0); }
`;

const relaxing = declaredFrame('relax', RELAX, {
  buffers: [
    { name: 'a', bytes: 'CELLS * 4' },
    { name: 'b', bytes: 'CELLS * 4' },
  ],
  passes: [
    { pipeline: 'there', groups: { cover: ['CELLS'] } },
    { pipeline: 'back', groups: { cover: ['CELLS'] } },
    { pipeline: 'shade' },
  ],
  repeat: [{ from: 0, to: 1, count: { uniform: 'u_iterations', max: 40, default: 20 } }],
});
cost(relaxing, { width: 800, height: 600 }).passes; // 81, the most it may run
cost(relaxing, { width: 800, height: 600 }, { u_iterations: 8 }).passes; // 17
```

Feed `u_iterations` with the other uniforms and the number may change every frame with nothing compiled
again. The shader does not have to declare it. A count of 0 skips the run, so a pass that runs on some
frames and not on others is a run of one with a `max` of 1. Give `count` a plain number where it never
changes.

**Two passes that write for each other are the way to iterate**, as `there` and `back` are, since a pair
in `pairs` trades places once a frame and not once an iteration. Every time round ends with the answer
back in `a`, however many there were.

**For an odd number of steps, add a second run** that steps once and copies the answer home, `there` and
then a pass that writes `b` into `a`, with a `max` of 1. Feed the first run half the steps rounded down,
and the second the one left over. Where the two halves are textures, put the arithmetic in a function that
takes a `texture_2d<f32>`, so `there` and `back` each call it and it is written once.

**A sampled texture and a pre-filled buffer name their own bytes.** A texture the source samples
declares `sampled: { format, source }` and a buffer filled before the frame runs declares
`source` — a format and an address you supply, not the name of a generator this package holds.
Generated geometry is the exception and names a `GeometryPrimitive`, because
`GEOMETRY_PRIMITIVE` is on the door: a generator you can already reach is one a declaration may
name. [API.md](API.md) lists the fields.

**One resource may have several names.** A compute stage stores into a texture through a
`texture_storage_2d` and a fragment stage samples it through a `texture_2d`, which are two
declarations at two bindings, so the texture is declared once with `aliases: ['painted']` naming
the second. A buffer works the same way, and it is how a buffer a compute stage writes reaches a
vertex stage: WGSL refuses a `read_write` storage buffer there, so the vertex stage declares
`var<storage, read>` of its own and that binding is read-only while the buffer stays writable. A
vertex stage with no geometry names `vertex` and `vertices` on its pass and reads its record by
`@builtin(instance_index)`.

## Reading a buffer back

Some of what a frame works out is numbers and not a picture. A compute pass may count something, a
pass may name a buffer in `timed` for the times it opened and closed, and a drawn pass may name one in
`visible` for how many samples its draw got through. All three land in a buffer on the card, and
`readBuffer` brings one back:

```ts
import { WGSL_DOCUMENT, bufferNamed, declaredFrame, frameOf, openRenderer, uniformBlockOf } from '@altpsyche/engine';

const TIMED = `
struct Uniforms { u_time: f32, u_resolution: vec2<f32> }
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var<storage, read_write> tally: array<u32>;

@compute @workgroup_size(64)
fn count(@builtin(global_invocation_id) at: vec3<u32>) { tally[at.x] = tally[at.x] + 1u; }

@fragment
fn shade() -> @location(0) vec4<f32> { return vec4<f32>(uniforms.u_time, 0.0, 0.0, 1.0); }
`;

const described = declaredFrame('tallied', TIMED, {
  buffers: [
    { name: 'tally', bytes: 256 },
    { name: 'countTook', bytes: 16 }, // two times of 8 bytes, as the pass opens and as it closes
  ],
  passes: [{ pipeline: 'count', groups: [1, 1, 1], timed: 'countTook' }, { pipeline: 'shade' }],
});
const tallied = frameOf('tallied', described, { [WGSL_DOCUMENT]: TIMED }, uniformBlockOf(TIMED));

const opened = await openRenderer(canvas, tallied);
if ('refusal' in opened) throw new Error(opened.refusal);
const { renderer, frame: drawn } = opened;

renderer.resize(800, 600);
renderer.draw(drawn, { u_time: 0, u_resolution: [800, 600] });

const took = await renderer.readBuffer(drawn, bufferNamed(drawn, 'countTook'));
if (took) {
  const [opensAt, closesAt] = new BigUint64Array(took.bytes);
  console.log(`frame ${took.frame}: ${closesAt - opensAt} ns`);
}

// The first four counters only, in bytes.
const first = await renderer.readBuffer(drawn, bufferNamed(drawn, 'tally'), { offset: 0, length: 16 });
if (first) console.log([...new Uint32Array(first.bytes)]); // 1, 1, 1, 1 after one frame
```

**A name becomes a handle through `bufferNamed`**, since a declaration is written in names and a graph
holds handles. A surface has the same method without the graph: `surface.readBuffer(handle)`.

**Reading draws nothing, and the answer arrives later.** The copy is taken when you ask, so it holds the
last frame drawn by then, and `frame` says which one that was. In a loop, ask and carry on drawing;
waiting for the answer before the next frame gives away the frames in between.

**Times need a device that takes them.** Without `timestamp-query` the pass draws and its buffer is left
alone, so both times read zero. Where the times are the point, add `requires: ['timestamp']` to the
graph and the device is refused by name instead. `null` means the card has gone, and
[API.md](API.md) lists what else a read may say.

## What starts again when a graph changes

Some of what a frame holds carries over to the next one: the two halves of a pair, a buffer a pass
writes, and a texture that nothing clears. All of it belongs to the program a renderer builds for your
graph. Hand over a graph that needs another program and all of it starts empty.

Most of what you change every frame needs no other program, and everything carries on:

- the contents of geometry, of a buffer, and of a texture the frame only samples
- how long geometry or a buffer you fill is, so a scene may gain and lose objects
- the numbers of a draw: `vertices`, `instances`, `range` and `perDraw`
- every value you feed

These need another program, and what was carried over starts again:

- the shader text, what a pipeline binds, a format, or the `id` of the graph
- which passes run, their order, how many draws a pass has, and the group counts of a dispatch
- `swap`, `repeat` and `present`
- the size of a texture, and the length of a buffer a pass writes
- the first contents of a texture in a pair, or of one a pass draws over

**A count that changes every frame goes in a place that is fed.** Draw more copies with `instances` and
not with more draws, and change how often a run goes round by naming a uniform in `repeat`.

**Going back to a graph carries on where it stopped**, for as long as the renderer still holds its
program. It holds the 16 drawn most recently. Resizing is separate: it empties every texture sized as a
`scale` of the frame, whatever the graph.

## Clipping a pass to a rectangle

A pass may name the rectangle it is allowed to write into, which is `RenderPassSpec.scissor` on a
graph you build and `scissor` on a pass you declare. It is in pixels from the **top-left** of the
attachment, which is WebGPU's origin; the WebGL 2 backend flips to that API's bottom-left one for
you, so you write it once and both backends draw the same picture.

```ts
import { pipelineHandle, texture } from '@altpsyche/engine';
import type { RenderPassSpec } from '@altpsyche/engine';

const clipped: RenderPassSpec = {
  pipeline: pipelineHandle(1),
  draws: [{ instances: 1 }],
  colour: [{ resource: texture(0) }],
  scissor: { x: 96, y: 120, width: 360, height: 210 },
};
```

**It clips, it does not transform, and it does not make the pass cheaper.** A fragment outside the
rectangle is discarded after it is shaded, which is both backends' specified behaviour, so
`@builtin(position)` is whatever it would have been and the shading is paid for either way. `cost`
reports the same figures for a scissored pass as for an unscissored one, on purpose. A caller
looking to pay less draws less.

**Two passes over one attachment with different scissors are two passes.** This package merges
consecutive passes over the same attachments into one `beginRenderPass` where it can prove that is
safe, and a merged group replays its members as bundles, which cannot carry a scissor. So a pass
naming one is never merged — the same reason a pass carrying a stencil reference or an occlusion
query is not.

**Whole numbers, a corner inside the attachment, and an extent above zero**, or the frame is
refused by name before a backend is built. Zero is refused rather than read as "draw nothing",
because a pass that may write nothing is a pass you leave out, and an accidental zero is otherwise
a frame that draws nothing and reports nothing.
