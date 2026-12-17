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
  UniformSlot,
  VertexResource,
} from '../graph/types.js';
import { isRenderPass } from '../graph/types.js';
import type { VertexHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { frameOf } from '../toy/frame.js';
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

/**
 * The seam: a build-time frame filled onto the new path in one place.
 *
 * A build-time `FrameGraph` is the shape a producer hands over — it names its
 * modules rather than carrying their text, and says nothing about a device.
 * The new path of Stage 1 (RoadToPureEngine.md §15)
 * is `submit/`: a graph becomes a plan here and then commands in
 * [execute.ts](execute.ts). Between the two sits exactly one translation —
 * `frameOf`, which fills a description's documents with the text a loader fetched
 * and its generated resources with their bytes, producing the `FrameGraph` graph
 * `planFramePasses` reads. This function is that translation named as the seam, so
 * a caller holding a description reaches the new path with one call and nothing
 * above the seam has to know how a graph is shaped or how a plan is built.
 *
 * It composes the two existing pure steps rather than restating either: `frameOf`
 * owns the description-to-graph refusals (a document with no text, a repeated
 * name, a generated picture with no bytes) and `planFramePasses` owns the
 * graph-to-plan ones. Keeping it a composition is the whole point of a seam — the
 * translation lives once, and the passes are planned once, and this only says
 * where a description enters.
 *
 * `geometryOf` stays the caller's, resolved against the resident lifetime the
 * backend owns, because a plan reads which vertices a draw walks and the arena is
 * what holds them. A fullscreen frame draws its backend's own corners and never
 * asks for it, so the corpus reaches the new path through here touching no device.
 *
 * the pre-0.3.0 queue's item 15 has since removed the fused
 * `createProgram` — each lifetime now reaches its own module and no method both
 * allocates resources and compiles pipelines — but it did so without routing a
 * runtime draw through this seam: a backend receives an already-filled
 * `FrameGraph` and plans it with `planFramePasses` directly, never holding a
 * build-time frame to feed here. This composition waits for the caller that does
 * hold one, the `submit(graph)` model of items 26 to 29; see item 15's
 * JOURNAL.md row.
 */
export function planFromDescription(
  id: string,
  description: FrameGraph,
  texts: Record<string, string>,
  geometryOf: (handle: VertexHandle) => DrawnGeometry,
  extras: {
    block?: UniformSlot[];
    constants?: Record<string, number>;
    generated?: Map<number, Uint8Array<ArrayBuffer>>;
  } = {}
): FramePlan {
  const frame = frameOf(id, description, texts, extras.block, extras.constants, extras.generated);
  return planFramePasses(frame, geometryOf);
}
