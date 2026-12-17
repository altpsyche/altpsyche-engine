/**
 * The live case: a shader that runs until it is stopped.
 *
 * This is the second of the two interfaces, and it is built on the one-shot one
 * rather than beside it. What it adds is everything a page needs and a build
 * script cannot use: a loop, a clock, resizing, pixel density, pausing when
 * nobody is looking, and coming back when the graphics card is taken away.
 *
 * There is no React here. The hook that binds a surface to a component is the
 * only file in this stack that imports it.
 */
import type { BufferHandle } from '../graph/handles.js';
import type { BufferReading } from '../graph/reading.js';
import { refusal, type DeviceCapabilities } from '../graph/refusal.js';
import type { BackendName, FrameGraph, UniformValue } from '../graph/types.js';
import { heldPictureKey } from '../pipeline/cache.js';
import { createFrameRenderer, handedInAgain, PROGRAM_CACHE_LIMIT, submit, type FrameRenderer, type RendererOptions } from '../gpu/renderer.js';
import { reportedCapabilities } from '../gpu/select.js';
import type { Range } from '../resource/arena.js';

export interface SurfaceOptions extends RendererOptions {
  /** Read once per frame rather than passed once, because the values a page
   * feeds a shader change while it runs: the clock, the pointer, the theme. */
  uniforms: (elapsedSeconds: number) => Record<string, UniformValue>;
  /** The floor and ceiling for pixel density, already resolved by the caller.
   * A tier decides this and a caller may only lower it. */
  dpr?: [number, number];
  /** Frames a second to aim for. Undefined draws as often as the browser
   * offers, which is what a device with room to spare should do. */
  targetFPS?: number;
  onError?: (message: string) => void;
  /** Called when the card is taken back and again when it returns, so a caller
   * can say something rather than showing a black rectangle. */
  onContextLost?: () => void;
  onContextRestored?: () => void;
  /** Called when the WebGPU device goes away for good. It is separate from a
   * lost WebGL context because the two recover differently: a WebGL context
   * comes back on the same canvas, and a device does not come back at all. The
   * caller has to build the shader again on the other backend, and it has to do
   * that on a fresh canvas, since one that has held a WebGPU context refuses a
   * WebGL 2 one afterwards. */
  onDeviceLost?: (reason: string) => void;
}

/**
 * **A live surface has `read(): Promise<Uint8Array | null>`** (decided item 17
 * step 1, built step 2, both 2026-09-11). RGBA, top row first, the same bytes
 * and the same order `FrameRenderer.frame` hands back, because that is what it
 * calls.
 *
 * **Step 1 wrote this signature as `Promise<Uint8Array>` and step 2 narrowed
 * it.** A surface whose card has been taken back has no pixels to give, and the
 * two answers available were a throw and a null. Null, on this file's own
 * precedent: `createSurface` answers null when there is no renderer and
 * `setGraph` answers null rather than throwing, and a buffer of zeroes would be
 * the third answer and the only dishonest one. `null` means the card is gone,
 * not that the frame was black.
 *
 * **The alternative was to add no name at all**: expose the `FrameRenderer` this
 * surface holds and let a caller reach `frame` on it, which is a readback that
 * already exists and costs one accessor. **Refused, and not on the general
 * ground that it hands out a lifetime.** It hands out a reference this file
 * invalidates on its own schedule. The renderer is a `let`, and three paths
 * below move it: `onLost` disposes it and sets it to null, `onRestored` builds a
 * second one and assigns that, and `dispose` nulls it. A caller that took the
 * renderer and held it across a `webglcontextlost` is holding a disposed object,
 * and one that held it across the restore is holding the renderer that is no
 * longer drawing this canvas — with nothing on either to say so, since neither
 * knows it was handed out. The accessor's saving is one name on the door; its
 * cost is a silently wrong object in the one case this file exists to survive.
 * A method that reads the renderer at call time cannot be stale, because there
 * is no window between reading it and using it.
 *
 * **It writes no readback of its own.** The row-stride arithmetic has one home
 * and keeps it: `Backend.readPixels`, declared at `graph/types.ts` and
 * implemented once per backend, which `FrameRenderer.frame` at
 * [gpu/renderer.ts](../gpu/renderer.ts) is already the only caller of. `read()`
 * is a fourth caller of that same path and not a second copy of it.
 *
 * **How to reverse it.** Delete the member and its implementation. A caller
 * wanting pixels goes back to what it does today, which is to build a second
 * renderer over a second canvas and draw the frame twice — and on WebGL 2 it
 * cannot reuse the first canvas to do it, for the reason item 14 is about.
 * Nothing else in this package reads it.
 *
 * **What would change the answer.** If reading back ever requires stopping the
 * loop and re-entering it, `read()` is a control operation wearing a reading's
 * name and the readback belongs on the renderer after all. It does not today:
 * `frame` draws and reads against the backend's own target in one step, so
 * `read()` draws one extra frame at the current clock and the next tick redraws
 * over it. A backend that could only read the composited drawable would change
 * that, and the WebGPU path is the one to watch — its canvas context is
 * configured `RENDER_ATTACHMENT | COPY_DST` and only the backend's own target
 * carries `COPY_SRC`.
 *
 * **What it costs, and the number is quoted rather than re-taken.** Drawing then
 * reading measured 5.0 ms a frame against 1.9 to 2.5 drawing, on one fullscreen
 * shader at 1200x750. That reading is carried on `FrameRenderer.frame` and is
 * dated; no unattended session can take it again.
 */
export interface Surface {
  start(): void;
  stop(): void;
  /**
   * Swaps the shader without rebuilding the renderer under it.
   *
   * **This paragraph used to say that disposing a surface loses the canvas's
   * graphics context on purpose, so a second surface over the first drew into a
   * dead one. That stopped being true on 2026-09-11** (item 14): the WebGL 2
   * backend's `dispose` no longer calls `loseContext`, and the reason is written
   * where that call was. So this is no longer the only way to change a shader
   * without ruining the canvas.
   *
   * It is still the way to prefer, and now for a plainer reason: tearing a surface
   * down and building another rebuilds the backend, recompiles every program and
   * drops the frame loop, where this swaps the graph and keeps all three. What it
   * is not any more is a workaround for a destroyed context.
   *
   * **What `dispose` does to a canvas is not written here any more.** It is in
   * `docs/ARCHITECTURE.md`'s three lifetimes, which is where the rule belongs —
   * the canvas is the caller's and is not one of the three — and in
   * `docs/API.md` where a caller reads. A fact about every renderer stated only on
   * one method's workaround is a fact nobody finds.
   *
   * A source that will not compile leaves the last one that did still drawing
   * and its message is returned, because a reader editing a shader wants the
   * error and the picture rather than a blank rectangle. Null means the swap
   * took.
   *
   * A graph this machine cannot draw is refused before anything is made for it, in the
   * sentence `refusal` gives (item 39). A surface whose card is away takes the graph and
   * asks when the card is back, where a refusal arrives on `onRefused`.
   *
   * On WebGPU a refusal can still follow a null, since the card answers later:
   * it arrives on `onRefused`, and the surface goes back to the last graph not refused.
   */
  setGraph(next: FrameGraph): string | null;
  /** The pixels this surface is showing, RGBA with the top row first. Draws one
   * frame at the clock's current value and reads that one back, so what comes
   * back is the picture as of the call rather than whatever the last tick left.
   *
   * **It costs a stall the caller waits on** — measured on one full-screen
   * shader at 1200x750, drawing is 1.9 to 2.5 ms a frame and drawing then
   * reading is 5.0. A loop is not the place to call this from.
   *
   * Null means the graphics card has been taken back or the surface has been
   * disposed, so there is nothing to read. A surface waiting for a graph this machine can
   * draw rejects with the reason instead, and so does `readBuffer`. See the decision above for why this
   * is a method and not an accessor onto the renderer underneath. */
  read(): Promise<Uint8Array | null>;
  /** The bytes a buffer of the graph now showing held after the last frame drawn, and the
   * number of that frame, which is `FrameRenderer.readBuffer` with the graph filled in.
   *
   * **Unlike `read` it draws nothing and stalls nothing**: a drawn frame may have been
   * timed or counted, and drawing another to find out would measure that one. So it can
   * be called from a running page. A surface that has drawn nothing yet refuses.
   *
   * Null means the card has gone or the surface was disposed. A read already waiting when
   * the surface is disposed, resized or given another graph still answers, for the graph
   * it was asked of. */
  readBuffer(buffer: BufferHandle, range?: Range): Promise<BufferReading | null>;
  /**
   * **Moves the clock to `seconds`**, which is the value `uniforms` is handed on
   * every frame after it. A stopped surface draws one frame there straight away,
   * as `resize` does, so a paused picture scrubbed to a time shows that time; a
   * running one carries on from it at its next tick, adding that frame's delta.
   *
   * **Why this and not a clock the caller keeps.** `uniforms` could ignore the
   * `elapsed` it is handed and read a clock of its own, and that is what a caller
   * had to do before this existed. It is a second clock over this one, and the
   * two part the first time this file holds its clock still for a stopped
   * surface while the caller's keeps counting. The clock is this file's, so
   * moving it is too.
   *
   * **A number that is not finite is refused with a `RangeError`** and the clock
   * stays where it was: `NaN` reaching a shader draws nothing on one backend and
   * garbage on the other, and neither says why. A negative time is a time, and is
   * taken. On a surface whose card has gone, or that was disposed, the clock is
   * set and nothing is drawn, since there is nothing to draw with.
   *
   * **How to reverse it.** Delete this member, `elapsed` below and their
   * implementations; a caller goes back to keeping its own clock. **What would
   * change the answer**: a clock that had to be shared between surfaces, which
   * would make it an object a caller passes in rather than state this one owns.
   */
  seek(seconds: number): void;
  /** The clock, in seconds: what `uniforms` is handed on the next frame. */
  readonly elapsed: number;
  /** In CSS pixels. What the drawing buffer becomes is this times the resolved
   * density, which is the only place that multiplication happens. */
  resize(width: number, height: number): void;
  dispose(): void;
  readonly running: boolean;
  /** Which backend was actually built, as opposed to which one was asked for.
   * A caller says this on the page, and saying what was predicted rather than
   * what happened is how a fallback goes unnoticed. */
  readonly backend: BackendName;
}

/** The density to draw at: what the screen offers, held between the floor and
 * the ceiling the tier allows. */
export function resolveDensity(dpr: [number, number] | undefined, offered: number): number {
  if (!dpr) return offered;
  return Math.min(Math.max(offered, dpr[0]), dpr[1]);
}

/** The most one frame moves the clock, in milliseconds (item 30).
 *
 * A browser stops asking for frames in a hidden tab and on a sleeping machine, and the
 * first one back carries the whole time away. Nobody saw that time pass, so it counts as
 * one slow frame and a page left for a minute carries on from where it was.
 *
 * A quarter of a second is past any frame a page is usable at and short enough that coming
 * back is not seen as a jump. **What it costs**: a page drawing under four frames a second
 * runs slower than the clock on the wall. **To reverse**: add the whole of `delta`.
 * **What would change the answer**: a picture that has to keep wall time, which can do so
 * today by calling `seek` when the page is shown again. */
const LONGEST_FRAME = 250;

/**
 * A surface drawing `graph` on this canvas, or null where the canvas gave no context.
 *
 * **Null means that and nothing else** (item 39, Siva's call of 2026-12-17). A graph this
 * machine cannot draw still gets a surface, which draws nothing until `setGraph` gives it
 * one the machine can. `onRefused` is told why, or `onError` where there is none, in the
 * sentence `openRenderer` would have answered, once the surface has been handed back.
 *
 * **To reverse**: answer `{ refusal }` as `openRenderer` does, which changes the type every
 * caller reads. **What would change the answer**: a caller with nothing to do with a
 * surface that has no picture.
 */
export async function createSurface(
  canvas: HTMLCanvasElement,
  graph: FrameGraph,
  options: SurfaceOptions
): Promise<Surface | null> {
  let current = graph;
  // What was drawing before each swap, oldest first, kept because a refusal can
  // arrive after the swap has been accepted. One backend answers whether a source
  // compiles from the call that compiles it and the other answers a moment
  // later, so the only way to leave a reader the picture they had is to be able
  // to go back to it. It cannot be the graph that was last drawn without
  // throwing: a WebGPU draw of a module that did not compile throws nothing, so
  // that reading would call the refused one good and keep drawing it.
  //
  // **It is a list and not the one graph before, since a refusal can arrive after a
  // second swap** (item 29). With one held, B refused after C was taken put C back to
  // B, the refused one. Graphs are one entry where they differ in contents alone, so a figure
  // handed over as a fresh graph every tick does not push out what came before it. The
  // list is as long as a renderer keeps programs, past which going back recompiles.
  // **To reverse**: hold one graph. **What would change the answer**: a backend that
  // reports a frame it accepted, when the last accepted one is all there is to keep.
  const earlier: FrameGraph[] = [];
  const forget = (key: string) => {
    for (let at = earlier.length - 1; at >= 0; at--) {
      if (heldPictureKey(earlier[at] as FrameGraph) === key) earlier.splice(at, 1);
    }
  };
  const take = (next: FrameGraph) => {
    const leaving = heldPictureKey(current);
    if (heldPictureKey(next) !== leaving) {
      forget(leaving);
      earlier.push(current);
      if (earlier.length > PROGRAM_CACHE_LIMIT) earlier.shift();
    }
    current = next;
  };

  // A refusal is not a surface that failed. The context is fine and the picture
  // is still there, so it goes to the caller's refusal handler where there is
  // one: a caller that treats it as a failure takes its own canvas off the page,
  // and a canvas that leaves takes the graphics context with it.
  //
  // The picture only goes back where the refused program is the one showing. A caller
  // that has since moved on keeps what they moved to, and the refused graph leaves the
  // list so a later refusal cannot land on it. A paused surface redraws, because the
  // refused draw left its canvas blank and no tick is coming to fill it.
  const onRefusedLate = (message: string, refused: FrameGraph) => {
    const key = heldPictureKey(refused);
    forget(key);
    if (heldPictureKey(current) === key) {
      const back = earlier.pop();
      if (back) {
        current = back;
        if (!running) drawOne();
      }
    }
    tell(message, refused);
  };
  const tell = (message: string, refused: FrameGraph) => {
    if (options.onRefused) options.onRefused(message, refused);
    else if (options.onError) options.onError(message);
    // This handler is always there, so the browser never sees the error go unheard and
    // writes nothing of its own.
    else console.error(message);
  };

  let renderer: FrameRenderer | null = await createFrameRenderer(canvas, { ...options, onRefused: onRefusedLate });
  if (!renderer) return null;

  // What this machine has, read once for each renderer. A WebGL 2 context answers one
  // question at a time and each waits on the driver, so a figure handed over every tick
  // would pay for all of them every tick.
  let has: DeviceCapabilities = reportedCapabilities(renderer.backend, renderer.report());
  // Why `current` cannot be drawn here, or null where it can. While there is a reason
  // nothing is drawn, because a backend handed such a graph may draw it wrong and say
  // nothing (item 39).
  let cannot: string | null = null;
  /** Asks of the graph in hand, going back to the last this machine can draw where it
   * cannot draw that. Answers what is left to tell the caller. */
  const ask = (): (() => void) | null => {
    const asked = current;
    const message = refusal(asked, has);
    // A card that came back may have less than the one these were drawn on.
    const drawable = earlier.filter((one) => refusal(one, has) === null);
    earlier.splice(0, earlier.length, ...drawable);
    const back = message === null ? undefined : earlier.pop();
    if (back) current = back;
    cannot = back ? null : message;
    return message === null ? null : () => tell(message, asked);
  };
  const replace = (next: FrameGraph) => {
    // One that was never drawn is no graph to go back to.
    if (cannot === null) take(next);
    else current = next;
    cannot = null;
  };
  // Told once the caller has the surface in hand, since what a handler does about it is
  // give the surface another graph.
  const refusedFirst = ask();
  const telling = refusedFirst && setTimeout(refusedFirst, 0);

  let width = canvas.clientWidth || canvas.width;
  let height = canvas.clientHeight || canvas.height;
  let handle = 0;
  let running = false;
  let lost = false;

  // The clock only advances while the surface is running, so a shader that was
  // paused comes back where it stopped. A surface left running in a hidden tab is
  // not paused and is asked for no frames, which is `LONGEST_FRAME`'s to answer.
  let elapsed = 0;
  let last = 0;
  const interval = options.targetFPS ? 1000 / options.targetFPS : 0;
  let due = 0;

  const applySize = () => {
    const density = resolveDensity(options.dpr, typeof window === 'undefined' ? 1 : window.devicePixelRatio);
    renderer?.resize(Math.round(width * density), Math.round(height * density));
  };
  applySize();

  const drawOne = () => {
    if (!renderer || lost || cannot !== null) return;
    try {
      submit(renderer, current, options.uniforms(elapsed));
    } catch (e) {
      options.onError?.(String((e as Error).message ?? e));
      stop();
    }
  };

  const tick = (now: number) => {
    if (!running) return;
    handle = requestAnimationFrame(tick);
    if (last === 0) last = now;
    const delta = now - last;
    last = now;
    elapsed += Math.min(delta, LONGEST_FRAME) / 1000;

    // What is due is read off the real gap and not the held one, so a surface at a low
    // rate draws on the first frame back rather than leaving an old picture up. A frame is skipped rather than delayed, because sleeping until the next
    // one due would hold the thread and a skipped frame costs nothing.
    if (interval) {
      due += delta;
      if (due < interval) return;
      due = due % interval;
    }
    drawOne();
  };

  function start() {
    if (running || lost) return;
    running = true;
    last = 0;
    handle = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (handle) cancelAnimationFrame(handle);
    handle = 0;
  }

  // A lost context is not an error state to report and leave: the card can be
  // taken back on sleep or a driver update, and the alternative is a black
  // rectangle where the page should be.
  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    stop();
    renderer?.dispose();
    renderer = null;
    options.onContextLost?.();
  };

  const onRestored = () => {
    lost = false;
    void createFrameRenderer(canvas, { ...options, onRefused: onRefusedLate }).then((rebuilt) => {
      // The dispose in onLost may have run again while the backend was loading,
      // so a restore that is no longer wanted throws its renderer away rather
      // than starting a loop the surface has already been told to stop.
      if (lost) {
        rebuilt?.dispose();
        return;
      }
      renderer = rebuilt;
      if (!renderer) {
        options.onError?.('the graphics card came back and would not give a context');
        return;
      }
      has = reportedCapabilities(renderer.backend, renderer.report());
      const refused = ask();
      applySize();
      options.onContextRestored?.();
      refused?.();
      start();
    });
  };

  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // A device can be taken back on sleep, on a driver update, or under pressure
  // from other tabs, and nothing on the canvas fires when it happens. The
  // promise resolving is the only report there is.
  let gone = false;
  void options.device?.lost.then((info) => {
    if (gone) return;
    gone = true;
    lost = true;
    stop();
    renderer?.dispose();
    renderer = null;
    options.onDeviceLost?.(info.reason);
  });

  return {
    backend: renderer.backend,
    get running() {
      return running;
    },
    get elapsed() {
      return elapsed;
    },
    seek(seconds) {
      if (!Number.isFinite(seconds)) throw new RangeError(`seek takes a finite number of seconds, and was given ${seconds}`);
      elapsed = seconds;
      // Drawn straight away while stopped, for the reason `resize` redraws: the
      // loop is not going to, and a scrubbed picture that does not move is a
      // scrubber that looks broken.
      if (!running) drawOne();
    },
    start,
    stop,
    setGraph(next) {
      if (next === current) return cannot;
      if (!renderer || lost) {
        replace(next);
        return null;
      }
      const refused = refusal(next, has);
      if (refused !== null) return refused;
      // A graph this surface left is being handed in and not redrawn, so one that was
      // refused before is refused out loud again and goes back again (item 38). The one
      // already showing returned above: nothing changed, and it has had its say.
      handedInAgain(renderer, next);
      // Compiling happens on the first draw rather than here, so the new source
      // is drawn straight away: it is the only way to find out whether it
      // compiled, and a paused surface would otherwise keep the old picture with
      // no error to show for it.
      try {
        submit(renderer, next, options.uniforms(elapsed));
      } catch (e) {
        return String((e as Error).message ?? e);
      }
      replace(next);
      return null;
    },
    async read() {
      // Read off the `let` at call time rather than closed over, which is the
      // whole reason this is a method: between a context loss and the restore
      // that follows it, the renderer this surface holds is a different object
      // or none at all, and a caller that had been handed one would not know.
      if (!renderer || lost) return null;
      // Null is a card that has gone, so this is the sentence instead.
      if (cannot !== null) throw new Error(cannot);
      // `frame` draws and reads in one step, so this does not stop the loop or
      // re-enter it — it puts one extra frame through at the current clock and
      // the next tick draws over it. The row-stride arithmetic that makes the
      // top row first is `Backend.readPixels`'s and is not repeated here.
      return await renderer.frame(current, options.uniforms(elapsed));
    },
    async readBuffer(buffer, range) {
      if (!renderer || lost) return null;
      if (cannot !== null) throw new Error(cannot);
      return await renderer.readBuffer(current, buffer, range);
    },
    resize(w, h) {
      width = w;
      height = h;
      applySize();
      // Redrawn straight away, because a canvas resized while paused would
      // otherwise show the old frame stretched until something starts it.
      if (!running) drawOne();
    },
    dispose() {
      stop();
      gone = true;
      if (telling) clearTimeout(telling);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      renderer?.dispose();
      renderer = null;
    },
  };
}
