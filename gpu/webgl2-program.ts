/**
 * One frame's program on WebGL 2: everything it is drawn with, made once, and the draw
 * (item 36 step 2).
 *
 * What it is made of comes from the files beside this one, in the order they are called
 * here. The backend it draws for is `webgl2.ts`.
 */
import type { Backend, FrameGraph, UniformValue } from '../graph/types.js';
import type { BufferHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { FRAME_CLEAR } from '../graph/attachments.js';
import { bufferPurposes } from '../graph/purposes.js';
import { passOrder, repeatCounts } from '../graph/repeats.js';
import { turnsOf } from '../graph/turns.js';
import { validate } from '../graph/validate.js';
import type { Arena, Handle } from '../resource/arena.js';
import { refillBuffers } from '../resource/refill.js';
import { drawGL2Frame } from '../submit/gl2.js';
import { planPasses } from './webgl2-passes.js';
import type { PassPlan } from './webgl2-passes.js';
import { pipelinesOf, setLoose } from './webgl2-pipelines.js';
import { blockBuffers, frameSamplers, frameTargets, freeingOnThrow, geometryIn, refuseUnkept, uniformBlock } from './webgl2-resources.js';
import type { Building, MultisampleRecord, Refillable, Targets, TextureRecord } from './webgl2-resources.js';
import { fixedState, namedState } from './webgl2-state.js';
import type { FixedState, NamedState } from './webgl2-state.js';
import type { Surface, SurfaceTarget } from './webgl2-surface.js';

/** What a program borrows from the backend it is made by, all of which outlives it. */
export interface ProgramHost {
  gl: WebGL2RenderingContext;
  arena: Arena<WebGLBuffer>;
  /** The corners every pass without a geometry of its own draws. */
  quad: WebGLBuffer;
  /** The frame's size now, which a resize changes in place. */
  size: Readonly<{ width: number; height: number }>;
  surface: Surface;
  /** Whether the caller only ever reads pixels, so its canvas is left alone. */
  pixelsOnly: boolean;
}

/** What each pass of one program is drawn with, beside its own plan. */
interface Drawing {
  host: ProgramHost;
  targets: Targets;
  state: FixedState;
  named: NamedState;
  /** Whether the framebuffer's first row is the top of the picture. */
  topFirst: boolean;
}

/** Empties the colours a pass clears. Every framebuffer it clears is bound already. */
function clearColours(gl: WebGL2RenderingContext, plan: PassPlan): void {
  // A pass that draws the frame itself starts it black, which is what WebGPU
  // does with it. Left alone, a pass that covers only part of the frame showed
  // the frame before it through the rest (item 31 step 4). **To reverse**, drop
  // the arm. **What would change the answer**: a pass that could say it keeps
  // the frame, which no field says on either backend.
  if (plan.targets.length === 0) {
    gl.clearColor(...FRAME_CLEAR);
    gl.clear(gl.COLOR_BUFFER_BIT);
  } else if (plan.targets.length > 1) {
    // The fragment stage's output i is written to colour point i, and each
    // attachment is cleared through its own point so two targets can clear
    // to different colours where one `clearColor` could not.
    gl.drawBuffers(plan.targets.map((_target, at) => gl.COLOR_ATTACHMENT0 + at));
    plan.targets.forEach((target, at) => {
      if (target.clear) gl.clearBufferfv(gl.COLOR, at, target.clear);
    });
  } else if (plan.targets[0]?.clear) {
    const clear = plan.targets[0].clear;
    gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
}

/** Empties the depth or stencil a pass clears, through the buffer kind its format keeps
 * (item 48). A clear writes past whatever mask a later pipeline sets, so the write masks are
 * opened here and the pass's own state sets them to what its pipeline tests under. */
function clearDepth(gl: WebGL2RenderingContext, plan: PassPlan): void {
  if (plan.depth) {
    const d = plan.depth;
    if (d.clearDepth !== undefined && d.clearStencil !== undefined) {
      gl.depthMask(true);
      gl.stencilMask(0xff);
      gl.clearBufferfi(gl.DEPTH_STENCIL, 0, d.clearDepth, d.clearStencil);
    } else if (d.clearDepth !== undefined) {
      gl.depthMask(true);
      gl.clearBufferfv(gl.DEPTH, 0, [d.clearDepth]);
    } else if (d.clearStencil !== undefined) {
      gl.stencilMask(0xff);
      gl.clearBufferiv(gl.STENCIL, 0, [d.clearStencil]);
    }
  }
}

/** Draws one pass into its target — a texture's framebuffer, the surface where it names
 * none, or its own framebuffer carrying several colours (item 47) — clearing it first where
 * the pass says so, and sampling any earlier pass's texture bound to a unit (item 46). */
function drawPass({ host, targets, state, named, topFirst }: Drawing, plan: PassPlan, turn: number, onto: SurfaceTarget): void {
  const { gl, quad, size } = host;
  // The pass's first target is a single-sample colour texture or a
  // multisample renderbuffer (item 80); both carry a framebuffer and a
  // size, so the draw reads either through the one `primary`.
  const primaryHandle = plan.targets[0]?.resource;
  const primaryMultisample = primaryHandle === undefined ? undefined : targets.multisampled.get(indexOf(primaryHandle));
  const primary: TextureRecord | MultisampleRecord | null =
    primaryHandle === undefined ? null : primaryMultisample ?? targets.textureAt(primaryHandle, turn);
  const framebuffer =
    primary === null
      ? onto.framebuffer
      : targets.framebufferOf(plan.ownFbos ? (plan.ownFbos[turn] ?? plan.ownFbos[0])! : (primary.fboHandle as Handle));
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const passWidth = primary ? primary.width : size.width;
  const passHeight = primary ? primary.height : size.height;
  // **A clear is clipped by the scissor test**, and the pass before this one may
  // have left a rectangle on. WebGPU clears the whole attachment whatever the
  // pass scissors, so the test is off until the draws set it.
  if (named.scissor) gl.disable(gl.SCISSOR_TEST);
  clearColours(gl, plan);
  clearDepth(gl, plan);
  if (named.depth) state.setDepth(plan.depth);
  if (named.blend) state.setBlend(plan.blend);
  if (named.cull) state.setCull(plan.cull);
  // A translated frame's clip space is the other way up, so what it calls clockwise is
  // counter-clockwise by the time it is here.
  if (named.winding) gl.frontFace(plan.clockwise === topFirst ? gl.CCW : gl.CW);
  gl.useProgram(plan.program);
  for (const read of plan.sampled) {
    gl.activeTexture(gl.TEXTURE0 + read.unit);
    gl.bindTexture(gl.TEXTURE_2D, targets.textureOf(targets.textureAt(read.texture, turn)));
    gl.bindSampler(read.unit, read.sampler);
    for (const location of read.locations) gl.uniform1i(location, read.unit);
  }
  // The read-only storage buffers this pass reads (item 92), each bound
  // whole to the point its uniform-block form was linked at, so the shader
  // reads its per-instance record out of the array by `gl_InstanceID`. The
  // whole buffer is bound once here, unlike the per-draw slice the executor
  // binds a range of before each draw (item 27).
  for (const store of plan.storage) gl.bindBufferBase(gl.UNIFORM_BUFFER, store.point, store.buffer);
  drawGL2Frame({
    gl,
    program: plan.program,
    quad,
    attribute: plan.attribute,
    vertices: plan.vertices,
    instances: plan.instances,
    ranges: plan.ranges,
    width: passWidth,
    height: passHeight,
    // The rectangle the pass may write into, handed over in the top-left
    // origin it is declared in; `drawGL2Frame` owns the flip (item 16),
    // and skips it for a frame whose framebuffer is already top-first
    // (item 20).
    ...(named.scissor ? { scissor: plan.scissor } : {}),
    framebufferTopFirst: topFirst,
    ...(plan.geometry ? { geometry: plan.geometry } : {}),
    ...(plan.perDraw ? { perDraw: plan.perDraw } : {}),
  });
  // A pass drawing a multisample attachment averages its samples into the
  // single-sample resolve target by blitting the multisample framebuffer
  // onto the resolve target's, the same average WebGPU takes through a
  // `resolveTarget` on its colour attachment (item 80). Same size and
  // format either side, so the blit resolves rather than scales, and the
  // resolve target — a single-sample colour texture — is what the frame
  // then shows.
  const resolveOut = plan.targets[0]?.resolve;
  if (primaryMultisample && resolveOut !== undefined) {
    const into = targets.textureAt(resolveOut, turn);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, targets.framebufferOf(primaryMultisample.fboHandle));
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets.framebufferOf(into.fboHandle as Handle));
    gl.blitFramebuffer(0, 0, primaryMultisample.width, primaryMultisample.height, 0, 0, into.width, into.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}

/**
 * Turns off what the passes left on, so the blits that follow are whole and the next
 * frame starts clean.
 */
function endState(gl: WebGL2RenderingContext, named: NamedState): void {
  // **A blit is clipped by the scissor test and the passes have just been
  // setting it**, so it is turned off before the blits that follow (item 20).
  // This cost a reading to find: the presentation step took `core-scissor`
  // from 11 differing channels of 1,440,000 to 1,213,207, because that
  // preset's last pass leaves a rectangle enabled and the frame then
  // reached the canvas through it. Nothing before this step noticed,
  // because the frame was already on the canvas by the time the pass ended.
  //
  // It is left off rather than restored, which is the state a frame should
  // start from: `submit/gl2.ts` leaves the scissor state alone for a frame
  // where no pass names one, so a frame that scissors used to clip the next
  // frame that does not. Ending every frame with the test off closes that
  // without a second rule.
  gl.disable(gl.SCISSOR_TEST);
  // **Blend, depth, the mask and the culled face end off for the same reason.** A frame that names
  // none of them touches none of them, so one drawn next on this backend was mixed
  // by this one's blend. They go off here, in the frame that turned them on, and
  // not at the start of every frame, which would cost a frame that never blends
  // three calls. **To reverse**, drop the lines and have `showEncoded` turn
  // them off for itself again. **What would change the answer**: a backend that
  // remembers what is on and sets only what differs.
  if (named.blend) gl.disable(gl.BLEND);
  if (named.cull) gl.disable(gl.CULL_FACE);
  if (named.depth) for (const test of [gl.DEPTH_TEST, gl.STENCIL_TEST]) gl.disable(test);
}

/**
 * Lands the picture a frame names on the surface by blitting its texture onto it, where
 * the passes drew into textures rather than the frame's own target. A frame whose last pass
 * drew the frame directly names no present and has already written the surface itself.
 *
 * **This used to blit onto the canvas and now blits onto the surface** (item 20), which
 * costs a presenting frame a second full-frame copy — measured at 0.0125 ms a frame at
 * 800x600 on an RTX 5080 — and buys the thing the step is for: the frame's picture is in
 * one place whatever the frame did, so presenting and `readPixels` each have one source
 * rather than two. Blitting the present texture at the canvas directly would save the copy
 * and put the condition back.
 */
function show({ gl, surface }: ProgramHost, targets: Targets, record: TextureRecord, onto: SurfaceTarget): void {
  if (record.kept.internal === gl.SRGB8_ALPHA8) {
    surface.showEncoded(targets.textureOf(record), record.width, record.height, onto);
  } else if (record.fboHandle !== null) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, targets.framebufferOf(record.fboHandle));
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, onto.framebuffer);
    gl.blitFramebuffer(0, 0, record.width, record.height, 0, 0, onto.width, onto.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
}

/** Builds one frame's program, and gives back everything it had made where that throws. */
export function createProgram(host: ProgramHost, frame: FrameGraph): ReturnType<Backend['program']> {
  return freeingOnThrow((own, frees, release) => {
    const { gl, arena, size, surface, pixelsOnly } = host;
    // An unreachable backstop rather than the load-bearing refusal, which moved
    // out to the door with item 12. `openRenderer` runs the selection and then
    // translates a WGSL frame through `glslFrameOf` before any backend is built,
    // and where no translation can be had it refuses by name — saying which of
    // the three causes it was — rather than letting a WGSL frame arrive here. So
    // this throw is reached only by a caller that took the primitive
    // (`createFrameRenderer`) and skipped the translation itself, which is the
    // same arrangement `gpu/select.ts` describes for the read-write storage
    // buffer: the refusal lives in the data and the throw is what is left.
    if (frame.authored !== 'glsl') throw new Error(`WebGL 2 was handed a ${frame.authored} frame to draw`);
    // Every rule about the graph is checked in one place; the WebGL 2 path does
    // not reach `submit/plan.ts`, so it reads the same function directly (item
    // 19). It is a no-op for the fullscreen GLSL frames this backend draws today
    // and refuses any graph carrying the faults it names.
    validate(frame);

    // Whether this frame's GLSL came out of WGSL through `glslFrameOf`, which is what
    // sets the field. It decides which way up the frame draws and how its source names
    // what it binds.
    const translated = frame.framebufferOrigin === 'top-left';

    // What each buffer is for, which decides the two kinds this backend keeps.
    //
    // `slices` are read one record a draw, reached by the byte offset it names (item 27).
    // That is a uniform bound with a dynamic offset, which GLSL ES 3.00 has where it has
    // no storage buffer.
    //
    // `drawnFrom` are the read-only storage buffers a render pipeline binds whole, the
    // scene tier's per-object records and its shared views, each authored as a
    // `{ kind: 'buffer', access: 'read' }` a WGSL shader indexes by `instance_index`
    // (item 92). Each takes the raster path of a uniform block indexed by
    // `gl_InstanceID`: the whole buffer is bound once per pass, and the shader reads its
    // own record out of the array. A *read-write* storage buffer stays refused by name
    // in `refuseUnkept`, since only a compute or fragment stage this backend has not got fills one.
    const purposes = bufferPurposes(frame);
    // The alignment this device takes a dynamic offset at, read rather than
    // assumed: `bindBufferRange` fails on an offset that is not a whole number of
    // it, so an offset the graph carries that this device cannot honour is refused
    // by name as its pass is planned rather than dropped silently.
    const perDrawAlignment = gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT) as number;
    refuseUnkept(frame, purposes);

    const building: Building = { gl, frame, arena, own, size };
    // Which half of a swapped pair the next frame reads and which it writes (item 25
    // step 2). A multisample attachment is not turned: nothing reads one between
    // frames, so which of two a pass draws in is not a thing a picture can show.
    const turns = turnsOf(frame);
    const samplerOf = frameSamplers(building, translated);
    const targets = frameTargets(building, turns);
    const state = fixedState(gl);
    const named = namedState(frame, state, targets.depths.size > 0);
    if (frame.passes.length === 0) {
      throw new Error(`the frame for "${frame.id}" describes no pass this backend can draw`);
    }

    const refillable: Refillable = new Map();
    const slices = blockBuffers(building, refillable, purposes.slices);
    const stores = blockBuffers(building, refillable, purposes.drawnFrom);
    const { plans, block } = planPasses({
      gl,
      frame,
      translated,
      state,
      turns,
      targets,
      link: pipelinesOf(gl, frame, translated, frees),
      samplerOf,
      geometryOf: geometryIn(building, refillable),
      slices,
      stores,
      perDrawAlignment,
    });
    const writeBlock = block && uniformBlock(building, block);

    // Which way up this frame rasterises, and the three things that follow
    // from it (item 20, step 2d). A frame translated from WGSL carries the
    // build's clip-space y negation, which is half of the only way WebGL 2
    // has of giving WGSL its own top-left framebuffer origin — the WebGPU
    // specification's own coordinate-system discussion names both halves for
    // OpenGL, "flip Y in vertex shader and invert winding direction", and the
    // winding is the second.
    //
    // **Negating y reverses the order a triangle's corners are traversed
    // in**, so a shape wound counter-clockwise in clip space arrives
    // clockwise. Left alone, every front face becomes a back face:
    // `core-count` cancels one square against another by winding to cut a
    // hole with the stencil, and it would cut the hole in the wrong square.
    //
    // Set every draw rather than once at build, because a context draws more
    // than one program and the two kinds of frame want opposite answers.
    const topFirst = translated;
    const drawing: Drawing = { host, targets, state, named, topFirst };
    let counts = repeatCounts(frame, {});
    let turn = 0;

    return {
      refill(next: FrameGraph) {
        return refillBuffers(next, refillable, (slot, data) => {
          gl.bindBuffer(slot.target, slot.buffer);
          // `bufferSubData` rather than a second `bufferData`: the buffer is
          // already the right size — `refillBuffers` refuses a length that moved
          // — and respecifying it would drop the store the driver has placed and
          // ask for another, which is the allocation this whole item is about
          // avoiding.
          gl.bufferSubData(slot.target, 0, data);
          arena.sent(data.byteLength);
        });
      },

      setUniforms(values: Record<string, UniformValue>) {
        counts = repeatCounts(frame, values);
        if (writeBlock) {
          writeBlock(values);
          return;
        }
        for (const plan of plans) {
          gl.useProgram(plan.program);
          for (const [name, value] of Object.entries(values)) {
            const loose = plan.loose.get(name);
            if (loose) setLoose(gl, loose, value);
          }
        }
      },

      draw(into?: GPUTexture) {
        // `into` is a WebGPU texture, and a caller holding one has chosen the
        // backend it came from. Handing it here is the same class of caller
        // mistake as a frame of the wrong target, so it is refused by name
        // rather than dropped into a picture nobody captured (item 29).
        if (into !== undefined) {
          throw new Error('WebGL 2 was handed a WebGPU texture to draw into, which it cannot land a frame in');
        }
        // A size change since the last build remakes every frame-following
        // texture and its framebuffer at the new size, since what was in one is
        // gone when it is rebuilt and a later pass would otherwise sample a
        // target of the wrong size.
        targets.refit(plans);
        gl.frontFace(topFirst ? gl.CW : gl.CCW);
        // The surface every frame lands in, at the canvas's current size (item
        // 20). Taken before the passes run, since a pass naming no colour target
        // draws into it and the blit at the end of this method reads it.
        const onto = surface.begin(topFirst);
        // A repeated run is walked as often as it goes round. Whether another time
        // follows is not asked, since this backend throws no attachment away (item 26).
        for (const step of passOrder(frame, counts)) drawPass(drawing, plans[step.pass]!, turn, onto);
        endState(gl, named);
        if (frame.present !== undefined) show(host, targets, targets.textureAt(frame.present, turn), onto);
        // The presentation step (item 20): whatever the frame did, the surface
        // now holds it and this is the one place it reaches the screen. A caller
        // that only reads pixels reads the surface, so its canvas is left alone.
        if (!pixelsOnly) surface.present(onto);
        if (turns.count === 2) turn = 1 - turn;
      },

      async readBuffer(buffer: BufferHandle, { offset, length }: { offset: number; length: number }) {
        // Nothing on this card writes a buffer, so what one holds is what it was filled
        // with, and one that was handed nothing reads as zeros. That is what WebGPU
        // answers for a buffer no pass has written, such as one only `timed` names.
        const bytes = new ArrayBuffer(length);
        const held = stores.get(indexOf(buffer));
        const filled = refillable.get(indexOf(buffer))?.bytes ?? 0;
        const there = Math.min(length, filled - offset);
        if (held && there > 0) {
          // A target no draw binds to, so no draw's own binding is moved.
          gl.bindBuffer(gl.COPY_READ_BUFFER, held);
          gl.getBufferSubData(gl.COPY_READ_BUFFER, offset, new Uint8Array(bytes, 0, there));
          gl.bindBuffer(gl.COPY_READ_BUFFER, null);
        }
        // A lost context writes nothing into those bytes and raises nothing.
        return gl.isContextLost() ? null : bytes;
      },

      dispose() {
        // Every buffer, texture, framebuffer and renderbuffer this program owns goes
        // back to its arena, and each linked program is deleted once however many
        // passes drew with it. The list is the one a build that threw runs.
        release();
      },
    };
  });
}
