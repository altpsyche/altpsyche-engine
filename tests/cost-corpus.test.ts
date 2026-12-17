import { describe, expect, it } from 'vitest';
import { cost } from '@altpsyche/engine';
import type { FrameCost } from '@altpsyche/engine';
import { CAPABILITY_FIXTURES } from '../fixtures/capability-fixtures';
import { corpusFrame } from './support/fixture';

/**
 * Every corpus preset carries an asserted `cost()` (item 23). Where
 * [tests/cost.test.ts](./cost.test.ts) pins the arithmetic on hand-built frames
 * — one field at a time, on a frame as small as that field needs — this pins the
 * whole metric on the frames the package actually measures itself against, so a
 * change that adds a pass, a pipeline switch, an attachment store or a transient
 * byte to any preset fails here until the number below is updated deliberately.
 * That is the load-bearing property of decision 9: the cost is asserted in CI, on
 * any machine, because it is a fact about a graph's structure rather than
 * anything a card does.
 *
 * The numbers are not a claim about any hardware. They are what `cost()` returns
 * for each preset's graph at the corpus size, produced by running `cost()` in the
 * node suite; a card never enters, and none of these figures is a timing.
 */

/** The size the corpus declares its uniforms at (`u_resolution` is [800, 600]
 * throughout `fixtures/capability-fixtures.ts`), so a frame-sized transient is
 * resolved against the same window the preset is authored for. */
const SIZE = { width: 800, height: 600 };

/**
 * The exact cost of every corpus preset at {@link SIZE}. One entry per preset,
 * every field spelled out, so a diff to a preset that changes what the card does
 * shows here as a diff to these numbers. A new preset with no entry fails the
 * coverage test below rather than passing silently uncounted.
 */
const EXPECTED: Record<string, FrameCost> = {
  'core-compute': {
    passes: 1,
    draws: 0,
    dispatches: 1,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 0,
    // The presented picture, frame-sized rgba8: 800 * 600 * 4.
    transientBytes: 1920000,
  },
  'core-texture': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    // The frame target, cleared and presented: one store, no load.
    attachmentStores: 1,
    // The grain texture is uploaded content, so it is resident, not transient.
    transientBytes: 0,
  },
  'core-state': {
    passes: 2,
    draws: 1,
    dispatches: 1,
    pipelineSwitches: 2,
    bindSwitches: 2,
    attachmentLoads: 0,
    attachmentStores: 1,
    // The write half of the ping-pong pair, 256 * 256 rgba8: 262144. The read
    // half carries the prior frame's contents, so it is resident.
    transientBytes: 1048576,
  },
  'core-geometry': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 1,
    transientBytes: 0,
  },
  'core-perdraw': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 1,
    // The copies buffer is uploaded content, so it is resident.
    transientBytes: 0,
  },
  'core-perdraw-uniform': {
    passes: 1,
    // One grid drawn three times over, each draw pointed at its own record by the
    // byte offset it names (item 85) — three draws, one pipeline they all share.
    draws: 3,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 1,
    // The slice buffer is uploaded content, so it is resident, and the grid draws
    // the frame the reader sees rather than a transient of its own.
    transientBytes: 0,
  },
  'core-scissor': {
    // Two passes, one draw each: the ground over the whole frame and the same sheet
    // clipped to a rectangle over it.
    //
    // **A scissor costs nothing here and that is the assertion** (item 16). It
    // changes which pixels a pass may write and none of the figures below — the pass
    // still runs, its draw is still issued, the same pipeline and resources are
    // bound, the attachment is still loaded and stored, and no transient changes
    // size. It does not even reduce shading, because a scissor discards a fragment
    // after it is shaded. A reading that started charging for one, or that started
    // treating a scissored pass as cheaper, would show up as this row changing.
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    // Both passes bind the one uniform block, so one bind across the two.
    bindSwitches: 1,
    // The second pass loads the picture the first left rather than clearing it,
    // which is what lets the ground show outside the rectangle.
    attachmentLoads: 1,
    attachmentStores: 2,
    transientBytes: 1920000,
  },
  'core-blend': {
    // Two passes, one draw each: the sheet underneath and the sheet blended over
    // it. A blend costs nothing here — it is pipeline state, not work the counter
    // counts — which is itself worth having asserted, since a reading that started
    // charging for one would show up as this row changing.
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    // Both passes bind the one uniform block, so one bind across the two.
    bindSwitches: 1,
    // The second pass loads the picture the first left, which is the whole point
    // of the preset: it blends against what is already there rather than clearing.
    attachmentLoads: 1,
    // The first stores the picture for the second to read, the second stores the
    // presented picture: two.
    attachmentStores: 2,
    // One frame-sized rgba8unorm picture: 800*600*4.
    transientBytes: 1920000,
  },
  'core-depth': {
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    // Both passes bind the same resources, so one bind across the two.
    bindSwitches: 1,
    // Second pass loads picture, distance and depth (none cleared): three.
    attachmentLoads: 3,
    // First pass stores picture, distance and depth for the second to read;
    // the second stores the presented picture. distance and depth discard
    // after the second, so 3 + 1 = 4.
    attachmentStores: 4,
    // picture + distance + depth, all frame-sized: 800*600*(4+4+4).
    transientBytes: 5760000,
  },
  'core-target': {
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    bindSwitches: 2,
    attachmentLoads: 0,
    // scene stored for the second pass to sample, then the frame target stored.
    attachmentStores: 2,
    // The scene attachment, frame-sized rgba8.
    transientBytes: 1920000,
  },
  'core-mips': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 1,
    // The grain texture is uploaded content, so it is resident.
    transientBytes: 0,
  },
  'core-multisample': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    // The resolve target is the only store; the four-sample source discards.
    attachmentStores: 1,
    // edges (four samples) + flat (one), both frame-sized rgba8:
    // 800*600*4*4 + 800*600*4.
    transientBytes: 9600000,
  },
  'core-multisample-depth': {
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    // Both pipelines bind the one uniform block and nothing else, so the bindings
    // never change between the two passes.
    bindSwitches: 1,
    // The second pass clears neither the colour nor the depth, keeping what the
    // first left: two loads.
    attachmentLoads: 2,
    // The first pass stores `edges` for the second to draw over, its average into
    // `flat`, and the depth for the second to test against: three. The second stores
    // its average and nothing else — nothing reads `edges` or the depth after it, so
    // both discard. Three and one.
    attachmentStores: 4,
    // edges (four samples) + flat (one) + depth (four samples), all frame-sized and
    // four bytes a pixel: 800*600*4*4 + 800*600*4 + 800*600*4*4. **The depth is
    // counted at its sample count like any other attachment**, which is the line of
    // `graph/cost.ts` item 21 found already believing in a multisampled depth that
    // one of the two backends would not build.
    transientBytes: 17280000,
  },
  'core-indirect': {
    passes: 3,
    draws: 1,
    dispatches: 2,
    pipelineSwitches: 3,
    bindSwitches: 3,
    attachmentLoads: 0,
    attachmentStores: 1,
    // blocks (12) + copies (16) + the ping-pong pair, 256*256 rgba8 twice:
    // 12 + 16 + 262144 * 2.
    transientBytes: 524316,
  },
  'core-pairs': {
    passes: 2,
    draws: 1,
    dispatches: 1,
    pipelineSwitches: 2,
    bindSwitches: 2,
    attachmentLoads: 0,
    attachmentStores: 1,
    // Two pairs, each priced at its own format: 16 * 16 rgba16float twice is
    // 2048 * 2, and 16 * 16 r32float twice is 1024 * 2. A pair priced at the
    // other pair's format would read 8192 or 4096.
    transientBytes: 6144,
  },
  'core-report': {
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    bindSwitches: 1,
    // Second pass loads picture and depth: two.
    attachmentLoads: 2,
    // First pass stores picture and depth for the second; second stores the
    // presented picture. depth discards after the second: 2 + 1 = 3.
    attachmentStores: 3,
    // picture + depth (both frame-sized) + took (16) + seen (8):
    // 800*600*(4+4) + 16 + 8.
    transientBytes: 3840024,
  },
  'core-stencil': {
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    bindSwitches: 1,
    // Second pass loads picture and the stencil mask: two.
    attachmentLoads: 2,
    // First pass stores picture and mask for the second; second stores the
    // presented picture. mask discards after the second: 2 + 1 = 3.
    attachmentStores: 3,
    // picture (frame-sized rgba8) + mask (frame-sized stencil8, one byte):
    // 800*600*4 + 800*600*1.
    transientBytes: 2400000,
  },
  'core-count': {
    passes: 2,
    draws: 2,
    dispatches: 0,
    pipelineSwitches: 2,
    bindSwitches: 1,
    // Second pass loads picture and the counter: two.
    attachmentLoads: 2,
    // First pass stores picture and mask for the second; second stores the
    // presented picture. mask discards after the second: 2 + 1 = 3.
    attachmentStores: 3,
    // picture (frame-sized rgba8) + mask (frame-sized stencil8, one byte):
    // 800*600*4 + 800*600*1. The counter costs exactly what a mask costs — a
    // counting mode is the same attachment read differently, which is why item 2
    // needed no new resource kind.
    transientBytes: 2400000,
  },
  'core-scene': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 1,
    transientBytes: 0,
  },
  'core-draw-list': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 1,
    // The models buffer is uploaded content, so it is resident.
    transientBytes: 0,
  },
  'core-material': {
    passes: 1,
    draws: 1,
    dispatches: 0,
    pipelineSwitches: 1,
    bindSwitches: 1,
    attachmentLoads: 0,
    attachmentStores: 1,
    // The objects buffer is uploaded content, so it is resident.
    transientBytes: 0,
  },
};

describe('the corpus costs', () => {
  it('has an asserted cost for every preset and no cost for a preset that left', () => {
    // Adding a preset with no EXPECTED entry, or leaving an entry for a preset
    // that was removed, fails here — so a new capability fixture cannot land
    // uncounted.
    expect(Object.keys(EXPECTED).sort()).toEqual(CAPABILITY_FIXTURES.map((one) => one.id).sort());
  });

  it.each(CAPABILITY_FIXTURES.map((one) => one.id))('%s costs exactly what decision 9 counts', (id: string) => {
    expect(cost(corpusFrame(id), SIZE)).toEqual(EXPECTED[id]);
  });
});
