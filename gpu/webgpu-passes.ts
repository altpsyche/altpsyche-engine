/**
 * A frame's passes as the executor replays them, every name already looked up (item 36
 * step 2).
 *
 * The bundles and the runs are made when the program is, and again when a resize remakes a
 * texture, so `submit/execute.ts` reads objects and never an index.
 */
import type { DrawSpec, FrameGraph, RenderPassSpec, RenderPipelineSpec } from '../graph/types.js';
import { drawsIndirectly, groupsIndirectly, isRenderPass, perDrawBinding } from '../graph/types.js';
import { indexOf } from '../graph/handles.js';
import { frameStores, mergeGroups } from '../graph/attachments.js';
import type { PassStore } from '../graph/attachments.js';
import { passOrder } from '../graph/repeats.js';
import type { Turns } from '../graph/turns.js';
import type { DrawnGeometry, FramePlan, PlannedPass } from '../submit/plan.js';
import { issueDraws } from '../submit/execute.js';
import type { ResolvedGeometry, ResolvedRun } from '../submit/execute.js';
import { FORMAT } from './webgpu-pipelines.js';
import type { BindGroups, WiredPipeline } from './webgpu-pipelines.js';
import type { QuerySets } from './webgpu-resources.js';

/** Everything a pass may name, made already. */
export interface PassParts extends QuerySets {
  device: GPUDevice;
  frame: FrameGraph;
  plan: FramePlan;
  pipelines: WiredPipeline[];
  groups: BindGroups['byTurn'];
  buffers: Map<number, GPUBuffer>;
  textures: Map<number, GPUTexture>;
  turns: Turns;
}

/** One turn of the frame: what it runs, and the texture its picture ends up in where that is
 * one of the frame's own. */
interface ResolvedTurn {
  runs: ResolvedRun[];
  picture: GPUTexture | undefined;
}

/** The bundles of one turn, by the index of the pass each replays. */
type Bundles = Map<number, GPURenderBundle>;

export interface FramePasses {
  /** Plans another frame of the same program, whose draws have other numbers. It comes
   * before `record`. */
  take(frame: FrameGraph, plan: FramePlan): void;
  /** Records the draws of every pass that can be replayed again, against the groups as they
   * now stand. */
  record(): void;
  /** Looks every pass's resources up again. It comes after `record`, whose bundles it
   * carries. */
  resolve(): void;
  /** What one frame runs on a turn, with each repeated run in as often as `counts` says. */
  on(turn: number, counts: number[]): ResolvedTurn;
}

export function framePasses(made: PassParts): FramePasses {
  // What the passes are planned from now, which is the frame last handed over.
  let parts = made;
  let bundles: Bundles[] = [];

  // The passes resolved to the resources they draw with, one list per turn.
  // This is where item 16 moves the frame loop off names: `submit/`'s executor
  // reads objects rather than looking a name up in a map every frame, so this
  // holds the pipelines, bind groups, attachment textures and query sets
  // already resolved and already turned for each swap. It is rebuilt where
  // the bundles are, after a resize remakes the textures, because that changes
  // what a name resolves to.
  let resolved: ResolvedTurn[] = [];

  // The same list for a time round a repeated run that another follows, which keeps
  // what the last time throws away (item 26). Empty where nothing repeats. `heads` says
  // which entry of either list a pass opens, for a pass that opens one.
  let resolvedAgain: ResolvedTurn[] = [];
  let heads = new Map<number, number>();

  return {
    take(frame, plan) {
      parts = { ...parts, frame, plan };
    },

    record() {
      bundles = parts.groups.map((_, turn) => recordBundles(parts, turn));
    },

    resolve() {
      // Which attachments store and which consecutive passes merge are facts about the
      // passes alone, so they are decided once here, off names, and turned into resolved
      // flags and grouped runs below (item 1). Both are turn-independent: a swap moves
      // which texture a name resolves to, not whether the name is read again
      // or whether two passes share a render pass.
      const { frame } = parts;
      const merged = mergeGroups(frame);
      heads = new Map(merged.map((group, entry) => [group[0]!, entry]));
      const resolveWith = (stores: PassStore[]) =>
        parts.groups.map((_, turn) => resolveTurn(parts, turn, bundles[turn] ?? new Map(), stores, merged));
      resolved = resolveWith(frameStores(frame));
      resolvedAgain = frame.repeat ? resolveWith(frameStores(frame, true)) : [];
    },

    on(turn, counts) {
      const { frame } = parts;
      const last = resolved[turn]!;
      if (!frame.repeat) return last;
      const again = resolvedAgain[turn]!.runs;
      const runs: ResolvedRun[] = [];
      for (const step of passOrder(frame, counts)) {
        const head = heads.get(step.pass);
        if (head !== undefined) runs.push((step.again ? again : last.runs)[head]!);
      }
      return { runs, picture: last.picture };
    },
  };
}

/** The pipeline a pass names and the groups it is bound with on a turn. */
function drawnWith({ pipelines, groups }: PassParts, { pass }: PlannedPass, turn: number) {
  const pipe = indexOf(pass.pipeline);
  const pipeline = pipelines[pipe]?.pipeline;
  const bands = groups[turn]?.get(pipe);
  if (!pipeline || !bands) throw new Error(`the frame names a pipeline ${pipe} it does not carry`);
  return { pipe, pipeline, bands };
}

/** The geometry an inline draw or a bundle walks, resolved from the
 * description's resources to the buffers the arena holds. Looked up here, at
 * build and resize, rather than every frame: this is item 16 moving
 * `submit/`'s executor off names. The plan carries the resolved resource
 * objects (`DrawnGeometry`), so which buffer each is comes off its index in
 * `frame.resources` — the same index `buffers` is keyed by (item 87). The
 * count and format travel with the buffers so the loop that draws needs no
 * resource of the description in hand. */
const drawGeometry = ({ frame, buffers }: PassParts, drawn: DrawnGeometry | undefined): ResolvedGeometry | undefined =>
  drawn === undefined
    ? undefined
    : {
        vertexBuffer: buffers.get(frame.resources.indexOf(drawn.vertices)) as GPUBuffer,
        vertexCount: drawn.vertices.count,
        index:
          drawn.ordered === undefined
            ? undefined
            : {
                buffer: buffers.get(frame.resources.indexOf(drawn.ordered)) as GPUBuffer,
                format: drawn.ordered.format,
                count: drawn.ordered.count,
              },
      };

/** The buffer an indirect draw reads its counts from, resolved to the object
 * once rather than looked up by handle at each frame. Absent for a draw whose
 * count this side already holds. */
const drawIndirect = ({ buffers }: PassParts, draw: DrawSpec): GPUBuffer | undefined =>
  drawsIndirectly(draw) ? (buffers.get(indexOf(draw.indirect)) as GPUBuffer) : undefined;

/** A render pass whose draws never change between frames, which is every one
 * that does not count its own samples: an occlusion query wraps the draw on
 * the pass rather than in the bundle, so a pass carrying one keeps drawing
 * inline. A compute pass records nothing here either, since a bundle holds
 * render work alone. */
const isBundled = (run: PlannedPass) =>
  isRenderPass(run.pass) && run.spec.kind === 'render' && run.pass.visible === undefined;

/** The draws of every bundled pass, recorded once per turn rather than
 * re-issued every frame. A bundle holds the bind groups it was recorded
 * with, so a swap that hands a pass the other half of a pair is a second
 * bundle, one per turn the way the groups are, and a resize that rebuilds
 * the groups rebuilds these against them. */
function recordBundles(parts: PassParts, turn: number): Bundles {
  const made: Bundles = new Map();
  parts.plan.forEach((run, index) => {
    if (!isBundled(run)) return;
    const spec = run.spec as RenderPipelineSpec;
    const { pipe, pipeline, bands } = drawnWith(parts, run, turn);
    const label = `pipeline${pipe}-bundle-${turn}`;
    const encoder = parts.device.createRenderBundleEncoder({
      label,
      colorFormats: run.colour ? (spec.targets ?? []).map((target) => target.format) : [FORMAT],
      ...(run.depth && spec.depth ? { depthStencilFormat: spec.depth.format } : {}),
      ...(spec.samples ? { sampleCount: spec.samples } : {}),
    });
    const draws = (run.pass as RenderPassSpec).draws;
    // The per-draw group is set inside the bundle too, once per draw with
    // its offset, so a bundled pass slices its per-draw buffer the same
    // way an inline one does (item 27).
    issueDraws(
      encoder,
      pipeline as GPURenderPipeline,
      bands,
      drawGeometry(parts, run.drawn),
      draws.map((draw) => drawIndirect(parts, draw)),
      draws,
      perDrawBinding(spec)?.group
    );
    made.set(index, encoder.finish({ label }));
  });
  return made;
}

/** Every pass resolved to the resources it draws with, one list per turn, so
 * the executor reads objects rather than looking a name up in a map every
 * frame. It is the whole of item 16 on the WebGPU side: a name becomes a
 * pipeline, a bind group, a texture or a query set here — once per build
 * and per resize — and turned for each swap, so the frame loop in
 * [submit/execute.ts](../submit/execute.ts) carries none. Rebuilt exactly
 * where the bundles are, because both depend on what a name resolves to and a
 * resize moves that. */
function resolveTurn(parts: PassParts, turn: number, bundles: Bundles, stores: PassStore[], merged: number[][]): ResolvedTurn {
  const runs = parts.plan.map((run, index) => resolveRun(parts, run, turn, bundles.get(index), stores[index]!));
  const shown = parts.frame.present;
  return {
    runs: merged.map((group) => mergeRuns(group, runs, stores)),
    picture: shown === undefined ? undefined : textureOn(parts, indexOf(shown), turn),
  };
}

/** The texture an index means on a turn. */
const textureOn = ({ textures, turns }: PassParts, index: number, turn: number): GPUTexture =>
  textures.get(turns.at(index, turn)) as GPUTexture;

/** One pass with everything it names looked up, as it stands on one turn. */
function resolveRun(
  parts: PassParts,
  run: PlannedPass,
  turn: number,
  bundle: GPURenderBundle | undefined,
  kept: PassStore
): ResolvedRun {
  const { buffers, times, counting, textures } = parts;
  const { pass, spec, drawn, depth, colour } = run;
  const { pipeline, bands } = drawnWith(parts, run, turn);
  const render = isRenderPass(pass) && spec.kind === 'render';
  const timesSet = pass.timed === undefined ? undefined : times.get(indexOf(pass.timed));
  const timedInto =
    pass.timed !== undefined && timesSet ? (buffers.get(indexOf(pass.timed)) as GPUBuffer) : undefined;
  const visible = isRenderPass(pass) ? pass.visible : undefined;
  const countingSet = visible === undefined ? undefined : counting.get(indexOf(visible));
  const visibleInto =
    visible !== undefined && countingSet ? (buffers.get(indexOf(visible)) as GPUBuffer) : undefined;

  let dispatch: ResolvedRun['dispatch'];
  if (!isRenderPass(pass) && spec.kind === 'compute') {
    // The group count is the producer's, worked out from the size it
    // had (item 72): `groups` is either the count itself or a buffer
    // to read it from, so nothing here derives it from the frame size.
    dispatch = groupsIndirectly(pass.groups)
      ? { indirect: buffers.get(indexOf(pass.groups.indirect)) as GPUBuffer }
      : { blocks: pass.groups };
  }

  const draws = isRenderPass(pass) ? pass.draws : undefined;
  return {
    kind: render ? 'render' : 'compute',
    pipeline,
    bands,
    // Wrapped as a list so a merged group can replay several bundles
    // in one render pass; an inline or compute run carries none.
    bundle: bundle === undefined ? undefined : [bundle],
    timesSet,
    timedInto,
    countingSet,
    visibleInto,
    dispatch,
    colour:
      colour === undefined
        ? undefined
        : colour.map((attachment, at) => ({
            texture: textureOn(parts, indexOf(attachment.handle), turn),
            resolveInto:
              attachment.resolve === undefined ? undefined : textureOn(parts, indexOf(attachment.resolve), turn),
            clear: attachment.clear,
            store: kept.colour[at] ?? true,
          })),
    depth:
      depth === undefined
        ? undefined
        : {
            texture: textures.get(indexOf(depth.handle)) as GPUTexture,
            clear: depth.clear,
            stencilClear: depth.stencilClear,
            depthHalf: depth.depthHalf,
            stencilHalf: depth.stencilHalf,
            storeDepth: kept.depth,
            storeStencil: kept.stencil,
          },
    geometry: render ? drawGeometry(parts, drawn) : undefined,
    indirects: draws?.map((draw) => drawIndirect(parts, draw)),
    draws,
    // Which group the executor re-sets per draw with the draw's offset,
    // resolved from the pipeline once here rather than found again in
    // the loop (item 27). Absent where the pipeline binds no slice.
    perDrawBand: render ? perDrawBinding(spec)?.group : undefined,
    // Which mode the pass draws under, not merely whether it draws
    // under one: the reference belongs to the mode (item 2), so the
    // executor needs the name to know what to set.
    stencil: isRenderPass(pass) && spec.kind === 'render' ? spec.depth?.stencil : undefined,
    // The rectangle the pass may write into, carried through as declared
    // (item 16). It is the pass's own rather than the pipeline's, so it
    // reads off `pass` and not `spec`.
    scissor: isRenderPass(pass) ? pass.scissor : undefined,
  };
}

/** Folds the consecutive passes a group names into one render pass. The
 * group's first run opens the pass — its load ops and its attachment
 * textures — and the last run decides the store ops, since a store is
 * about what is read after the whole group; the bundles of every
 * member replay in order. A group of one is left as it stands. */
function mergeRuns(group: number[], runs: ResolvedRun[], stores: PassStore[]): ResolvedRun {
  const first = runs[group[0] as number] as ResolvedRun;
  if (group.length === 1) return first;
  const lastKept = stores[group[group.length - 1] as number]!;
  return {
    ...first,
    bundle: group.flatMap((index) => runs[index]?.bundle ?? []),
    colour: first.colour?.map((attachment, at) => ({ ...attachment, store: lastKept.colour[at] ?? true })),
    depth:
      first.depth === undefined
        ? undefined
        : { ...first.depth, storeDepth: lastKept.depth, storeStencil: lastKept.stencil },
  };
}
