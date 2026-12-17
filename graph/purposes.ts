/**
 * What each buffer of a frame is for (item 36 step 1).
 *
 * A buffer says how long it is and not what it is for: that is in the passes and the
 * pipelines that name it. Both backends build a buffer by what is worked out here, and
 * `validate` and `pastLimits` judge one by it. Each backend used to work it out alone, and
 * so they came to disagree: WebGL 2 took a buffer only `timed` named for one it could not
 * keep, and threw on a frame `refusal` had passed.
 *
 * A buffer may be in several of these or in none. Each is in the order the frame names
 * them, which is the order WebGL 2 makes its buffers in. What a device then does about a
 * purpose, a usage flag or a refusal, is its backend's.
 */
import type { BufferHandle } from './handles.js';
import { indexOf } from './handles.js';
import type { BindingSpec, FrameGraph, PassSpec, PipelineSpec, ResourceSpec } from './types.js';
import { drawsIndirectly, groupsIndirectly, isRenderPass, perDrawBinding } from './types.js';

/** Every buffer a frame puts to each use, by its index in `resources`. */
export interface BufferPurposes {
  /** Read one slice a draw, at the offset the draw names. */
  slices: Set<number>;
  /** Bound whole to a render pipeline. */
  drawnFrom: Set<number>;
  /** Holds the counts of an indirect draw or dispatch, with the bytes the longest of them
   * reads. */
  counts: Map<number, number>;
  /** Takes the two times a pass ran between. */
  times: Set<number>;
  /** Takes the samples a pass's draws got through. */
  samples: Set<number>;
}

/** The bindings of one pipeline that hand it the whole of a buffer, in the order it lists
 * them. A slice a draw is not one. */
export function wholeBuffers(spec: PipelineSpec, resources: readonly ResourceSpec[]): BindingSpec[] {
  return spec.bindings.filter(
    (at) => at.perDraw === undefined && resources[indexOf(at.resource)]?.kind === 'buffer'
  );
}

/** The buffers one pass reads its counts from. */
function countsOf(pass: PassSpec): BufferHandle[] {
  if (isRenderPass(pass)) return pass.draws.filter(drawsIndirectly).map((draw) => draw.indirect);
  return groupsIndirectly(pass.groups) ? [pass.groups.indirect] : [];
}

/** How many 32 bit numbers one indirect call of a pass reads: three group counts, or four
 * for a draw, or five for one ordered by indices. */
function wordsOf(pass: PassSpec, spec: PipelineSpec | undefined): number {
  if (!isRenderPass(pass)) return 3;
  return spec?.kind === 'render' && spec.geometry !== undefined ? 5 : 4;
}

export function bufferPurposes(frame: Pick<FrameGraph, 'resources' | 'pipelines' | 'passes'>): BufferPurposes {
  const found: BufferPurposes = {
    slices: new Set(),
    drawnFrom: new Set(),
    counts: new Map(),
    times: new Set(),
    samples: new Set(),
  };
  for (const spec of frame.pipelines) {
    const slice = perDrawBinding(spec);
    if (slice) found.slices.add(indexOf(slice.resource));
    if (spec.kind !== 'render') continue;
    for (const at of wholeBuffers(spec, frame.resources)) found.drawnFrom.add(indexOf(at.resource));
  }
  for (const pass of frame.passes) {
    if (pass.timed !== undefined) found.times.add(indexOf(pass.timed));
    if (isRenderPass(pass) && pass.visible !== undefined) found.samples.add(indexOf(pass.visible));
    const bytes = wordsOf(pass, frame.pipelines[indexOf(pass.pipeline)]) * 4;
    for (const handle of countsOf(pass)) {
      const index = indexOf(handle);
      found.counts.set(index, Math.max(found.counts.get(index) ?? 0, bytes));
    }
  }
  return found;
}
