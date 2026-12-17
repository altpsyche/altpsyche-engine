import { describe, expect, it } from 'vitest';
import { bufferPurposes } from '../graph/purposes';
import { corpusFrame } from './support/fixture';
import type { FrameGraph } from '../graph/types';
import { buffer, pipelineHandle, vertices } from '../graph/handles';

/**
 * What each buffer of a frame is for, worked out once for both backends (item 36 step 1).
 *
 * The frames here are never built, so what a backend makes of a purpose is its own tests'.
 */
const frameOver = (parts: object): FrameGraph =>
  ({
    id: 'purposes',
    authored: 'wgsl',
    modules: [],
    resources: [
      { kind: 'uniform' },
      { kind: 'vertices' },
      ...Array.from({ length: 4 }, () => ({ kind: 'buffer', bytes: 256, access: 'read' })),
    ],
    pipelines: [],
    passes: [],
    ...parts,
  }) as unknown as FrameGraph;

const whole = (index: number) => ({ group: 0, binding: index, resource: buffer(index), visibility: ['vertex'] });

describe('a buffer is known by what names it', () => {
  it('tells a slice a draw from a buffer bound whole, and leaves the uniform block out', () => {
    const found = bufferPurposes(
      frameOver({ pipelines: [{ kind: 'render', bindings: [whole(0), whole(3), { ...whole(2), perDraw: { size: 16 } }] }] })
    );
    expect([...found.slices]).toEqual([2]);
    expect([...found.drawnFrom]).toEqual([3]);
  });

  it('does not call a buffer a compute pipeline binds one that is drawn from', () => {
    const found = bufferPurposes(frameOver({ pipelines: [{ kind: 'compute', bindings: [whole(3)] }] }));
    expect(found.drawnFrom.size).toBe(0);
  });

  it('keeps the order the frame names them in, which is the order WebGL 2 makes them in', () => {
    const found = bufferPurposes(
      frameOver({
        pipelines: [
          { kind: 'render', bindings: [whole(4)] },
          { kind: 'render', bindings: [whole(2), whole(4)] },
        ],
      })
    );
    expect([...found.drawnFrom]).toEqual([4, 2]);
  });

  it('keeps the two kinds of answer a query gives apart', () => {
    const found = bufferPurposes(
      frameOver({
        pipelines: [{ kind: 'render', bindings: [] }],
        passes: [{ pipeline: pipelineHandle(0), timed: buffer(2), visible: buffer(3), draws: [] }],
      })
    );
    expect([...found.times]).toEqual([2]);
    expect([...found.samples]).toEqual([3]);
  });

  it('asks for the longest set of counts any pass reads from one buffer', () => {
    const from = { indirect: buffer(2) };
    const compute = { kind: 'compute', bindings: [] };
    const draw = { kind: 'render', bindings: [] };
    const ordered = { ...draw, geometry: vertices(1) };
    const passes = [
      { pipeline: pipelineHandle(0), groups: from },
      { pipeline: pipelineHandle(1), draws: [from] },
      { pipeline: pipelineHandle(2), draws: [{ vertices: 3 }, from] },
    ];
    const read = (count: number) =>
      bufferPurposes(frameOver({ pipelines: [compute, draw, ordered], passes: passes.slice(0, count).reverse() })).counts;
    expect([1, 2, 3].map((count) => read(count).get(2))).toEqual([12, 16, 20]);
  });

  it('finds none where a frame has no buffer', () => {
    const found = bufferPurposes(corpusFrame('core-blend'));
    expect(Object.values(found).map((used) => used.size)).toEqual([0, 0, 0, 0, 0]);
  });
});
