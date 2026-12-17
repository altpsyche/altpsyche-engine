/**
 * One frame's program on WebGPU: everything it is drawn with, made once, and the draw
 * (item 36 step 2).
 *
 * What it is made of comes from the files beside this one, in the order they are called
 * here. The backend it draws for is `webgpu.ts`.
 */
import type { Backend, FrameGraph } from '../graph/types.js';
import type { BufferHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { repeatCounts } from '../graph/repeats.js';
import { fedNumbers } from '../graph/fed.js';
import { bufferPurposes } from '../graph/purposes.js';
import { turnsOf } from '../graph/turns.js';
import type { Arena } from '../resource/arena.js';
import { refillContents } from '../resource/refill.js';
import type { PipelineCache } from '../pipeline/cache.js';
import { pipelineStructureOf } from '../pipeline/cache.js';
import { planFramePasses } from '../submit/plan.js';
import { runFrame } from '../submit/execute.js';
import type { FillLadder } from './webgpu-ladder.js';
import { FORMAT, bindGroups, buildPipelines } from './webgpu-pipelines.js';
import type { CachedPipeline } from './webgpu-pipelines.js';
import { framePasses } from './webgpu-passes.js';
import { frameBuffers, frameSamplers, frameTextures, geometryIn, holdCounts, holdingsOf, uniformBlock } from './webgpu-resources.js';
import type { GpuResource, Holdings } from './webgpu-resources.js';

/** What a program borrows from the backend it is made by, all of which outlives it. */
export interface ProgramHost {
  device: GPUDevice;
  arena: Arena<GpuResource>;
  pipelines: PipelineCache<CachedPipeline>;
  /** The vertex stage of a pipeline that names none. */
  fullscreen: GPUShaderModule;
  fillLadder: FillLadder;
  /** The frame's size now, which a resize changes in place. */
  size: Readonly<{ width: number; height: number }>;
  /** The texture a frame is drawn into, at the size the frame now is. */
  surface(): GPUTexture;
  viewOf(texture: GPUTexture): GPUTextureView;
  composite(encoder: GPUCommandEncoder, source: GPUTexture): void;
  /** One buffer's bytes off the card, or null where the card has gone. */
  readBack(source: GPUBuffer, range: { offset: number; length: number }): Promise<ArrayBuffer | null>;
  onRefused?: (message: string, frame: FrameGraph) => void;
}

type Refused = ProgramHost['onRefused'];

/**
 * Watches the calls one program's build and first draw make, and the first of each frame
 * that moves its numbers, and tells the caller in a
 * sentence what the card found invalid in them (item 29).
 *
 * WebGPU takes an invalid call and reports it through the device afterwards, so without
 * a scope a layout that disagrees with its shader is a line in the console over a blank
 * canvas. Each `during` opens and closes one scope around calls made in one go. A scope
 * left open between the build and the draw would take the errors of whatever else the
 * page asked the device for in between.
 *
 * **One sentence per program, and the first cause.** A pipeline refused in the build
 * makes the draw invalid as well, and a module that did not compile makes both, so the
 * reports are heard in order and the later ones dropped. The compiler's message is
 * awaited for that reason: it carries a line and a column, and the scope's does not.
 *
 * **To reverse**: call the build and the draw directly. **What would change the
 * answer**: a device that reported validation without a promise, where every draw could
 * be watched and not the first alone.
 */
function watchRefusals(
  device: GPUDevice,
  frame: FrameGraph,
  onRefused?: (message: string, frame: FrameGraph) => void
): { compiled(refused: Promise<boolean>[]): void; during: <R>(run: () => R) => R } {
  /** Whether each module was refused in the compiler's own words. */
  const compiling: Promise<boolean>[] = [];
  let told = false;
  let heard: Promise<void> = Promise.resolve();

  const hear = async (popped: Promise<GPUError | null>) => {
    const error = await popped;
    if (!error || told) return;
    if ((await Promise.all(compiling)).includes(true)) return;
    told = true;
    onRefused?.(`the graphics card refused the frame "${frame.id}": ${error.message}`, frame);
  };

  const during = <R>(run: () => R): R => {
    if (!onRefused) return run();
    device.pushErrorScope('validation');
    let stood = false;
    try {
      const made = run();
      stood = true;
      return made;
    } finally {
      // A device lost before it answers refuses the pop, and `device.lost` is where a
      // caller hears of that.
      const popped = device.popErrorScope().catch(() => null);
      // Calls that threw have told the caller already.
      if (stood) heard = heard.then(() => hear(popped));
    }
  };

  return { compiled: (refused) => void compiling.push(...refused), during };
}

/** Everything a program owns is made once, here, and handed to the per-frame
 * methods below rather than built alongside them. A resize is the one thing
 * that remakes any of it, and the draw calls the builders it hands back to do
 * that. Separating the two is what lets a later description change the frame
 * without remaking the card resources under it. */
function buildProgram(host: ProgramHost, held: Holdings, frame: FrameGraph) {
  const { device, fullscreen, size } = host;
  const uniforms = uniformBlock(held, frame);
  const { buffers, refillable, times, counting, fit } = frameBuffers(held, frame);
  // Which resource each index trades places with, if any. A pair is written by
  // one pass and read by the next frame's, so the two textures swap between
  // frames and the shader is handed one to read and one to write without ever
  // learning which of them it got. What a pair may be is `validate`'s (item 25).
  const turns = turnsOf(frame);
  const pictures = frameTextures(held, frame, turns, host.fillLadder, refillable);
  const { textures } = pictures;
  const samplers = frameSamplers(held, frame);

  const geometryOf = geometryIn(frame);
  // The static lifetime of §5, owned by the pipeline cache rather than compiled
  // inline the way the fused `createProgram` did: a pipeline depends on nothing
  // but its own structure, and two pipelines keyed alike return one handle. The
  // cache is the backend's shared one (item 63), so a pipeline this program's
  // structure keys to is compiled once across every program that carries it and
  // this program compiles none the cache already holds; the bound on that cache
  // is what keeps the sharing from growing card memory without end.
  const { pipelines, compiled } = buildPipelines(device, frame, geometryOf, fullscreen, host.pipelines);
  const groups = bindGroups(device, pipelines, turns, { samplers, textures, buffers, uniforms: uniforms.buffer });
  pictures.build(size, false);
  groups.wire();

  const plan = planFramePasses(frame, geometryOf);
  const passes = framePasses({ device, frame, plan, pipelines, groups: groups.byTurn, buffers, textures, times, counting, turns });
  passes.record();
  passes.resolve();

  // The size the passes were last resolved at.
  let made = { ...size };
  return {
    uniforms,
    buffers,
    refillable,
    turns,
    passes,
    compiled,

    /** Draws with another frame's numbers from here on, and buffers of its lengths. Every
     * rule is asked first, so a frame one of them refuses leaves the last as it was. */
    take(next: FrameGraph) {
      const plan = planFramePasses(next, geometryIn(next));
      holdCounts(next, bufferPurposes(next));
      const remade = fit(next);
      if (remade.size > 0) groups.wire(remade);
      passes.take(next, plan);
      passes.record();
      passes.resolve();
    },

    /** Remakes what follows the frame's size, where that has changed since. */
    follow() {
      if (made.width === size.width && made.height === size.height) return;
      // A texture that follows the frame is rebuilt at the new size and what
      // was in it is gone, and every group holding a view of one is rebuilt
      // with it, because a view outlives nothing. The bundles hold views the
      // resize threw away, so they are recorded again, and the resolved runs
      // point at the textures the resize replaced, so they are resolved again.
      //
      // The runs re-resolve on a size change so a rebuilt frame-sized texture's
      // new views reach them; a compute group count no longer follows the frame
      // (item 72 moved that to the producer), so a frame with no frame-sized
      // texture re-resolves to the same runs — harmless, and `made` still tracks
      // the size the runs were resolved at whether or not a texture was rebuilt.
      if (pictures.follow) pictures.build(size, true);
      made = { ...size };
      if (pictures.follow) {
        groups.wire();
        passes.record();
      }
      passes.resolve();
    },

    /** Forgets objects whose slots have been given back. */
    clear() {
      for (const map of [times, counting, textures, buffers]) map.clear();
    },
  };
}

/** Refuses a texture a caller handed over that cannot hold the frame.
 *
 * The caller's texture is the one size and format no description carries, so it
 * is held to the frame here, before anything is recorded (item 30). A larger one
 * takes the frame in its top-left corner. A smaller one is refused rather than
 * filled with part of the picture, since a capture cannot tell it was cropped. */
function holdTarget(frame: FrameGraph, { width, height }: ProgramHost['size'], into: GPUTexture): void {
  if (into.width < width || into.height < height) {
    throw new Error(
      `the frame for "${frame.id}" is ${width}x${height} and was handed a texture of ${into.width}x${into.height} to draw into, which cannot hold it`
    );
  }
  if (into.format.replace('-srgb', '') !== FORMAT) {
    throw new Error(
      `the frame for "${frame.id}" is ${FORMAT} and was handed a texture of ${into.format} to draw into, and a copy does not convert one to the other`
    );
  }
}

export function createProgram(host: ProgramHost, frame: FrameGraph): ReturnType<Backend['program']> {
  const { device, arena, size, onRefused } = host;

  // What the card finds invalid in the build and the first draw, told to the caller
  // (item 29). The canvas's area is read at each because a canvas that is not laid
  // out yet measures nothing, and every texture following it is then refused for a
  // size that is the page's and not the frame's.
  //
  // A refused frame's pipelines leave the shared cache before the caller is told, so
  // an equal frame handed in again is refused by its cause (item 38). The card does
  // not say which of them it refused, so a sound one may go too, and costs whoever
  // asks for it next one compile. A program already holding one is not touched.
  const heardRefusal: Refused =
    onRefused &&
    ((message, refused) => {
      for (const spec of frame.pipelines) host.pipelines.forget(pipelineStructureOf(frame, spec));
      onRefused(message, refused);
    });
  let watch = watchRefusals(device, frame, heardRefusal);
  const hasArea = () => size.width > 0 && size.height > 0;
  let judged = false;
  // How many times each repeated run goes round next.
  let counts = repeatCounts(frame, {});

  const held = holdingsOf(device, arena);
  const build = () => buildProgram(host, held, frame);
  let built: ReturnType<typeof build>;
  try {
    built = hasArea() ? watch.during(build) : build();
  } catch (cause) {
    held.release();
    throw cause;
  }
  const { uniforms, buffers, refillable, turns, passes } = built;
  watch.compiled(built.compiled(frame, heardRefusal));
  // The numbers the passes are recorded with.
  let numbers = fedNumbers(frame);

  // Which turn the next frame runs on. A pair with nothing to swap never leaves the
  // first turn, so a frame with no pair makes exactly the calls it made before any of
  // this existed.
  let turn = 0;
  // The turn the last frame ran on, which is the one a read's handle is meant on: the
  // half a pass wrote is the half its name reads back (item 27).
  let drawnOn = 0;

  /** Draws one frame: the resources a resize remade, then every pass on one encoder. */
  const record = (into?: GPUTexture) => {
    if (into) holdTarget(frame, size, into);
    const target = host.surface();
    built.follow();
    drawnOn = turn;
    const { runs, picture } = passes.on(turn, counts);
    if (turns.count === 2) turn = turn === 0 ? 1 : 0;
    // The executor takes it from here: the passes this program already
    // resolved to their resources become one encoder, submitted once. Flushing
    // the queued uploads, opening the encoder, recording every pass and copying
    // the finished picture all live in `submit/` now, and it reads the objects
    // themselves rather than looking a name up per frame — item 16. The one
    // place a frame meets the canvas stays here as `composite`, so nothing in
    // `submit/` names a DOM object.
    runFrame({
      device,
      flush: () => arena.flush(),
      runs,
      target,
      viewOf: host.viewOf,
      picture,
      width: size.width,
      height: size.height,
      composite: host.composite,
      into,
    });
  };

  return {
    refill(next, quiet = false) {
      const moved = fedNumbers(next);
      if (moved !== numbers) {
        // A number can be one the card refuses, so this frame is judged as a new program
        // is: what it records and what it draws first. One the caller has been told of
        // already is not.
        const watching = !quiet && hasArea();
        const before = watch;
        watch = watchRefusals(device, next, heardRefusal);
        try {
          if (watching) watch.during(() => built.take(next));
          else built.take(next);
        } catch (cause) {
          watch = before;
          throw cause;
        }
        if (!quiet) watch.compiled(built.compiled(next, heardRefusal));
        judged = quiet;
        numbers = moved;
      }
      return refillContents(next, refillable, arena);
    },

    setUniforms(feed) {
      counts = repeatCounts(frame, feed);
      uniforms.feed(feed);
    },

    draw(into?: GPUTexture) {
      if (judged || !hasArea()) return record(into);
      judged = true;
      watch.during(() => record(into));
    },

    readBuffer: (buffer: BufferHandle, range) =>
      host.readBack(buffers.get(turns.at(indexOf(buffer), drawnOn)) as GPUBuffer, range),

    dispose() {
      // Everything this program allocated is freed through the arena. The object maps are
      // cleared after, since the objects behind them are gone with their slots.
      held.release();
      built.clear();
    },
  };
}
