/**
 * How one uniform's value becomes the words of a block, for both backends (item 31
 * step 4).
 *
 * A page feeds numbers and a shader declares what they are. The number 3 is one pattern
 * of bits as a float and another as an integer, so a value written without asking the
 * type reaches an `i32` as nothing anybody fed. WebGPU wrote every value as a float and
 * WebGL 2 wrote one kind of integer, and neither padded a three by three matrix. This is
 * the one place that decides.
 *
 * **To reverse**, have each backend write its own words again. **What would change the
 * answer**: a type laid out some other way than in columns of four, which is every block
 * layout both languages have for the types here.
 */
import type { UniformValue } from './types.js';

/** One block seen as each kind of word it can hold. */
export interface BlockWords {
  floats: Float32Array<ArrayBuffer>;
  ints: Int32Array<ArrayBuffer>;
  uints: Uint32Array<ArrayBuffer>;
}

export const blockWords = (bytes: number): BlockWords => {
  const floats = new Float32Array(bytes / 4);
  return { floats, ints: new Int32Array(floats.buffer), uints: new Uint32Array(floats.buffer) };
};

/** How many columns and rows a matrix type has, or null for any other type. */
const matrixOf = (type: string): { columns: number; rows: number } | null => {
  const size = /^mat([234])(?:x([234]))?$/.exec(type);
  return size && { columns: Number(size[1]), rows: Number(size[2] ?? size[1]) };
};

/**
 * Writes one value at a word of the block, as the type the shader declared it.
 *
 * `type` is in the words `reflect` answers in: `float`, `ivec2`, `mat3`. A type outside
 * them is written as floats. A matrix of three rows is handed over as its nine numbers,
 * a column at a time, and each column is moved onto the four words a block keeps it in.
 * One handed over already padded is written as it came.
 */
export function writeUniform(words: BlockWords, at: number, type: string, value: UniformValue): void {
  const view = /^i(nt|vec)/.test(type) ? words.ints : /^(u(int|vec)|b(ool|vec))/.test(type) ? words.uints : words.floats;
  if (!Array.isArray(value)) {
    view[at] = value;
    return;
  }
  const matrix = matrixOf(type);
  const packed = matrix !== null && matrix.rows < 4 && value.length === matrix.columns * matrix.rows;
  value.forEach((each, index) => {
    view[at + (packed ? Math.floor(index / matrix.rows) * 4 + (index % matrix.rows) : index)] = each;
  });
}
