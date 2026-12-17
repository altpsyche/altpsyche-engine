/**
 * The levels of a texture below its first, drawn each from the one above (item 50).
 *
 * WebGPU makes none of its own. A backend holds one of these for its whole life, since every
 * ladder of every program is drawn the same way.
 */
import type { Arena } from '../resource/arena.js';
import type { GpuResource } from './webgpu-resources.js';

/** The program that draws one level of a ladder from the level above it, which is
 * a read of the bigger level averaged into the smaller one by the sampler. It is
 * written here for the same reason the three corners are: nothing about it varies
 * per shader, and WebGPU makes no levels of its own.
 *
 * A sampled read at the middle of each of the smaller level's pixels is four
 * pixels of the bigger one averaged, because a linear sampler reads between
 * pixels and the smaller level's middles fall exactly between them. */
const DOWNSAMPLE = `
@group(0) @binding(0) var above : texture_2d<f32>;
@group(0) @binding(1) var averaging : sampler;

@fragment
fn main(@builtin(position) at : vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(above, 0)) * 0.5;
  return textureSample(above, averaging, at.xy / size);
}`;

/** How many levels a texture of this size has, which is a halving at a time
 * until a side reaches one pixel. It is worked out from the size rather than
 * declared, because a count that disagrees with the size is a level the card
 * either refuses to make or never fills. */
export const levelsOf = (across: number, down: number) => Math.floor(Math.log2(Math.max(across, down))) + 1;

/** Draws the levels of one texture, `levels` counting the first. */
export type FillLadder = (texture: GPUTexture, levels: number) => void;

export function createLadder(device: GPUDevice, arena: Arena<GpuResource>, fullscreen: GPUShaderModule): FillLadder {
  /** The pipeline, the sampler and the layout the ladder is drawn with, built once
   * for the backend rather than per texture, since every ladder is drawn the same
   * way. It is built on the first ladder so a backend drawing none never makes it.
   *
   * The pipeline is one per format, because a pipeline names the format it draws into
   * and a ladder is drawn into the texture's own. */
  let ladder: { layout: GPUBindGroupLayout; sampler: GPUSampler; pipelines: Map<GPUTextureFormat, GPURenderPipeline> } | null = null;
  const ladderParts = (format: GPUTextureFormat) => {
    const { layout, sampler, pipelines } = (ladder ??= ladderBase());
    let pipeline = pipelines.get(format);
    if (!pipeline) {
      pipeline = device.createRenderPipeline({
        layout: device.createPipelineLayout({ label: 'ladder-layout', bindGroupLayouts: [layout] }),
        vertex: { module: fullscreen, entryPoint: 'main' },
        fragment: {
          module: device.createShaderModule({ label: 'ladder', code: DOWNSAMPLE }),
          entryPoint: 'main',
          targets: [{ format }],
        },
      });
      pipelines.set(format, pipeline);
    }
    return { layout, sampler, pipeline };
  };
  const ladderBase = () => {
    const layout = device.createBindGroupLayout({
      label: 'ladder-bindings',
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ],
    });
    return {
      layout,
      sampler: arena.resolve(
        arena.allocate(() => device.createSampler({ label: 'averaging', magFilter: 'linear', minFilter: 'linear' }))
      ) as GPUSampler,
      pipelines: new Map<GPUTextureFormat, GPURenderPipeline>(),
    };
  };

  // Every level is drawn from the level above it, in order, since each level reads
  // what the pass before it wrote. It runs when the texture is built rather than
  // every frame, because the contents it averages arrive once.
  return (texture, levels) => {
    const parts = ladderParts(texture.format);
    const encoder = device.createCommandEncoder();
    for (let level = 1; level < levels; level++) {
      const run = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: texture.createView({ baseMipLevel: level, mipLevelCount: 1 }),
            loadOp: 'clear',
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            storeOp: 'store',
          },
        ],
      });
      run.setPipeline(parts.pipeline);
      run.setBindGroup(
        0,
        device.createBindGroup({
          layout: parts.layout,
          entries: [
            { binding: 0, resource: texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 }) },
            { binding: 1, resource: parts.sampler },
          ],
        })
      );
      run.draw(3);
      run.end();
    }
    device.queue.submit([encoder.finish()]);
  };
}
