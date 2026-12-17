import { describe, expect, it } from 'vitest';
import { cost } from '@altpsyche/engine';
import { createWebGPUBackend } from '../gpu/webgpu';
import { validate } from '../graph/validate';
import { BY_PAIR, BY_PAIR_WGSL, BY_TURNS, BY_TURNS_WGSL, FIELD, stepping } from '../fixtures/steps';
import { createFakeGPU } from './support/fake-gpu';

/**
 * What several steps a frame costs to write with two passes that write for each other,
 * against a pair that would turn once an iteration (item 37 step 1). The numbers are what
 * the decision rests on, so a change that moves one is a reason to read it again. Whether
 * both end on the same field is `gates/surface.mjs`'s, since nothing here computes.
 */

const built = (frame: typeof BY_PAIR) => {
  const gpu = createFakeGPU();
  const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true });
  if (!backend) throw new Error('the fake canvas gave no WebGPU context');
  backend.resize(FIELD, FIELD);
  const program = backend.program(frame);
  const count = (name: string) => gpu.calls(name).length;
  return {
    program,
    dispatches: () => count('dispatchWorkgroups'),
    made: () => ({
      compute: count('createComputePipeline'),
      render: count('createRenderPipeline'),
      groups: count('createBindGroup'),
    }),
  };
};

const lines = (code: string) => code.split('\n').length;

describe('a simulation of several steps a frame, written both ways', () => {
  it('is a frame validate takes either way', () => {
    expect(() => validate(BY_PAIR)).not.toThrow();
    expect(() => validate(BY_TURNS)).not.toThrow();
  });

  it('costs this much more source and this many more pipelines without a turn', () => {
    expect([lines(BY_PAIR_WGSL), lines(BY_TURNS_WGSL)]).toEqual([26, 35]);
    expect([built(BY_PAIR).made(), built(BY_TURNS).made()]).toEqual([
      { compute: 1, render: 1, groups: 4 },
      { compute: 3, render: 1, groups: 4 },
    ]);
  });

  it('takes any count it is fed, an odd one for a copy more, and makes nothing for it', () => {
    const { program, dispatches, made } = built(BY_TURNS);
    const before = made();
    const each = [0, 1, 2, 5, 16].map((steps) => {
      const from = dispatches();
      program.setUniforms(stepping(steps));
      program.draw();
      return dispatches() - from;
    });
    expect(each).toEqual([0, 2, 2, 6, 16]);
    expect(made()).toEqual(before);
    expect(cost(BY_TURNS, { width: FIELD, height: FIELD }, { u_twos: 2, u_odd: 1 }).passes).toBe(7);
  });
});
