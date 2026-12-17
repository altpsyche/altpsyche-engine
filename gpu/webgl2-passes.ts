/**
 * A frame's passes as WebGL 2 draws them: each resolved, once, to its program, what it
 * draws into, what it reads and the state it draws under (item 36 step 2).
 *
 * The frame loop reads these rather than the description (item 16's discipline).
 */
import type { BindingSpec, FrameGraph, RenderPassSpec, RenderPipelineSpec, ScissorRect } from '../graph/types.js';
import { drawsCorners, drawsIndirectly, isRenderPass, perDrawBinding, resourceOf } from '../graph/types.js';
import type { ResourceHandle, TextureHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { readsOf } from '../graph/refs.js';
import type { turnsOf } from '../graph/turns.js';
import type { Handle } from '../resource/arena.js';
import type { GL2Geometry, GL2PerDraw } from '../submit/gl2.js';
import { PER_DRAW_POINT, storageBindings } from './webgl2-pipelines.js';
import type { LinkedProgram, Loose } from './webgl2-pipelines.js';
import type { Block, DepthRecord, GeometryOf, SamplerOf, Targets } from './webgl2-resources.js';
import type { DepthTest, FixedState, PassPlanBlend } from './webgl2-state.js';

export interface Sampled {
  unit: number;
  /** The texture this binding samples, by its handle: the record it binds is
   * `textureAt(texture, turn)` (item 87). */
  texture: ResourceHandle;
  /** How it is read, or null for a shader that only loads texels. */
  sampler: WebGLSampler | null;
  /** The GLSL variables this binding feeds. The name is a shader fact rather than
   * resource identity, so it comes from the binding's own group and binding
   * (item 87): `_group_G_binding_B`, and in a translated source the same name
   * once for each stage that reads it, ending `_vs` or `_fs`. */
  locations: WebGLUniformLocation[];
}

/** The depth/stencil state a pass draws under (item 48). */
interface DepthPlan extends DepthTest {
  /** What the attachment is emptied to first, absent where the pass keeps what an earlier
   * pass left. */
  clearDepth?: number;
  clearStencil?: number;
  record: DepthRecord;
  /** The framebuffers the renderbuffer is attached to, re-attached beside the colour
   * targets on a resize. */
  fbos: Handle[];
}

/** The numbers of a pass's draws, one entry a draw in each list. They are the part of a plan
 * a later frame may change (item 35 step 4). */
interface DrawNumbers {
  /** The corner count of a draw of the frame's own corners, and 0 for any other. */
  vertices: number[];
  /** How many copies it covers, undefined for a plain draw of one (item 28). */
  instances: (number | undefined)[];
  /** The part of the geometry it covers, undefined where that is all of it (item 33). */
  ranges: ({ first: number; count: number } | undefined)[];
  /** Where its own record starts in a buffer read a slice a draw (item 27). */
  offsets: number[];
}

export interface PassPlan extends DrawNumbers {
  program: WebGLProgram;
  loose: Map<string, Loose>;
  attribute: number;
  /** The rectangle this pass may write into, from the top-left of its
   * attachment, or null where it may write the whole of it (item 16). */
  scissor: ScissorRect | null;
  // The colours this pass writes, in the fragment stage's output order:
  // empty for a pass drawing the canvas, one for a single attachment, several
  // for multiple render targets (item 47). `clear` is what each is emptied
  // to. `resolve` names the single-sample target a multisample attachment's
  // samples are averaged into at the end of the pass (item 80), absent for a
  // single-sample attachment.
  targets: { resource: TextureHandle; clear?: [number, number, number, number]; resolve?: TextureHandle }[];
  // The framebuffers of this pass's own, one a turn where what it draws into
  // swaps (item 25) and one where it does not. A pass writing several colours has
  // them, and so has one that draws into half of a pair and tests depth. Null for
  // any other, which draws through its one target's own framebuffer or the frame.
  ownFbos: Handle[] | null;
  sampled: Sampled[];
  // The vertex buffer of the shader's own geometry this pass draws, resolved
  // off the pipeline's `geometry` (item 77); null for a pass covering the
  // frame with the backend's own corners, which reads the shared quad.
  geometry: GL2Geometry | null;
  // Null for a pass that tests neither a depth nor a stencil.
  depth: DepthPlan | null;
  // The per-draw uniform buffer this pass slices, one record a draw bound by
  // `bindBufferRange` at the offset the draw names (item 27); null for a pass
  // whose draws read the same records. It carries the resolved GL buffer, the
  // point its block is bound to and one record's width. Where each draw's slice
  // starts is in `offsets`.
  perDraw: Omit<GL2PerDraw, 'offsets'> | null;
  // The read-only storage buffers this pass binds whole before its draw
  // (item 92): each the resolved GL buffer and the point its uniform-block
  // form is bound to with `bindBufferBase`, so the shader reads its record out
  // of the array by `gl_InstanceID`. Empty for a pass reading no storage
  // buffer, which is every fullscreen toy.
  storage: { buffer: WebGLBuffer; point: number }[];
  // The blend this pass draws under (item 11), already in the card's own
  // fields; null for a pipeline naming none, which draws its fragments
  // straight in. One state for the whole pass rather than one per target,
  // because WebGL 2 has one blend state for every draw buffer at once — a
  // pass whose targets name *different* blends needs `per-target-blend`,
  // which this backend does not have and `refusal` names before a build.
  // `constant` is the colour the `constant` factors read, absent where no
  // factor reads one.
  blend: PassPlanBlend | null;
  // The face this pass throws away, in the card's own number, or null where it
  // draws both, and whether its front is wound clockwise (item 33).
  cull: number | null;
  clockwise: boolean;
}

/** What the passes of one frame are planned from, all of it built before them. */
export interface PassParts {
  gl: WebGL2RenderingContext;
  frame: FrameGraph;
  /** Whether the frame's GLSL came out of WGSL, which decides the names its samplers have. */
  translated: boolean;
  state: FixedState;
  turns: ReturnType<typeof turnsOf>;
  targets: Targets;
  link: (spec: RenderPipelineSpec) => LinkedProgram;
  samplerOf: SamplerOf;
  geometryOf: GeometryOf;
  /** The buffers read as a uniform block, by the resource's index. */
  blocks: ReadonlyMap<number, WebGLBuffer>;
  /** The alignment this device takes a dynamic offset at. */
  perDrawAlignment: number;
}

/**
 * Which positions a pass draws: the shader's own geometry where its pipeline names one
 * (item 77), or the backend's fullscreen corners where it names none. A pipeline reading
 * geometry draws its vertex buffer, one `drawArrays`/`drawElements` per draw counting
 * instances alone; one reading none covers the frame with the shared quad, and a draw
 * walking a buffer beside it is refused for want of geometry to walk.
 */
function geometryDrawn(frame: FrameGraph, pass: RenderPassSpec, spec: RenderPipelineSpec): RenderPipelineSpec['geometry'] {
  const geometryHandle = spec.geometry;
  if (geometryHandle === undefined) {
    // Every draw is asked, since one that walks a buffer is refused however
    // many corners-draws sit beside it (item 26).
    // Half a backstop since item 10. The instances-alone half moved to
    // `validate`, which refuses it for both backends in `submit/plan.ts`'s
    // wording; what is still reachable here is the indirect draw, which this
    // backend has no call for and which is a capability rather than a shape.
    if (!pass.draws.every(drawsCorners)) {
      throw new Error(`the frame for "${frame.id}" draws geometry of its own, and this backend has no buffer for it`);
    }
  } else {
    // A geometry pass reads its counts off the vertex buffer, so a draw
    // carrying its own corner count, or one reading its counts out of a
    // buffer (item 28's indirect), has no place in it.
    // An unreachable backstop since item 10: `validate` refuses a corners draw
    // on a geometry pipeline before either backend is built, in one wording
    // both give. It was this backend's rule alone before that, which is what
    // made it a defect — WebGPU built the same description and let the card
    // refuse it after the fact.
    if (pass.draws.some(drawsCorners)) {
      throw new Error(`the frame for "${frame.id}" mixes its own corners into the geometry ${indexOf(geometryHandle)}, which it draws from one buffer`);
    }
    // This one is **not** a backstop and stays load-bearing: an indirect draw
    // reads its vertex count out of the buffer, which WebGPU draws correctly
    // and WebGL 2 has no call for. It is a capability this backend lacks
    // rather than a shape the graph got wrong, so it did not move.
    if (pass.draws.some(drawsIndirectly)) {
      throw new Error(`the frame for "${frame.id}" reads resource ${indexOf(geometryHandle)}'s draw counts out of a buffer, which this backend does not`);
    }
  }
  return geometryHandle;
}

/** The textures a pass samples, each on a unit of its own, with every variable of the
 * shader that reads it. The names are looked up here, once, and not by the draw. */
function samplesOf({ gl, frame, translated, targets, samplerOf }: PassParts, spec: RenderPipelineSpec, program: WebGLProgram): Sampled[] {
  return spec.bindings
    .filter((binding: BindingSpec) => {
      const resource = frame.resources[indexOf(binding.resource)];
      return resource?.kind === 'texture' && readsOf(binding, resource) === 'sample';
    })
    .map((binding, unit) => {
      const record = targets.colours.get(indexOf(binding.resource));
      if (!record || !record.spec.use.includes('sample')) {
        throw new Error(`the frame for "${frame.id}" samples resource ${indexOf(binding.resource)}, which is no texture it reads`);
      }
      const name = `_group_${binding.group}_binding_${binding.binding}`;
      const locations = (translated ? [`${name}_vs`, `${name}_fs`] : [name])
        .map((variable) => gl.getUniformLocation(program, variable))
        .filter((location) => location !== null);
      return { unit, texture: binding.resource, sampler: samplerOf(binding, spec), locations };
    });
}

/**
 * The framebuffers of a pass's own, or null where it draws through its one target's or the
 * frame's.
 *
 * A pass writing several colours draws through one carrying all of them (item 46). A pass
 * that draws into half of a pair and tests depth gets its own as well: the half's
 * framebuffer is whichever pass's turn it is to draw there, and two passes may test against
 * two depths. One framebuffer a turn where a target turns, since what is attached to one is
 * fixed when it is made.
 */
function ownFramebuffers({ frame, targets: built, turns }: PassParts, pass: RenderPassSpec, targets: PassPlan['targets']): Handle[] | null {
  // Averaging several samples across the many targets of one pass is not in item
  // 80's scope and is refused by name. Everything else a resolve may and may not be
  // is `graph/validate.ts`'s (item 31 step 2).
  if (targets.length > 1 && targets.some((target) => built.multisampled.has(indexOf(target.resource)))) {
    throw new Error(`the frame for "${frame.id}" keeps several samples in one of a pass's several targets, which this backend does not average`);
  }
  const turning = targets.some((target) => turns.partner(indexOf(target.resource)) !== undefined);
  const multisampled = targets.length === 1 && built.multisampled.has(indexOf(targets[0]!.resource));
  if (targets.length <= 1 && !(turning && pass.depth && !multisampled)) return null;
  return (turning ? [0, 1] : [0]).map((on) => built.framebufferFor(targets, on));
}

/**
 * The depth or stencil a pass tests against (item 48), attached to what the pass draws
 * through.
 *
 * The pass names the attachment and what to clear it to; the pipeline says how to test —
 * the compare and write of the depth half, the mode of the mask — because the card compiles
 * the test into the pipeline (§8, the reason `spec.depth` holds it). A depth pass drawing
 * the frame directly is refused by name.
 *
 * **The reason for that refusal changed under item 20 and the refusal did not.** It was
 * that a depth buffer cannot attach to the default framebuffer, and a pass with no colour
 * target drew the default framebuffer. It now draws the surface, which is a framebuffer of
 * this backend's own and could take a depth attachment — so what stands in the way is only
 * that no depth renderbuffer is attached to it, which is a capability this backend could
 * grow and an item of its own rather than a side effect of a presentation step. WebGPU
 * draws a depth attachment alongside the canvas texture, so the two backends differ here
 * until it is taken; `docs/ROADMAP.md` carries it.
 */
function depthOf(
  { frame, state, targets: built }: PassParts,
  pass: RenderPassSpec,
  spec: RenderPipelineSpec,
  targets: PassPlan['targets'],
  ownFbos: Handle[] | null
): DepthPlan | null {
  if (!pass.depth) return null;
  // `validate` holds the attachment to a depth or stencil format, and every one of
  // those has a row in the table the records are built from.
  const record = built.depths.get(indexOf(pass.depth.resource)) as DepthRecord;
  const [first] = targets;
  if (first === undefined) {
    throw new Error(`the frame for "${frame.id}" tests depth while drawing the frame directly, and this backend attaches no depth buffer to the target it presents from`);
  }
  // Which framebuffer the depth attaches to, and a multisample target has one
  // of its own (item 21). A pass keeping several samples of its colour draws
  // into the multisample renderbuffer's framebuffer rather than the resolve
  // target's, so the depth has to join *that* one: a framebuffer whose
  // attachments disagree on their sample count is
  // `FRAMEBUFFER_INCOMPLETE_MULTISAMPLE` on every device read on 2026-09-14,
  // and attaching the depth to the resolve target's framebuffer would leave
  // the pass drawing with no depth at all. The counts agree by the time a
  // pass reaches here — `graph/validate.ts` holds every attachment of a pass
  // to its pipeline's count — so what is chosen here is which framebuffer and
  // never whether.
  //
  // **This is where a refusal used to be**, and it said that this backend does
  // not test depth against a multisample target. It was this backend's own
  // capability answer, it became unreachable at step 1, and step 3 replaced it
  // with the lookup it was standing in front of.
  //
  // Only one target can keep several samples: a pass whose *several* targets
  // include a multisample one is refused by name above, so there is no
  // multiple-target framebuffer carrying a multisample attachment to consider.
  const fbos = ownFbos ?? [(built.multisampled.get(indexOf(first.resource)) ?? built.textureAt(first.resource, 0)).fboHandle as Handle];
  for (const fbo of fbos) built.attachDepth(fbo, record);
  const tested = spec.depth;
  return {
    ...(tested?.compare !== undefined ? { compare: state.compareOf(tested.compare) } : {}),
      write: tested?.write ?? false,
      ...(tested?.stencil !== undefined ? { stencil: tested.stencil } : {}),
      ...(record.depth && pass.depth.clear !== undefined ? { clearDepth: pass.depth.clear } : {}),
      ...(record.stencil && pass.depth.stencilClear !== undefined ? { clearStencil: pass.depth.stencilClear } : {}),
      record,
      fbos,
    };
}

/**
 * The per-draw slice a pass binds a range of before each draw (item 27): the resolved GL
 * buffer, the point its block was bound to and one record's width.
 */
function perDrawOf({ blocks }: PassParts, spec: RenderPipelineSpec): PassPlan['perDraw'] {
  const slice = perDrawBinding(spec);
  if (!slice?.perDraw) return null;
  const buffer = blocks.get(indexOf(slice.resource)) as WebGLBuffer;
  return { buffer, binding: PER_DRAW_POINT, size: slice.perDraw.size };
}

/**
 * The numbers one pass draws with (items 26 and 28).
 *
 * Each offset is a whole number of the device's alignment or `bindBufferRange` would refuse
 * it, so an offset this device cannot honour is refused by name here rather than dropped
 * silently. `validate` has already checked the offsets against core WebGPU's 256, which
 * every device's alignment divides, so this fires only where a device reports a coarser one.
 */
function numbersOf(frame: FrameGraph, pass: RenderPassSpec, alignment: number): DrawNumbers {
  const offsets = pass.draws.map((draw) => draw.perDraw ?? 0);
  for (const offset of offsets) {
    if (offset % alignment !== 0) {
      throw new Error(
        `the frame for "${frame.id}" reads a per-draw slice at offset ${offset}, which this device's ${alignment}-byte alignment does not allow`
      );
    }
  }
  return {
    vertices: pass.draws.map((draw) => ('vertices' in draw ? draw.vertices : 0)),
    instances: pass.draws.map((draw) => ('instances' in draw ? draw.instances : undefined)),
    ranges: pass.draws.map((draw) => ('range' in draw ? draw.range : undefined)),
    offsets,
  };
}

/** Has passes already planned draw with another frame's numbers. Every pass is read before
 * any is changed, so a frame refused here leaves the last one as it was. */
export function takeNumbers(plans: PassPlan[], frame: FrameGraph, alignment: number): void {
  const taken = frame.passes.map((pass) => numbersOf(frame, pass as RenderPassSpec, alignment));
  for (const [index, numbers] of taken.entries()) {
    const plan = plans[index]!;
    Object.assign(plan, numbers);
    // How much geometry there is comes with its contents (item 35 step 5).
    const spec = frame.pipelines[indexOf(frame.passes[index]!.pipeline)] as RenderPipelineSpec;
    const vertices = spec.geometry === undefined ? undefined : resourceOf(frame, spec.geometry);
    if (!plan.geometry || vertices?.kind !== 'vertices') continue;
    plan.geometry.vertexCount = vertices.count;
    const indices = vertices.indices === undefined ? undefined : resourceOf(frame, vertices.indices);
    if (plan.geometry.index && indices?.kind === 'indices') plan.geometry.index.count = indices.count;
  }
}

/** One pass resolved, with the program it was resolved from. */
function planPass(parts: PassParts, pass: RenderPassSpec, spec: RenderPipelineSpec, targetLimit: number): { plan: PassPlan; linked: LinkedProgram } {
  const { frame, state, blocks } = parts;
  const geometryHandle = geometryDrawn(frame, pass, spec);
  const linked = parts.link(spec);
  // The colours this pass writes, in the fragment stage's output order: the
  // textures it draws into, or the frame the reader sees where it names none
  // (item 46). More than the device draws to at once is refused by name with
  // the ceiling it broke, rather than every colour past the first being
  // thrown away, which draws and is wrong (item 47).
  const colour = pass.colour ?? [];
  const wanted = Math.max(colour.length, spec.targets?.length ?? 0);
  if (wanted > targetLimit) {
    throw new Error(
      `the frame for "${frame.id}" writes ${wanted} colours at once, and this device draws to ${targetLimit}`
    );
  }
  const sampled = samplesOf(parts, spec, linked.program);
  const targets = colour.map((attachment) => ({ resource: attachment.resource, clear: attachment.clear, resolve: attachment.resolve }));
  const ownFbos = ownFramebuffers(parts, pass, targets);
  const depth = depthOf(parts, pass, spec, targets, ownFbos);
  const plan: PassPlan = {
    program: linked.program,
    loose: linked.loose,
    attribute: linked.attribute,
    ...numbersOf(frame, pass, parts.perDrawAlignment),
    targets,
    ownFbos,
    sampled,
    depth,
    perDraw: perDrawOf(parts, spec),
    // Each read-only storage buffer resolved to its GL buffer and the point
    // `resolveBlocks` bound its uniform-block form to at compile — the same points
    // `storageBindings` derives here, so the two steps agree.
    storage: storageBindings(spec, frame).map((storage) => ({
      buffer: blocks.get(storage.resource) as WebGLBuffer,
      point: storage.tag.point,
    })),
    // The vertex buffer of the shader's own geometry, built once and shared by
    // two passes drawing one primitive; null for a fullscreen corners pass.
    geometry: geometryHandle === undefined ? null : parts.geometryOf(geometryHandle),
    // The blend the pipeline's first target names. Every target of one pass
    // carries the same blend here by construction: two that differ imply
    // `per-target-blend`, which this backend has not got, so `refusal` has
    // already turned such a frame away.
    blend: state.blendOf(spec),
    cull: state.cullOf(spec),
    clockwise: spec.frontFace === 'cw',
    // The rectangle this pass may write into, carried in the top-left origin
    // it is declared in; `drawGL2Frame` owns the flip to this API's
    // bottom-left one (item 16). It is the pass's own rather than the
    // pipeline's, so it reads off `pass` and not `spec`.
    scissor: pass.scissor ?? null,
  };
  return { plan, linked };
}

/**
 * Every pass of a frame resolved, in the frame's order, and the one uniform block they
 * share: the first a pipeline reports, or null where none has it. Every pipeline shares
 * the frame's one block, so its members sit alike.
 */
export function planPasses(parts: PassParts): { plans: PassPlan[]; block: Block | null } {
  const { gl, frame } = parts;
  const plans: PassPlan[] = [];
  let block: Block | null = null;
  // The most colour attachments this device draws to at once — the smaller of
  // the two ceilings that bound it, since drawing to N attachments needs both N
  // draw buffers and N colour attachment points. A pass writing more than this
  // is refused by name with the ceiling it broke (item 47); a single-attachment
  // or canvas pass never approaches it. Read here rather than cached so a device
  // reporting a lower ceiling than the specification's floor is honoured.
  const targetLimit = Math.min(
    gl.getParameter(gl.MAX_DRAW_BUFFERS) as number,
    gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) as number
  );
  for (const pass of frame.passes) {
    const spec = frame.pipelines[indexOf(pass.pipeline)];
    if (!spec) throw new Error(`the frame for "${frame.id}" describes no pass this backend can draw`);
    // Compute is the reason WebGPU is here, so it is refused by name rather
    // than approximated. The pipeline is asked as well as the pass, because a
    // pass reading as a draw while naming a compute pipeline would otherwise
    // reach the compiler as a program with no vertex half.
    if (spec.kind === 'compute' || !isRenderPass(pass)) {
      throw new Error(`the frame for "${frame.id}" runs compute work, and WebGL 2 has no compute stage`);
    }
    const { plan, linked } = planPass(parts, pass, spec, targetLimit);
    if (linked.layout && !block) block = { layout: linked.layout, size: linked.size };
    plans.push(plan);
  }
  return { plans, block };
}
