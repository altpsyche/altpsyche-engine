/**
 * The order a frame's passes run in, where some of them run more than once (item 26).
 *
 * `cost` and both backends walk `passOrder`, and what an attachment has to keep is worked
 * out round the same run, so none of them can disagree about what a repeat does. With
 * nothing repeated the order is the list.
 *
 * What a run may be is `graph/validate.ts`'s.
 */
import type { FrameGraph, PassRepeat, UniformValue } from './types.js';

type Repeating = Pick<FrameGraph, 'id' | 'passes' | 'repeat'>;

/** One pass of the frame as it runs. */
export interface PassStep {
  /** Which pass, by its index in `passes`. */
  pass: number;
  /** Whether the run it is in goes round again after this time. False for the last time
   * round, and for a pass in no run. */
  again: boolean;
}

/** The run a pass is in, or undefined for one that runs once. */
export function runOf(frame: Pick<FrameGraph, 'repeat'>, pass: number): PassRepeat | undefined {
  return frame.repeat?.find((run) => run.from <= pass && pass <= run.to);
}

/**
 * How many times each run goes round, in the order the frame lists them.
 *
 * A fed count is rounded down and held between 0 and the run's `max`. One that is no
 * finite number is refused, since a `NaN` would skip the run and say nothing. `absent` is
 * what a name the feed leaves out comes to: a frame being drawn takes the run's `default`,
 * and a price takes its `max`.
 */
export function repeatCounts(
  frame: Repeating,
  feed: Record<string, UniformValue>,
  absent: 'default' | 'max' = 'default'
): number[] {
  return (frame.repeat ?? []).map(({ from, to, count }) => {
    if (typeof count === 'number') return count;
    const value = feed[count.uniform] ?? count[absent];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new RangeError(
        `the frame for "${frame.id}" repeats passes ${from} to ${to} as many times as "${count.uniform}" says, and was fed ${value}, which is no finite number`
      );
    }
    return Math.min(Math.max(Math.floor(value), 0), count.max);
  });
}

/** Every pass of one frame in the order it runs, `counts` being what `repeatCounts` gave. */
export function* passOrder(frame: Repeating, counts: readonly number[]): Generator<PassStep> {
  for (let pass = 0; pass < frame.passes.length; pass++) {
    const run = runOf(frame, pass);
    if (!run) {
      yield { pass, again: false };
      continue;
    }
    const count = counts[frame.repeat!.indexOf(run)]!;
    for (let round = 1; round <= count; round++) {
      for (let member = run.from; member <= run.to; member++) yield { pass: member, again: round < count };
    }
    pass = run.to;
  }
}
