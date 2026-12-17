# Changelog

What changed in each released version, written as what you can now do and not as which
commits landed. It sits at the root of the repository, outside the `files` list in
`package.json`, so it is readable beside the source without riding along in every install.

The middle number carries feature improvements and additions, and the last one
carries fixes. A caret range on a `0.x` version tracks the last number alone, so
`^0.3.0` will not pick up a later `0.4.0`: a consumer moves to a feature release by
asking for it.

## 0.10.0 (2026-12-17)

**A feature release: a buffer the card wrote can be read back, two buffers or two textures
trade places on every backend that can hold them, a run of passes can go round several times in a frame,
and the two backends draw the same picture in places they did not.** The door gains `bufferNamed` and the
types `BufferReading`, `PassRepeat`, `DeviceLimits` and `DeviceCeilings`, and no name moves, so no import line changes. A
caret on `^0.9.x` will not pick this up, since a `0.x` caret tracks the last number alone.

### What you may have to change

- **`openRenderer` answers with a refusal where it used to hand back a renderer that could not draw the
  frame.** It asks `refusal` now, for capabilities and for limits. A frame WebGPU cannot draw is refused
  and not tried on WebGL 2. Name the backend to choose that one.
- **A surface refuses a graph the machine cannot draw, as `openRenderer` does.** `setGraph` answers the
  sentence and the graph before it goes on drawing. `createSurface` still gives a surface, which draws
  nothing until `setGraph` gives it a graph the machine can draw, and the sentence goes to `onRefused`, or
  to `onError` if you gave none. Until then `read` and `readBuffer` reject with it. Some of these graphs
  used to draw wrong with nothing said.
- **More is refused before anything is drawn.** `refusal` and `resolve` now read what a graph needs off
  the graph, so one that only computes is refused on WebGL 2 by name where it threw later. Hand them the
  whole graph: a call that leaves out `passes` is answered without them.
- **WebGL 2 refuses a pass that keeps what nothing in the frame wrote**, a colour or a depth with no
  `clear` that no earlier pass of the frame filled, as WebGPU already did. Use a pair in `swap` to read
  the last frame.
- **A pass that draws the frame itself starts it black on WebGL 2**, as on WebGPU. It used to keep the
  last frame, so a pass covering part of the canvas showed it through the rest.
- **A uniform in a GLSL block you wrote is fed by the name the source gives it.** WebGL 2 dropped a
  trailing number, so `u_time` also fed `u_time_0`. It does not now. **If your GLSL comes from Slang, which
  numbers every name, set `numberedNames: true` on the frame** and feed the names you wrote. `reflect`
  gives those back too.
- **A whole-number uniform on WebGPU arrives as a whole number.** It arrived as a float's bits, so undo
  any workaround in your shader. Nine numbers fill a `mat3x3`, and twelve padded by hand still do.
- **A pair in `swap` that could not work is refused**: a resource paired with itself or in two pairs, and
  two depth textures. The field's type is now a pair of textures or a pair of buffers, so code that reads
  it may have to say which.
- **`Capability` has a fourteenth name, `float-target`**, for a pass drawing into a float texture. WebGPU
  always has it and WebGL 2 has it where `EXT_color_buffer_float` is. A `switch` over every name needs a
  case.

- **A texture's changed bytes are a new array**, as a buffer's already were. A renderer used to read every
  byte of a texture to tell two graphs apart. It compares the arrays now, so writing into one you have
  already drawn changes nothing on the card.
- **Two graphs that differ only in how much they draw are one program.** Changing a count, a range, a
  `perDraw` offset or the length of a buffer's `data` used to build every buffer and texture again, so a
  pair in `swap` started over. It keeps its contents now, and only the buffer that changed length is
  made again. Give two such graphs different ids to keep them apart.

### Added: `readBuffer`, on a surface and on a renderer

A pass could write the times it took, a count of samples or anything a compute stage worked out, and no
caller could see it. `surface.readBuffer(buffer)` and `renderer.readBuffer(graph, buffer)` give back the
bytes and the number of the frame that left them. It draws nothing and does not stop the loop. Both
backends answer. `bufferNamed(graph, 'tally')` finds the handle in a graph `declaredFrame` made.

### Added: a pair of textures trades places on WebGL 2, and a pair of buffers on WebGPU

A pair on WebGL 2 stood still, so a field that grows out of its last state drew its first step for ever.
It moves now. **`swap` also takes two buffers**, for particles, a running sum or a sort: an entry of
`pairs` with `bytes` in place of `size`. WebGL 2 has no shader that writes a buffer and refuses that one
by name. Each half takes `aliases`, which is how a later pass of the same frame reads what was just
written.

### Added: a run of passes goes round several times in one frame

A solver, a blur or a simulation that takes several steps a frame had to write the same passes out that
many times, and to change the number was another graph. `repeat: [{ from: 0, to: 1, count: 20 }]` says it
once, on a graph and in a declaration. **The count may come from the uniforms you feed**, as
`{ uniform: 'u_iterations', max: 40, default: 20 }`, and then it changes every frame and compiles nothing.
0 skips the run. `cost` prices it at `max`, or at the count in a feed you hand it as a third argument. Both
backends play it. The type is `PassRepeat`.

### Added: a device with more than the specification's limits

`requestWebGPUDevice({ limits: { maxStorageBuffersPerShaderStage: 10 } })` asks for a limit by WebGPU's own
name. A card with less throws a `RangeError` with both numbers, and `null` still means no card. Ask for nothing and you get what you got before. The type is `DeviceLimits`.

**`refusal` and `resolve` read limits too**, where you hand them over as `limits`. A graph one storage buffer,
one byte of a binding, one pixel of a texture or one colour too many is refused with the limit's name and
both numbers, where the driver used to answer. Leave `limits` out and nothing changes. The type is
`DeviceCeilings`.

### Added: a draw covers a part of its geometry

`draws: [{ instances: 1, range: { first: 36, count: 36 } }]` draws from one index on, or from one vertex
where the geometry has no indices. Both backends play it, and a range past the end is refused with both
numbers.

### Added: a pipeline says which face it culls

`cullMode` and `frontFace` on a render pipeline, or on a pass you hand `declaredFrame`, in WebGPU's own
words. Both backends play them. Leave them out and both faces are drawn, as before.

### Added: a uniform block may use WGSL's short names

`uniformBlockOf` threw on `vec3f`, `vec2i` or `mat4x4f`. It lays each out as the long name it stands for,
and `reflect` answers with the same type for both.

### Added: a command that translates WGSL for WebGL 2

`npx @altpsyche/engine translate` runs a `naga` you install and writes the GLSL
of every stage, so one WGSL source draws on both backends. The package still has no dependencies. The guide
to the backends says how the result goes on a frame, and what to do for a stage WebGL 2 has no place for.

### Added: `numberedNames`, for a translator that numbers every name

Set it on a frame whose shaders came through Slang. One number is taken off the end of each uniform's
name, so `u_light_0` is fed as `u_light` and `u_light_2_0` as `u_light_2`. Without it no name is changed.

### Added: `BindingSpec.sampler`

It says which sampler a texture is read through, for a GLSL frame written by hand. A translated frame has
it filled in.

### Deprecated

Both still work, and neither is removed in this release.

- **`readingRow`** printed a reading in the layout of this repository's own table of devices. Print the
  fields of what `probe()` answers with. It warns once, the first time it is called.
- **`ONE_PASS`** was a pipeline's name from when pipelines had names. A pass holds a handle and nothing
  reads it, so drop the import.

### Fixed

- **`frameOf` keeps `requires`.** It was dropped, so a graph that named `depth-clamp` or `timestamp` was
  not refused on a machine without it.
- **An odd count of `uint16` indices draws on WebGPU.** One triangle with short indices threw.
- **A `perDraw` slice that both stages read draws on WebGL 2.** It drew black.
- **WebGL 2 keeps a texture in the format it declares.** Every one was eight bits a channel, so a value
  outside 0 to 1 was lost between passes.
- **WebGL 2 reads each texture through its own sampler**, where the first sampler served them all, and a
  translated frame reading two textures read one of them twice.
- **WebGL 2 shows an sRGB picture at its own brightness.** It came out dark.
- **WebGL 2 draws into `depth16unorm` and `depth32float`**, and reads a vertex attribute in bytes or
  shorts as what it is.
- **WebGL 2 draws a frame with a timed pass**, untimed, where it threw.
- **On WebGL 2 a frame that blends, or clips, no longer changes the next one.** Its blend was left on, and
  a clear after a clipped pass emptied only that pass's rectangle.
- **WebGPU takes contents in any format it can hold**, where only those of four bytes a pixel arrived, and
  draws a ladder of smaller copies over any format that can be drawn into and filtered.
- **A pass drawing over a picture the pass before it averaged is no longer refused.**

## 0.9.0

**A feature release: a frame the card refuses is told to you, a caller that only reads pixels can say
so, and a set of wrong pictures is fixed.** `RendererOptions` gains the optional `pixelsOnly`, and
`onRefused` is handed the refused frame as a second argument. No name is added to the door and none
moves, so no import line changes. A caret on `^0.8.x` will not pick this up, since a `0.x` caret
tracks the last number alone.

### What you may have to change

- **A `present` of a fixed size is refused.** The texture a frame presents is copied onto the canvas,
  and a copy neither scales nor converts. Give it `{ scale: 1 }` in `rgba8unorm` or
  `rgba8unorm-srgb`. A size in pixels is refused even where it equals the canvas, and so is the
  stretch WebGL 2 used to do. A frame of another size needs a pass that draws it at the frame's.
- **A texture handed in as `into` is refused where it cannot hold the frame**: smaller than the frame
  on either side, or in a format other than `rgba8unorm` and its sRGB reading. The draw throws and
  names both. A larger one takes the frame in its top-left corner.
- **A headless run that reads pixels over WebGPU passes `pixelsOnly: true`.** Every frame is now drawn
  on its canvas, including a canvas that is not on the page, which used to be left alone. Under a
  software renderer that drawing can spend the device, and the read after it is refused in a sentence
  naming this option.
- **One frame moves a surface's clock by 250 ms at most.** A page left in a hidden tab carries on from
  where it was, and one drawing under four frames a second runs slower than the clock on the wall. To
  keep wall time, call `seek` when the page is shown again.

### Added: a frame the card refuses reaches `onRefused`

WebGPU takes an invalid call and reports it afterwards, so a layout that disagreed with its shader was
a line in the console over a blank canvas. What the card finds invalid in a program's build and first
draw now arrives on `onRefused` in a sentence naming the frame. A module that does not compile still
arrives in the compiler's own words. Later draws are not watched. What is heard there no longer
reaches the device's `uncapturederror`.

Each frame object is told once, so a loop redrawing a refused frame builds it once. **An equal frame
handed in later is refused again**, where it used to draw nothing and say nothing. If you hand over a
fresh equal frame every tick, each one built is a refusal you hear.

A surface whose showing graph is refused goes back to the last one that was not. It used to go back to
the graph before the latest swap, which could be the refused one. With neither `onRefused` nor
`onError` given, a surface writes the refusal to the console.

### Added: `RendererOptions.pixelsOnly`

It says you read frames and show none, so both backends leave the canvas alone and `frame` hands back
the same pixels.

### Fixed

- **A scene that moves draws the move.** `sceneView` wrote every graph into the same arrays, and an
  array already uploaded is not uploaded again, so a moving camera or object drew its first frame for
  ever. Each graph carries new arrays. **The rule holds for your own buffers**: changed bytes are a
  new array.
- **Two frames that differ only in a compute constant, or only in topology, no longer share a
  pipeline** on WebGPU. The second was drawn with the first's.
- **An `OffscreenCanvas` is drawn to on WebGPU.** It stayed blank and said nothing.
- **A presented pair of textures changes every frame** on WebGPU. Only one half could be copied out
  of, so every second frame was refused. A half also carries the uses its partner declares.
- **A scissor is held to the texture the pass writes** and not to the frame, on WebGPU, as it already
  was on WebGL 2.
- **A build that throws gives back what it made**, on both backends. An editor compiling on every
  keystroke kept a frame's textures for each refusal.

## 0.8.0

**A feature release: a frame declaration says three things it could not.** `declaredFrame` takes an
optional fourth argument and `DeclaredFrame` gains four optional fields, so a declaration written for
`0.7.0` describes the same graph it did, except that a count of zero and an instance count on a pass
that cannot use one are now refused where they were passed through. The door gains the
`DeclaredCount` and `DeclaredSize` types and no run-time name. A caret on `^0.7.x` will not pick this
up, since a `0.x` caret tracks the last number alone.

### Added: one texture or buffer bound under several names

A texture a compute stage stores into and a fragment stage samples is two declarations in a WGSL
source, since one binding cannot be both kinds, and `declaredFrame` made each name a texture of its
own. `aliases` on a texture or a buffer names the other declarations of the same resource. The
resource carries the use of every name, and each binding the use of its own. A buffer written by a
compute stage and read by a vertex stage is the case WebGPU forces: a vertex stage may not hold a
`read_write` storage buffer, so the reader declares `var<storage, read>` at another binding, and that
binding now reaches the layout as `read-only-storage` while the buffer stays writable.

`BindingSpec` gains `access`, which narrows a buffer binding's access below its resource's.
`validate` refuses one that would widen it.

### Added: a count written as a name the source declares

A size, a byte count, a group count, an instance count and a count of corners may each be written
as a `const` or `override` the source declares, or as `+ - * /` and brackets over those and whole
numbers: `bytes: 'POPULATION * 32'`. A division has to come out whole, and every count, a number
written out included, has to be a whole number of one or more: a buffer of no bytes or a pass of no
corners is refused where it is declared. `groups: { cover: ['FIELD', 'FIELD'] }` is that work in
whole blocks of the entry point's own `@workgroup_size`. The fourth argument hands in the number a
caller gives a pipeline for an `override`, since the text still carries the source's own; a value
for a `const` the text fixes at another number is refused.

### Added: a vertex stage of the shader's own drawing with no geometry

A pass may name `vertex` without `geometry` and say `vertices: N`, or read its counts from
`indirect`, and `instances` copies of those corners are drawn with no vertex buffer bound. The stage
may read no field at a location. **An instance count is no longer dropped where it cannot apply**:
a pass drawing the backend's own corners, or a dispatch, is refused for naming one.

## 0.7.1

**A fix release, never published on its own.** It was prepared and not tagged, and it reaches
npm inside `0.8.0`. No export is added and none moves, so no import line changes.

### Fixed: the read half of a 32 bit float pair binds on a device without `float32-filterable`

The WebGPU backend declared every texture a shader samples as `sampleType: 'float'` in the bind
group layout. On a device without the `float32-filterable` feature, the one sample type
`r32float`, `rg32float` and `rgba32float` have is `unfilterable-float`, so the card refused the
bind group, and a frame whose pair was in one of those formats could not draw there. Chrome's
refusal reads:

```
None of the supported sample types (UnfilterableFloat) of [Texture ... R32Float] match the expected sample types (Float).
```

The layout now declares those three formats `unfilterable-float` on such a device, and keeps
`float` where the feature is present, since that is what a source filtering the texture needs.
On a device without the feature, read such a texture with `textureLoad`. **A sampled integer or
depth format is still declared `float`**, which is not its sample type, and is not changed here.

Found by declaring a frame with two pairs, one `rgba16float` and one `r32float`, which no frame
in this repository had done. The same work found nothing else: two pairs in one frame are two
swaps, each pair takes the format the source declares on the half it stores into, and each
trades places only with its own other half. That is held by node tests against a recorded
device, and the browser gate draws the same frame four times running in the pinned Chromium on
WebGPU and reads both pairs back counting on their own.

### Fixed: a doc comment in the published types no longer cites an unrelated roadmap item

The comment on `Backend.program` in `graph/types.ts`, which reaches the published `.d.ts`,
cited "ROADMAP.md item 15". That number belonged to the queue deleted at `0.3.0`, and
`docs/ROADMAP.md` numbers from 1 again, so it pointed at an item about something else. It now
names the queue it came from.

## 0.7.0

**A feature release: a live surface's clock can be moved and read.** No export is added and none
moves, so no import line changes; `Surface` gains one method and one read-only property. A caret on
`^0.6.x` will not pick this up, since a `0.x` caret tracks the last number alone.

### Added: `Surface.seek(seconds)` and `Surface.elapsed`

The clock a surface hands `uniforms` each frame advanced only while the surface ran, and `stop()`
held it, but nothing set it and nothing read it. A caller wanting a picture at a chosen time — a
timeline a reader scrubs, a frame captured at a given second — kept a second clock and fed it
through `uniforms` in place of `elapsed`, and that clock kept counting while a stopped surface held
its own still.

```ts
surface.stop();
surface.seek(12.5); // draws one frame at 12.5 seconds, straight away
surface.elapsed; // 12.5
surface.start(); // carries on from 12.5
```

Seeking a stopped surface draws one frame at the new time at once. Seeking a running one draws
nothing of its own, and its next tick carries on from the time sought. A time that is not finite
throws a `RangeError` and leaves the clock where it was; a negative time is taken.

## 0.6.1

**A fix release that changes one sentence and no behaviour.** The door carries the same **73
run-time names**, nothing is added, nothing moves, and no call reaching a graphics card is different
from `0.6.0`'s. What changed is what a WebGPU readback says when a browser refuses it.

### Fixed: a refused readback says what happened, at both readback doors

A browser can spend its device. Under the headless software renderer a `--use-angle=swiftshader`
Chromium reaches, **the first canvas drawable spends it for good**: every `mapAsync` after it is
refused, a read that succeeded before it fails after it, and unconfiguring does not give it back.
The message such a browser gives is its own:

```
Failed to execute 'mapAsync' on 'GPUBuffer': A valid external Instance reference no longer exists.
```

That names no call, no object and nothing you can do, and it arrived out of a door this package
chose — `Surface.read()`, `FrameRenderer.frame` and the arena's word readback all map a staging
buffer. Every other refusal this package raises is a sentence, and these two were the exception.
They are not any more:

```
the readback was refused on a device whose canvas drawable has been taken: <what the browser said>
A browser whose software renderer spends the device at its first drawable refuses every map after
it, so a run collecting pixels must draw into a canvas nothing has presented.
```

**The diagnosis is a fact rather than a guess at a message.** The backend is the only thing that
takes the canvas's drawable, so it knows whether it has. Where it has not, the browser's error is
rethrown exactly as it was: a destroyed buffer and a lost device are other refusals and are not
dressed up as this one. Where it has, the browser's own sentence is kept in the text and the
original error is kept as the `cause`, so nothing is hidden from whoever reads it.

**This is not a defect in this package and the fix does not pretend otherwise.** Measured on
Chromium 151.0.7922.34, one fresh page per case, with no library loaded: `getContext('webgpu')`
maps fine, `configure()` maps fine, the first `getCurrentTexture()` aborts every map after it, and a
device requested after that maps fine. The same five cases headed on an `nvidia / blackwell` adapter
abort on none of them, and the library's own path reads its drawn colour back there with the canvas
on the page — which is what `gate:card`'s live-surface read has asserted since 2026-09-12. **If you
draw on a real card, nothing here reaches you.** If you collect pixels headless, draw into a canvas
nothing has presented; this package already does that for you on a detached canvas, and now says so
when something else has presented.

**Gates:** 1,003 node tests over 85 files, 4 of 4 browser gates, 21 of 21 surface checks, 35 of 35
corpus draws with 0 failed and 6 WebGL 2 skips, 20 of 20 on the recording contract, 17 of 17
consumer checks under `gate:pack`. What none of them can see: every browser gate draws under the
software renderer, so a green run proves the untouched read still works rather than proving the new
sentence ever appears — the browser probe in the commit is what says that.

## 0.6.0

**A feature release that removes nothing and moves nothing.** The door carries the same **73
run-time names** it carried at `0.5.0` — none added, none taken away — so nothing here changes an
import line. What it carries is a capability one of the two backends did not have and a refusal that
was written in two places and is now written in one. If you are on `^0.5.0` nothing here reaches you
until you ask for it.

**One frame is the whole of it.** A pass that keeps four readings of every pixel of its colour and
tests depth while it does so — antialiasing and a depth test at once — could be described, priced by
`cost`, and passed by `refusal`, and then the WebGL 2 backend threw when it was built. WebGPU drew
it. Nothing in the capability model named the difference, so a caller had no way to find out but to
try. That frame draws on both backends now, and the two were measured drawing the same picture.

### Added: a multisampled depth on WebGL 2, so antialiasing and a depth test can be asked for together

Every attachment of one pass keeps the same number of readings of each pixel, the depth among them.
So a pass drawing four readings of its colour tests against a depth keeping four, and that is the
only shape the declaration entry will author for such a pass. WebGL 2 refused exactly that shape, in
its own words and as a capability of its own:

```
the frame for "…" keeps several samples of the depth in resource 3, and this backend keeps one
the frame for "…" tests depth against the multisample target resource 1, which this backend does not
```

**Both refusals are gone and neither is replaced.** `renderbufferStorageMultisample` takes the
depth-renderable formats in WebGL 2 core with no extension, and three devices were measured before
anything was built — an NVIDIA card, an AMD one and SwiftShader — all three completing such a
framebuffer and running the depth test in it. **No new `Capability` name was added**, because there
was no capability difference to name: `msaa` covers the depth beside the colour on both backends.

The two backends are now compared on it. `core-multisample-depth` — two sheets leaning opposite
ways and crossing in the middle, four readings a pixel, the depth kept at four — reads **0 of
1,440,000 channels differing at worst 0** across WebGPU and WebGL 2 on a real graphics card. The edge
that makes it worth comparing is the crossing, which exists only because the depth was tested: a
backend keeping one sample of the depth beside four of the colour would draw that edge as a staircase
while the outer edges came out smooth, and the two backends' hard-jump counts match as well as their
channels, so neither does.

### Changed: a pass whose attachments disagree about how many readings they keep is refused in one wording

That rule was written twice and in two places, neither of them the one that refuses a description for
both backends. **The message changed** and the rule did not:

```
the pass on pipeline 0 draws 4 samples a pixel and attaches resource 3, which keeps 1
```

It covers the colour attachments and the depth in one sentence, and both backends now give it for the
same frame word for word. If you match on refusal text rather than reading it, this is the line of
this release that touches you. A framebuffer whose attachments disagree on their sample count is
incomplete on every device measured, which is why this is a rule about the description rather than a
device answer.

### Fixed: nothing, and that is worth saying

No defect is fixed here. `0.5.0` shipped three, each a case of the two backends drawing different
pictures; this release adds a capability and moves a rule, and the corpus reads what it read before
everywhere else. The reason to take it is the frame in the first paragraph.

## 0.5.0

**A breaking release, and `0.x` means it does not announce itself with a major number.** Names arrive
and none leaves or moves. What breaks is that **`StencilMode` gains two members**, so an exhaustive
`switch` over it stops compiling; that **`Capability` gains two members** for the same reason; that
**several descriptions that used to draw are now refused by name**, each of them one that was drawing
the wrong picture on one backend or the other; and that **`dispose()` no longer takes your canvas
with it**, which is behaviour rather than a signature. If you are on `^0.4.0` nothing here reaches
you until you ask for it.

**The headline is that WebGL 2 and WebGPU now draw the same picture.** Ten of this package's fixture
presets are compared channel for channel across the two backends on a real graphics card, where none
was at `0.4.0`. Nine of them agree exactly — `0 of 1,440,000 channels differ` — and the tenth differs
in 40 channels at worst 1, against a tolerance of 8. Three defects that had been drawing two
different pictures for as long as the second backend has existed were found and fixed by that
comparison, and they are described below under *Fixed*.

### Added: `openRenderer`, which carries a backend selection through to a renderer

`openRenderer(canvas, frame, options?)` gathers what the machine offers, asks `selectBackend` which
backend should draw, asks the browser for a card only where that answer wants one, translates the
frame where the chosen backend speaks another language, and builds the renderer — or answers with
one sentence saying why none of that could be done. It answers `{ renderer, frame }` or
`{ refusal }`, the two-armed shape `selectBackend` and `resolve` already use. `OpenedRenderer` and
`RendererOpening` are its types.

Those four steps were yours before, and the fourth was unannounced: a WGSL frame selected for WebGL 2
reached that backend untranslated and was thrown out of it. **The frame comes back beside the
renderer for that reason** — a WGSL frame drawn on WebGL 2 is drawn as its GLSL translation, so a
caller keeping its own copy and submitting that hits the very throw this exists to stop. Where no
translation was needed it is the same object.

`createFrameRenderer` is unchanged underneath, for a caller that already knows which backend it
wants. And `RendererOptions.backend` is a narrowing rather than an override: the backend you name is
the only one offered to the selection, so a frame it cannot draw comes back refused rather than
handed to a backend that will throw.

### Added: a stencil that counts, so a filled path can have a hole

`StencilMode` was `'mark' | 'inside'` — a boolean mask. It is now `'mark' | 'inside' | 'count' |
'nonzero'`, and the new pair is a counter: `count` adds one for every front-facing fragment and takes
one back for every back-facing one, both wrapping, and `nonzero` draws where that count did not come
back to zero.

That is the one thing a mask cannot do. A filled path with a hole, or one that crosses itself, has
its interior decided by a winding number, and a winding number is counted by letting the faces of the
path's triangles cancel — which is why `GPUDepthStencilState` carries `stencilFront` and
`stencilBack` separately. Until now both were given the same state on both backends, so this package
could not express a pipeline the core specification describes, and no device reported a capability
that was missing: the frame drew the wrong picture instead of being refused.

Both backends do it. On WebGL 2 it is `stencilOpSeparate` and `stencilFuncSeparate` with `INCR_WRAP`
and `DECR_WRAP`, all four core WebGL, so **there is no capability to ask for and nothing to declare
in `requires`** — every device that offers either backend has this.

The two backends were measured drawing the same counting picture, channel for channel, on an NVIDIA
Blackwell card: `0 of 1,440,000 channels differ`. And the counting picture was measured *against* the
mask's, so the difference is a number rather than a claim: `302,512 of 1,440,000 channels differ`,
which is the hole a mask fills in and a counter leaves alone.

**Which face is the front is not something you have to reason about.** The two backends disagree
about it — a framebuffer's rows run the other way on one of them — so the same shape counts `+1` on
one and `-1` on the other. `nonzero` asks whether the counter came back to zero rather than which way
it went, so both draw the same picture out of opposite counts.

### Added: `declaredFrame`, for reading what a shader's own text says it needs

`declaredFrame(source)` reads a frame declaration out of a shader's text and answers the resources,
pipelines and passes it names, so a description and the shader it describes cannot drift apart with
nothing checking that they agree. `DeclaredFrame` is its type. `BLEND_MODE` is a table of the blends
worth a name, spendable straight into a pipeline's `targets[].blend`, and `groupsToCover` answers
which bind groups a pass has to cover.

### Added: `RenderPassSpec.scissor`, a rectangle a pass may write into

A pass may now name `scissor: { x, y, width, height }`, in the top-left origin WebGPU counts one in,
and both backends honour it — `setScissorRect` on one and `gl.scissor` with the flip on the other. It
is pass state rather than pipeline state, which is where both APIs put it. A pass naming none is
unchanged and touches no scissor state.

Measured across the two backends on an NVIDIA Blackwell card with an off-centre rectangle, so that a
rectangle flipped the wrong way round is a different picture rather than the same one: **0 of
1,440,000 channels differ.**

### Added: `Surface.read()`, so a live surface can hand back the frame it is showing

A surface that is running its own loop could not be read. `read(): Promise<Uint8Array | null>` draws
one more frame at the current clock and hands back its pixels, top row first, whichever backend is
drawing; it answers `null` after `dispose()`. The loop keeps running.

This exists because reading the canvas yourself does not work and quietly looks like it might: a
WebGPU canvas cannot be drawn into a 2D context at all, and a WebGL 2 one asks for no
`preserveDrawingBuffer`, so a `drawImage` after an `await` reads a buffer the browser was free to
throw away. Measured on a real driver with the loop running: **480,000 of 480,000 pixels are the
drawn colour, worst channel off by 0**, and `null` after dispose.

### Fixed: WebGL 2 applies the blend a pipeline names, which it had never done

A pipeline naming `targets[].blend` drew blended on WebGPU and **unblended on WebGL 2**, with
`refusal()` returning `null` for both — a different picture on the two backends with nothing in the
data saying so. The word "blend" appeared nowhere in that backend, though `blendFuncSeparate`,
`blendEquationSeparate` and `blendColor` are core WebGL 2 throughout. It applies them now, with
WebGPU's own component defaults written out rather than left to GL's, which are not the same numbers.

**A frame whose pipelines name no blend touches no blend state at all**, so every frame that drew
before this has the call stream it had.

`Capability` gains `dual-source-blend` and `per-target-blend` for the two corners that genuinely do
not reach WebGL 2 — the `src1` family of factors, and a pass whose several colour targets name
*different* blends. Both are **read off your pipelines rather than declared**, so you do not have to
remember to put them in `requires`.

### Fixed: the two backends draw the same picture, and three defects said they did not

`0.4.0` compared no preset across the two backends on a card. Ten are compared now, and the
comparison found three things.

- **`@builtin(position)` counted rows from opposite corners.** WGSL counts its y from the top of the
  target and GLSL ES 3.00's `gl_FragCoord` counts from the bottom, and the declarative fixes for that
  do not exist in WebGL 2 — `layout(origin_upper_left)` is desktop GLSL only and `glClipControl` is
  not in OpenGL ES. **The WebGL 2 backend now renders every frame into a colour target of its own and
  blits that onto your canvas**, which is what lets the compensating flip exist at all, and the
  translated vertex stage flips y with the winding inverted to match. A preset sampling a generated
  texture went from `1,424,706 of 1,440,000 channels differ, worst 235` to `40, worst 1`. The
  presentation step costs **0.0099 ms a frame at 800x600** on an RTX 5080, about 1% of that machine's
  own 1.20 ms frame for a thousand objects, and it scales with pixels rather than with the scene.
- **A mip ladder was read one level at a time on WebGPU and mixed on WebGL 2.** The WebGPU backend
  never set `mipmapFilter`, which that API defaults to `nearest`, so a picture read at a size between
  two levels came out banded on one backend and smooth on the other. Both ladders were always the
  same 2x2 averages; only the read between them differed. `574,095 of 1,440,000 channels differ,
  worst 15` to `0, worst 0`.
- **A texture's rows were uploaded in one order and sampled in the other.** Found by the same
  comparison and fixed with it.

Eight presets that were already being compared and were already inside the tolerance went to **0 of
1,440,000 at worst 0** as well, from 11, 0, 77, 0, 0, 11, 36, 18. Those residuals had been read three
times as two hardware compilers folding the same arithmetic apart. They were the coordinate.

### Fixed: a figure whose geometry moves no longer recompiles every frame

The program cache was keyed on the *bytes* of a frame's geometry, so a figure that moved looked like
a new pipeline every tick and linked a new program every tick. It is keyed on the byte length now,
and a cache hit is refilled from the frame it was asked for, so the program the card holds draws the
geometry you handed it rather than the geometry the first frame happened to carry.

Sixty ticks of a moving figure: **60 program links to 1.** The cache key over the same figure went
from **31,335 characters to 1,319**, a sixth of the geometry rather than four times it. A page whose
bytes hold still pays nothing for this and writes no buffer at all — the refill is an identity test
on the arrays, not a comparison of contents. A figure that *grew* still misses and recompiles, which
is correct.

### Fixed: `dispose()` leaves your canvas alone

Disposing a WebGL 2 renderer used to call `loseContext()` on the canvas you handed it, and that is
not something you can undo: a canvas hands back the same graphics context for as long as it exists,
so the next `getContext('webgl2')` returns the lost one, where draw calls are accepted and the
picture stops moving. Disposing a WebGPU renderer called `unconfigure()`, which is reversible. **One
name on one interface meant two different things, and the one you could not recover from was the
unannounced one.** Both now release what the renderer allocated and leave the canvas alone.

Nothing is leaked by the change, and that was measured rather than argued: every program's `dispose`
already deleted its own textures, framebuffers, renderbuffers and programs through `gl.delete*`
before this line was reached. If you *do* want the context gone, the canvas is yours:
`canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()`.

### Fixed: `probe()` no longer leaves canvases on your page

Each backend `probe()` trialled left its trial canvas in the document. Both remove their own now, in
a `finally`, so a machine that reports a backend and then fails midway does not leak one either.

### Changed: descriptions that drew the wrong picture are refused by name

Each of these was drawing on one backend and refused on the other, or drawing wrong on both.

- **A draw naming its own vertex count on a pipeline that reads geometry.** WebGL 2 refused it;
  WebGPU built it and let the card refuse it afterwards with a message naming neither the draw nor
  the pipeline, while `resolve` and `cost` passed it either way.
- **A draw naming instances alone on a pipeline with no geometry to instance.** Refused twice before,
  in two different sentences.
- **A texture carrying a `source` and no `data` yet**, under several samples a pixel or under the
  frame's own size. A `TextureResource` carries `source`, the address its contents come from, and
  `data`, the bytes that came back, so that is the description you hold before your fetch returns.
  WebGPU read `data` alone and drew it; WebGL 2 refused it. Both refuse it now, in one sentence: a
  description is refused for what it says, not for how far its fetch has got.
- **A mip ladder over a texture with nothing in it to average.** WebGL 2 refused it; WebGPU built the
  levels of an empty texture and said nothing.

### Changed: one wording where two backends printed two

Where a frame shows a resource it does not declare, both backends printed their own sentence and a
third was already coming from the validator. There is one now, the validator's: `the frame for "…"
presents resource N, which it does not declare`. **If you match on the text of a refusal, this is the
one to re-read.** Matching on refusal text is not something this package asks you to do, and these
messages are written for a reader rather than for a parser.

### Changed: `createFrameRenderer` refuses a non-canvas by name

Handing it something that is not a canvas used to produce a `TypeError` from inside a backend, or a
`null` — and `null` from this function means *this machine cannot give a context*, which is a fact
about a reader's browser. It throws now, naming what it was given, so a bug in calling code stops
reporting itself as a capability the reader's machine lacks.

### Under the hood, with nothing for you to do

Six rules about the shape of a declared texture were written once in each backend, two of them
already disagreeing; they are stated once in the validator now and both backends reach it, so a
description gets one answer whichever backend draws it. The stencil reference was declared three
times with two values — WebGPU wrote and compared `1` where WebGL 2 used `0xff` — and is one number
in one table. Neither changes a picture.

## 0.4.0

**One addition and nothing else.** No name on the main import path changed: 69 run-time names and
84 types, the same set as 0.3.0 with nothing added, removed or renamed, read off a regenerated diff
of the built door rather than from memory. No shipped code changed either — the only edit to a file
that ships was a paragraph of reasoning in the entry point's own header. If you are on `^0.3.0`
nothing here reaches you until you ask for it, and there is nothing here you need.

### Added: a second import path for the maths, and it is only worth taking without a bundler

`@altpsyche/engine/maths` gives you `vec3`, `mat3` and `mat4`, with the types `Vec3`, `Mat3` and
`Mat4`. All six stay on the main path as well, so **this is a shortcut and never a move**: every
import line you have already written is still correct, and importing both paths gives you one copy
of one module rather than two.

What it is for is the closure behind it, and the honest measurement is that most consumers should
ignore it. Installed from its own tarball and bundled with esbuild, minified:

| a consumer wanting only those three names | `@altpsyche/engine` | `@altpsyche/engine/maths` |
| --- | --- | --- |
| with a bundler | 2,116 B raw, **997 B gzipped** | 2,116 B raw, **995 B gzipped** |
| without one, counted by plain node | **27 files, 219,294 bytes** | **1 file, 7,520 bytes** |

So a bundler already reduces the main path to the arithmetic alone — the module imports nothing and
the package declares `sideEffects: false` — and the second path saves it two gzipped bytes. **Take
it only where there is no bundler**: a page on an import map, a CDN, Deno, plain node. There the
main path loads the renderer to reach the maths, and this one does not.

The module behind it imports nothing, and that is held by a gate rather than by intention: a
declared entry past the first is added only where the import walk can hold its closure to the one
module it points at. An import added to the maths module fails that gate instead of quietly putting
the renderer back behind the arithmetic.

**Subpaths other than these two do not resolve**, and that has not changed. `exports` refuses a path
nobody declared, which is what makes the public surface a decision rather than a consequence of
where a file sits.

## 0.3.0

**A breaking release, and 0.x means it does not announce itself with a major number.** Thirteen
names left the package and sixty-eight arrived. If you are on `^0.2.0` nothing here reaches you until
you ask for it.

### Added: WebGL 2 stopped being the toy backend

At 0.2.0 it drew one fullscreen pass. It now draws several passes, several colour attachments,
depth and stencil, vertex geometry of the shader's own, resident texture content, a mip ladder,
multisampled attachments resolved through a blit, per-draw uniform slices, and a scene's
read-only per-instance records as a uniform block indexed per instance.

So **the scene tier runs on WebGL 2** and not only on WebGPU. On a real graphics card the two
backends now draw the same scene to within a single channel of each other. A frame authored in
WGSL reaches WebGL 2 through a translation performed at build time, so nothing downloads a
translator and the package still has zero runtime dependencies.

### Added: asking questions before you draw

`probe` reads what the browser actually offers. `selectBackend` says which backend will draw a
graph, or refuses and names what was missing. `refusal` answers what a graph needs that a device
has not got: **by name, from data, before anything reaches a driver.** `cost` gives bytes, draws
and passes at a size before a pixel exists. All four are pure functions over data, so they answer
in a test, in a worker, or on a machine with no graphics card.

A GLSL-authored frame selects WebGL 2 **even where WebGPU exists**, and that is now confirmed
on hardware instead of asserted. The language you wrote in is the capability you give up, and
every capability it gives up is one GLSL ES 3.0 has no syntax for.

### Added: `submit`, and `reflect`

`submit(renderer, graph, { into })` draws one frame on your own schedule, and `into` is where
it lands, which is yours to choose. `reflect` reads what a shader source declares, meaning
uniforms, entry points and bindings, from the **source** and not from a compiled program. So it
works before a device exists and answers the same on both backends.

### Changed: resources are handles, not strings

Every resource in a graph is now a kind-branded integer minted by `buffer`, `texture`, `sampler`,
`uniform`, `vertices`, `indices`, `moduleHandle` or `pipelineHandle`. Passing a texture where a
buffer belongs is a **compile error** instead of a lookup that returns `undefined` mid-frame, and
nothing on the draw path looks a resource up by string any more.

A shader source is now discriminated on the language it was authored in, and no longer
inferred from which fields happen to be present. A render pipeline carries its own source.

### Removed

`ShaderProgram` is gone. It held three lifetimes in one object, and it is now an arena, a
pipeline cache and `submit`. With it went `readBuffer` (read a buffer through the arena
instead), `writeBuffer` and `setPasses` (re-submit a mutated graph).

`FrameDescription` folded into `FrameGraph`: one type in two fetch states, in place of two
shapes and a translation between them. `DocumentSpec` went with it.

Renamed, so the old names are gone: `ShaderFrame` is `FrameGraph`, `Extent` is a whole-size
descriptor `{ scale }` or `{ width, height }` that can finally say half-resolution, `Dispatch` is
`Groups`, `DocumentAddress` is a plain `string`, `documentAddresses` is `documentNames`, and
`dispatchesIndirectly` is `groupsIndirectly`. `QUERY_BYTES`, `TIMED_QUERY_BYTES` and
`VISIBLE_QUERY_BYTES` are no longer public; they still exist inside the graph validator.

### Fixed

**A scene drawn on WebGL 2 came back mirrored top-to-bottom** against the same scene on
WebGPU. The translator's clip-space adjustment negated Y while the backend's readback already
turned the frame over, so the frame turned twice. The adjustment now corrects depth only, which
is the half that was needed. On a graphics card the difference across the two backends fell
from 344,146 channels to 11.

**A deprecation mechanism**, so a name that is going to move can say so at the call site before it
does.

## 0.2.0

**Added: how much of a frame carries a picture.** `readFrameCoverage` takes the pixels a
frame came back as and reports which rows and columns hold something other than the frame's
commonest colour. `isFullyPainted` answers whether every row and every column does, and
`describeFrameCoverage` puts that in words. There is one reading of this and not one per
caller: a run refusing a capture and a gate passing a resized surface make the same claim
about the same kind of buffer, and two copies of the arithmetic would drift with nobody
reading the copy that drifted.

**Added: `FrameRenderer.report()`.** It forwards the device's own account of itself from the
backend the renderer built, so a caller deciding whether a frame is drawable at all can read a
ceiling instead of drawing a picture and looking at it. Until now the only way to ask was to
hold a backend, and holding a backend is the one thing the package withholds on purpose.

**Fixed: the package is importable without a bundler.** Every version before this
one compiled with a bundler's module resolution, so a relative import inside `dist`
left its extension off and node refused to load the package at all: `Directory
import '.../dist/renderer' is not supported`. Anything with a bundler in front of
it resolved that and could not see the defect. The output now writes node's own
specifiers, and a gate installs the package and asks plain node to import it before
anything looser gets a turn.

The two backends are still reached by a dynamic import, so a consumer's bundler
still keeps each one out of the first download.

## 0.1.1

No change to anything this package ships. The version exists because `0.1.0`'s
release needed the publish workflow changed before it would run, and the re-run
published under a new number.

## 0.1.0

First release. One entry point onto WebGL 2 and WebGPU: a renderer that draws one frame or
keeps a live surface running, the description a producer hands a backend and the
builders that make one, the uniform block a WGSL source lays out, the maths, a
scene, materials and a draw list, and a recording double for holding a backend to
the calls it makes.
