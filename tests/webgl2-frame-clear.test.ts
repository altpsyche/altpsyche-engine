import { describe, expect, it } from 'vitest';
import { AGREEMENTS } from '../fixtures/agreement';
import { createWebGL2Backend } from '../gpu/webgl2';
import type { WgslFrameGraph } from '../graph/types';
import { glslFrameOf } from '../toy/frame';
import { createFakeGL } from './support/fake-gl';

/** What a pass starts from on WebGL 2 (item 31 step 4). */

const drawn = (name: string) => {
  const gl = createFakeGL();
  const { frame } = AGREEMENTS.find((one) => one.name === name)!;
  const program = createWebGL2Backend(gl.canvas, { pixelsOnly: true })!.program(glslFrameOf(frame as WgslFrameGraph)!);
  const before = gl.calls.length;
  program.draw();
  const { SCISSOR_TEST } = gl.canvas.getContext('webgl2') as WebGL2RenderingContext;
  return gl.calls
    .slice(before)
    .filter(({ call, cap }) => ['clearColor', 'clear', 'drawArrays'].includes(call) || cap === SCISSOR_TEST)
    .map(({ call, r, a }) => (call === 'clearColor' ? `clearColor ${r} ${a}` : call));
};

describe('a pass that draws the frame itself', () => {
  it('starts it black', () => {
    expect(drawn('a pass that draws the frame directly starts it empty').slice(0, 3)).toEqual(['clearColor 0 1', 'clear', 'drawArrays']);
  });
});

describe('a clear', () => {
  it('is made with the scissor test off, whatever the pass before it left', () => {
    expect(drawn('a clear covers the frame after a pass that wrote only a corner')).toEqual([
      ...['disable', 'clearColor 0 1', 'clear', 'disable', 'drawArrays'],
      ...['disable', 'clearColor 0 1', 'clear', 'enable', 'drawArrays'],
      ...['disable', 'clearColor 0 1', 'clear', 'disable', 'drawArrays'],
      'disable',
    ]);
  });
});
