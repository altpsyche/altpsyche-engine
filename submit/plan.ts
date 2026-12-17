/**
 * The first half of the executor: a graph read into the plan the command loop
 * replays. Nothing here touches a device, which is the whole reason it is its own
 * file — a graph becomes a plan by arithmetic and lookup alone, and the plan is
 * what [execute.ts](execute.ts) turns into commands on the card.
 *
 * This is `submit/`'s share of RoadToPureEngine.md
 * §5's per-frame lifetime: which passes run, which draws, which attachments each
 * opens with. It reads from the graph (`frame`) and from the resident lifetime
 * only through `geometryOf`, which the backend hands in already resolved, so this
 * file allocates nothing and compiles nothing. It lived inside the WebGPU
 * backend's `createProgram` until the pre-0.3.0 queue's item 13 split
 * the executor out; the code is unchanged by the move, which is why the twelve
 * trace presets still agree call for call.
 */
import type {
  IndexResource,
  RenderPassSpec,
  RenderPipelineSpec,
  FrameGraph,
  VertexResource,
} from '../graph/types.js';
import { isRenderPass } from '../graph/types.js';
import type { VertexHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { validate } from '../graph/validate.js';

/** The geometry one pipeline reads and the indices that order it, looked up where
 * a pipeline is made and where a pass is planned so the two agree on which
 * vertices a draw walks. */
export type DrawnGeometry = { vertices: VertexResource; ordered: IndexResource | undefined };

/** One frame's passes read into the shape the draw loop replays: the pass, the
 * pipeline it names, the geometry it binds and the attachments it opens with.
 * Held as its own name because a program keeps it in a variable a runtime pass
 * change reassigns rather than in a const built once. */
export type FramePlan = ReturnType<typeof planFramePasses>;

/** One entry of the plan: everything the command loop needs about a single pass
 * without a lookup of its own. */
export type PlannedPass = FramePlan[number];

/** The passes the frame draws, read once here into the shape the draw loop
 * replays every frame, so the loop that submits the frame does no lookups of its own.
 *
 * Nothing here touches the card and nothing here refuses a graph. `validate` is called
 * first and holds every rule about a description, the ones about a pass's attachments
 * among them (item 31 step 2): they used to be written here, which is reached from
 * the WebGPU backend alone, so a frame WebGPU refused by name WebGL 2 drew. */
export function planFramePasses(frame: FrameGraph, geometryOf: (handle: VertexHandle) => DrawnGeometry) {
  validate(frame);

  /** Where one pass keeps the depth of what it draws, and which halves the format of
   * it has, since a clear is only said of a half that is there. */
  const depthOf = (pass: RenderPassSpec, spec: RenderPipelineSpec) => {
    if (!pass.depth || !spec.depth) return undefined;
    return {
      handle: pass.depth.resource,
      clear: pass.depth.clear,
      stencilClear: pass.depth.stencilClear,
      depthHalf: spec.depth.format.startsWith('depth'),
      stencilHalf: spec.depth.format.includes('stencil'),
    };
  };

  return frame.passes.map((pass) => {
    const spec = frame.pipelines[indexOf(pass.pipeline)]!;
    if (!isRenderPass(pass) || spec.kind !== 'render') {
      return { pass, spec, drawn: undefined, depth: undefined, colour: undefined };
    }
    // The draws of one pass all read the pass's one pipeline (item 33 lifts that), so
    // the geometry is resolved once for the pass where its pipeline names any. An
    // instances-only or indexed-indirect draw walks it and a corners draw ignores it.
    return {
      pass,
      spec,
      drawn: spec.geometry === undefined ? undefined : geometryOf(spec.geometry),
      depth: depthOf(pass, spec),
      colour: pass.colour?.map(({ resource, clear, resolve }) => ({ handle: resource, clear, resolve })),
    };
  });
}
