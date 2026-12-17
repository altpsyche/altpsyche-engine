import { describe, expect, it } from 'vitest';
import { validate } from '../graph/validate';
import { createWebGL2Backend } from '../gpu/webgl2';
import { createWebGPUBackend } from '../gpu/webgpu';
import { createFakeGL } from './support/fake-gl';
import { createFakeGPU } from './support/fake-gpu';
import { pipelineHandle, texture, uniform } from '../graph/handles';
import type { FrameGraph, RenderPassSpec, RenderPipelineSpec, TextureResource } from '@altpsyche/engine';

/**
 * What a pass attaches is held to what its pipeline writes and tests, in one sentence
 * on both backends (item 31 step 2).
 *
 * These rules stood in `submit/plan.ts`, which only the WebGPU backend reaches, so
 * WebGL 2 drew most of the frames below. Each case bends one field of a frame both
 * backends take, and asks for the sentence from `validate` and from each backend.
 */

const SOURCE = `struct U { u_time: f32 };
@group(0) @binding(0) var<uniform> uniforms: U;
@vertex fn warp(@builtin(vertex_index) which: u32) -> @builtin(position) vec4<f32> {
  return vec4<f32>(f32(which), 0.0, 0.0, 1.0);
}
@fragment fn shade() -> @location(0) vec4<f32> {
  return vec4<f32>(uniforms.u_time, 0.0, 0.0, 1.0);
}`;
const GLSL_VERTEX = '#version 300 es\nvoid main(){gl_Position=vec4(0.0,0.0,0.0,1.0);}';
const GLSL_FRAGMENT = '#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main(){c=vec4(1.0);}';

const picture = (over: Partial<TextureResource> = {}): TextureResource => ({
  kind: 'texture',
  size: { scale: 1 },
  format: 'rgba8unorm',
  use: ['attachment'],
  ...over,
});

/** The parts a case may bend. Resource 1 is the colour drawn into at four samples, 2 is
 * what it is averaged into and shown, 3 is the depth and 4 a colour at one sample. */
interface Parts {
  resources: TextureResource[];
  pipeline: RenderPipelineSpec;
  passes: RenderPassSpec[];
}

const DEPTH = { format: 'depth24plus-stencil8', compare: 'less', write: true, stencil: 'mark' } as const;
const CLEARED = [0, 0, 0, 1] as [number, number, number, number];

const parts = (): Parts => ({
  resources: [
    picture({ samples: 4 }),
    picture(),
    picture({ format: 'depth24plus-stencil8', samples: 4 }),
    picture(),
  ],
  pipeline: {
    kind: 'render',
    source: { wgsl: { vertex: SOURCE, fragment: SOURCE } },
    vertex: { document: 'wgsl', entry: 'warp' },
    fragment: { document: 'wgsl', entry: 'shade' },
    bindings: [{ group: 0, binding: 0, resource: uniform(0), visibility: ['fragment'] }],
    targets: [{ format: 'rgba8unorm' }],
    samples: 4,
    depth: DEPTH,
  },
  passes: [
    {
      pipeline: pipelineHandle(0),
      draws: [{ vertices: 3 }],
      colour: [{ resource: texture(1), clear: CLEARED, resolve: texture(2) }],
      depth: { resource: texture(3), clear: 1, stencilClear: 0 },
    },
  ],
});

const frameOf = ({ resources, pipeline, passes }: Parts, authored: 'wgsl' | 'glsl'): FrameGraph =>
  ({
    id: 'fixture',
    authored,
    resources: [{ kind: 'uniform', block: [{ name: 'u_time', offset: 0, size: 4 }] }, ...resources],
    modules: [],
    pipelines: [
      authored === 'wgsl'
        ? pipeline
        : {
            ...pipeline,
            source: { glsl: { vertex: GLSL_VERTEX, fragment: GLSL_FRAGMENT } },
            vertex: { document: 'vertex', entry: 'main' },
            fragment: { document: 'fragment', entry: 'main' },
            bindings: [],
          },
    ],
    passes,
  }) as FrameGraph;

/** A frame at one sample, for the rules a multisampled one would break another of first. */
const single = (one: Parts): void => {
  delete one.pipeline.samples;
  delete one.resources[2]!.samples;
  one.passes[0]!.colour = [{ resource: texture(4), clear: CLEARED }];
};

const CASES: [string, (one: Parts) => void, string][] = [
  [
    'a pipeline that tests depth over a pass that keeps none',
    (one) => delete one.passes[0]!.depth,
    'the pass on pipeline 0 tests depth and attaches nothing to keep it in',
  ],
  [
    'a pass that keeps depth under a pipeline that tests none',
    (one) => delete one.pipeline.depth,
    'the pass on pipeline 0 keeps depth in resource 3 and its pipeline tests none',
  ],
  [
    'a depth kept in another format than the one tested',
    (one) => (one.resources[2]!.format = 'depth24plus'),
    'the pass on pipeline 0 tests depth as depth24plus-stencil8 and keeps it in resource 3, which is depth24plus',
  ],
  [
    'a test against a format with no depth and no stencil',
    (one) => {
      one.resources[2]!.format = 'rgba8unorm';
      one.pipeline.depth = { format: 'rgba8unorm' };
    },
    'the frame for "fixture" tests against resource 3, which is rgba8unorm and keeps no depth or stencil',
  ],
  [
    'a depth in a texture that is no attachment',
    (one) => {
      single(one);
      one.resources[2]!.use = ['sample'];
    },
    'the frame for "fixture" keeps depth in resource 3, which is no attachment it declares',
  ],
  [
    'a depth kept that nothing wrote',
    (one) => (one.passes[0]!.depth = { resource: texture(3), stencilClear: 0 }),
    'the pass on pipeline 0 keeps the depth in resource 3, which no earlier pass wrote',
  ],
  [
    'a mask kept that nothing wrote',
    (one) => (one.passes[0]!.depth = { resource: texture(3), clear: 1 }),
    'the pass on pipeline 0 keeps the mask in resource 3, which no earlier pass wrote',
  ],
  [
    'a pipeline that writes colours over a pass that attaches none',
    (one) => delete one.passes[0]!.colour,
    'the pass on pipeline 0 writes 1 colours and attaches none',
  ],
  [
    'several samples a pixel drawn into the frame',
    (one) => {
      delete one.pipeline.targets;
      delete one.passes[0]!.colour;
    },
    'the pass on pipeline 0 draws 4 samples a pixel into the frame',
  ],
  [
    'a pass that attaches textures under a pipeline that writes the frame',
    (one) => delete one.pipeline.targets,
    'the pass on pipeline 0 attaches 1 textures and its pipeline writes the frame',
  ],
  [
    'more colours written than attached',
    (one) => (one.pipeline.targets = [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }]),
    'the pass on pipeline 0 writes 2 colours and attaches 1 textures',
  ],
  [
    'a colour written as another format than its texture',
    (one) => (one.pipeline.targets = [{ format: 'rgba16float' }]),
    'the pass on pipeline 0 writes colour 0 as rgba16float into resource 1, which is rgba8unorm',
  ],
  [
    'a colour in a texture that is no attachment',
    (one) => {
      single(one);
      one.resources[3]!.use = ['sample'];
    },
    'the frame for "fixture" writes colour into resource 4, which is no attachment it declares',
  ],
  [
    'a colour kept that nothing wrote',
    (one) => delete one.passes[0]!.colour![0]!.clear,
    'the pass on pipeline 0 keeps the colour in resource 1, which no earlier pass wrote',
  ],
  [
    'several samples averaged nowhere',
    (one) => delete one.passes[0]!.colour![0]!.resolve,
    'the pass on pipeline 0 keeps several samples a pixel in resource 1 and averages them nowhere',
  ],
  [
    'one sample averaged',
    (one) => {
      single(one);
      one.passes[0]!.colour![0]!.resolve = texture(2);
    },
    'the pass on pipeline 0 averages resource 4 into resource 2 and it keeps one sample a pixel',
  ],
  [
    'an average into a texture that is no attachment',
    (one) => (one.resources[1]!.use = ['sample']),
    'the frame for "fixture" averages resource 1 into resource 2, which is no attachment it declares',
  ],
  [
    'an average into a picture of another size',
    (one) => (one.resources[1]!.size = { scale: 0.5 }),
    'the pass on pipeline 0 averages resource 1 into resource 2, which is not the same picture keeping one sample',
  ],
];

const onWebGL2 = (frame: FrameGraph) => {
  const backend = createWebGL2Backend(createFakeGL().canvas);
  if (!backend) throw new Error('the fake canvas gave no WebGL 2 context');
  return () => backend.program(frame);
};
const onWebGPU = (frame: FrameGraph) => {
  const gpu = createFakeGPU();
  const backend = createWebGPUBackend(gpu.canvas, gpu.device, { pixelsOnly: true });
  if (!backend) throw new Error('the fake canvas gave no WebGPU context');
  backend.resize(800, 600);
  return () => backend.program(frame);
};

describe('what a pass attaches agrees with what its pipeline says, on both backends', () => {
  it('passes the frame every case below bends, and that frame at one sample', () => {
    for (const bend of [() => {}, single]) {
      const one = parts();
      bend(one);
      expect(() => validate(frameOf(one, 'wgsl'))).not.toThrow();
      expect(onWebGL2(frameOf(one, 'glsl'))).not.toThrow();
      expect(onWebGPU(frameOf(one, 'wgsl'))).not.toThrow();
    }
  });

  describe.each(CASES)('%s', (_name, bend, sentence) => {
    const bent = (authored: 'wgsl' | 'glsl') => {
      const one = parts();
      bend(one);
      return frameOf(one, authored);
    };

    it('is refused by validate', () => expect(() => validate(bent('wgsl'))).toThrow(sentence));
    it('is refused by WebGL 2', () => expect(onWebGL2(bent('glsl'))).toThrow(sentence));
    it('is refused by WebGPU', () => expect(onWebGPU(bent('wgsl'))).toThrow(sentence));
  });

  it('lets a pass draw over what the pass before it averaged', () => {
    const one = parts();
    const frame = frameOf(one, 'wgsl');
    const over: RenderPipelineSpec = { ...one.pipeline };
    delete over.samples;
    delete over.depth;
    frame.pipelines.push(over);
    const colour = [{ resource: texture(2) }];
    frame.passes.push({ pipeline: pipelineHandle(1), draws: [{ vertices: 3 }], colour });
    expect(() => validate(frame)).not.toThrow();
  });
});
