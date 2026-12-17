import { describe, expect, it } from 'vitest';
import { AGREEMENTS } from '../fixtures/agreement';
import { createWebGL2Backend } from '../gpu/webgl2';
import type { WgslFrameGraph } from '../graph/types';
import { glslFrameOf } from '../toy/frame';
import { createFakeGL } from './support/fake-gl';

/**
 * What each pass of a swapping frame draws into and reads on WebGL 2, followed through
 * the context's own binding points (item 25 step 2). `gates/agree.mjs` reads the pixels;
 * this is where a resize between two turns is looked at, which that gate does not do.
 */
const drawnOver = (name: string, sizes: number[]) => {
  const gl = createFakeGL();
  const graph = glslFrameOf(AGREEMENTS.find((one) => one.frame.id === name)!.frame as WgslFrameGraph)!;
  const names = new Map<unknown, string>();
  const attached = new Map<unknown, Record<number, string>>();
  const units: string[] = [];
  let bound: unknown = null;
  let unit = 0;
  const drawn: { into: string[]; reads: string[]; depth: boolean }[] = [];
  const context = gl.canvas.getContext('webgl2') as unknown as Record<string, (...args: never[]) => unknown>;
  /** Follows a call on its way through. */
  const follow = (call: string, see: (...args: never[]) => void) => {
    const made = context[call]!;
    context[call] = (...args: never[]) => {
      see(...args);
      return made(...args);
    };
  };
  const created = context['createTexture']!;
  context['createTexture'] = () => {
    const texture = created();
    names.set(texture, `texture${names.size}`);
    return texture;
  };
  follow('bindFramebuffer', (_target, framebuffer) => (bound = framebuffer));
  follow('activeTexture', (at: number) => (unit = at - 0x84c0));
  follow('bindTexture', (_target, texture) => (units[unit] = names.get(texture)!));
  follow('framebufferTexture2D', (_target, point: number, _face, texture) => {
    attached.set(bound, { ...attached.get(bound), [point]: names.get(texture)! });
  });
  follow('framebufferRenderbuffer', (_target, point: number) => {
    attached.set(bound, { ...attached.get(bound), [point]: 'depth' });
  });
  follow('drawArrays', () => {
    const held = Object.values(attached.get(bound) ?? {});
    drawn.push({ into: held.filter((one) => one !== 'depth'), reads: [...units], depth: held.includes('depth') });
  });
  const backend = createWebGL2Backend(gl.canvas, { pixelsOnly: true })!;
  backend.resize(sizes[0]!, sizes[0]!);
  const program = backend.program(graph);
  for (const size of sizes) {
    backend.resize(size, size);
    program.draw();
  }
  return drawn;
};

describe('a pair on WebGL 2', () => {
  // The surface is the first texture a backend makes, so the pair is told apart by which
  // of its own two a pass draws into.
  it('is drawn into one half after the other, with the depth attached to both, across a resize', () => {
    const drawn = drawnOver('agree-pair-depth', [16, 16, 32, 32]);
    const into = drawn.map((one) => one.into.join());
    expect(drawn.every((one) => one.depth && one.into.length === 1)).toBe(true);
    // Two passes a frame into one half, then two into the other.
    const [first, , second] = into;
    expect(first).not.toBe(second);
    expect(into).toEqual([first, first, second, second, first, first, second, second]);
    expect(drawn.filter((_, pass) => pass % 2 === 0).map((one) => one.reads[0])).toEqual([second, first, second, first]);
  });

  it('turns every pair a pass writes at once, and keeps each half at its own point', () => {
    const drawn = drawnOver('agree-two-pairs', [16, 32, 32]);
    const written = drawn.filter((_, pass) => pass % 3 === 0);
    const [a, b] = written[0]!.into;
    const [c, d] = written[1]!.into;
    expect(new Set([a, b, c, d]).size).toBe(4);
    expect(written.map((one) => one.into)).toEqual([[a, b], [c, d], [a, b]]);
    expect(written.map((one) => one.reads.slice(0, 2))).toEqual([[c, d], [a, b], [c, d]]);
    expect(written.every((one) => one.depth)).toBe(true);
  });
});
