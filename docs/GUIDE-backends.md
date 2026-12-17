# The two backends, and how to ask which one you get

This package draws through **WebGPU** where a browser returns an adapter and **WebGL 2**
where it does not, and which one is a reading over two facts: the language the graph is
authored in, and what the device offers. `selectBackend` is that reading, and it is the
next section.

**You do not name a backend.** `openRenderer` runs that reading and acts on it:

```ts
import { openRenderer, submit } from '@altpsyche/engine';

const opened = await openRenderer(canvas, frame);
if ('refusal' in opened) {
  // One sentence saying why no renderer could be opened. Nothing threw.
  console.warn(opened.refusal);
} else {
  // Submit the frame it handed back, not the one you passed in.
  submit(opened.renderer, opened.frame, { u_time: 0 });
}
```

It gathers what the machine offers, asks `selectBackend` which backend should draw, asks the
browser for a card only where that answer wants one, translates the frame where the chosen
backend speaks another language, and builds the renderer.

**Two things about that call are worth knowing before you write it.**

**Submit the frame it hands back.** A WGSL frame drawn on WebGL 2 is drawn as its GLSL
translation, so `opened.frame` is what the renderer actually draws. Where no translation was
needed it is the same object you passed in. Keeping your own copy and submitting that hands a
WGSL frame to a WebGL 2 renderer, which is refused by name.

**A frame the machine cannot draw is a `refusal` here**, for a missing capability or a limit it goes past,
before your canvas is touched. `createFrameRenderer` and `createSurface` do not ask, so call `resolve`
yourself before either.

**The card is yours to own.** Leave `device` out and one is asked for; hand one in and it is
used. A page with more than one canvas should ask once with `requestWebGPUDevice()` and hand
the same device to each, because that function spends a fresh adapter every time it is called
— six canvases letting the door ask on their behalf get six cards.

**A device has the specification's limits until you ask for more**, whatever the card could do: 8
storage buffers a stage, for one. That keeps a graph that draws on your machine from failing on
another. Ask by name where a graph needs more, and hand the device over:

```ts
import { requestWebGPUDevice } from '@altpsyche/engine';

const roomy = await requestWebGPUDevice({ limits: { maxStorageBuffersPerShaderStage: 10 } });
roomy?.limits.maxStorageBuffersPerShaderStage; // 10
```

A card with less throws a `RangeError` naming the limit and both numbers, so a device you are given has what
you asked for. Catch it and ask again for a smaller graph. `null` still means there is no card.

`createFrameRenderer` is the primitive underneath and it still takes a backend by name, for a
caller that already knows which one it wants. That is what [the README](../README.md) describes.

## Selection comes before refusal

```ts
import { requestWebGPUDevice, selectBackend } from '@altpsyche/engine';

// The offering: two booleans, gathered once by whoever asked the browser for a card.
// The WebGL 2 half is read from a throwaway canvas, never from the one you draw into.
const device = await requestWebGPUDevice();
const offer = {
  webgpu: device !== null,
  webgl2: document.createElement('canvas').getContext('webgl2') !== null,
};

const chosen = selectBackend(frame, offer);
// { backend: 'webgpu' } | { backend: 'webgl2' } | { refusal: 'no backend can draw a …' }
```

`selectBackend` touches no device. The offering is handed in as data, so the whole decision
is testable on any machine, including one that never returns a WebGPU adapter.

**A GLSL-authored frame selects WebGL 2 even where WebGPU exists.** This is the one selection
rule worth memorising. The language you wrote in is the capability you give up, and every
capability it gives up is one GLSL ES 3.0 has no syntax for. There is no compute stage in ES
3.0 to lose. So a GLSL frame draws where it runs, and the WebGPU backend never comes into it.

A refusal appears only when selection comes back empty, and it names the backend that was
missing. A caller who arrived with a drawable shader gets a picture.

## Capabilities are data, never a method that throws

A graph shows what it needs. A device reports what it has. `refusal` reads both and names
what is missing.

```ts
// continues the block above
import { refusal, webgpuCapabilities } from '@altpsyche/engine';

const no = device
  ? refusal(frame, { backend: 'webgpu', capabilities: webgpuCapabilities(device.features) })
  : null;
// null, or a string naming the capability the device has not got
```

`resolve` does both readings in one call, selection first and the capability check second.
It takes a **profile**: each backend's capability set, or `null` where that backend is not on
offer.

```ts
// continues the block above
import { resolve, webgl2Capabilities } from '@altpsyche/engine';

const gl = document.createElement('canvas').getContext('webgl2');
const selection = resolve(frame, {
  webgpu: device ? webgpuCapabilities(device.features) : null,
  webgl2: gl ? webgl2Capabilities(gl.getSupportedExtensions() ?? []) : null,
  limits: {
    ...(device ? { webgpu: device.limits } : {}),
    ...(gl ? { webgl2: { MAX_UNIFORM_BLOCK_SIZE: gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE) } } : {}),
  },
});

if ('refusal' in selection) console.error(selection.refusal);
else console.log('drawing on', selection.backend);
```

**`limits` is how much of a thing, where a capability is whether.** Hand them over and a graph that asks
for too much is refused with both numbers: "pipeline 0 binds 9 storage buffers in its compute stage, and
maxStorageBuffersPerShaderStage is 8". Leave them out and the driver refuses it in its own words.
`refusal` takes the same field, and `renderer.report().limits` has every one by name. These are read:

| what is counted | WebGPU | WebGL 2 |
| --- | --- | --- |
| storage buffers in one stage | `maxStorageBuffersPerShaderStage` | not counted |
| bytes of a buffer a shader binds | `maxStorageBufferBindingSize` | `MAX_UNIFORM_BLOCK_SIZE` |
| bytes of a per-draw slice | `maxUniformBufferBindingSize` | `MAX_UNIFORM_BLOCK_SIZE` |
| the longer side of a texture | `maxTextureDimension2D` | `MAX_TEXTURE_SIZE`, and `MAX_RENDERBUFFER_SIZE` with several samples |
| colours one pass draws into | `maxColorAttachments` | `MAX_DRAW_BUFFERS` and `MAX_COLOR_ATTACHMENTS` |

A texture sized as a share of the frame is not checked, since its size is not known until it is drawn.

One rule holds the design together: **no backend grows a method the other has to throw
from.** If WebGL 2 cannot do a thing, a graph that needs it is refused by name before a driver
is reached. Nothing is accepted and then failed halfway through a frame.

The fourteen capabilities:

| capability | WebGPU | WebGL 2 | why |
| --- | --- | --- | --- |
| `compute` | core | **no** | ES 3.0 has no compute stage; compute arrived in ES 3.1 |
| `storage-buffer` | core | **yes** | read-only, drawn as a uniform block indexed per instance |
| `storage-buffer-readwrite` | core | **no** | a shader-written buffer needs a stage WebGL 2 has not got |
| `storage-texture` | core | **no** | |
| `indirect` | core | **no** | draw counts read out of a buffer |
| `timestamp` | optional | **no** | |
| `occlusion` | core | **no** | |
| `msaa` | core | **yes** | multisample renderbuffer, resolved with a blit; the depth beside it keeps the same count |
| `float-blend` | optional | via `EXT_float_blend` | a blend into a 32-bit float target |
| `float-target` | core | via `EXT_color_buffer_float` | a pass drawing into 16 or 32-bit floats |
| `depth-clamp` | optional | **no** | |
| `bgra-storage` | optional | **no** | |
| `dual-source-blend` | optional | **no** | the `src1` factors blend against a second fragment output, which ES 3.00 has none of |
| `per-target-blend` | core | **no** | WebGL 2 has one blend state for every draw buffer at once |

**`msaa` covers the depth as well as the colour, and it did not always.** Every attachment of one
pass keeps the same number of readings of each pixel — the depth among them — so a pass drawing four
readings of its colour tests against a depth keeping four. WebGL 2 refused such a depth until item
21, as a capability of its own; three devices were then measured and all three complete that
framebuffer and test with it, so there was no capability there to lack. The row above is one row
because the two backends do the same thing.

**What a description may say about a count is 4 or nothing**, since four is the only count core
WebGPU guarantees, and a device reporting fewer refuses it by name before a framebuffer is built.
A pass whose attachments disagree on the count is refused by `validate()` on either backend, which
is a rule about the description rather than a device answer: a framebuffer whose attachments
disagree is incomplete everywhere.

**Some things WebGL 2 has no place for on any device**, and `refusal` names those too, with the
resource or the pipeline that asks:

- A texture in an integer or signed normalised format, or in a compressed one. Every depth and
  stencil format draws, and so do the float ones and the unsigned normalised ones of 8 and 10 bits.
- Contents for a `bgra8unorm` texture, whose bytes it would read in the other order.
- A shader reading a depth texture.
- A depth test on a pass that draws the frame itself. Give the pass a `colour` texture and
  `present` it.
- Several samples a pixel in a pass that writes several colours.
- A vertex attribute in `unorm8x4-bgra`. Every other vertex format is read.

**An ordinary blend is on neither row and needs no capability.** A pipeline whose `targets` name
a blend draws it on both backends — WebGL 2 applies it through `blendFuncSeparate`,
`blendEquationSeparate` and `blendColor`. The two rows above are the corners that do not reach:
a factor reading a second fragment output, and a pass whose targets draw under *different*
blends. **A target naming no blend counts as a state of its own** there, because a colour written
straight in is not the same as one mixed with what was there.

**Culling a face needs no capability either.** `cullMode` and `frontFace` mean the same on both, and
WebGL 2 turns the winding round for a translated frame, which it draws the other way up.

**Every need a graph shows is read off the graph**: compute from a compute pipeline, the two
storage names from how a texture is used, `indirect` and `occlusion` from a pass, and so on. A caller
never has to remember to put one in `requires`. Three are left for `requires`:

- `depth-clamp`, because no field of a graph asks for it.
- `storage-buffer`, because every device has it.
- `timestamp`, because a pass that names `timed` is meant to draw untimed where the device takes no
  times. The buffer is left as it was found. Declare it where the times are the point.

The table is a summary. `webgpuCapabilities` and `webgl2Capabilities` are the authority, so
read them in code when it matters.

## What WebGL 2 reaches today

Everything in the toy tier: a fullscreen shader, several passes, several colour attachments,
depth and stencil, resident textures, a mip ladder, multisampling, vertex geometry of the
shader's own, and per-draw uniform slices.

The scene tier draws too. A scene's read-only per-instance records reach WebGL 2 as a
uniform block indexed per instance, and the picture is **the same picture WebGPU draws**. On a
real graphics card the two backends agree to within a single channel on every scene preset,
which is two hardware compilers folding the same arithmetic differently and not a difference
you could see. [DEVICES.md](DEVICES.md) has that reading, taken by `npm run gate:card`.

**Both backends read a frame back, and a live surface can too.** `Surface.read()` hands back RGBA
with the top row first on either one, which is not free arithmetic: WebGL 2's `readPixels` gives the
bottom row first and WebGPU's `copyTextureToBuffer` pads each row to an alignment, and the package
owns both fixes so the bytes you get are the same shape whichever backend drew them. It costs a
stall — 5.0 ms a frame against 1.9 to 2.5 drawing alone, on one full-screen shader at 1200x750,
measured 2026-09-11 and quoted rather than re-taken — so it is a capture and not a loop.

**Both backends read a buffer back too**, through `readBuffer` on a surface or a renderer. On WebGPU
that includes what the card wrote. On WebGL 2 no shader can write one, so it hands back what the buffer
was filled with, or zeros, and the caller needs no second path for it.

**Do not try to read the canvas instead.** Drawing the canvas into a 2D context gives you nothing on
WebGPU: the canvas texture is configured to be copied *to* and presented, and the texture that can
be copied *from* is the backend's own target, which is the one `read()` reads. A `drawImage` of a
drawn canvas measured `(0,0,0,0)` at every one of 120,000 pixels while a screenshot of that same
canvas read `(240, 92, 51)` inside the triangle — **a reading taken on a card on 2026-09-09 in the
consuming package's repository, not by a gate here**, and no gate here can re-take it.

WebGL 2 will never reach what GLSL ES 3.0 has no syntax for: compute, a shader-written storage
buffer, storage textures, indirect draws, timestamp queries and occlusion queries. A graph that
needs one of those is refused by name.

## Why a frame might not draw on WebGL 2

Three separate mechanisms, and they are worth telling apart because they fail at different
times.

1. **A capability the device has not got.** `refusal` catches this from data, before a driver
   is reached.
2. **No translated GLSL.** The frame carries only its WGSL, because nothing translated it. The
   package does not do that for you, as the next section says.
3. **A fullscreen WGSL frame with no vertex stage to translate.** The shortcut frames draw
   with the backend's own corners on WebGPU. On WebGL 2 there is no vertex document to link.

Only the first depends on the device. The other two are facts about the frame, so you can ask
before any browser is involved: `glslFrameOf(frame)` answers `null` for both.

## Translation, and why nothing ships a translator

WebGL 2 does not read WGSL, so a WGSL source reaches it as a translation to GLSL ES 3.00. **The
package does not make that translation, and no command it publishes does.** You run a translator in
your own build, put each stage's GLSL in the `glsl` field of the pipeline's `source`, beside its
`wgsl`, and set `translated: true` on the frame. `openRenderer` and `glslFrameOf` read it from there. A frame without
it draws on WebGPU and is refused on WebGL 2.

The frames this repository tests with are translated by [naga](https://github.com/gfx-rs/wgpu), in
`gates/translate.mjs`, which is not in the published package.

That is also why a browser on WebGL 2 downloads no translator and the package has no runtime
dependencies. A shader that will not translate fails in your build and not on the page.
