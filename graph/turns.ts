/**
 * Which resource a handle means on one turn of a frame that swaps (item 25 step 1).
 *
 * A pair trades places every frame, so a graph that swaps has two turns and draws on
 * them alternately. Everything that has to follow the trade asks here: what a pass binds
 * and attaches, what is presented, what has to be stored for the next frame, and which
 * two passes cannot share a render pass.
 *
 * What a pair may be is `graph/validate.ts`'s, and this reads a pair it would refuse
 * without complaint, since a backend may ask before it has validated.
 */
import { indexOf } from './handles.js';
import type { FrameGraph } from './types.js';

export interface Turns {
  /** 2 for a graph with a pair, and 1 for every other. */
  count: 1 | 2;
  /** The index a resource trades places with, or undefined where it stays put. */
  partner(index: number): number | undefined;
  /** The index a resource stands for on a turn, which is its own on turn 0. */
  at(index: number, turn: number): number;
}

export function turnsOf(frame: Pick<FrameGraph, 'swap'>): Turns {
  const partners = new Map<number, number>();
  for (const [one, other] of frame.swap ?? []) {
    partners.set(indexOf(one), indexOf(other));
    partners.set(indexOf(other), indexOf(one));
  }
  return {
    count: partners.size > 0 ? 2 : 1,
    partner: (index) => partners.get(index),
    at: (index, turn) => (turn === 1 ? (partners.get(index) ?? index) : index),
  };
}
