/**
 * What of a frame a program is handed again at every draw, as against what it is made
 * from (item 35).
 *
 * A program is kept under a key, and a frame whose key it has is drawn with it. So what is
 * fed may not be in the key, and it has to reach the program before the draw, or the
 * program draws the frame it was built from. The key is `pipeline/cache.ts`'s and the
 * feeding is each backend's, and both ask here so that neither can leave out what the
 * other relies on.
 */
import { turnsOf } from './turns.js';
import type { DrawSpec, FrameGraph, PassSpec } from './types.js';
import { drawsCorners, drawsIndirectly, isRenderPass } from './types.js';

/**
 * The textures whose contents are fed, by their index in `resources`: the ones a frame
 * only samples.
 *
 * **Contents a pass goes on to change are what the program starts from, and stay in the
 * key.** A texture that trades places, or that a pass writes, holds what earlier frames
 * made of it. Writing new contents over that would start it again halfway through, and in
 * a pair over whichever half the turn had reached, so different contents there are a
 * different program. Such contents are a seed, which a caller sets once and does not move
 * every frame.
 *
 * **To reverse**: answer every texture with contents, and have `refill` start the pair
 * again. **What would change the answer**: a caller that reseeds a pair often enough for
 * the key to cost it something.
 */
export function fedTextures(frame: Pick<FrameGraph, 'resources' | 'swap'>): Set<number> {
  const turns = turnsOf(frame);
  const fed = new Set<number>();
  for (const [index, resource] of frame.resources.entries()) {
    if (resource.kind !== 'texture' || !resource.data) continue;
    if (turns.partner(index) === undefined && resource.use.every((use) => use === 'sample')) fed.add(index);
  }
  return fed;
}

/** What kind of draw one is, which is what a program is made for: a corners draw, a draw of
 * the pipeline's geometry, or one whose counts are in a buffer, and then which. */
const formOf = (draw: DrawSpec) =>
  drawsIndirectly(draw) ? { indirect: draw.indirect } : drawsCorners(draw) ? 'corners' : 'geometry';

/** A pass with the numbers of its draws left out, which is all of it a program is made
 * from. How many draws it has and the form of each stay. */
export const passMadeFrom = (pass: PassSpec): unknown =>
  isRenderPass(pass) ? { ...pass, draws: pass.draws.map(formOf) } : pass;

/** Each frame's numbers, held against the frame object as its key is. */
const heldNumbers = new WeakMap<object, string>();

/**
 * The numbers of every draw a frame makes, as one string: how many corners and copies, which
 * part of the geometry, and where in a buffer its own slice starts (item 35 step 4).
 *
 * A program compares this with the last it was handed, so a frame in which none of them
 * moved records nothing again and is not judged again. It is a string and held for the
 * reason the key is: a loop asks it of one frame object every tick.
 */
export function fedNumbers(frame: FrameGraph): string {
  const held = heldNumbers.get(frame);
  if (held !== undefined) return held;
  const numbers = JSON.stringify(
    frame.passes.map((pass) =>
      isRenderPass(pass)
        ? pass.draws.map((draw) => {
            const { vertices, instances, perDraw, range } = draw as { vertices?: number; instances?: number; perDraw?: number; range?: object };
            return { vertices, instances, perDraw, range };
          })
        : null
    )
  );
  heldNumbers.set(frame, numbers);
  return numbers;
}
