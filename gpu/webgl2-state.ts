/**
 * What WebGL 2 keeps on the context rather than in a pipeline: the depth and stencil
 * tests, the blend, the culled face and the shape vertices step through, each from the
 * words a description uses (item 36 step 2).
 */
import type { FrameGraph, PipelineSpec, StencilMode } from '../graph/types.js';
import { STENCIL_STATES, isRenderPass } from '../graph/types.js';

/** The blend one pass draws under, in the card's own fields (item 11). One state
 * for the whole pass rather than one per target: WebGL 2 has a single blend state
 * for every draw buffer at once, and a pass whose targets name different blends
 * needs the `per-target-blend` capability this backend has not got. */
export interface PassPlanBlend {
  colour: { op: number; src: number; dst: number };
  alpha: { op: number; src: number; dst: number };
  constant?: [number, number, number, number];
}

/** The distances and the mask one pass tests against. `compare` is the card's own enum and
 * absent for a pass that only masks, and `stencil` is the mode a mask is marked or read
 * under (item 48). */
export interface DepthTest {
  compare?: number;
  write: boolean;
  stencil?: StencilMode;
}

/**
 * The GL draw mode a declared `topology` steps the vertices through (item 83),
 * so the WebGL 2 backend draws the shape the geometry declares rather than a
 * triangle list of whatever it was handed. WebGPU passes `topology` straight to
 * the pipeline (`primitive.topology`, [gpu/webgpu.ts](./webgpu.ts)); this is
 * WebGL 2's side of the same fact, and every member of `GPUPrimitiveTopology`
 * maps to one GL constant, so there is nothing this backend refuses here. The
 * `default` throws by name rather than silently drawing triangles, which is the
 * refusal the item allows for a topology this backend could not draw — a guard
 * that only fires if the union grows a member with no GL mode.
 */
export function modeOfTopology(gl: WebGL2RenderingContext, topology: GPUPrimitiveTopology, frameId: string | undefined, geometryIndex: number): number {
  switch (topology) {
    case 'point-list':
      return gl.POINTS;
    case 'line-list':
      return gl.LINES;
    case 'line-strip':
      return gl.LINE_STRIP;
    case 'triangle-list':
      return gl.TRIANGLES;
    case 'triangle-strip':
      return gl.TRIANGLE_STRIP;
    default:
      throw new Error(`the geometry ${geometryIndex} on "${frameId}" declares topology "${topology as string}", which this backend does not draw`);
  }
}

/** The fixed state of one context: a description's words as the card's enums, and the calls
 * that set them. */
export interface FixedState {
  compareOf(name: GPUCompareFunction): number;
  blendOf(spec: PipelineSpec): PassPlanBlend | null;
  cullOf(spec: PipelineSpec): number | null;
  setDepth(test: DepthTest | null): void;
  setBlend(blend: PassPlanBlend | null): void;
  setCull(face: number | null): void;
}

export function fixedState(gl: WebGL2RenderingContext): FixedState {
  // The comparison a depth test runs, by the name §8's `compare` gives it: a
  // fragment nearer than what is already there passes `less`, and so on. WebGPU
  // reads these names straight through; WebGL 2 wants the card's own enum.
  const COMPARE: Record<string, number> = {
    never: gl.NEVER,
    less: gl.LESS,
    equal: gl.EQUAL,
    'less-equal': gl.LEQUAL,
    greater: gl.GREATER,
    'not-equal': gl.NOTEQUAL,
    'greater-equal': gl.GEQUAL,
    always: gl.ALWAYS,
  };

  // What a stencil mode does to the mask, in the card's own enums, translated
  // from the one table in `graph/types.ts` that says what a mode means (item 2).
  // This backend kept its own copy of that meaning until then, with a comment
  // asserting the WebGPU backend's table agreed with it; the assertion was false
  // — the reference was `0xff` here and `1` there — and each backend being
  // self-consistent is why both drew the same picture and no gate could see it.
  // Only the enums are this file's business now, and `graph/` owns the meaning.
  const STENCIL_OP: Record<GPUStencilOperation, number> = {
    keep: gl.KEEP,
    zero: gl.ZERO,
    replace: gl.REPLACE,
    invert: gl.INVERT,
    'increment-clamp': gl.INCR,
    'decrement-clamp': gl.DECR,
    'increment-wrap': gl.INCR_WRAP,
    'decrement-wrap': gl.DECR_WRAP,
  };

  /** One face's state in the card's own enums. The two faces are translated
   * separately and spent through `stencilFuncSeparate` and `stencilOpSeparate`,
   * because `count` gives the front and the back opposite operations and the
   * single-face `stencilFunc` and `stencilOp` set both at once. */
  const stencilFace = (face: GPUStencilFaceState): { func: number; fail: number; zfail: number; zpass: number } => ({
    func: COMPARE[face.compare ?? 'always'] as number,
    fail: STENCIL_OP[face.failOp ?? 'keep'] as number,
    zfail: STENCIL_OP[face.depthFailOp ?? 'keep'] as number,
    zpass: STENCIL_OP[face.passOp ?? 'keep'] as number,
  });

  /**
   * `GPUBlendState` in the card's own fields (item 11).
   *
   * **This backend applied no blend at all until item 11**, and could always have
   * done so: `blendFuncSeparate`, `blendEquationSeparate` and `blendColor` are core
   * WebGL 2. The word `blend` appeared nowhere in this file, so a pipeline naming
   * `targets[].blend` drew it on WebGPU and drew it unblended here, with nothing in
   * the data saying the two differed and `refusal` returning null for both.
   *
   * The mapping is direct for every factor but the `src1` family, which reads a
   * fragment stage's second output and which GLSL ES 3.00 has none of. Those four
   * are the `dual-source-blend` capability instead, refused by name before a
   * pipeline is built, so nothing here has to have an answer for them.
   *
   * The two `undefined` arms are WebGPU's own defaults for a `GPUBlendComponent`:
   * `add` for the operation, `one` for the source factor and `zero` for the
   * destination. They are written out rather than left to the card, because a
   * component that names only its operation must still blend the way WebGPU says
   * and GL's own defaults are not the same numbers.
   */
  const BLEND_OP: Record<string, number> = {
    add: gl.FUNC_ADD,
    subtract: gl.FUNC_SUBTRACT,
    'reverse-subtract': gl.FUNC_REVERSE_SUBTRACT,
    min: gl.MIN,
    max: gl.MAX,
  };
  const BLEND_FACTOR: Record<string, number> = {
    zero: gl.ZERO,
    one: gl.ONE,
    src: gl.SRC_COLOR,
    'one-minus-src': gl.ONE_MINUS_SRC_COLOR,
    'src-alpha': gl.SRC_ALPHA,
    'one-minus-src-alpha': gl.ONE_MINUS_SRC_ALPHA,
    dst: gl.DST_COLOR,
    'one-minus-dst': gl.ONE_MINUS_DST_COLOR,
    'dst-alpha': gl.DST_ALPHA,
    'one-minus-dst-alpha': gl.ONE_MINUS_DST_ALPHA,
    'src-alpha-saturated': gl.SRC_ALPHA_SATURATE,
    constant: gl.CONSTANT_COLOR,
    'one-minus-constant': gl.ONE_MINUS_CONSTANT_COLOR,
  };
  /** One `GPUBlendComponent` as the three numbers a card takes, with WebGPU's own
   * defaults filled in for whatever the component left out. */
  const blendPart = (part: GPUBlendComponent | undefined) => ({
    op: BLEND_OP[part?.operation ?? 'add'] as number,
    src: BLEND_FACTOR[part?.srcFactor ?? 'one'] as number,
    dst: BLEND_FACTOR[part?.dstFactor ?? 'zero'] as number,
  });

  /** The blend one render pipeline draws under, or null where it names none. The
   * first target's, since a pass whose targets disagree needs `per-target-blend`
   * and is refused before it reaches here. A `constant` colour is carried only
   * where some factor actually reads one, so a card is not told a colour nothing
   * uses. */
  const blendOf = (spec: PipelineSpec): PassPlanBlend | null => {
    if (spec.kind !== 'render') return null;
    // A pass whose targets do not all draw under the same blend cannot be drawn
    // here, and this is the backstop rather than the load-bearing refusal: the
    // capability is `per-target-blend`, `refusal()` names it before any backend is
    // built, and `impliedCapabilities` reads it off the pipeline so a caller never
    // has to declare it. **A target naming no blend counts**, because a colour
    // written straight in is a different state from one mixed with what was there,
    // and `gl.enable(BLEND)` covers every draw buffer at once. Reached only by a
    // caller that took this backend directly and skipped `resolve`.
    const states = new Set((spec.targets ?? []).map((target) => JSON.stringify(target.blend ?? null)));
    if (states.size > 1) {
      throw new Error(
        `a pass draws its ${spec.targets!.length} colours under different blends, and WebGL 2 has one blend state for all of them`
      );
    }
    const blend = spec.targets?.find((target) => target.blend !== undefined)?.blend;
    if (!blend) return null;
    const reads = [blend.color?.srcFactor, blend.color?.dstFactor, blend.alpha?.srcFactor, blend.alpha?.dstFactor];
    const usesConstant = reads.some((factor) => factor === 'constant' || factor === 'one-minus-constant');
    return {
      colour: blendPart(blend.color),
      alpha: blendPart(blend.alpha),
      ...(usesConstant ? { constant: [0, 0, 0, 0] as [number, number, number, number] } : {}),
    };
  };

  /** The face one pipeline throws away, or null where it draws both (item 33). */
  const cullOf = (spec: PipelineSpec): number | null => {
    if (spec.kind !== 'render' || spec.cullMode === undefined || spec.cullMode === 'none') return null;
    return spec.cullMode === 'front' ? gl.FRONT : gl.BACK;
  };

  /** The depth and stencil test state a pass draws under (item 48), set every pass of a
   * depth frame because a real context leaks it between them: the depth test on with its
   * compare and write where the pipeline tests distances, the stencil test on with the
   * mode's func, ops and write mask where it masks, and each turned off where the pass
   * tests neither. */
  const setDepth = (test: DepthTest | null) => {
    if (test?.compare !== undefined) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(test.compare);
      gl.depthMask(test.write);
    } else {
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
    }
    if (test?.stencil !== undefined) {
      // Per face, since the specification's two face states are the
      // point of the counting modes (item 2): one `stencilFunc` and
      // one `stencilOp` set both faces at once and cannot express a
      // front that adds and a back that takes away.
      const state = STENCIL_STATES[test.stencil];
      const front = stencilFace(state.front);
      const back = stencilFace(state.back);
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFuncSeparate(gl.FRONT, front.func, state.reference, state.readMask);
      gl.stencilFuncSeparate(gl.BACK, back.func, state.reference, state.readMask);
      gl.stencilOpSeparate(gl.FRONT, front.fail, front.zfail, front.zpass);
      gl.stencilOpSeparate(gl.BACK, back.fail, back.zfail, back.zpass);
      gl.stencilMask(state.writeMask);
    } else {
      gl.disable(gl.STENCIL_TEST);
    }
  };

  /** The blend a pass draws under (item 11), set every pass for the same reason the depth
   * is: a pass that names none must turn it off rather than inherit whatever the last one
   * left on. */
  const setBlend = (blend: PassPlanBlend | null) => {
    if (blend) {
      gl.enable(gl.BLEND);
      gl.blendEquationSeparate(blend.colour.op, blend.alpha.op);
      gl.blendFuncSeparate(
        blend.colour.src,
        blend.colour.dst,
        blend.alpha.src,
        blend.alpha.dst
      );
      if (blend.constant) gl.blendColor(...blend.constant);
    } else {
      gl.disable(gl.BLEND);
    }
  };

  /** The face a pass throws away (item 33). One that names none turns the one before it
   * off, as a blend does. */
  const setCull = (face: number | null) => {
    if (face === null) gl.disable(gl.CULL_FACE);
    else {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(face);
    }
  };

  return { compareOf: (name) => COMPARE[name]!, blendOf, cullOf, setDepth, setBlend, setCull };
}

/**
 * Which state any pass of a frame names, asked once. State no pass names is never
 * touched, so a frame that draws nothing but corners makes no state call at all. State one
 * pass names is set for every pass, since the context keeps one of each rather than one a
 * pass, and the pass that does not name it has to turn it off.
 */
export interface NamedState {
  depth: boolean;
  /** Asked of the pipelines (item 11). */
  blend: boolean;
  cull: boolean;
  /** Whether any pipeline says which winding is its front. A frame where none does sets
   * its winding once (item 33). */
  winding: boolean;
  /** Asked of the passes, because a scissor is pass state (item 16). */
  scissor: boolean;
}

export function namedState(frame: FrameGraph, { blendOf, cullOf }: FixedState, depth: boolean): NamedState {
  return {
    depth,
    blend: frame.pipelines.some((spec) => blendOf(spec) !== null),
    cull: frame.pipelines.some((spec) => cullOf(spec) !== null),
    winding: frame.pipelines.some((spec) => spec.kind === 'render' && spec.frontFace !== undefined),
    scissor: frame.passes.some((pass) => isRenderPass(pass) && pass.scissor !== undefined),
  };
}
