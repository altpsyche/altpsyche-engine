import { describe, expect, it } from 'vitest';
import { blockWords, writeUniform } from '../graph/uniforms';
import { componentsOf } from '../graph/types';

/** One value as the words a block holds it in (item 31 step 4). */

const written = (type: string, value: number | number[], words = 12) => {
  const block = blockWords(words * 4);
  writeUniform(block, 0, type, value);
  return block;
};

describe('a uniform is written as the type the shader declares', () => {
  it('writes a whole number as one, signed or not', () => {
    expect(written('int', -3).ints[0]).toBe(-3);
    expect([...written('ivec2', [-1, 2]).ints.slice(0, 2)]).toEqual([-1, 2]);
    expect(written('uint', 0xffffffff).uints[0]).toBe(0xffffffff);
    expect([...written('uvec3', [1, 2, 3]).uints.slice(0, 3)]).toEqual([1, 2, 3]);
    expect(written('bool', 1).uints[0]).toBe(1);
  });

  it('writes a float, and a type it does not know, as floats', () => {
    expect(written('float', 0.5).floats[0]).toBe(0.5);
    expect([...written('vec3', [1, 2, 3]).floats.slice(0, 4)]).toEqual([1, 2, 3, 0]);
    expect(written('mystery', 3).floats[0]).toBe(3);
  });

  it('moves each column of a narrow matrix onto four words', () => {
    expect([...written('mat3', [1, 2, 3, 4, 5, 6, 7, 8, 9]).floats]).toEqual([1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0]);
    expect([...written('mat2', [1, 2, 3, 4], 8).floats]).toEqual([1, 2, 0, 0, 3, 4, 0, 0]);
  });

  it('leaves a matrix that is already padded, or needs none, as it came', () => {
    const padded = [1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0];
    expect([...written('mat3', padded).floats]).toEqual(padded);
    const full = Array.from({ length: 16 }, (_, at) => at);
    expect([...written('mat4', full, 16).floats]).toEqual(full);
  });
});

describe('how many numbers a type is fed as', () => {
  it.each([['float', 1], ['uint', 1], ['ivec2', 2], ['vec3', 3], ['uvec4', 4], ['mat2', 4], ['mat3', 9], ['mat4', 16]] as const)('%s', (type, count) => {
    expect(componentsOf(type)).toBe(count);
  });
});
