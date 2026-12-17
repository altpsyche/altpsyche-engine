import { describe, expect, it } from 'vitest';
import { AGREEMENTS } from '../fixtures/agreement';
import { createWebGL2Backend } from '../gpu/webgl2';
import type { FrameGraph, WgslFrameGraph } from '../graph/types';
import { glslFrameOf } from '../toy/frame';
import { createFakeGL } from './support/fake-gl';

/**
 * WebGL 2 keeps one set of drawing state on the context, so what a frame turns on is
 * still on for the next program unless the frame turns it off.
 */

const { before, frame } = AGREEMENTS.find((one) => one.before !== undefined)!;
const glsl = (graph: FrameGraph) => glslFrameOf(graph as WgslFrameGraph)!;
const TESTS = { BLEND: 0x0be2, DEPTH_TEST: 0x0b71, STENCIL_TEST: 0x0b90 };

/** The tests on at each draw, frame after frame on one backend. */
const onAtEachDraw = (...frames: FrameGraph[]) => {
  const gl = createFakeGL();
  const backend = createWebGL2Backend(gl.canvas, { pixelsOnly: true })!;
  for (const one of frames) backend.program(one).draw();
  const on = new Set<string>();
  const seen: string[][] = [];
  for (const { call, cap } of gl.calls) {
    const name = Object.entries(TESTS).find(([, value]) => value === cap)?.[0];
    if (name && call === 'enable') on.add(name);
    if (name && call === 'disable') on.delete(name);
    if (call === 'drawArrays') seen.push([...on].sort());
  }
  return seen;
};

describe('a frame that names no blend and no depth', () => {
  it('draws with neither on, after a frame that named both', () => {
    expect(onAtEachDraw(glsl(before!), glsl(frame))).toEqual([['BLEND', 'DEPTH_TEST'], []]);
  });

  it('draws with no stencil test on, after a frame that masked with one', () => {
    const masking = structuredClone(glsl(before!)) as FrameGraph;
    const [pipeline] = masking.pipelines as { depth?: object }[];
    (masking.resources[1] as { format: string }).format = 'depth24plus-stencil8';
    pipeline!.depth = { format: 'depth24plus-stencil8', compare: 'less', write: true, stencil: 'mark' };
    (masking.passes[0] as { depth: object }).depth = { resource: 1, clear: 1, stencilClear: 0 };
    expect(onAtEachDraw(masking, glsl(frame))).toEqual([['BLEND', 'DEPTH_TEST', 'STENCIL_TEST'], []]);
  });
});
