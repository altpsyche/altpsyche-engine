import { describe, expect, it } from 'vitest';
import { WGSL_DOCUMENT, frameOf, refusal, webgpuCapabilities, wgslDescription } from '@altpsyche/engine';
import type { FrameGraph } from '@altpsyche/engine';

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
});
