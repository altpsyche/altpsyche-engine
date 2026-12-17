/**
 * The renderer. It owns neither backend and picks one.
 *
 * There are two interfaces here rather than one, and the reason is what the
 * callers want. A build script wants one frame at a given time, drawn and handed
 * back as pixels. A page wants something that runs until it is stopped and copes
 * with resizing, pixel density, going offscreen and the graphics card being
 * taken away. Handing a build script the live lifecycle gives it state it cannot
 * use and has to ignore, which is how a script ends up half driving a loop it
 * never wanted. This file is the one-shot interface, and the live one is built
 * on top of it.
 *
 * No React appears anywhere under here. Four files used to create their own
 * graphics context because the renderer lived inside a component and anything
 * outside React had to build its own, which is why one of them never injected
 * the values the others did: they were written separately and drifted.
 */
import type { Backend, BackendName, DeviceReport, FrameGraph, UniformValue } from '../graph/types.js';
import type { BufferHandle } from '../graph/handles.js';
import { bytesToRead } from '../graph/reading.js';
import type { BufferReading } from '../graph/reading.js';
import { heldFrameKey } from '../pipeline/cache.js';
import { fedNumbers } from '../graph/fed.js';
import type { Range } from '../resource/arena.js';

/** How many compiled programs one renderer keeps warm at once. A program owns
 * a set of card resources, so a renderer that never lets one go grows its card
 * memory by one source's worth every time a reader edits and recompiles. The
 * live path draws one source at a time and never reaches this; it is the editing
 * path that accumulates, and this is the window of recent edits a reader can
 * step back to without waiting for a recompile. */
export const PROGRAM_CACHE_LIMIT = 16;

/** How many buffer reads one renderer waits on at once. Each holds a buffer on the card
 * as long as what it reads until the card answers, so a caller asking every frame of a
 * card that has fallen behind would grow them for ever. Sixteen is a quarter of a second
 * at sixty frames a second, past which waiting longer helps nobody. */
const READS_WAITING = 16;

export interface FrameRenderer {
  readonly backend: BackendName;
  /** Draws and reads in the same step, which is why nothing here asks the
   * browser to keep finished frames around. RGBA, top row first.
   *
   * `into` lands the frame in a caller-supplied texture and reads that one back,
   * so a capture reads its own texture with the row-stride arithmetic owned in
   * the library rather than in the consumer (§17 decision 7, item 29). Absent,
   * it reads the backend's own target, exactly as before. */
  frame(shader: FrameGraph, uniforms: Record<string, UniformValue>, into?: GPUTexture): Promise<Uint8Array>;
  /** Draws and leaves the pixels on the canvas for the browser to composite.
   * Reading them back costs a stall the caller waits on: measured on one
   * full-screen shader at 1200x750, drawing is 1.9 to 2.5 ms a frame and
   * drawing then reading is 5.0. A loop that shows its frames rather than
   * collecting them wants this one.
   *
   * `into` lands the frame in a caller-supplied texture as well as the canvas —
   * an XR layer's target the compositor consumes, drawn without a read-back
   * stall (item 29). Absent, the frame lands only in the target and the canvas. */
  draw(shader: FrameGraph, uniforms: Record<string, UniformValue>, into?: GPUTexture): void;
  /**
   * The bytes a buffer of `shader` held after the last frame that drew it, and which
   * frame that was. It draws nothing. The copy is asked for during the call, so frames
   * drawn while you wait for it are not in it.
   *
   * A graph that differs from a later one only in what is fed, the numbers of its draws
   * among it, shares that one's buffers, so once the later one is drawn with other numbers
   * a read of the earlier rejects.
   *
   * `buffer` is the handle the graph names it by; `bufferNamed` finds one for a graph
   * `declaredFrame` made. `range` is in bytes and whole fours, and absent is all of it.
   *
   * **Null means the card has gone or this renderer was disposed.** Anything the caller
   * got wrong rejects with a sentence instead, and so does a seventeenth read asked for
   * while sixteen wait. A read waiting when the renderer is disposed still answers.
   *
   * It is on both backends. WebGL 2 has no shader that writes a buffer, so there it hands
   * back what the buffer was filled with, or zeros.
   */
  readBuffer(shader: FrameGraph, buffer: BufferHandle, range?: Range): Promise<BufferReading | null>;
  /** What the device behind this backend says about itself, which is every
   * ceiling it names and every optional part of its API it has. It is here
   * because a caller deciding whether a frame is drawable at all reads a ceiling
   * rather than a picture, and a caller that had to reach a backend to ask would
   * be reaching past the only path this library offers. */
  report(): DeviceReport;
  resize(width: number, height: number): void;
  dispose(): void;
}

export interface SubmitOptions {
  /** Where the frame lands, per §17 decision 7: the caller's target, not the
   * library's. Absent, the frame lands in the backend's own target — and, on the
   * live path, the canvas the browser composites — exactly as a bare draw does.
   * A caller that owns an XR layer's texture or a capture target names it here. It is
   * at least the frame's size and in `rgba8unorm` or its sRGB reading, or the draw
   * throws: a larger one takes the frame in its top-left corner. */
  into?: GPUTexture;
}

/**
 * The top-level primitive §17 decision 7 names: land one frame on the card.
 *
 * The consumer owns the frame loop and calls this once per frame; `createSurface`
 * is a convenience built over it, not a rival to it. It is a free function rather
 * than a method because the primitive is the thing named on the door — a loop the
 * caller drives reaches the card through `submit(renderer, graph, uniforms)`,
 * where `renderer` is the engine that holds the chosen backend and the pipeline
 * cache. `{ into }` is where the frame lands; the loop is not the library's.
 *
 * It reaches the card through `FrameRenderer.draw`, the interface that already
 * owns the backend, so the primitive adds a name and a landing target and takes
 * nothing away: the drawable is composed the same way and the readback door is
 * elsewhere (the arena's, per §9), because a frame that lands and a buffer that is
 * read are two lifetimes and this is only the first. When item 88 added this
 * primitive the `ShaderProgram` interface still stood beside it; item 90 has since
 * deleted that interface, and `submit` is now the only named door onto the card.
 */
export function submit(
  renderer: FrameRenderer,
  graph: FrameGraph,
  uniforms: Record<string, UniformValue>,
  options: SubmitOptions = {}
): void {
  renderer.draw(graph, uniforms, options.into);
}

/** The frames each renderer has reported refused, which it goes on drawing with the
 * program it has. See `programFor` for the rule and `handedInAgain` for the way out. */
const reported = new WeakMap<FrameRenderer, WeakSet<FrameGraph>>();

/**
 * Says a caller handed this very frame in again, and is not redrawing it, so a refused
 * one is built and refused again at its next draw (item 38).
 *
 * A renderer tells the two apart by the frame object, which is right for a loop and
 * wrong for a surface given back a graph it had left. Only the surface knows which it
 * was. It is a function beside the renderer and not a method on it because
 * `FrameRenderer` is on the package's door and this is not for a caller.
 */
export function handedInAgain(renderer: FrameRenderer, frame: FrameGraph): void {
  reported.get(renderer)?.delete(frame);
}

export interface RendererOptions {
  /** That this renderer is read and never looked at, so its canvas is left alone:
   * `frame` hands back the same pixels and nothing is drawn on the canvas. Absent,
   * every frame is drawn on the canvas, whatever kind it is and wherever it is.
   *
   * **A run collecting pixels from a headless browser over WebGPU has to say it**, since
   * a browser drawing in software may give back no pixels once a canvas has been drawn to,
   * and the read is refused in a sentence that names this option. Elsewhere it saves a
   * copy a frame.
   *
   * It is asked for and not worked out (item 30). WebGPU used to leave alone any canvas
   * the document did not hold, which every `OffscreenCanvas` is, so one drawn in a worker
   * stayed blank and said nothing, where WebGL 2 drew it. **To reverse**: ask the canvas
   * for `isConnected` in `gpu/webgpu.ts`. **What would change the answer**: a canvas that
   * could say whether anybody reads it. */
  pixelsOnly?: boolean;
  /** Names the backend to use instead of the one that would be picked. It exists
   * so a measurement can compare the two, and so a problem found after release
   * can be switched off in one commit. */
  backend?: BackendName;
  /** The card, already opened. It is a parameter rather than something asked for
   * here because asking is two awaits and every caller of this builds a renderer
   * in one call. Naming `webgpu` without one is a caller that skipped the step
   * where the backend is chosen, so it gets nothing rather than WebGL 2 without
   * being told. */
  device?: GPUDevice;
  /** Told when a frame that was accepted turns out to be one the card will not draw:
   * a module that did not compile, in the compiler's own words, or a call the card
   * found invalid while the program was built or first drawn, such as a pipeline whose
   * layout disagrees with its shader. WebGPU answers both after the fact rather than by
   * throwing, so the call that built the program cannot return it and a caller that
   * only checks the return value learns nothing. A WebGL 2 program reports its log
   * from the call itself and never uses this.
   *
   * `frame` is the one refused, since by the time this is called the caller may have
   * drawn another. A draw after a program's first is not watched, because watching one
   * costs a promise every frame, and neither is a canvas with no area. What is reported
   * here does not also reach the device's `uncapturederror`; with no handler given,
   * nothing is watched and it goes there as before.
   *
   * **Each frame object is told once.** Redrawing it builds nothing and says nothing
   * more, and another frame equal to it is built and refused again. */
  onRefused?: (message: string, frame: FrameGraph) => void;
}

/**
 * One backend, named by the caller rather than worked out here.
 *
 * **This is the primitive, not the door a page should reach for first** (decided
 * 2026-09-11). Naming the backend is the caller's *here* because this is the
 * function that builds one, and building a backend needs the answer already in
 * hand. Which backend a frame should get is a different question, it is answered
 * by a reading over data, and it is the library's — [gpu/select.ts](./select.ts)
 * holds that decision with its reversal and its trigger. The two headers read as a
 * contradiction until they are scoped, and scoping them is the whole of it: this
 * is the primitive, and the door that chooses is built over it rather than
 * replacing it.
 *
 * **The default below is why that door is queued.** A caller passing neither
 * `backend` nor `device` falls to the `else` arm and gets WebGL 2 — on every
 * machine, including one whose adapter would have come back. That is the worse
 * backend chosen by silence rather than by a reading. It is left standing rather
 * than fixed here, because fixing it would mean this function asking the browser
 * for a card, and not asking is what makes it a primitive: a caller that already
 * knows which backend it wants must be able to build that one without a round
 * trip it did not need.
 *
 * Which one a reader gets is answered before this, because the answer decides
 * which target gets fetched and a reader is sent one of the two. The questions
 * that answer it are whether the browser has WebGPU, whether asking it for a
 * graphics card actually returns one, and whether this shader has a WGSL
 * version. Asking for the card is part of that rather than a detail: a browser
 * was measured reporting WebGPU and then handing back nothing when asked.
 *
 * Async only because the backend is loaded on demand: each backend is a dynamic
 * import so the bundler splits the two into separate chunks and a browser fetches
 * only the one it can run, rather than shipping WebGPU code to a card-less
 * browser. Every caller already awaits the device before reaching here, so the
 * extra await costs a caller nothing.
 *
 * **What the `| null` promises, and what it refuses to promise** (decided 2026-09-11,
 * item 13). `null` means *this machine cannot give a context*: the browser reported
 * WebGPU and handed back nothing when asked, or a WebGL 2 context did not come back.
 * It is a fact about the device, and a caller reading it tells the reader their
 * browser cannot draw this.
 *
 * **An argument that is not a canvas is not that fact, so it does not get that
 * answer.** Each backend guarded the *value* `getContext` returned and neither
 * guarded the *method*, so a plain object reached `canvas.getContext(…)` and left an
 * incidental `TypeError: canvas.getContext is not a function` — a stack pointing
 * inside a backend at a mistake made by the caller. Both branches did it. The fix is
 * not to fold that into the `null`: doing so would have this function report a
 * capability absence that is not true, and send a caller off to tell a reader their
 * browser is at fault for a bug in the calling code. So it still throws, and now it
 * throws **deliberately, before either branch, naming what was passed**.
 *
 * TypeScript callers cannot reach this — the parameter is
 * `HTMLCanvasElement | OffscreenCanvas` — and it is written for the JavaScript
 * consumer this package already spends `gate:pack` on.
 *
 * **To reverse**: delete the guard below and let each backend's `getContext` call
 * throw where it stands. **What would change the answer**: a host object that has
 * `getContext` and returns nothing for reasons that are the machine's rather than the
 * caller's — that is already the `null` path and would stay one.
 */
export async function createFrameRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  options: RendererOptions = {}
): Promise<FrameRenderer | null> {
  // The one operation this function performs on its argument, guarded for its
  // existence and not only for what it returns. See the header for why this is a
  // throw rather than the `null` beside it.
  if (typeof (canvas as { getContext?: unknown }).getContext !== 'function') {
    throw new TypeError(
      'createFrameRenderer was given something with no getContext, so it is not a canvas. A device that cannot give a context is the null this returns; this is not that.'
    );
  }

  // A refused program is marked before the caller hears of it, so a caller drawing from
  // inside its own handler already meets the mark. With no handler nothing is watched,
  // and nothing here is ever marked.
  const told = new WeakSet<FrameGraph>();
  const onRefused =
    options.onRefused &&
    ((message: string, frame: FrameGraph) => {
      told.add(frame);
      const held = programs.get(heldFrameKey(frame));
      // An equal frame may have replaced the program since, and its own answer is coming.
      if (held?.from === frame) held.refused = true;
      options.onRefused?.(message, frame);
    });

  let backend;
  if (options.backend === 'webgpu') {
    if (!options.device) return null;
    const { createWebGPUBackend } = await import('./webgpu.js');
    backend = createWebGPUBackend(canvas, options.device, { onRefused, pixelsOnly: options.pixelsOnly });
  } else {
    const { createWebGL2Backend } = await import('./webgl2.js');
    backend = createWebGL2Backend(canvas, { pixelsOnly: options.pixelsOnly });
  }
  if (!backend) return null;

  // Programs are kept per frame, because a build script drawing six frames of
  // one shader would otherwise compile it six times, and compiling is most of
  // what a frame costs when the frame is one triangle.
  //
  // Insertion order stands in for recency: a program touched on a cache hit is
  // deleted and re-inserted so it moves to the back, which leaves the stalest
  // key at the front where eviction takes it. So the current shader, drawn every
  // frame, can never be the one thrown out.
  //
  // Each is held with the frame whose numbers it last took, which the one it was built from
  // is until another moves them, whether the card refused that and the number of the last
  // frame it drew, 0 for none.
  const programs = new Map<
    string,
    { program: ReturnType<Backend['program']>; from: FrameGraph; refused: boolean; drew: number }
  >();
  // Every frame this renderer has drawn, and the buffer reads it is waiting on.
  let frames = 0;
  let waiting = 0;
  let disposed = false;
  // Keyed on everything the compiled program is built from, which is `frameKey`'s
  // to decide: a program bakes in the frame's pipelines, resources and passes —
  // the pipeline state it compiles, the uniform block it lays a buffer out for, the
  // geometry bytes it fills a vertex buffer with, the passes it records — so two
  // frames equal in id and module text but differing in any of those are two
  // distinct programs, and a key that stopped at id and text would hand the second
  // frame the first's program and draw the wrong picture in silence. That key lives
  // in `pipeline/`, the module that owns pipeline structure, rather than inline
  // here: it composes the structure key of each pipeline with the resident and
  // per-frame data the program also bakes in, superseding item 2's narrower inline
  // fix. A false miss only recompiles; a false *hit* — two different frames sharing
  // a key — is what `frameKey` exists to make impossible.
  //
  // **Since item 18 two frames differing only in a resource's bulk bytes share a
  // key deliberately**, and that is not a false hit: they are the same program,
  // and `refill` above hands the cached one the bytes of the frame it is being
  // drawn with. The lengths are still in the key, so geometry that *grew* still
  // misses and recompiles, which is correct — the buffer is the wrong size. What
  // the old key cost is measured: sixty ticks of one moving 16x16 quad grid linked
  // sixty programs, and the key was 31,335 characters over 7,696 bytes of
  // geometry.
  //
  // Held against the frame object by `heldFrameKey`, so the live loop, which redraws
  // one unchanged frame every tick, builds this string once rather than every frame.
  //
  // **A program the card refused is not handed to an equal frame** (item 38). It draws
  // nothing and has had its say, so a caller that came back to a broken source got a
  // blank canvas and no reason. The frame is built again and refused again.
  //
  // **A frame already reported keeps the refused program**, because a loop redraws one
  // frame object every tick and would otherwise build it every tick. That is also why
  // the program goes when an equal frame asks for it and not when the refusal arrives.
  // What it costs is a caller handing over a fresh equal frame every tick, who builds
  // one each time the last is refused and hears about each. **To reverse**: drop the
  // block that reads `refused`. **What would change the answer**: a draw that said
  // whether it was a redraw.
  const programFor = (shader: FrameGraph) => {
    const k = heldFrameKey(shader);
    let cached = programs.get(k);
    if (cached?.refused && !told.has(shader)) {
      programs.delete(k);
      cached.program.dispose();
      cached = undefined;
    }
    if (cached) {
      programs.delete(k);
      programs.set(k, cached);
      // The bytes of *this* frame, not the one the program was compiled from
      // (item 18). The key no longer carries a resource's bulk bytes, so a frame
      // whose geometry moved hits here — and a hit that drew the compiled frame's
      // geometry would be the silent false hit the key used to prevent by missing.
      // `refill` writes only the arrays that are not already in the buffers, so a
      // page that does not move pays nothing for this line. The numbers its draws go by
      // come the same way (item 35), and a frame the card has refused for one of them is
      // known to be refused when it is drawn again.
      const again = told.has(shader);
      cached.program.refill(shader, again);
      if (fedNumbers(cached.from) !== fedNumbers(shader)) {
        cached.from = shader;
        cached.refused = again;
      }
      return cached;
    }
    const program = backend.program(shader);
    const held = { program, from: shader, refused: false, drew: 0 };
    programs.set(k, held);
    // Over the limit means the one just added pushed past it, so the front of
    // the map is the least recently used and its card resources are handed back
    // rather than kept alive behind a key nothing will ask for again.
    if (programs.size > PROGRAM_CACHE_LIMIT) {
      const stalest = programs.keys().next().value;
      if (stalest !== undefined) {
        programs.get(stalest)?.program.dispose();
        programs.delete(stalest);
      }
    }
    return held;
  };

  const drawOne = (shader: FrameGraph, uniforms: Record<string, UniformValue>, into?: GPUTexture) => {
    const held = programFor(shader);
    held.program.setUniforms(uniforms);
    held.program.draw(into);
    held.drew = ++frames;
  };

  const renderer: FrameRenderer = {
    backend: backend.name,

    async frame(shader, uniforms, into) {
      drawOne(shader, uniforms, into);
      return await backend.readPixels(into);
    },

    draw(shader, uniforms, into) {
      drawOne(shader, uniforms, into);
    },

    async readBuffer(shader, buffer, range) {
      if (disposed) return null;
      const wanted = bytesToRead(shader, buffer, range);
      const held = programs.get(heldFrameKey(shader));
      // A refused program drew nothing, and its zeros would read as an answer. One that has
      // since drawn other numbers holds what those left and not what this graph did.
      if (!held || held.refused || held.drew === 0 || fedNumbers(held.from) !== fedNumbers(shader)) {
        throw new Error(
          `the graph "${shader.id}" was asked for the bytes of buffer ${buffer}, and ${
            held?.refused ? 'the graphics card refused it' : 'this renderer holds no frame of it drawn'
          }`
        );
      }
      if (waiting >= READS_WAITING) {
        throw new Error(
          `the graph "${shader.id}" was asked for the bytes of buffer ${buffer} with ${waiting} reads still waiting on the card; wait for one of them first`
        );
      }
      const frame = held.drew;
      waiting++;
      try {
        const bytes = await held.program.readBuffer(buffer, wanted);
        return bytes && { bytes, frame };
      } finally {
        waiting--;
      }
    },

    report() {
      return backend.report();
    },

    resize(width, height) {
      backend.resize(width, height);
    },

    dispose() {
      disposed = true;
      for (const { program } of programs.values()) program.dispose();
      programs.clear();
      backend.dispose();
    },
  };
  reported.set(renderer, told);
  return renderer;
}
