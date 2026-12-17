import type { FrameGraph } from '../graph/types.js';
import type { Arena } from './arena.js';

/** One resource a later frame may write again: how long it was built, the array it holds,
 * and how this backend writes another. */
export interface Refill {
  bytes: number;
  /** Undefined where what holds it was made again and has nothing in it yet. */
  last: Uint8Array<ArrayBuffer> | undefined;
  write(data: Uint8Array<ArrayBuffer>): void;
  /** Writes contents of another length, where this backend can do that in place. */
  lengthen?(data: Uint8Array<ArrayBuffer>): void;
}

/** Every one of them in a program, by the resource's index. */
export type Refillable = Map<number, Refill>;

/**
 * Re-uploads a frame's resource bytes into the buffers and textures a program already
 * built for them (item 18, step 3).
 *
 * **Why this exists.** A compiled program bakes in the bytes of the frame it was
 * built from, so a picture whose geometry moves cannot share one: the program
 * cache is keyed on a string that contains those bytes, and a fresh `data` every
 * tick is a fresh key every tick. Measured on this tree before anything changed:
 * sixty ticks of one 16x16 quad grid link sixty programs where the cache exists
 * to link one, and the key is 31,335 characters over 7,696 bytes of geometry.
 * The alternative — a cheap identity in the key instead of the bytes — was
 * refused, because a different identity is still a different program and all
 * sixty compiles stand.
 *
 * **So the bytes stop identifying a program and start being something a program
 * is handed.** This is the half that makes that safe: a program drawn with a
 * frame other than the one it was built from is refilled from that frame first,
 * so a cache hit draws the geometry it was asked for rather than the geometry
 * the first frame happened to carry. Without it, dropping the bytes from the key
 * is exactly the false hit the key exists to prevent.
 *
 * **A length that changed is never written past.** A buffer is allocated for a size. One
 * whose length is fed (`fedLengths` in `graph/fed.ts`) is made longer or shorter first:
 * WebGL 2 does it here through `lengthen`, and WebGPU before this is called, since a new
 * buffer there has to be bound again as well. Any other is a different program, and the
 * honest answer is to say so where it happens: a silent partial write is a picture with the end of its geometry
 * missing, which reads as a modelling bug rather than as a cache bug and costs
 * whoever finds it a day.
 *
 * **Each slot carries its own write because the two backends hold different things** — a
 * `GPUBuffer` and a `WebGLBuffer`, a `GPUTexture` with its ladder and a `WebGLTexture`
 * with its own — and the rule about *which* resources are refilled, and what happens
 * when a length moves, is one rule and not two. A backend that grew its own copy would
 * be the second place the rule lives, and the first one to drift.
 *
 * **A texture a frame only samples is refilled too, since item 35.** Its bytes were left
 * in the key when the buffers' came out, so a picture that changed compiled a program
 * each time, under a key of six million characters for a 1024 by 1024 texture. Which
 * textures those are is `fedTextures`'s in `graph/fed.ts`.
 *
 * **To reverse**: delete this and the `refill` member on both backends, and put
 * the resource bytes back in `frameKey`. **What would change the answer**: a
 * measurement showing a recompile costs little enough that sixty a second do not
 * matter, which is unmeasured on any machine — `gate:card` never runs
 * unattended, and the counts this was built on come from a double whose
 * `linkProgram` compiles nothing.
 *
 * @returns how many resources were written, which is what a test counts.
 */
export function refillContents(next: FrameGraph, held: Refillable, arena: Pick<Arena<never>, 'sent' | 'wrote'>): number {
  let written = 0;
  for (const [index, resource] of next.resources.entries()) {
    const slot = held.get(index);
    if (!slot) continue;
    // Only the kinds that carry bulk bytes have `data` at all, and a resource
    // that has the field and left it empty is one the build never filled — the
    // program built its buffer without contents and there is nothing here to put
    // back.
    const data = 'data' in resource ? resource.data : undefined;
    if (!data) continue;
    const longer = data.byteLength !== slot.bytes;
    if (longer && !slot.lengthen) {
      throw new Error(
        `resource ${index} on "${next.id}" came back with ${data.byteLength} bytes where the program was built for ${slot.bytes}. ` +
          'A buffer is allocated for a size, so contents that changed length are a different program and not a refill of this one.'
      );
    }
    // The same array the buffer already holds is not written again. This is an
    // identity test and not a comparison of contents, which is sound because the
    // package already relies on the same invariant one level up: the renderer
    // holds its key strings in a `WeakMap` against the frame object "because a
    // frame is a fresh object per edit and its fields never change after it is
    // made". A caller that mutates a `data` array in place has already broken
    // that, and draws the first contents for ever: `sceneView` did exactly this until
    // item 28. Changed bytes are a new array, and `docs/API.md` says so to a caller.
    //
    // **What this buys is that a page which does not move pays nothing.** A
    // static frame re-submitted every tick refills zero buffers, so the cost this
    // item removes is not replaced by a smaller one charged to everybody.
    if (slot.last === data) continue;
    const first = slot.last === undefined;
    if (longer) slot.lengthen?.(data);
    else slot.write(data);
    slot.bytes = data.byteLength;
    // What is put in a store just made is its first contents, as it is when a program is built.
    if (longer || first) arena.wrote(data.byteLength);
    else arena.sent(data.byteLength);
    slot.last = data;
    written++;
  }
  return written;
}
