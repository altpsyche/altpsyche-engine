import { describe, expect, it } from 'vitest';
import { createWebGL2Backend } from '../gpu/webgl2';
import { pipelineHandle, texture } from '../graph/handles';
import type { GlslFrameGraph, TextureResource } from '../graph/types';
import { createFakeGL } from './support/fake-gl';

/** A texture is made in the format it declares (item 31 step 4). What the pixels then
 * come to is `gates/agree.mjs`'s to say; this holds the calls. */

const VERTEX = '#version 300 es\nvoid main(){gl_Position=vec4(0.0);}';
const FRAGMENT = '#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main(){c=vec4(1.0);}';

const drawing = (resource: Omit<TextureResource, 'kind'>, present = false): GlslFrameGraph => ({
  id: 'formats',
  authored: 'glsl',
  modules: [],
  resources: [{ kind: 'texture', ...resource }],
  pipelines: [
    {
      kind: 'render',
      source: { glsl: { vertex: VERTEX, fragment: FRAGMENT } },
      vertex: { document: 'vertex', entry: 'main' },
      fragment: { document: 'fragment', entry: 'main' },
      bindings: [],
      ...(present ? { targets: [{ format: resource.format }] } : {}),
    },
  ],
  passes: [
    {
      pipeline: pipelineHandle(0),
      draws: [{ vertices: 3 }],
      ...(present ? { colour: [{ resource: texture(0), clear: [0, 0, 0, 1] as [number, number, number, number] }] } : {}),
    },
  ],
  ...(present ? { present: texture(0) } : {}),
});

const built = (frame: GlslFrameGraph) => {
  const gl = createFakeGL();
  const backend = createWebGL2Backend(gl.canvas, { pixelsOnly: true })!;
  const before = gl.calls.length;
  return { gl, backend, program: backend.program(frame), since: () => gl.calls.slice(before) };
};

describe('a WebGL 2 texture keeps the format it declares', () => {
  it.each([
    ['rgba16float', 0x881a, 0x1908, 0x140b, 8],
    ['rgba32float', 0x8814, 0x1908, 0x1406, 16],
    ['rgb10a2unorm', 0x8059, 0x1908, 0x8368, 4],
    ['r8unorm', 0x8229, 0x1903, 0x1401, 1],
    ['rgba8unorm-srgb', 0x8c43, 0x1908, 0x1401, 4],
  ] as const)('%s', (format, internal, channels, type, wide) => {
    // One byte into a larger buffer, which a typed array of wider elements cannot start at.
    const data = new Uint8Array(new ArrayBuffer(3 * wide + 1), 1);
    const { since } = built(drawing({ size: { width: 3, height: 1 }, format, use: ['sample'], data }));
    const upload = since().find((call) => call.call === 'texImage2D');
    expect(upload).toMatchObject({ internal, format: channels, type, byteLength: 3 * wide });
    expect(since().filter((call) => call.call === 'pixelStorei').map((call) => call.value)).toEqual([1, 4]);
  });

  it('refuses by name a format it has no texture for', () => {
    expect(() => built(drawing({ size: { width: 1, height: 1 }, format: 'rgba8uint', use: ['sample'] }))).toThrow(
      'the frame for "formats" keeps resource 0 in rgba8uint, which this backend has no texture for'
    );
  });
});

describe('an sRGB picture is shown through a draw and the rest through a blit', () => {
  const shown = (format: GPUTextureFormat) => {
    const { gl, backend, program, since } = built(drawing({ size: { scale: 1 }, format, use: ['attachment'] }, true));
    program.draw();
    program.draw();
    program.dispose();
    const calls = since().map((call) => call.call);
    backend.dispose();
    return { blits: calls.filter((call) => call === 'blitFramebuffer').length, draws: calls.filter((call) => call === 'drawArrays').length, gl };
  };

  it('draws once more a frame, and gives the program back with the backend', () => {
    const { blits, draws, gl } = shown('rgba8unorm-srgb');
    expect({ blits, draws }).toEqual({ blits: 0, draws: 4 });
    expect(gl.alive().program).toBe(0);
  });

  it('blits a format that stores light as it is', () => {
    const { blits, draws } = shown('rgba8unorm');
    expect({ blits, draws }).toEqual({ blits: 2, draws: 2 });
  });
});
