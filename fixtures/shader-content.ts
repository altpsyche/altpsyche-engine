/**
 * The pictures the build writes for a shader to sample.
 *
 * A texture's contents are numbers and no source file holds them, so a shader
 * that samples one names a picture here and the build generates it. That keeps a
 * capability preset free of a binary asset: nothing in the repo carries the
 * bytes, and two machines building the same tree write the same file because
 * every value below comes out of arithmetic on the pixel's own position rather
 * than out of a random number generator.
 *
 * The format lives beside the generator rather than in a shader's entry, because
 * the bytes and the format are one answer: a picture written as four bytes a
 * pixel and declared as anything else is a texture the card reads as garbage.
 */

import { GEOMETRY_PRIMITIVE } from '@altpsyche/engine';
import { mat4 } from '@altpsyche/engine';
import { drawList } from '@altpsyche/engine';
import { batchOnePipeline } from '@altpsyche/engine';
import { DRAW_LIST_SCENE, MATERIAL_SCENE, MATERIALS } from './capability-fixtures';
import { geometryFileName } from '../declare/declared.js';
import type { DeclaredFrame } from '../declare/declared-frame.js';

/** Which picture a texture's contents are. A shader's entry names one of these
 * and the build turns it into bytes. */
export type TextureContent = 'value-noise';

/** A number between 0 and 1 for a lattice corner, from that corner's coordinates
 * alone. Integer mixing rather than a sine, because a `sin` argument in the
 * thousands is held to about 1e-3 by an f32 and two machines can fold it
 * differently, where these three multiplies are exact in 32 bits everywhere. */
function corner(x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smoothstep: the ramp whose slope is zero at both ends, so two cells meeting at
 * a corner have no visible seam between them. A straight ramp leaves the lattice
 * showing as a grid of creases. */
const ease = (t: number): number => t * t * (3 - 2 * t);

/** One octave of value noise: a grid of random corners with the pixels between
 * them faded across. The lattice wraps at `cells`, so the picture tiles and a
 * sampler set to repeat shows no seam at the edge. */
function octave(x: number, y: number, across: number, down: number, cells: number): number {
  const u = (x / across) * cells;
  const v = (y / down) * cells;
  const left = Math.floor(u);
  const top = Math.floor(v);
  const fx = ease(u - left);
  const fy = ease(v - top);

  const at = (i: number, j: number) => corner(((i % cells) + cells) % cells, ((j % cells) + cells) % cells);
  const top_ = at(left, top) * (1 - fx) + at(left + 1, top) * fx;
  const bottom = at(left, top + 1) * (1 - fx) + at(left + 1, top + 1) * fx;
  return top_ * (1 - fy) + bottom * fy;
}

/** Three octaves at four, eight and sixteen cells, each half the weight of the
 * one before it, which is what gives a picture both large shapes and fine grain
 * rather than one size of blob. */
function valueNoise(across: number, down: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(across * down * 4);
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      const value =
        (octave(x, y, across, down, 4) * 4 + octave(x, y, across, down, 8) * 2 + octave(x, y, across, down, 16)) / 7;
      const level = Math.round(value * 255);
      const at = (y * across + x) * 4;
      bytes[at] = level;
      bytes[at + 1] = level;
      bytes[at + 2] = level;
      bytes[at + 3] = 255;
    }
  }
  return bytes;
}

export const TEXTURE_CONTENT: Record<
  TextureContent,
  { format: GPUTextureFormat; bytes: (across: number, down: number) => Uint8Array<ArrayBuffer> }
> = {
  'value-noise': { format: 'rgba8unorm', bytes: valueNoise },
};

/** Which numbers the build writes into a buffer for the shader to read. A shader
 * whose drawn copies each carry their own numbers names one of these, and the
 * build turns it into bytes, so nothing in the repo carries a binary asset and
 * two machines building the same tree write the same file. */
export type BufferContent = 'copy-tints' | 'draw-list-models' | 'material-objects' | 'perdraw-slices';

/** A colour and a height for each drawn copy, one Copy struct after another, laid
 * out the way WGSL reads `array<Copy>` where `Copy` is a `vec3<f32>` followed by
 * an `f32`. The three-vector aligns to sixteen and takes twelve, so the height
 * sits in the four bytes it leaves free and one copy is a clean sixteen with no
 * tail padding, which is why four consecutive floats a copy is the whole layout.
 *
 * The colours are a fixed table rather than a hue worked round the wheel with a
 * cosine, for the reason the value noise uses integer mixing: a transcendental is
 * folded a hair differently on two machines and the file would stop being
 * byte-identical across them. `Float32Array` rounds each of these to the nearest
 * f32 the same way everywhere. */
const COPY_PALETTE: [number, number, number][] = [
  [0.85, 0.35, 0.3],
  [0.35, 0.75, 0.4],
  [0.35, 0.55, 0.9],
  [0.9, 0.72, 0.35],
  [0.7, 0.4, 0.85],
  [0.4, 0.8, 0.78],
];

/** Bytes for however many copies the buffer holds, which is its size in whole
 * sixteen-byte Copy structs. The colour cycles the palette and the height climbs
 * a little per copy, so a reader can tell the copies apart by both. */
function copyTints(byteCount: number): Uint8Array<ArrayBuffer> {
  const FLOATS_PER_COPY = 4;
  const COPY_BYTES = FLOATS_PER_COPY * 4;
  // Whole copies only: a size that leaves a partial Copy writes that copy's tail
  // past the end of the Float32Array, where a typed array drops the write with no
  // error, so a buffer sized 20 would ship a copy holding one of its four numbers.
  if (byteCount <= 0 || byteCount % COPY_BYTES !== 0) {
    throw new Error(
      `copy-tints was asked for ${byteCount} bytes, which is no whole number of ${COPY_BYTES}-byte copies`
    );
  }
  const copies = byteCount / COPY_BYTES;
  const values = new Float32Array(copies * FLOATS_PER_COPY);
  for (let copy = 0; copy < copies; copy++) {
    const tint = COPY_PALETTE[copy % COPY_PALETTE.length] as [number, number, number];
    const at = copy * FLOATS_PER_COPY;
    values[at] = tint[0];
    values[at + 1] = tint[1];
    values[at + 2] = tint[2];
    values[at + 3] = 0.1 + copy * 0.05;
  }
  return new Uint8Array(values.buffer);
}

/** One model matrix per object the engine's draw list draws, in draw order, each
 * the world matrix `worldMatrix` computes for that object with every parent's
 * transform applied over the top. It reads the same `DRAW_LIST_SCENE` the preset
 * entry aims its camera at rather than a copy of it, so the matrices the buffer
 * carries and the instance count the pass asks for come off one scene, and the
 * ordering rule that decides which object is which copy lives in `drawList` rather
 * than here.
 *
 * A mat4x4 is sixteen column-major floats laid out contiguously, which is both
 * what a WGSL `array<mat4x4<f32>>` element is and what `packMat4` returns, so the
 * bytes need no reshaping between the engine and the card. `Float32Array` rounds
 * each number to the nearest f32 the same way everywhere, which is what keeps the
 * file byte-identical across machines. */
function drawListModels(byteCount: number): Uint8Array<ArrayBuffer> {
  const MAT4_BYTES = 64;
  const draws = drawList(DRAW_LIST_SCENE);
  // Whole matrices and the scene's own count: a size that is not the draw list's
  // is a buffer that would hand some copy a matrix past the end of the array or
  // leave a matrix the scene wanted undrawn, so it is refused rather than shipped.
  const wanted = draws.length * MAT4_BYTES;
  if (byteCount !== wanted) {
    throw new Error(
      `draw-list-models was asked for ${byteCount} bytes, but the scene's draw list is ${draws.length} objects of ${MAT4_BYTES} bytes, ${wanted}`
    );
  }
  const values = new Float32Array(draws.length * 16);
  draws.forEach((draw, index) => values.set(mat4.pack(draw.world), index * 16));
  return new Uint8Array(values.buffer);
}

/** One Object per drawn object in the material scene's batch, in draw order: the
 * object's world matrix followed by the colour its material feeds it. It reads the
 * same `MATERIAL_SCENE` and `MATERIALS` the preset aims its camera at, through the
 * engine's `batch`, so the matrices and colours the buffer carries and the instance
 * count the pass asks for come off one scene, and the rule that pairs an object
 * with its material lives in `batch` rather than here.
 *
 * An Object is eighty bytes: a mat4x4 of sixteen contiguous column-major floats,
 * then a vec3 of three, then one padding word the shader never reads, which is
 * std430 for a matrix followed by a vector of three. `packMat4` lays the matrix out
 * the way the card reads it and `Float32Array` rounds every number to the nearest
 * f32 the same way everywhere, so the file is byte-identical across machines. */
function materialObjects(byteCount: number): Uint8Array<ArrayBuffer> {
  const OBJECT_BYTES = 80;
  const FLOATS_PER_OBJECT = 20;
  const { draws } = batchOnePipeline(MATERIAL_SCENE, MATERIALS);
  // Whole objects and the batch's own count: a size that is not the batch's is a
  // buffer that would hand a copy an Object past the end of the array or leave one
  // the scene wanted undrawn, so it is refused rather than shipped.
  const wanted = draws.length * OBJECT_BYTES;
  if (byteCount !== wanted) {
    throw new Error(
      `material-objects was asked for ${byteCount} bytes, but the batch is ${draws.length} objects of ${OBJECT_BYTES} bytes, ${wanted}`
    );
  }
  const values = new Float32Array(draws.length * FLOATS_PER_OBJECT);
  draws.forEach((draw, index) => {
    const at = index * FLOATS_PER_OBJECT;
    values.set(mat4.pack(draw.world), at);
    values[at + 16] = draw.values.tint[0];
    values[at + 17] = draw.values.tint[1];
    values[at + 18] = draw.values.tint[2];
  });
  return new Uint8Array(values.buffer);
}

/** The 256-byte slot one per-draw record sits at the start of. A per-draw slice is
 * bound with a dynamic offset, and the offset is a whole number of 256-byte
 * alignments — the alignment core WebGPU takes a dynamic offset at, and no more
 * than any WebGL 2 device's `UNIFORM_BUFFER_OFFSET_ALIGNMENT` — so one record per
 * slot is what lets each draw's offset reach its own record. The record itself is
 * a clean sixteen (a `vec3<f32>` colour and an `f32` shift) and the rest of the
 * slot is padding no draw reads. */
const SLICE_SLOT = 256;

/** The colours a per-draw record carries, a fixed table for the reason `copy-tints`
 * keeps one: a hue worked round the wheel with a cosine folds a hair differently on
 * two machines and the file would stop being byte-identical, where `Float32Array`
 * rounds each of these to the nearest f32 the same way everywhere. */
const SLICE_PALETTE: [number, number, number][] = [
  [0.85, 0.35, 0.3],
  [0.35, 0.75, 0.4],
  [0.35, 0.55, 0.9],
];

/** One per-draw record per slot, laid out so a draw binding the k-th 256-byte slice
 * reads the k-th record: a colour and how far right the draw sits. The colour
 * cycles the palette and the shift walks the frame from left to right so a reader
 * can tell each draw's slice apart from the ones beside it. The slots between the
 * sixteen bytes a record holds are padding, left zero, which is what a uniform range
 * bound at the slot never reads past its own record. */
function perdrawSlices(byteCount: number): Uint8Array<ArrayBuffer> {
  // Whole slots only: a size that leaves a partial slot cannot hold a record at
  // every 256-byte offset the draws name, so it is refused rather than shipped.
  if (byteCount <= 0 || byteCount % SLICE_SLOT !== 0) {
    throw new Error(`perdraw-slices was asked for ${byteCount} bytes, which is no whole number of ${SLICE_SLOT}-byte slots`);
  }
  const slots = byteCount / SLICE_SLOT;
  const FLOATS_PER_SLOT = SLICE_SLOT / 4;
  const values = new Float32Array(byteCount / 4);
  for (let slot = 0; slot < slots; slot++) {
    const at = slot * FLOATS_PER_SLOT;
    const tint = SLICE_PALETTE[slot % SLICE_PALETTE.length] as [number, number, number];
    values[at] = tint[0];
    values[at + 1] = tint[1];
    values[at + 2] = tint[2];
    // Spread the draws across the frame: one in the middle where there is a single
    // slot, and from the left edge to the right in even steps where there are more.
    values[at + 3] = slots === 1 ? 0 : -0.6 + (1.2 * slot) / (slots - 1);
  }
  return new Uint8Array(values.buffer);
}

export const BUFFER_CONTENT: Record<BufferContent, { bytes: (byteCount: number) => Uint8Array<ArrayBuffer> }> = {
  'copy-tints': { bytes: copyTints },
  'draw-list-models': { bytes: drawListModels },
  'material-objects': { bytes: materialObjects },
  'perdraw-slices': { bytes: perdrawSlices },
};


/**
 * What one of this repository's own fixtures declares about its frame: the
 * published declaration, with the two names only this corpus holds put back.
 *
 * `DeclaredFrame` carries a sampled texture's format and address and a filled
 * buffer's address, because a published declaration may not name a generator only
 * this repository has — the reason is written at `DeclaredFrame.textures[].sampled`.
 * A fixture still wants to say `'value-noise'` once rather than repeat a format and
 * an address at every declaration, and it is allowed to, because these names never
 * leave this directory. `publishedFrame` below is what turns the one into the other,
 * so the corpus says a picture's name once and the format beside its bytes is still
 * the generator's own.
 */
export interface FixtureFrame extends DeclaredFrame {
  textures?: (NonNullable<DeclaredFrame['textures']>[number] & { content?: TextureContent })[];
  buffers?: (NonNullable<DeclaredFrame['buffers']>[number] & { content?: BufferContent })[];
}

/** Where a texture the build wrote is fetched from. It is one address per shader
 * and texture rather than one per rung, because the bytes do not change with the
 * depth a phone marches to.
 *
 * It lives beside the generator rather than beside the reader, because after the
 * declaration stopped naming a content the address is the corpus's own answer and
 * nothing published derives it. */
export const textureFileName = (id: string, name: string): string => `${id}-${name}.bin`;

/** Where the contents of one build-filled buffer are fetched from. One address
 * per shader and buffer, for the reason a texture's is: the numbers a copy is
 * handed do not change with the depth a phone marches to. */
export const bufferFileName = (id: string, name: string): string => `${id}-${name}.buffer.bin`;

/**
 * One fixture's frame as the published reader takes it: every content name
 * lowered to the format and the address it stands for.
 *
 * This is the whole of what a consumer does for itself. It is one function and
 * not a second reader — nothing here checks anything, and `declaredFrame` is
 * still the only thing that reads a source against a declaration — so the corpus
 * and a consumer outside this repository go down one path.
 *
 * The format comes off `TEXTURE_CONTENT` rather than being written at the
 * declaration, which is what keeps the bytes and the format one answer now that
 * they are two fields.
 */
export function publishedFrame(id: string, declared: FixtureFrame): DeclaredFrame {
  return {
    ...declared,
    ...(declared.textures
      ? {
          textures: declared.textures.map(({ content, ...texture }) => ({
            ...texture,
            ...(content
              ? {
                  sampled: {
                    format: TEXTURE_CONTENT[content].format,
                    source: textureFileName(id, texture.name),
                  },
                }
              : {}),
          })),
        }
      : {}),
    ...(declared.buffers
      ? {
          buffers: declared.buffers.map(({ content, ...buffer }) => ({
            ...buffer,
            ...(content ? { source: bufferFileName(id, buffer.name) } : {}),
          })),
        }
      : {}),
  };
}

/**
 * Every picture and every run of numbers a fixture's declaration asks for, keyed
 * by the address the description sends a reader to.
 *
 * It reads the fixture's own shape rather than the published one, because the
 * published one names no generator and there is nothing here to look a name up
 * in. The size is the declaration's and the layout and the format are the
 * generator's, and `publishedFrame` writes the same addresses from the same
 * names, so a file and the description it is fetched by cannot disagree about
 * either.
 */
export function generatedBytes(id: string, declared: FixtureFrame | undefined): Map<string, Uint8Array<ArrayBuffer>> {
  const made = new Map<string, Uint8Array<ArrayBuffer>>();

  for (const texture of declared?.textures ?? []) {
    if (!texture.content) continue;
    // A texture carrying contents is fixed, never frame-following — the describe
    // path refuses `{ scale }` beside contents — so its size is a `{ width, height }`
    // pair. A `{ scale }` here is that refused case; generate nothing and let the
    // describe throw name it.
    if (!('width' in texture.size)) continue;
    // A size written as a name needs the source to be read, and no fixture names one.
    if (typeof texture.size.width !== 'number' || typeof texture.size.height !== 'number') {
      throw new Error(`the fixture "${id}" sizes the texture "${texture.name}" by a name, which its contents cannot be made at`);
    }
    made.set(
      textureFileName(id, texture.name),
      TEXTURE_CONTENT[texture.content].bytes(texture.size.width, texture.size.height)
    );
  }

  for (const one of declared?.geometry ?? []) {
    const bytes = GEOMETRY_PRIMITIVE[one.primitive].bytes(one.size[0], one.size[1]);
    made.set(geometryFileName(id, one.name, 'vertices'), bytes.vertices);
    made.set(geometryFileName(id, one.name, 'indices'), bytes.indices);
  }

  for (const buffer of declared?.buffers ?? []) {
    if (!buffer.content) continue;
    if (typeof buffer.bytes !== 'number') {
      throw new Error(`the fixture "${id}" sizes the buffer "${buffer.name}" by a name, which its contents cannot be made at`);
    }
    made.set(bufferFileName(id, buffer.name), BUFFER_CONTENT[buffer.content].bytes(buffer.bytes));
  }

  return made;
}
