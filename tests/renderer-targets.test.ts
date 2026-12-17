import type { WgslFrameGraph } from '@altpsyche/engine';
import { BLEND_MODE } from '../index.js';
import { describe, expect, it } from 'vitest';
import { createWebGPUBackend } from '../gpu/webgpu';
import { createFakeGPU } from './support/fake-gpu';
import { moduleHandle, pipelineHandle, texture, uniform } from '../graph/handles.js';
import type { RenderPassSpec, RenderPipelineSpec, FrameGraph, TextureResource } from '@altpsyche/engine';

/**
 * A fragment stage returning more than one colour, and a colour mixed with what
 * the attachment already held rather than replacing it.
 *
 * The two halves are split the way the card takes them. A format and a blend are
 * compiled into the pipeline, and the textures are what a pass is opened with, so
 * two passes writing one set of textures is how a surface comes to be drawn over
 * another one. A pipeline naming its own targets writes textures and not the
 * frame, which is what keeps the frame's own format the backend's answer alone:
 * a description that carried a copy of it could disagree with it.
 *
 * Nothing here draws, so what the second colour holds is a frame rather than a
 * trace. That is the preset's to answer.
 */

const TWO = `struct Uniforms { u_time: f32, u_resolution: vec2<f32> };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct Colours { @location(0) picture: vec4<f32>, @location(1) distance: vec4<f32> };

@vertex
fn corners(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  var at = array(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(at[which], 0.0, 1.0);
}

@fragment
fn both(@builtin(position) at: vec4<f32>) -> Colours {
  let shade = at.xy / uniforms.u_resolution;
  return Colours(vec4<f32>(shade, uniforms.u_time, 1.0), vec4<f32>(vec3<f32>(at.z), 1.0));
}`;

/** Alpha as the card mixes it: the new colour by its own alpha, plus what was
 * there by one minus it. */
/** The blend every one of these draws under. It is the published table's own
 * entry rather than a fourth copy of the same four factors, which is what item 1
 * step 3 put on the door: one spelling of `over` in the package, and a test that
 * spelled it itself could drift from what a consumer gets. */
const OVER: GPUBlendState = BLEND_MODE.over;

const holds = (over: Partial<TextureResource> = {}): TextureResource => ({
  kind: 'texture',
  size: { scale: 1 },
  format: 'rgba8unorm',
  use: ['attachment'],
  ...over,
});

/** Two colours out of one fragment stage into two textures, with the first of
 * them the one a reader sees. */
const pairFrame = (over: Partial<WgslFrameGraph> = {}): FrameGraph => ({
  id: 'fixture-targets',
  authored: 'wgsl',
  resources: [
    { kind: 'uniform', block: [{ name: 'u_time', offset: 0, size: 4 }] },
    holds(),
    holds(),
  ],
  modules: [],
  pipelines: [
    {
      kind: 'render',
      source: { wgsl: { vertex: TWO, fragment: TWO } },
      vertex: { document: 'wgsl', entry: 'corners' },
      fragment: { document: 'wgsl', entry: 'both' },
      bindings: [{ group: 0, binding: 0, resource: uniform(0), visibility: ['fragment'] }],
      targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }],
    },
  ],
  passes: [
    {
      pipeline: pipelineHandle(0),
      draws: [{ vertices: 3 }],
      colour: [
        { resource: texture(1), clear: [0, 0, 0, 1] },
        { resource: texture(2), clear: [1, 1, 1, 1] },
      ],
    },
  ],
  present: texture(1),
  ...over,
});

function backendOver() {
  const gpu = createFakeGPU();
  const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true });
  if (!backend) throw new Error('the fake canvas gave no WebGPU context');
  backend.resize(800, 600);
  return { gpu, backend };
}

const attachments = (gpu: ReturnType<typeof createFakeGPU>, pass = 0) =>
  gpu.calls('beginRenderPass')[pass]?.colour as { view: string; loadOp: string; clearValue: unknown }[];

describe('a fragment stage writing more than one colour', () => {
  it('is given one target per colour, in the order the stage returns them', () => {
    const { gpu, backend } = backendOver();
    backend.program(pairFrame());

    const descriptor = gpu.calls('createRenderPipeline')[0]?.descriptor as GPURenderPipelineDescriptor;
    expect([...(descriptor.fragment?.targets ?? [])]).toEqual([{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }]);
  });

  it('writes the textures the pass attaches rather than the frame the backend holds', () => {
    const { gpu, backend } = backendOver();
    backend.program(pairFrame()).draw();

    expect(attachments(gpu).map((attachment) => attachment.view)).toEqual(['texture1.view', 'texture2.view']);
    // The frame is copied from whichever texture the description shows, so the
    // one the reader sees is named rather than being whichever the card happened
    // to hold.
    expect(gpu.calls('copyTextureToTexture').map((call) => [call.from, call.to])).toEqual([['texture1', 'frame']]);
  });

  it('empties each attachment to the value it names', () => {
    const { gpu, backend } = backendOver();
    backend.program(pairFrame()).draw();

    expect(attachments(gpu).map((attachment) => [attachment.loadOp, attachment.clearValue])).toEqual([
      ['clear', { r: 0, g: 0, b: 0, a: 1 }],
      ['clear', { r: 1, g: 1, b: 1, a: 1 }],
    ]);
  });

  it('merges a second pass that loads the same attachments into one render pass', () => {
    const { gpu, backend } = backendOver();
    const frame = pairFrame();
    const second = {
      pipeline: pipelineHandle(0),
      draws: [{ vertices: 3 }],
      colour: [{ resource: texture(1) }, { resource: texture(2) }],
    };
    backend.program(pairFrame({ passes: [...frame.passes, second] })).draw();

    // The second pass names no clear, so it builds on the first over the same
    // two attachments, and its pipeline samples neither — so the two draws are
    // one render pass rather than two, which is item 1's pass merge and what the
    // recording double counts as one `beginRenderPass`.
    expect(gpu.calls('beginRenderPass')).toHaveLength(1);
    // The one pass opens with the first pass's clears — a merge never re-clears
    // between the draws it joins — and replays both passes' recorded draws into it.
    expect(attachments(gpu).map((attachment) => [attachment.loadOp, attachment.clearValue])).toEqual([
      ['clear', { r: 0, g: 0, b: 0, a: 1 }],
      ['clear', { r: 1, g: 1, b: 1, a: 1 }],
    ]);
    expect(gpu.calls('executeBundles')[0]?.bundles).toHaveLength(2);
  });

  it('writes the frame itself where the pipeline names no targets, which is every shader on the site', () => {
    const { gpu, backend } = backendOver();
    const frame = pairFrame();
    const single = { ...(frame.pipelines[0] as RenderPipelineSpec), targets: undefined };
    backend
      .program(
        pairFrame({ pipelines: [single], passes: [{ pipeline: pipelineHandle(0), draws: [{ vertices: 3 }] }], present: undefined })
      )
      .draw();

    const descriptor = gpu.calls('createRenderPipeline')[0]?.descriptor as GPURenderPipelineDescriptor;
    expect([...(descriptor.fragment?.targets ?? [])]).toEqual([{ format: 'rgba8unorm' }]);
    expect(attachments(gpu).map((attachment) => [attachment.view, attachment.loadOp])).toEqual([
      ['frame.view', 'clear'],
    ]);
  });

  it('is clipped to a rectangle held to the attachment it writes and not to the frame', () => {
    const clippedTo = (scale: number, scissor: { x: number; y: number; width: number; height: number }) => {
      const { gpu, backend } = backendOver();
      const frame = pairFrame();
      const pass = { ...(frame.passes[0] as RenderPassSpec), scissor };
      backend
        .program(
          pairFrame({
            resources: [frame.resources[0] as never, holds({ size: { scale } }), holds({ size: { scale } })],
            passes: [pass],
            present: undefined,
          })
        )
        .draw();
      const { x, y, width, height } = gpu.calls('setScissorRect')[0]!;
      return [x, y, width, height];
    };
    // The frame is 800 by 600. In a target twice that, this rectangle is wholly past the
    // frame and wholly inside the target, and clamping it to the frame left nothing.
    expect(clippedTo(2, { x: 1000, y: 700, width: 100, height: 200 })).toEqual([1000, 700, 100, 200]);
    // In one half that it runs past the edge, which a clamp to the frame let through to
    // a card that refuses it.
    expect(clippedTo(0.5, { x: 300, y: 200, width: 400, height: 300 })).toEqual([300, 200, 100, 100]);
  });

  it('turns with the swap, so a pass never writes the half its pipeline is reading', () => {
    const { gpu, backend } = backendOver();
    const frame = pairFrame();
    const program = backend.program(
      pairFrame({
        // The pair is declared both ways round for the same reason a binding is:
        // one half is read this frame and written the next, and which is which is
        // the backend's business rather than the source's.
        resources: [
          frame.resources[0] as never,
          holds({ use: ['attachment', 'sample'] }),
          holds({ use: ['attachment', 'sample'] }),
        ],
        swap: [[texture(1), texture(2)]],
      })
    );
    program.draw();
    program.draw();

    expect([0, 1].map((pass) => attachments(gpu, pass).map((attachment) => attachment.view))).toEqual([
      ['texture1.view', 'texture2.view'],
      ['texture2.view', 'texture1.view'],
    ]);
  });
});

describe('a colour mixed with what the attachment held', () => {
  const blended = (): FrameGraph => {
    const frame = pairFrame();
    const pipeline = frame.pipelines[0] as RenderPipelineSpec;
    return {
      ...frame,
      pipelines: [{ ...pipeline, targets: [{ format: 'rgba8unorm', blend: OVER }, { format: 'rgba8unorm' }] }],
    };
  };

  it('reaches the card on the target it was named on and on no other', () => {
    const { gpu, backend } = backendOver();
    backend.program(blended());

    const descriptor = gpu.calls('createRenderPipeline')[0]?.descriptor as GPURenderPipelineDescriptor;
    expect([...(descriptor.fragment?.targets ?? [])]).toEqual([
      { format: 'rgba8unorm', blend: OVER },
      { format: 'rgba8unorm' },
    ]);
  });

  it('is written into the trace beside the format, since both are the pipeline rather than the pass', () => {
    const { gpu, backend } = backendOver();
    backend.program(blended());

    expect(gpu.calls('createRenderPipeline')[0]?.targets).toEqual([
      { format: 'rgba8unorm', blend: OVER },
      { format: 'rgba8unorm', blend: undefined },
    ]);
  });
});

describe('what a description disagreeing with itself about its colours is refused with', () => {
  const refuses = (over: Partial<WgslFrameGraph>, said: string) => {
    const { backend } = backendOver();
    expect(() => backend.program(pairFrame(over))).toThrow(said);
  };

  it('refuses a pipeline writing colours the pass attaches nothing for', () => {
    refuses(
      { passes: [{ pipeline: pipelineHandle(0), draws: [{ vertices: 3 }] }] },
      'the pass on pipeline 0 writes 2 colours and attaches none'
    );
  });

  it('refuses a pass attaching textures through a pipeline that writes the frame', () => {
    const frame = pairFrame();
    refuses(
      { pipelines: [{ ...(frame.pipelines[0] as RenderPipelineSpec), targets: undefined }] },
      'the pass on pipeline 0 attaches 2 textures and its pipeline writes the frame'
    );
  });

  it('refuses a count that does not match, rather than writing as many as it has', () => {
    refuses(
      { passes: [{ pipeline: pipelineHandle(0), draws: [{ vertices: 3 }], colour: [{ resource: texture(1), clear: [0, 0, 0, 1] }] }] },
      'the pass on pipeline 0 writes 2 colours and attaches 1 textures'
    );
  });

  it('refuses a name that is no texture the frame declares', () => {
    const frame = pairFrame();
    const passes = [
      {
        pipeline: pipelineHandle(0),
        draws: [{ vertices: 3 }],
        colour: [
          { resource: texture(1), clear: [0, 0, 0, 1] as [number, number, number, number] },
          { resource: texture(0) },
        ],
      },
    ];
    // The validator front-runs the plan here: the colour handle resolves to the
    // uniform at index 0, so it is refused for its kind before the plan reads it.
    refuses(
      { passes, present: frame.present },
      'the frame for "fixture-targets" writes colour into resource 0, which is a uniform where a texture was wanted'
    );
  });

  it('refuses a texture in a format the colour written into it is not', () => {
    refuses(
      {
        resources: [pairFrame().resources[0] as never, holds(), holds({ format: 'rgba16float' })],
      },
      'the pass on pipeline 0 writes colour 1 as rgba8unorm into resource 2, which is rgba16float'
    );
  });

  it('refuses a texture that never asked to be an attachment', () => {
    refuses(
      { resources: [pairFrame().resources[0] as never, holds(), holds({ use: ['sample'] })] },
      'the frame for "fixture-targets" writes colour into resource 2, which is no attachment it declares'
    );
  });

  it('refuses a pass keeping a colour no earlier pass of the frame wrote', () => {
    refuses(
      {
        passes: [
          { pipeline: pipelineHandle(0), draws: [{ vertices: 3 }], colour: [{ resource: texture(1) }, { resource: texture(2) }] },
        ],
      },
      'the pass on pipeline 0 keeps the colour in resource 1, which no earlier pass wrote'
    );
  });
});
