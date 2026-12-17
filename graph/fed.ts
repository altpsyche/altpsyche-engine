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
import type { FrameGraph } from './types.js';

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
