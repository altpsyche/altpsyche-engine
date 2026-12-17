import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WGSL_DOCUMENT, frameOf, glslFrame, glslFrameOf, reflect, refusal, webgpuCapabilities, wgslDescription, wgslFrame } from '@altpsyche/engine';
import type { FrameGraph, GlslFrameGraph, RenderPipelineSpec, WgslFrameGraph } from '@altpsyche/engine';
import { frameKey } from '../pipeline/cache.js';

/** What a loader's frame and a translated one carry over from the description they are
 * made of (ROADMAP item 40). Both are built field by field, so a field left out is lost
 * with nothing said. */

const CODE = '@fragment fn fragMain() -> @location(0) vec4<f32> { return vec4<f32>(1.0); }';
const filled = (over: Partial<FrameGraph>): FrameGraph =>
  frameOf('filled', { ...wgslDescription(CODE), ...over } as FrameGraph, { [WGSL_DOCUMENT]: CODE });

describe('a frame filled from its description', () => {
  it('keeps what the description requires, so a machine without it is refused', () => {
    const frame = filled({ requires: ['depth-clamp'] });
    expect(frame.requires).toEqual(['depth-clamp']);
    expect(refusal(frame, { backend: 'webgpu', capabilities: webgpuCapabilities([]) })).toMatch(/needs depth-clamp/);
    expect('requires' in filled({})).toBe(false);
  });

  it('keeps that its names are numbered, and so does its translation', () => {
    const frame = filled({ numberedNames: true }) as WgslFrameGraph;
    expect(frame.numberedNames).toBe(true);
    const [pipeline] = frame.pipelines as RenderPipelineSpec[];
    const bakedIn = { ...pipeline!, vertex: { document: 'wgsl', entry: 'v' }, source: { ...pipeline!.source, glsl: { vertex: 'v', fragment: 'f' } } };
    const translated = glslFrameOf({ ...frame, pipelines: [bakedIn] } as WgslFrameGraph) as GlslFrameGraph;
    expect(translated.numberedNames).toBe(true);
  });

  it('is another program where its names are numbered, since they are fed another way', () => {
    const frame = filled({});
    expect(frameKey({ ...frame, numberedNames: true })).not.toBe(frameKey(frame));
  });
});

describe('the names of a source a translator numbered', () => {
  const slang = (file: string) => readFileSync(new URL(`../fixtures/source/slang/${file}`, import.meta.url), 'utf-8');
  const asWritten = ['u_light', 'u_light_2'];
  const names = (frame: FrameGraph) => reflect(frame).map((uniform) => uniform.name);

  it('are read as they were written, from either language', () => {
    // Slang opens a struct on the line after its name, which `reflect` does not read yet
    // (ROADMAP, the candidates item 40 left), so it is closed up here.
    const wgsl = wgslFrame('numbered', slang('numbered.wgsl').replace(/\n\{/g, ' {'), []);
    const glsl = glslFrame('numbered', '#version 300 es\nvoid main(){}', slang('numbered.frag.glsl'));
    for (const frame of [wgsl, glsl]) {
      expect(names({ ...frame, numberedNames: true })).toEqual(asWritten);
      expect(names(frame)).toEqual(['u_light_0', 'u_light_2_0']);
    }
  });
});
