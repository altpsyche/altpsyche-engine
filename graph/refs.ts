/**
 * How big a resource is and how a binding reads one: the sizes a texture is declared at,
 * what they come to against a frame, and the questions both backends ask of a binding.
 *
 * Imports only the types of `graph/`, per §7 rule 1.
 */
import type { BindingSpec, TextureResource } from './types.js';

/** How big a texture is, relative to the frame or fixed. `{ scale: 1 }` is a
 * frame-sized target following every resize, `{ scale: 0.5 }` a half-resolution
 * one; a fixed pair is a size that does not follow the frame. This replaces the
 * old `Extent = number | 'frame'`, which could not say half-resolution.
 *
 * It types a `TextureResource`'s size (item 71): one whole-size descriptor rather than a
 * per-axis pair, so the rule for how a size resolves against a frame lives in one place,
 * which is `sizeAt` below. */
export type TransientSize = { scale: number } | { width: number; height: number };

/** A size resolved to concrete pixels at a given frame. A `{ scale }` size
 * follows the frame — `{ scale: 1 }` is the frame's own size, `{ scale: 0.5 }`
 * half of it, rounded — and a `{ width, height }` size is those numbers whatever
 * the frame does. This is the one place a size becomes pixels. Rounding, rather than
 * floor or ceil, so a half-resolution target of an odd dimension lands on the nearer
 * pixel; every size the tree carries today is either the frame's own or an even
 * fixed pair, so the choice is unobservable until a non-integer scale is authored. */
export function sizeAt(
  size: TransientSize,
  frame: { width: number; height: number }
): { width: number; height: number } {
  if ('scale' in size) {
    return { width: Math.round(frame.width * size.scale), height: Math.round(frame.height * size.scale) };
  }
  return { width: size.width, height: size.height };
}

/** How one binding reads its texture: what the binding says, or what the texture is used
 * for where it says nothing. A texture a pass writes as storage is bound that way, and
 * any other is sampled. Both backends ask here, so a binding that leaves it out is bound
 * on both (item 31 step 4). */
export const readsOf = (binding: Pick<BindingSpec, 'reads'>, texture: Pick<TextureResource, 'use'>): 'storage' | 'sample' =>
  binding.reads ?? (texture.use.includes('storage') ? 'storage' : 'sample');

/** Whether a size follows the frame, which is what makes a texture carrying
 * contents a contradiction: the contents arrive once and a frame-following
 * texture is thrown away and remade on every resize. */
export function followsFrame(size: TransientSize): boolean {
  return 'scale' in size;
}

/** A stable string naming a size, so two sizes hash together exactly when they
 * name one shape. `scale`-based and fixed sizes never collide because one carries
 * the word `scale` and the other an `x`. */
export function sizeKey(size: TransientSize): string {
  return 'scale' in size ? `scale${size.scale}` : `${size.width}x${size.height}`;
}

/** How many workgroups cover a pixel size in whole blocks of a compute pipeline's
 * own `@workgroup_size`. This is the producer's half of item 72: the count a
 * compute pass runs is worked out here, from a size a producer has, rather than
 * by the backend at draw time from the frame size. An edge that does not divide
 * by the block size is covered by a block running past it (`ceil`) rather than
 * left unwritten, and the third axis is one, since a picture is covered in two.
 *
 * It is the compute sibling of `sizeAt`: `sizeAt` resolves a size to pixels, this
 * turns those pixels into the `[n, n, n]` a `ComputePassSpec.groups` carries. A
 * producer covering the whole frame passes `sizeAt({ scale: 1 }, frame)`; one
 * covering a texture of its own passes that texture's resolved size. */
export function groupsToCover(
  pixels: { width: number; height: number },
  workgroup: readonly [number, number, number]
): [number, number, number] {
  return [Math.ceil(pixels.width / workgroup[0]), Math.ceil(pixels.height / workgroup[1]), 1];
}
