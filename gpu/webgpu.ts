/**
 * The second backend, drawing the WGSL the build emits.
 *
 * The device arrives from outside rather than being asked for here, because
 * asking a browser for one is two awaits and every caller builds a renderer in
 * one call. The choice of backend and the device that comes with it are made
 * before the frame is fetched, since a reader is sent the target their
 * backend takes and not both.
 *
 * A shader that this refuses is refused after the fact. WebGPU reports a bad
 * pipeline through the device rather than by throwing where it was made, so the
 * message arrives a moment later, on the callback the caller hands in, carrying
 * the compiler's own line and column. A reader typing WGSL is exactly the case
 * that needs it, since the source on screen is theirs rather than one the gate
 * has drawn.
 */
import type {
  BindingSpec,
  Backend,
  DeviceReport,
  DrawSpec,
  IndexResource,
  RenderPassSpec,
  RenderPipelineSpec,
  RenderStage,
  WgslRenderSource,
  SamplerResource,
  FrameGraph,
  StencilMode,
  TextureResource,
  UniformValue,
  VertexResource,
} from '../graph/types.js';
import {
  STENCIL_STATES,
  groupsIndirectly,
  drawsCorners,
  drawsIndirectly,
  isRenderPass,
  moduleOf,
  perDrawBinding,
  resourceOf,
  uniformResourceOf,
} from '../graph/types.js';
import type { FrameTraffic } from '../graph/types.js';
import type { RendererOptions } from './renderer.js';
import type { BufferHandle, ModuleHandle, VertexHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { followsFrame, readsOf, sizeAt, sizeKey } from '../graph/refs.js';
import { Arena } from '../resource/arena.js';
import { refillBuffers } from '../resource/refill.js';
import type { Handle, Range } from '../resource/arena.js';
import { planFramePasses } from '../submit/plan.js';
import type { DrawnGeometry, FramePlan } from '../submit/plan.js';
import { runFrame, issueDraws } from '../submit/execute.js';
import type { ResolvedGeometry, ResolvedRun } from '../submit/execute.js';
import { frameStores, mergeGroups } from '../graph/attachments.js';
import { bytesPerPixel } from '../graph/cost.js';
import { blockWords, writeUniform } from '../graph/uniforms.js';
import { reflect } from '../toy/reflect.js';
import { PIPELINE_CACHE_LIMIT, PipelineCache, pipelineStructureOf } from '../pipeline/cache.js';

/** What the pipeline cache holds for one structure: the compiled pipeline and the
 * group-0 layouts its bindings ask for, plus the bands those layouts were built
 * from. All three are the static lifetime — they depend on the pipeline's
 * structure and nothing a program allocates — so they are cached together and a
 * program builds its own bind groups against the layouts. */
type CachedPipeline = {
  pipeline: GPURenderPipeline | GPUComputePipeline;
  layouts: GPUBindGroupLayout[];
  bands: BindingSpec[][];
};

/** What this backend allocates through the arena: the resident resources of §5,
 * which is everything with a lifetime longer than a compilation and shorter than
 * the program is not — a pipeline is the static lifetime and stays with the
 * pipeline cache. A sampler alone has no `destroy`, so the disposer skips it and
 * frees the rest through the object the way the backend used to. */
type GpuResource = GPUBuffer | GPUTexture | GPUSampler | GPUQuerySet;
const disposeGpuResource = (resource: GpuResource): void => {
  if ('destroy' in resource) (resource as GPUBuffer | GPUTexture | GPUQuerySet).destroy();
};

/** The three corners that cover the frame in one triangle, drawn whenever a
 * pipeline asks for `fullscreen` rather than naming a vertex document of its
 * own. It is written here rather than emitted per shader because it never
 * varies, and Slang emits a fragment entry point alone. */
const FULLSCREEN_TRIANGLE = `
@vertex
fn main(@builtin(vertex_index) corner : u32) -> @builtin(position) vec4f {
  var corners = array(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(corners[corner], 0.0, 1.0);
}`;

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

/** Asked for rather than taking the browser's preferred format, so a frame read
 * back off this backend has its channels in the order WebGL hands them over and
 * the two can be compared byte for byte. The preferred format is the other order
 * on most machines. */
const FORMAT: GPUTextureFormat = 'rgba8unorm';

/** A texture is copied back in rows padded to this, so the rows are repacked
 * before anything reads them. */
const ROW_ALIGNMENT = 256;

/** A uniform block is written in whole 16 byte lumps whatever its members
 * measure, so the buffer is rounded up to one. */
const BLOCK_ALIGNMENT = 16;

/** The optional part of the API a timed pass needs. A device without it draws the
 * pass and leaves its buffer alone, since a picture that arrives untimed is still
 * the picture. */
const TIMING = 'timestamp-query';

/** The compiler's own words about a module it would not take, in the shape an
 * editor shows a diagnostic: where it is, then what is wrong. Only errors are
 * passed on, since a warning is a module that still draws. */
function refusal(info: GPUCompilationInfo): string | null {
  const errors = info.messages.filter((message) => message.type === 'error');
  if (errors.length === 0) return null;
  return errors
    .map((message) =>
      message.lineNum > 0 ? `line ${message.lineNum}:${message.linePos}: ${message.message}` : message.message
    )
    .join('\n');
}

/**
 * Maps a staging buffer for reading, and names the one refusal a caller cannot
 * read for themselves.
 *
 * A map is where this backend meets a browser that has spent its device, and the
 * message such a browser gives is `A valid external Instance reference no longer
 * exists` — which names no call, no object and nothing a caller can do. Every
 * other refusal this package raises is a sentence, and a readback is the one door
 * where a raw DOM abort reaches a consumer through a path this package chose.
 *
 * `presented` is what makes the diagnosis a fact rather than a guess: this
 * backend knows whether it has taken the canvas's drawable, because it is the
 * only thing here that takes one. Where it has not, the browser's own message
 * stands untouched and the error is rethrown as it was — a destroyed buffer and a
 * lost device are refusals with their own causes and this must not dress them up
 * as this one. Where it has, the sentence is added and the original is kept, both
 * in the text and as the `cause`, so nothing is hidden from whoever reads it.
 *
 * Measured 2026-09-14 on Chromium 151.0.7922.34: the first `getCurrentTexture()`
 * spends the device for good under the headless software renderer and the same
 * five cases abort on none of them headed on `nvidia / blackwell`. So this is a
 * software renderer's defect, and the only thing this package can do about it is
 * say so where it happens.
 */
async function mapForReading(buffer: GPUBuffer, presented: boolean, length = buffer.size): Promise<void> {
  try {
    await buffer.mapAsync(GPUMapMode.READ, 0, length);
  } catch (cause) {
    if (!presented) throw cause;
    // The browser's own sentence, ended once: some end in a full stop and some do
    // not, and a message reading `exists.. A browser` is a message a reader stops
    // trusting the rest of.
    const raw = cause instanceof Error ? cause.message : String(cause);
    const said = raw.endsWith('.') ? raw : `${raw}.`;
    throw new Error(
      `the readback was refused on a device whose canvas drawable has been taken: ${said} ` +
        'A browser whose software renderer spends the device at its first drawable refuses every ' +
        'map after it, so a run that only collects pixels says so with `pixelsOnly: true`, which leaves the canvas alone.',
      { cause }
    );
  }
}

/** How long a refused map waits to hear that the device is lost, in milliseconds. The
 * browser refuses the map first and says so after: up to 1.1 ms later over 12 devices
 * destroyed on `nvidia / blackwell` on 2026-12-17, and one turn of the loop was read
 * missing it. Only a refusal with another cause waits the whole of this. */
const LOST_WITHIN = 100;

/** Whether the card has gone, asked after a map was refused. */
const gone = (device: GPUDevice): Promise<boolean> =>
  Promise.race([
    device.lost.then(() => true),
    new Promise<boolean>((settle) => setTimeout(settle, LOST_WITHIN, false)),
  ]);

export function createWebGPUBackend(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  device: GPUDevice,
  { onRefused, pixelsOnly = false }: Pick<RendererOptions, 'onRefused' | 'pixelsOnly'> = {}
): Backend | null {
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!context) return null;

  // The staging buffers no read is waiting on, kept so that a page reading a buffer every
  // frame makes one and not one a frame. The renderer lets sixteen reads wait at once, so
  // there are never more than that. One too small for a read is remade at that read's
  // size, so what is held settles at the largest reads a page makes at once. **To
  // reverse**: free each after its read. **What would change the answer**: a page that
  // reads something huge once, which holds its size until the backend is disposed.
  const spare: Handle[] = [];
  const stagingOf = (length: number): Handle => {
    const fits = spare.findIndex((handle) => (arena.resolve(handle) as GPUBuffer).size >= length);
    if (fits >= 0) return spare.splice(fits, 1)[0] as Handle;
    const make = () =>
      device.createBuffer({ label: 'read', size: length, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const small = spare.pop();
    return small === undefined ? arena.allocate(make) : arena.resize(small, make);
  };

  // How this arena reads a resident buffer back off the card. The buffer is copied into a
  // staging buffer, since one a shader writes cannot be mapped and mapping the frame's own
  // would take it from the next frame. The bytes are copied out of the mapping because its
  // memory is gone the moment it is given up.
  const readResidentBuffer = async (resource: GpuResource, range: Range | undefined): Promise<ArrayBuffer> => {
    const source = resource as GPUBuffer;
    const offset = range?.offset ?? 0;
    const length = range?.length ?? source.size - offset;
    const handle = stagingOf(length);
    const staging = arena.resolve(handle) as GPUBuffer;
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(source, offset, staging, 0, length);
    device.queue.submit([encoder.finish()]);

    try {
      await mapForReading(staging, presented, length);
    } catch (cause) {
      arena.free(handle);
      throw cause;
    }
    const bytes = staging.getMappedRange(0, length).slice(0);
    staging.unmap();
    if (disposed) arena.free(handle);
    else spare.push(handle);
    return bytes;
  };

  // One arena for the backend's whole life. Every buffer, texture, sampler and
  // query set it allocates is allocated through here and freed through here, so a
  // handle to a freed slot is caught rather than resolving to the slot's next
  // occupant. A program allocates into it and frees its own handles on dispose;
  // the backend's own target and averaging sampler outlive every program and are
  // freed when the backend is.
  const arena = new Arena<GpuResource>(disposeGpuResource, readResidentBuffer);

  // One pipeline cache for the backend's whole life, shared across every program it
  // builds (item 63). Two programs whose frames differ only in resident data — one
  // material's pipeline drawn over two meshes — share the one pipeline their
  // structures key to, so the second compiles none. It is bounded so the sharing
  // cannot grow card memory without end: past `PIPELINE_CACHE_LIMIT` distinct
  // structures it frees the least-recently-requested. A WebGPU pipeline the GC
  // reclaims once nothing references it, so an eviction is a dropped reference with
  // no `onEvict`; a live program keeps its own reference to any pipeline it resolved,
  // so eviction bounds reuse, never liveness. Item 15 scoped this per program because
  // an unbounded shared cache was the hazard; the bound is what lets it be shared.
  const pipelineCache = new PipelineCache<CachedPipeline>({ bound: PIPELINE_CACHE_LIMIT });

  const fullscreen = device.createShaderModule({ code: FULLSCREEN_TRIANGLE });

  /** How many levels a texture of this size has, which is a halving at a time
   * until a side reaches one pixel. It is worked out from the size rather than
   * declared, because a count that disagrees with the size is a level the card
   * either refuses to make or never fills. */
  const levelsOf = (across: number, down: number) => Math.floor(Math.log2(Math.max(across, down))) + 1;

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

  /** Draws every level of one texture from the level above it, in order, since
   * each level reads what the pass before it wrote. It runs when the texture is
   * built rather than every frame, because the contents it averages arrive once. */
  const fillLadder = (texture: GPUTexture, levels: number) => {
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

  let width = canvas.width;
  let height = canvas.height;

  // Every frame is drawn into a texture of the backend's own and then copied to
  // the canvas, rather than drawn straight into the canvas.
  //
  // Two things make that the shape. A read has to copy from the frame that was
  // drawn, and a canvas hands out a different texture once the browser has
  // presented, so a read that asked the canvas for one would get a cleared
  // frame. And under the software renderer every headless launch reaches,
  // **a page that has taken the canvas's drawable can no longer wait on the
  // card**: every later `mapAsync` on that device fails with `A valid external
  // Instance reference no longer exists`. A run collecting pixels therefore must
  // not present.
  //
  // **This said the poison was configuring the canvas, and it is not.** Narrowed
  // on 2026-09-14 with no library in the path, one fresh page per case on
  // Chromium 151.0.7922.34 headless with `--use-angle=swiftshader`: a page that
  // only calls `getContext('webgpu')` maps fine, and so does one that goes on to
  // `configure()`. The first `getCurrentTexture()` is the call that poisons the
  // device, it poisons it for good — a read that succeeded before it fails after
  // it, and unconfiguring does not give it back — and a device requested after
  // that maps fine, so what is spent is the device and not the page.
  //
  // **It is the software renderer's defect and not the API's**, which is why the
  // guard below is a caller's to ask for rather than a rule against
  // presenting. The same five cases run headed on this machine, adapter
  // `nvidia / blackwell`, abort on none of them, and the library's own path reads
  // the drawn colour back there with the canvas on the page — which is what
  // `gate:card`'s live-surface read has asserted since 2026-09-12.
  let target: GPUTexture | null = null;
  let targetHandle: Handle | null = null;
  let configured = false;
  // Whether this backend has taken the canvas's drawable, which is what a refused
  // map is read against above. It is not `configured`: configuring a canvas costs
  // nothing and the drawable is what spends the device, measured either way.
  let presented = false;
  // Whether this backend is done, so a read still waiting frees what it holds.
  let disposed = false;

  // A view is a handle onto a texture and it outlives nothing behind it, so one
  // is kept per texture and handed back until that texture is remade, which a
  // resize does by making a new object this map has never seen. It is what stops
  // the live loop building a fresh attachment view every pass every frame for as
  // long as it runs; a texture that is destroyed drops out of the map with it.
  const views = new WeakMap<GPUTexture, GPUTextureView>();
  const viewOf = (texture: GPUTexture) => {
    const held = views.get(texture);
    if (held) return held;
    const made = texture.createView();
    views.set(texture, made);
    return made;
  };

  const surface = () => {
    if (!target || target.width !== width || target.height !== height) {
      const make = () =>
        device.createTexture({
          label: 'frame',
          size: [width, height],
          format: FORMAT,
          // Copied out of by a read and by the canvas, and copied into by a frame
          // whose picture ended up in a texture of its own, which is what a compute
          // pass writing a storage texture is. A target without that last flag is
          // refused at the copy rather than where it was made, so the frame draws
          // and the picture never arrives.
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST,
        });
      // A resize frees the old frame and allocates the new through the arena, so
      // the target follows the arena's lifetime as every other texture does.
      targetHandle = targetHandle === null ? arena.allocate(make) : arena.resize(targetHandle, make);
      target = arena.resolve(targetHandle) as GPUTexture;
    }
    return target;
  };

  /** Where a finished frame meets the canvas, handed to the executor so `submit/`
   * names no DOM object of its own. The canvas is
   * configured once and the picture copied onto the current drawable, on the same
   * encoder the frame was recorded on so it is still submitted once. A caller that
   * said it only reads pixels has its canvas left alone, which is what keeps that path
   * from taking a drawable and paying the reads that costs on the software renderer. */
  const composite = (encoder: GPUCommandEncoder, source: GPUTexture): void => {
    if (pixelsOnly) return;
    if (!configured) {
      context.configure({
        device,
        format: FORMAT,
        alphaMode: 'opaque',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
      });
      configured = true;
    }
    const drawable = context.getCurrentTexture();
    presented = true;
    encoder.copyTextureToTexture({ texture: source }, { texture: drawable }, [width, height]);
  };

  // Held in a variable, not returned as a literal, because it carries one field
  // beyond the `Backend` interface — `arena`, so a caller reading a buffer back
  // reaches the §9 readback door directly (item 89). The public `Backend` surface
  // is left unchanged: the resident lifetime becoming a first-class arena a
  // consumer holds is Stage 2's (§9), and until then the gates that read buffers
  // reach it here rather than through a method that would grow the interface.
  const backend = {
    name: 'webgpu' as const,
    target: 'wgsl' as const,
    // The backend's own arena, exposed so a readback names a buffer by handle
    // through `arena.read` (item 89). Not on the `Backend` interface; see above.
    arena,

    report(): DeviceReport {
      const limits: Record<string, number> = {};
      // The ceilings sit on the prototype of what the device hands back, as
      // getters rather than as values on the object, so a walk of the object's
      // own keys finds none of them and only a walk of the chain reads them.
      const reported = device.limits as unknown as Record<string, unknown>;
      for (const name in reported) {
        const value = reported[name];
        if (typeof value === 'number') limits[name] = value;
      }
      // The features are a set rather than a list, so they come out in whatever
      // order the browser holds them and are sorted here.
      return { limits, features: [...device.features].sort() };
    },

    // The resident traffic this backend's arena has seen since the last reset,
    // bytes written and uploaded reported apart (item 22). It reads the arena
    // rather than the graph because per-frame uploads are a resident-lifetime
    // fact the graph does not carry, per §17 decision 9; a benchmark prints it
    // beside `cost()` and never summed with it.
    traffic(): FrameTraffic {
      return arena.traffic();
    },
    resetTraffic(): void {
      arena.resetTraffic();
    },

    program(frame: FrameGraph) {
      if (frame.authored !== 'wgsl') throw new Error(`WebGPU was handed a ${frame.authored} frame to draw`);

      // What the card finds invalid in the build and the first draw, told to the caller
      // (item 29). The canvas's area is read at each because a canvas that is not laid
      // out yet measures nothing, and every texture following it is then refused for a
      // size that is the page's and not the frame's.
      //
      // A refused frame's pipelines leave the shared cache before the caller is told, so
      // an equal frame handed in again is refused by its cause (item 38). The card does
      // not say which of them it refused, so a sound one may go too, and costs whoever
      // asks for it next one compile. A program already holding one is not touched.
      const heardRefusal =
        onRefused &&
        ((message: string, refused: FrameGraph) => {
          for (const spec of frame.pipelines) pipelineCache.forget(pipelineStructureOf(frame, spec));
          onRefused(message, refused);
        });
      const watch = watchRefusals(device, frame, heardRefusal);
      const hasArea = () => width > 0 && height > 0;
      let judged = false;

      // The static lifetime of §5, owned by the pipeline cache rather than compiled
      // inline the way the fused `createProgram` did: a pipeline depends on nothing
      // but its own structure, and two pipelines keyed alike return one handle. The
      // cache is the backend's shared one (item 63), so a pipeline this program's
      // structure keys to is compiled once across every program that carries it and
      // this program compiles none the cache already holds; the bound on that cache
      // is what keeps the sharing from growing card memory without end.
      // It is compiled inside `buildResources`, so the watch over the build covers it.

      // Which turn the next frame runs on, and the render bundles recorded per
      // turn. Both are decided as the frame is drawn rather than when its
      // resources are made, so they live out here where the draw reads them and a
      // resize rewrites them, not inside the builder below. A pair with nothing to
      // swap never leaves the first turn, so a frame with no pair makes exactly the
      // calls it made before any of this existed.
      let turn = 0;
      let bundles: Map<number, GPURenderBundle>[] = [];

      // The passes resolved to the resources they draw with, one list per turn.
      // This is where item 16 moves the frame loop off names: `submit/`'s executor
      // reads objects rather than looking a name up in a map every frame, so this
      // holds the pipelines, bind groups, attachment textures and query sets
      // already resolved and already turned for each swap. It is rebuilt wherever
      // the bundles are — after a resize remakes the textures, and after a pass
      // change re-plans the frame — because both change what a name resolves to.
      let resolved: { runs: ResolvedRun[]; picture: GPUTexture | undefined }[] = [];

      // Which passes the frame runs, held in a variable rather than a const so a
      // runtime pass change can reassign it and the draw below reads the new list
      // without the program being remade. It is filled by the builder that plans
      // the frame's passes and re-planned by `setPasses`.
      let runs: FramePlan;

      // Every resident resource this program allocates goes through the arena and
      // is freed through it on dispose. `own` covers the ones freed only then —
      // the uniform block, the geometry and storage buffers, the samplers and the
      // query sets — by collecting their handles here. A texture is freed on a
      // resize as well as on dispose, so its handle is kept by its index instead
      // and the resize frees the old before allocating the new.
      const owned: Handle[] = [];
      const own = <R extends GpuResource>(make: () => R): R => {
        const handle = arena.allocate(make);
        owned.push(handle);
        return arena.resolve(handle) as R;
      };
      const textureHandles = new Map<number, Handle>();

      // Gives back everything this program allocated, which `dispose` runs and so does a
      // build that throws (item 29): a caller is handed no program by one, so nothing
      // outside it could free what it had made. `validate` runs through the pass plan,
      // after every buffer and texture exists, so a frame it refuses is one of these.
      // The backend's own ladder sampler is in neither list and outlives both.
      const release = () => {
        for (const handle of owned) arena.free(handle);
        owned.length = 0;
        for (const handle of textureHandles.values()) arena.free(handle);
        textureHandles.clear();
      };

      // Everything a program owns is made once, here, and handed to the per-frame
      // methods below rather than built alongside them. A resize is the one thing
      // that remakes any of it, and the draw calls the builders it hands back to do
      // that. Separating the two is what lets a later description change the frame
      // without remaking the card resources under it.
      let made_once: ReturnType<typeof buildResources>;
      try {
        made_once = hasArea() ? watch.during(buildResources) : buildResources();
      } catch (cause) {
        release();
        throw cause;
      }
      const {
        words,
        typeOf,
        bufferHandle,
        buffers,
        bufferHandles,
        refillable,
        textures,
        times,
        counting,
        partner,
        at,
        declared,
        made,
        spansFrame,
        build,
        wire,
        recordBundles,
        resolveTurns,
        geometryOf,
      } = made_once;

      function buildResources() {
        const compiled = compileModules(device, frame, watch.compiling, heardRefusal);
        const USES = {
          storage: GPUTextureUsage.STORAGE_BINDING,
          sample: GPUTextureUsage.TEXTURE_BINDING,
          attachment: GPUTextureUsage.RENDER_ATTACHMENT,
        };

        // What the specification calls each of the three ways of running off the
        // edge of a texture, which the description names in the words a reader of
        // it would use.
        const WRAPS: Record<SamplerResource['wrap'], GPUAddressMode> = {
          clamp: 'clamp-to-edge',
          repeat: 'repeat',
          mirror: 'mirror-repeat',
        };

        const block = uniformResourceOf(frame)?.block ?? [];
        const end = block.reduce((most, slot) => Math.max(most, slot.offset + slot.size), 0);
        const bytes = Math.ceil(end / BLOCK_ALIGNMENT) * BLOCK_ALIGNMENT;
        const words = blockWords(bytes);
        // What the source declares each uniform as, since a block's positions say where a
        // value goes and not what kind of number it is.
        const typeOf = new Map(reflect(frame).map(({ name, type }) => [name, type]));
        // The uniform block's handle is kept, not just the resolved buffer, so
        // `setUniforms` can queue its write against the arena and the draw can
        // play it back in order rather than the write landing whenever the page
        // happened to hand the values in. It is `own`ed like any resident buffer.
        const bufferHandle = arena.allocate(() =>
          device.createBuffer({
            // A label no resource index can produce, so the uniform block's own
            // buffer never collides with a `buffer${index}` resource sitting at
            // index 1 (item 96). It was unlabelled before, which left the
            // recorder's fallback counter to name it `buffer1`.
            label: 'uniforms',
            size: Math.max(bytes, BLOCK_ALIGNMENT),
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
          })
        );
        owned.push(bufferHandle);
        const buffer = arena.resolve(bufferHandle) as GPUBuffer;

        // Every buffer of geometry the description names, filled once from the bytes
        // that came with it. Neither buffer follows the frame, since geometry is the
        // same shape however big the window is and what moves it is the vertex stage.
        // Keyed by the resource's index, which is the buffer handle a reference
        // resolves by (item 87).
        const buffers = new Map<number, GPUBuffer>();
        /**
         * Every buffer whose contents came from a resource's `data`, by the
         * resource's index, with the length it was built for (item 18, step 3).
         *
         * **This is what lets a program be drawn with a frame other than the one
         * it was built from.** Geometry that moves gives a fresh `data` every
         * tick, and a program built from tick one holds tick one's bytes; the
         * length is kept beside the buffer because a buffer is allocated for a
         * size, so a frame whose geometry *grew* is a different program however
         * the key is written and has to be refused by name rather than written
         * past the end of.
         *
         * **Textures are deliberately not in here.** Their bytes stay part of
         * what identifies a program until something measures that they need not
         * be — item 18's measurement is of geometry, and a rule this file grows
         * on a guess is the thing that comment is trying not to be.
         */
        const refillable = new Map<number, { buffer: GPUBuffer; bytes: number; last?: Uint8Array<ArrayBuffer> }>();
        // The arena handle each page-or-card buffer was allocated under, kept by the
        // resource's index so a readback can name one by handle through the arena's
        // own `read` (§9, item 89) rather than through a program method. Only
        // the buffers a readback could ever name — the `buffer`-kind resources a
        // compute pass or a query fills — are recorded here; geometry and the
        // uniform block are not read this way.
        const bufferHandles = new Map<number, Handle>();
        for (const [index, resource] of frame.resources.entries()) {
          if (resource.kind !== 'vertices' && resource.kind !== 'indices') continue;
          if (!resource.data) {
            throw new Error(`the frame for "${frame.id}" draws resource ${index} and carries no bytes for it`);
          }
          const bytes = resource.data;
          const built = own(() =>
            device.createBuffer({
              label: `buffer${index}`,
              size: bytes.byteLength,
              usage:
                (resource.kind === 'vertices' ? GPUBufferUsage.VERTEX : GPUBufferUsage.INDEX) | GPUBufferUsage.COPY_DST,
            })
          );
          device.queue.writeBuffer(built, 0, bytes);
          arena.wrote(bytes.byteLength);
          buffers.set(index, built);
          refillable.set(index, { buffer: built, bytes: bytes.byteLength, last: bytes });
        }

        // Which buffers a query resolves into, so each carries the usage flag for a
        // resolve. That two queries never share one buffer, and that each is long
        // enough for its answers, are graph rules `validate` owns (item 19); this
        // only reads which buffers are query targets, to build them with the right
        // usage.
        const queryTargets = new Set<number>();
        for (const pass of frame.passes) {
          if (pass.timed !== undefined) queryTargets.add(indexOf(pass.timed));
          if (isRenderPass(pass) && pass.visible !== undefined) queryTargets.add(indexOf(pass.visible));
        }

        // The query sets are the backend's own: nothing about how many answers a
        // pass needs, or which kind, is a choice a source or an entry could make, so
        // they are worked out from the passes and destroyed with the program. One set
        // per timed pass rather than one shared, because a pass writes its pair at
        // fixed places in the set it was given.
        const timing = device.features.has(TIMING);
        const times = new Map<number, GPUQuerySet>();
        const counting = new Map<number, GPUQuerySet>();
        for (const pass of frame.passes) {
          if (pass.timed !== undefined && timing) {
            const timed = indexOf(pass.timed);
            times.set(
              timed,
              own(() => device.createQuerySet({ label: `buffer${timed}-times`, type: 'timestamp', count: 2 }))
            );
          }
          if (isRenderPass(pass) && pass.visible !== undefined) {
            const visible = indexOf(pass.visible);
            counting.set(
              visible,
              own(() => device.createQuerySet({ label: `buffer${visible}-samples`, type: 'occlusion', count: 1 }))
            );
          }
        }

        const arguments_ = new Map<number, number>();
        // The buffers every indirect draw or dispatch reads its counts from, and
        // the space each needs. A render pass carries many draws (item 26), so
        // every indirect one it names is sized, not just the first. Keyed by the
        // buffer resource's index, which is the handle a draw or dispatch names it by.
        for (const pass of frame.passes) {
          const spec = frame.pipelines[indexOf(pass.pipeline)];
          const ordered = isRenderPass(pass) && spec?.kind === 'render' && spec.geometry !== undefined;
          const named: BufferHandle[] = isRenderPass(pass)
            ? pass.draws.filter(drawsIndirectly).map((draw) => draw.indirect)
            : groupsIndirectly(pass.groups)
              ? [pass.groups.indirect]
              : [];
          const words = !isRenderPass(pass) ? 3 : ordered ? 5 : 4;
          for (const handle of named) {
            const argIndex = indexOf(handle);
            arguments_.set(argIndex, Math.max(arguments_.get(argIndex) ?? 0, words * 4));
          }
        }
        for (const [index, needed] of arguments_) {
          const resource = frame.resources[index];
          if (!resource || resource.kind !== 'buffer') {
            throw new Error(
              `the frame for "${frame.id}" reads its counts from resource ${index}, which is no buffer it declares`
            );
          }
          if (resource.bytes < needed) {
            throw new Error(
              `the frame for "${frame.id}" reads ${needed} bytes of counts from resource ${index}, which is ${resource.bytes} bytes`
            );
          }
        }

        // Which buffers a pipeline reaches one per-draw slice of, so each is built
        // as a uniform bound with a dynamic offset rather than as a storage buffer
        // the shader writes (item 27). A per-draw buffer holds a record per draw and
        // the draw names which — a `hasDynamicOffset` uniform binding on WebGPU — so
        // its usage is UNIFORM rather than STORAGE, and it is not a query or indirect
        // target either.
        const perDrawBuffers = new Set<number>();
        for (const spec of frame.pipelines) {
          const slice = perDrawBinding(spec);
          if (slice) perDrawBuffers.add(indexOf(slice.resource));
        }

        // Every block of bytes the description names, handed out empty. WebGPU zeroes
        // a new buffer, so a pass reading one before anything has written it reads
        // zeros rather than whatever the memory held, which is what lets a frame
        // whose first pass fills it be the same picture on every run.
        for (const [index, resource] of frame.resources.entries()) {
          if (resource.kind !== 'buffer') continue;
          // That a buffer is a whole number of four-byte words, and that a buffer
          // a query resolves into is long enough to hold its answers, are rules the
          // graph carries on its own; both are checked once in `validate`, reached
          // through `planFramePasses` before any of this builds (item 19).
          const spec = resource;
          // Allocated so the handle is kept, not just the resolved buffer: a
          // readback names this buffer by its arena handle through `arena.read`
          // (item 89), so the index-to-handle it is recorded under below is what
          // turns a buffer handle into an arena handle the arena resolves. It is
          // `owned` like any resident this program frees on dispose, exactly as
          // `own` would have collected it.
          const handle = arena.allocate(() =>
            device.createBuffer({
            label: `buffer${index}`,
            size: spec.bytes,
            // A buffer a pass reads its counts out of carries the flag for that as
            // well as the one for the shader writing it, and a flag nothing asked
            // for is a call the card refuses over a usage rather than over the name
            // the description gave it. Every one of them may also be copied out of,
            // because a number the card worked out for itself is a number a caller
            // has no other way of seeing, and the copy is refused over a usage as
            // well. A buffer the build filled is written into once here, so it
            // carries the flag for that as the shader-written textures do.
            usage: perDrawBuffers.has(index)
              ? // A per-draw buffer is bound as a uniform and read one slice at a
                // time by a dynamic offset, so it carries UNIFORM rather than the
                // storage flags, and COPY_DST because its records arrive from this
                // side (its first contents, and any the page replaces later).
                GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
              : GPUBufferUsage.STORAGE |
                GPUBufferUsage.COPY_SRC |
                (arguments_.has(index) ? GPUBufferUsage.INDIRECT : 0) |
                (queryTargets.has(index) ? GPUBufferUsage.QUERY_RESOLVE : 0) |
                (spec.data ? GPUBufferUsage.COPY_DST : 0),
            })
          );
          owned.push(handle);
          const built = arena.resolve(handle) as GPUBuffer;
          buffers.set(index, built);
          bufferHandles.set(index, handle);
          // The contents the build wrote, uploaded once before anything reads them,
          // which is what a copy of a pipeline carrying its own numbers is handed.
          //
          // **This used to say that a graph re-submitted with different bytes
          // (item 98) writes them the same way, at build, "since a page changes a
          // buffer by re-submitting the graph rather than mutating a held
          // program". That stopped being true on 2026-09-11** (item 18). A
          // re-submitted graph whose bytes moved now hits the program cache and is
          // written through `refill` instead, because writing at build meant
          // compiling at build, and a picture whose geometry moves compiled every
          // frame. Re-submitting the graph is still how a page changes a buffer;
          // what changed is that doing so no longer costs a program.
          if (resource.data) {
            device.queue.writeBuffer(built, 0, resource.data);
            arena.wrote(resource.data.byteLength);
            refillable.set(index, { buffer: built, bytes: resource.data.byteLength, last: resource.data });
          }
        }

        /** The geometry one pipeline reads and the indices that order it, looked up
         * where the pipeline is made rather than where the pass draws, so a handle
         * pointing at the wrong kind of resource is refused once and by index. */
        const geometryOf = (handle: VertexHandle) => {
          const vertices = resourceOf(frame, handle);
          if (!vertices || vertices.kind !== 'vertices') {
            throw new Error(`the frame for "${frame.id}" draws resource ${indexOf(handle)}, which is no geometry it declares`);
          }
          const ordered = vertices.indices === undefined ? undefined : resourceOf(frame, vertices.indices);
          if (vertices.indices !== undefined && ordered?.kind !== 'indices') {
            throw new Error(
              `the geometry resource ${indexOf(handle)} on "${frame.id}" orders itself by resource ${indexOf(vertices.indices)}, which it does not declare`
            );
          }
          return { vertices, ordered: ordered as IndexResource | undefined };
        };

        // A program owns every texture its description names, which is what lets it
        // be disposed on its own while the backend keeps the target it draws into.
        // Each texture is carried with its index in `frame.resources`, since that
        // index is the handle every attachment, present and swap resolves it by
        // (item 87) and the resource itself no longer carries a name.
        const declared: { index: number; resource: TextureResource }[] = [];
        frame.resources.forEach((resource, index) => {
          if (resource.kind === 'texture') declared.push({ index, resource });
        });
        const shown = frame.present;
        const shownIndex = shown === undefined ? undefined : indexOf(shown);

        const textures = new Map<number, GPUTexture>();
        const spansFrame = (resource: TextureResource) => followsFrame(resource.size);
        const made = { width: 0, height: 0 };

        // **What a declared texture may and may not be is `graph/validate.ts`'s**
        // (item 4). Five rules stood here — a ladder over a texture a pass writes,
        // contents against several samples a pixel, and a multisample texture bound to
        // a shader or shown, and contents against the frame's own size — each of them
        // also written out in `gpu/webgl2.ts`, and two of the pairs had already
        // drifted over what *contents* means. A sixth, a ladder over a texture with
        // nothing in it to average, was in that backend alone and missing here
        // entirely, so this backend built the levels of an empty texture and said
        // nothing. All six are one wording there now, reached from this path through
        // `submit/plan.ts`'s `validate(frame)` before anything here is built. A
        // seventh refusal here, that the shown resource is one the frame declares, was
        // deleted rather than moved: the handle safety net at the top of `validate`
        // had been refusing it all along, in its own words.
        //
        // Where the two predicates differed, the broader one moved: this backend
        // counted a storage texture among the textures a pass writes and WebGL 2
        // counted only an attachment, and a storage texture is written every frame,
        // so a ladder over one is as stale as a ladder over an attachment.

        // Which resource each index trades places with, if any. A pair is written by
        // one pass and read by the next frame's, so the two textures swap between
        // frames and the shader is handed one to read and one to write without ever
        // learning which of them it got.
        const partner = new Map<number, number>();
        for (const [one, other] of frame.swap ?? []) {
          const oneIndex = indexOf(one);
          const otherIndex = indexOf(other);
          const first = declared.find((entry) => entry.index === oneIndex);
          const second = declared.find((entry) => entry.index === otherIndex);
          if (!first || !second) {
            throw new Error(
              `the frame for "${frame.id}" swaps resource ${!first ? oneIndex : otherIndex}, which is no texture it declares`
            );
          }
          // Both halves are the same shape, since the picture is read out of
          // whichever of them the frame ended on and either may be the one a pass
          // wrote. Refused here rather than left to a copy the card reports as out
          // of range on the frames that swap and not on the frames that do not.
          const shape = (resource: TextureResource) => `${sizeKey(resource.size)} ${resource.format}`;
          if (shape(first.resource) !== shape(second.resource)) {
            throw new Error(
              `the frame for "${frame.id}" swaps resource ${oneIndex} and resource ${otherIndex}, which are not the same texture`
            );
          }
          partner.set(oneIndex, otherIndex);
          partner.set(otherIndex, oneIndex);
        }

        /** What a texture is made able to do, which for half of a pair is what either
         * half is asked for (item 30). The halves trade places every frame, so a pass
         * binds, writes or copies out of each of them in turn, and a half carrying only
         * its own flags is refused on the second frame and not on the first. Contents
         * and a ladder are not in here, since both are written into the one texture that
         * declares them, when it is made.
         *
         * Textures alone, because `validate` refuses a pair of buffers. **To reverse**:
         * read `index` and nothing else. **What would change the answer**: `validate`
         * refusing halves that declare different uses, which leaves `present` as the one
         * thing a partner can be missing. */
        const flagsFor = (index: number): number => {
          const other = partner.get(index);
          return declared
            .filter((one) => one.index === index || one.index === other)
            .flatMap((one) => [
              one.index === shownIndex ? GPUTextureUsage.COPY_SRC : 0,
              ...one.resource.use.map((use) => USES[use]),
            ])
            .reduce((mask, flag) => mask | flag, 0);
        };

        const build = (which: (resource: TextureResource) => boolean) => {
          for (const { index, resource } of declared) {
            if (!which(resource)) continue;
            const { width: across, height: down } = sizeAt(resource.size, { width, height });
            const levels = resource.mips ? levelsOf(across, down) : 1;
            const make = () =>
              device.createTexture({
                label: `texture${index}`,
                size: [across, down],
                format: resource.format,
                ...(levels > 1 ? { mipLevelCount: levels } : {}),
                ...(resource.samples ? { sampleCount: resource.samples } : {}),
                // The picture is copied out of whichever texture holds it at the
                // end of the frame, so that one is readable on top of whatever the
                // passes do with it, and a texture arriving with contents is copied
                // into once before anything reads it.
                usage:
                  flagsFor(index) |
                  (resource.data ? GPUTextureUsage.COPY_DST : 0) |
                  // Every level below the first is drawn rather than uploaded, so a
                  // texture carrying a ladder is an attachment as well as a picture.
                  (levels > 1 ? GPUTextureUsage.RENDER_ATTACHMENT : 0),
              });
            // A texture that follows the frame is freed and remade on every resize,
            // which is the arena's `resize`: the old slot's contents go with it and
            // the new handle is what the maps below read. The first build has no
            // prior handle for the index and allocates outright.
            const prior = textureHandles.get(index);
            const handle = prior === undefined ? arena.allocate(make) : arena.resize(prior, make);
            textureHandles.set(index, handle);
            const built = arena.resolve(handle) as GPUTexture;
            textures.set(index, built);

            if (resource.data) {
              device.queue.writeTexture({ texture: built }, resource.data, { bytesPerRow: across * bytesPerPixel(resource.format) }, [across, down]);
            }
            // After the contents, because each level is an average of the level
            // above it and the first level is what arrived.
            if (levels > 1) fillLadder(built, levels);
          }
          made.width = width;
          made.height = height;
        };

        // One sampler per name the description carries. A filtering layout takes
        // either kind of sampler where a non-filtering one refuses a smooth
        // sampler, so the layout below says filtering whatever this asks for and
        // the sampler alone decides whether the card reads between pixels.
        const samplers = new Map<number, GPUSampler>();
        for (const [index, resource] of frame.resources.entries()) {
          if (resource.kind !== 'sampler') continue;
          const spec = resource;
          samplers.set(
            index,
            own(() =>
              device.createSampler({
                label: `sampler${index}`,
                magFilter: spec.filter,
                minFilter: spec.filter,
                // How the card reads *between levels* of a ladder, which WebGPU
                // defaults to `nearest` and which this left at that default until
                // item 20's step 2e (2026-09-12).
                //
                // **It is the same answer as the filter between pixels, because
                // that is what the WebGL 2 backend does**: a laddered texture read
                // through a smooth sampler gets `LINEAR_MIPMAP_LINEAR` there, the
                // trilinear read that mixes the two levels either side of the size
                // wanted. Left at `nearest`, this backend snapped to one level and
                // the same picture came out banded where the other came out smooth
                // — measured as `core-mips` differing from its WebGL 2 frame on
                // 574,095 of 1,440,000 channels at worst 15, which was read for a
                // day as a disagreement between the two ladders and was not one.
                // Both ladders are 2x2 box averages of the level above and always
                // were; only the read between them differed.
                //
                // A texture with one level has nothing between, so this changes
                // nothing for the rest of the corpus — which is what its numbers
                // say. **To reverse**: drop this line. **What would change the
                // answer**: a description that wants to name the two filters apart,
                // at which point `SamplerResource.filter` becomes two fields and
                // both backends read the second.
                mipmapFilter: spec.filter,
                addressModeU: WRAPS[spec.wrap],
                addressModeV: WRAPS[spec.wrap],
              })
            )
          );
        }

        const { pipelines, wired } = buildPipelines(device, frame, compiled, geometryOf, fullscreen, pipelineCache);

        /** The resource a binding points at on this turn of the frame, which is the
         * partner of what the source wrote on every other one. */
        const turned = (index: number, swapped: boolean) => (swapped ? (partner.get(index) ?? index) : index);

        // One set of bind groups per turn rather than one rebuilt every frame. A
        // bind group holds a view of the texture it was made with, so swapping by
        // rebuilding would make a group per pipeline per frame for as long as the
        // shader runs. A frame with nothing to swap has one turn, so it makes the
        // groups it made before any of this existed and no more.
        const groups: Map<number, GPUBindGroup[]>[] =
          partner.size > 0 ? [new Map(), new Map()] : [new Map<number, GPUBindGroup[]>()];
        const wire = () => {
          for (const [turn, made] of groups.entries()) {
            made.clear();
            for (const pipeline of wired) {
              made.set(
                pipeline.index,
                pipeline.bands.map((entries, band) =>
                  device.createBindGroup({
                    // Named for the pipeline and the turn, which is what lets a
                    // trace say which way round a swapping pair was bound rather
                    // than reporting that a group of some kind was set. The band is
                    // added where a pipeline binds more than one group, so the two
                    // are told apart, and left off where there is one so a shader
                    // with a single group makes the calls it made before.
                    label:
                      pipeline.bands.length > 1
                        ? `pipeline${pipeline.index}-group-${turn}-${band}`
                        : `pipeline${pipeline.index}-group-${turn}`,
                    layout: pipeline.layouts[band] as GPUBindGroupLayout,
                    entries: entries.map((at) => {
                      const index = turned(indexOf(at.resource), turn === 1);
                      const bound = samplers.get(index) ?? textures.get(index)?.createView();
                      // A block of bytes is bound as itself, and the uniform block is
                      // what is left: a binding pointing at geometry never reaches
                      // here, since the lookup above refuses one by index.
                      const stored = buffers.get(index);
                      // A per-draw binding names one record's width, not the whole
                      // buffer, so the card reads exactly one slice and the offset
                      // to it arrives per draw (item 27). Every other binding reads
                      // its resource whole.
                      if (at.perDraw && stored) {
                        return { binding: at.binding, resource: { buffer: stored, offset: 0, size: at.perDraw.size } };
                      }
                      return { binding: at.binding, resource: bound ?? { buffer: stored ?? buffer } };
                    }),
                  })
                )
              );
            }
          }
        };

        build(() => true);
        wire();

        // Where each value goes is read off the layout the compiler reported, so
        // nothing here works a position out from the order the shader declares
        // its uniforms in. The driver decides that order and it has been measured
        // not to be the source's.
        const at = new Map(block.map((slot) => [slot.name, slot.offset / 4]));

        runs = planFramePasses(frame, geometryOf);

        /** The geometry an inline draw or a bundle walks, resolved from the
         * description's resources to the buffers the arena holds. Looked up here, at
         * build and resize, rather than every frame: this is item 16 moving
         * `submit/`'s executor off names. The plan carries the resolved resource
         * objects (`DrawnGeometry`), so which buffer each is comes off its index in
         * `frame.resources` — the same index `buffers` is keyed by (item 87). The
         * count and format travel with the buffers so the loop that draws needs no
         * resource of the description in hand. */
        const drawGeometry = (drawn: DrawnGeometry | undefined): ResolvedGeometry | undefined =>
          drawn === undefined
            ? undefined
            : {
                vertexBuffer: buffers.get(frame.resources.indexOf(drawn.vertices)) as GPUBuffer,
                vertexCount: drawn.vertices.count,
                index:
                  drawn.ordered === undefined
                    ? undefined
                    : {
                        buffer: buffers.get(frame.resources.indexOf(drawn.ordered)) as GPUBuffer,
                        format: drawn.ordered.format,
                        count: drawn.ordered.count,
                      },
              };

        /** The buffer an indirect draw reads its counts from, resolved to the object
         * once rather than looked up by handle at each frame. Absent for a draw whose
         * count this side already holds. */
        const drawIndirect = (draw: DrawSpec): GPUBuffer | undefined =>
          drawsIndirectly(draw) ? (buffers.get(indexOf(draw.indirect)) as GPUBuffer) : undefined;

        /** A render pass whose draws never change between frames, which is every one
         * that does not count its own samples: an occlusion query wraps the draw on
         * the pass rather than in the bundle, so a pass carrying one keeps drawing
         * inline. A compute pass records nothing here either, since a bundle holds
         * render work alone. */
        const isBundled = (run: FramePlan[number]) =>
          isRenderPass(run.pass) && run.spec.kind === 'render' && run.pass.visible === undefined;

        // The draws of every bundled pass, recorded once per turn rather than
        // re-issued every frame. A bundle holds the bind groups it was recorded
        // with, so a swap that hands a pass the other half of a pair is a second
        // bundle, one per turn the way the groups are, and a resize that rebuilds
        // the groups rebuilds these against them.
        const recordBundles = () => {
          bundles = groups.map((bound, turnIndex) => {
            const made = new Map<number, GPURenderBundle>();
            runs.forEach((run, index) => {
              if (!isBundled(run)) return;
              const spec = run.spec as RenderPipelineSpec;
              const pipe = indexOf(run.pass.pipeline);
              const pipeline = pipelines.get(pipe) as GPURenderPipeline;
              const bands = bound.get(pipe);
              if (!pipeline || !bands) throw new Error(`the frame names a pipeline ${pipe} it does not carry`);
              const encoder = device.createRenderBundleEncoder({
                label: `pipeline${pipe}-bundle-${turnIndex}`,
                colorFormats: run.colour ? (spec.targets ?? []).map((target) => target.format) : [FORMAT],
                ...(run.depth && spec.depth ? { depthStencilFormat: spec.depth.format } : {}),
                ...(spec.samples ? { sampleCount: spec.samples } : {}),
              });
              const draws = (run.pass as RenderPassSpec).draws;
              // The per-draw group is set inside the bundle too, once per draw with
              // its offset, so a bundled pass slices its per-draw buffer the same
              // way an inline one does (item 27).
              issueDraws(
                encoder,
                pipeline,
                bands,
                drawGeometry(run.drawn),
                draws.map(drawIndirect),
                draws,
                perDrawBinding(spec)?.group
              );
              made.set(index, encoder.finish({ label: `pipeline${pipe}-bundle-${turnIndex}` }));
            });
            return made;
          });
        };
        recordBundles();

        /** Every pass resolved to the resources it draws with, one list per turn, so
         * the executor reads objects rather than looking a name up in a map every
         * frame. It is the whole of item 16 on the WebGPU side: a name becomes a
         * pipeline, a bind group, a texture or a query set here — once per build, per
         * resize and per pass change — and turned for each swap, so the frame loop in
         * [submit/execute.ts](../submit/execute.ts) carries none. Rebuilt exactly
         * where the bundles are, because both depend on what a name resolves to and a
         * resize or a pass change moves that. */
        const resolveTurns = () => {
          // The graph as its passes now stand — `runs` is re-planned by a pass
          // change, so the current passes are read off it rather than off the
          // frame the program was built from. Which attachments store and which
          // consecutive passes merge are facts about these passes alone, so they
          // are decided once here, off names, and turned into resolved flags and
          // grouped runs below (item 1). Both are turn-independent: a swap moves
          // which texture a name resolves to, not whether the name is read again
          // or whether two passes share a render pass.
          const current: FrameGraph = { ...frame, passes: runs.map((run) => run.pass) };
          const stores = frameStores(current);
          const passGroups = mergeGroups(current);

          resolved = groups.map((bound, turnIndex) => {
            const swapped = turnIndex === 1;
            const recorded = bundles[turnIndex] ?? new Map<number, GPURenderBundle>();
            const turnRuns = runs.map((run, index): ResolvedRun => {
              const { pass, spec, drawn, depth, colour } = run;
              const pipe = indexOf(pass.pipeline);
              const pipeline = pipelines.get(pipe);
              const bands = bound.get(pipe);
              if (!pipeline || !bands) throw new Error(`the frame names a pipeline ${pipe} it does not carry`);
              const render = isRenderPass(pass) && spec.kind === 'render';
              const kept = stores[index] as { colour: boolean[]; depth: boolean; stencil: boolean };
              const timesSet = pass.timed === undefined ? undefined : times.get(indexOf(pass.timed));
              const timedInto =
                pass.timed !== undefined && timesSet ? (buffers.get(indexOf(pass.timed)) as GPUBuffer) : undefined;
              const visible = isRenderPass(pass) ? pass.visible : undefined;
              const countingSet = visible === undefined ? undefined : counting.get(indexOf(visible));
              const visibleInto =
                visible !== undefined && countingSet ? (buffers.get(indexOf(visible)) as GPUBuffer) : undefined;

              let dispatch: ResolvedRun['dispatch'];
              if (!isRenderPass(pass) && spec.kind === 'compute') {
                // The group count is the producer's, worked out from the size it
                // had (item 72): `groups` is either the count itself or a buffer
                // to read it from, so nothing here derives it from the frame size.
                dispatch = groupsIndirectly(pass.groups)
                  ? { indirect: buffers.get(indexOf(pass.groups.indirect)) as GPUBuffer }
                  : { blocks: pass.groups };
              }

              const recordedBundle = recorded.get(index);
              const draws = isRenderPass(pass) ? pass.draws : undefined;
              return {
                kind: render ? 'render' : 'compute',
                pipeline,
                bands,
                // Wrapped as a list so a merged group can replay several bundles
                // in one render pass; an inline or compute run carries none.
                bundle: recordedBundle === undefined ? undefined : [recordedBundle],
                timesSet,
                timedInto,
                countingSet,
                visibleInto,
                dispatch,
                colour:
                  colour === undefined
                    ? undefined
                    : colour.map((attachment, at) => ({
                        texture: textures.get(turned(indexOf(attachment.handle), swapped)) as GPUTexture,
                        resolveInto:
                          attachment.resolve === undefined
                            ? undefined
                            : (textures.get(turned(indexOf(attachment.resolve), swapped)) as GPUTexture),
                        clear: attachment.clear,
                        store: kept.colour[at] ?? true,
                      })),
                depth:
                  depth === undefined
                    ? undefined
                    : {
                        texture: textures.get(indexOf(depth.handle)) as GPUTexture,
                        clear: depth.clear,
                        stencilClear: depth.stencilClear,
                        depthHalf: depth.depthHalf,
                        stencilHalf: depth.stencilHalf,
                        storeDepth: kept.depth,
                        storeStencil: kept.stencil,
                      },
                geometry: render ? drawGeometry(drawn) : undefined,
                indirects: draws !== undefined ? draws.map(drawIndirect) : undefined,
                draws,
                // Which group the executor re-sets per draw with the draw's offset,
                // resolved from the pipeline once here rather than found again in
                // the loop (item 27). Absent where the pipeline binds no slice.
                perDrawBand: render ? perDrawBinding(spec)?.group : undefined,
                // Which mode the pass draws under, not merely whether it draws
                // under one: the reference belongs to the mode (item 2), so the
                // executor needs the name to know what to set.
                stencil: isRenderPass(pass) && spec.kind === 'render' ? spec.depth?.stencil : undefined,
                // The rectangle the pass may write into, carried through as declared
                // (item 16). It is the pass's own rather than the pipeline's, so it
                // reads off `pass` and not `spec`.
                scissor: isRenderPass(pass) ? pass.scissor : undefined,
              };
            });
            // Fold the consecutive passes a group names into one render pass. The
            // group's first run opens the pass — its load ops and its attachment
            // textures — and the last run decides the store ops, since a store is
            // about what is read after the whole group; the bundles of every
            // member replay in order. A group of one is left as it stands.
            const mergedRuns = passGroups.map((group): ResolvedRun => {
              if (group.length === 1) return turnRuns[group[0] as number] as ResolvedRun;
              const first = turnRuns[group[0] as number] as ResolvedRun;
              const lastKept = stores[group[group.length - 1] as number] as {
                colour: boolean[];
                depth: boolean;
                stencil: boolean;
              };
              return {
                ...first,
                bundle: group.flatMap((index) => turnRuns[index]?.bundle ?? []),
                colour: first.colour?.map((attachment, at) => ({ ...attachment, store: lastKept.colour[at] ?? true })),
                depth:
                  first.depth === undefined
                    ? undefined
                    : { ...first.depth, storeDepth: lastKept.depth, storeStencil: lastKept.stencil },
              };
            });
            const picture =
              shownIndex === undefined ? undefined : (textures.get(turned(shownIndex, swapped)) as GPUTexture);
            return { runs: mergedRuns, picture };
          });
        };
        resolveTurns();

        return {
          words,
          typeOf,
          buffer,
          bufferHandle,
          buffers,
          bufferHandles,
          refillable,
          textures,
          times,
          counting,
          pipelines,
          groups,
          partner,
          at,
          declared,
          shown,
          made,
          spansFrame,
          build,
          wire,
          recordBundles,
          resolveTurns,
          geometryOf,
        };
      }

      /** Draws one frame: the resources a resize remade, then every pass on one encoder. */
      const record = (into?: GPUTexture) => {
        // The caller's texture is the one size and format no description carries, so it
        // is held to the frame here, before anything is recorded (item 30). A larger one
        // takes the frame in its top-left corner. A smaller one is refused rather than
        // filled with part of the picture, since a capture cannot tell it was cropped.
        if (into) {
          if (into.width < width || into.height < height) {
            throw new Error(
              `the frame for "${frame.id}" is ${width}x${height} and was handed a texture of ${into.width}x${into.height} to draw into, which cannot hold it`
            );
          }
          if (into.format.replace('-srgb', '') !== FORMAT) {
            throw new Error(
              `the frame for "${frame.id}" is ${FORMAT} and was handed a texture of ${into.format} to draw into, and a copy does not convert one to the other`
            );
          }
        }
        const texture = surface();
        // A texture that follows the frame is rebuilt at the new size and what
        // was in it is gone, and every group holding a view of one is rebuilt
        // with it, because a view outlives nothing. The bundles hold views the
        // resize threw away, so they are recorded again, and the resolved runs
        // point at the textures the resize replaced, so they are resolved again.
        //
        // The runs re-resolve on a size change so a rebuilt frame-sized texture's
        // new views reach them; a compute group count no longer follows the frame
        // (item 72 moved that to the producer), so a frame with no frame-sized
        // texture re-resolves to the same runs — harmless, and `made` still tracks
        // the size the runs were resolved at whether or not a texture was rebuilt.
        if (made.width !== width || made.height !== height) {
          if (declared.some((one) => spansFrame(one.resource))) {
            build(spansFrame);
            wire();
            recordBundles();
          } else {
            made.width = width;
            made.height = height;
          }
          resolveTurns();
        }
        const current = resolved[turn] as { runs: ResolvedRun[]; picture: GPUTexture | undefined };
        if (partner.size > 0) turn = turn === 0 ? 1 : 0;
        // The executor takes it from here: the passes this program already
        // resolved to their resources become one encoder, submitted once. Flushing
        // the queued uploads, opening the encoder, recording every pass and copying
        // the finished picture all live in `submit/` now, and it reads the objects
        // themselves rather than looking a name up per frame — item 16. The one
        // place a frame meets the canvas stays here as `composite`, so nothing in
        // `submit/` names a DOM object.
        runFrame({
          device,
          flush: () => arena.flush(),
          runs: current.runs,
          target: texture,
          viewOf,
          picture: current.picture,
          width,
          height,
          composite,
          into,
        });
      };

      // Held in a variable rather than returned as a literal because it carries
      // one method beyond the drawable shape `Backend.program` declares —
      // `bufferHandle`, the item-89 readback bridge the timing and surface gates
      // reach. Item 90 deleted the `ShaderProgram` interface this used to widen;
      // the shape is now described inline on `Backend.program` and a widened local
      // is assignable to it with the extra method along for the ride.
      const program = {
        refill(next: FrameGraph) {
          return refillBuffers(next, refillable, (buffer, data) => {
            device.queue.writeBuffer(buffer, 0, data);
            arena.sent(data.byteLength);
          });
        },

        setUniforms(feed: Record<string, UniformValue>) {
          for (const [name, value] of Object.entries(feed)) {
            const start = at.get(name);
            if (start === undefined) continue;
            writeUniform(words, start, typeOf.get(name) ?? 'float', value);
          }
          // Queued rather than written here, so the draw plays it back against the
          // frame it feeds — the write lands before the pass that reads it because
          // the draw flushes before it records, not because the page happened to
          // call this before drawing.
          arena.upload(bufferHandle, words.floats.byteLength, (target) =>
            device.queue.writeBuffer(target as GPUBuffer, 0, words.floats)
          );
        },

        draw(into?: GPUTexture) {
          if (judged || !hasArea()) return record(into);
          judged = true;
          watch.during(() => record(into));
        },

        async readBuffer(buffer: BufferHandle, range: { offset: number; length: number }) {
          try {
            return await arena.read(bufferHandles.get(indexOf(buffer)) as Handle, range);
          } catch (cause) {
            if (await gone(device)) return null;
            throw cause;
          }
        },

        // The arena handle a buffer resource was allocated under, so a caller
        // reading one back names it through `arena.read` — the §9 door (item 89) —
        // rather than through this program. It maps the graph's `BufferHandle` (the
        // resource's index, item 87) to the arena handle a producer will one day
        // hold directly (Stage 2, item 16). A handle that is no readable buffer of
        // this frame is refused by name.
        bufferHandle(handle: BufferHandle): Handle {
          const index = indexOf(handle);
          const arenaHandle = bufferHandles.get(index);
          if (arenaHandle === undefined) {
            throw new Error(`the frame for "${frame.id}" declares no buffer ${index}`);
          }
          return arenaHandle;
        },

        dispose() {
          // Everything this program allocated is freed through the arena: the
          // handles `own` collected — the uniform block, the buffers, the samplers
          // and the query sets — and the textures kept by name. The object maps are
          // cleared after, since the objects behind them are gone with their slots.
          release();
          times.clear();
          counting.clear();
          textures.clear();
          buffers.clear();
        },
      };
      return program;
    },

    resize(w: number, h: number) {
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
    },

    async readPixels(from?: GPUTexture) {
      // A caller reading back the texture a `draw(into)` landed the frame in
      // reads that one, and the row-stride repack below is the same either way,
      // so a capture never does the arithmetic itself (item 29). Absent, it is
      // the backend's own target, and an empty frame of the right size before
      // anything has drawn.
      const source = from ?? target;
      if (!source) return new Uint8Array(width * height * 4);

      const stride = Math.ceil((width * 4) / ROW_ALIGNMENT) * ROW_ALIGNMENT;
      const stagingHandle = arena.allocate(() =>
        device.createBuffer({
          size: stride * height,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        })
      );
      const staging = arena.resolve(stagingHandle) as GPUBuffer;
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer({ texture: source }, { buffer: staging, bytesPerRow: stride }, [width, height]);
      device.queue.submit([encoder.finish()]);

      await mapForReading(staging, presented);
      const padded = new Uint8Array(staging.getMappedRange());
      const rows = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++) {
        rows.set(padded.subarray(y * stride, y * stride + width * 4), y * width * 4);
      }
      staging.unmap();
      arena.free(stagingHandle);
      return rows;
    },

    dispose() {
      disposed = true;
      for (const handle of spare.splice(0)) arena.free(handle);
      if (targetHandle !== null) arena.free(targetHandle);
      target = null;
      targetHandle = null;
      // The shared pipeline cache is emptied with the backend so the pipelines it
      // held across programs do not outlive the device they were compiled on.
      pipelineCache.clear();
      if (configured) context.unconfigure();
    },
  };
  return backend;
}

/**
 * Watches the calls one program's build and first draw make, and tells the caller in a
 * sentence what the card found invalid in them (item 29).
 *
 * WebGPU takes an invalid call and reports it through the device afterwards, so without
 * a scope a layout that disagrees with its shader is a line in the console over a blank
 * canvas. Each `during` opens and closes one scope around calls made in one go. A scope
 * left open between the build and the draw would take the errors of whatever else the
 * page asked the device for in between.
 *
 * **One sentence per program, and the first cause.** A pipeline refused in the build
 * makes the draw invalid as well, and a module that did not compile makes both, so the
 * reports are heard in order and the later ones dropped. The compiler's message is
 * awaited for that reason: it carries a line and a column, and the scope's does not.
 *
 * **To reverse**: call the build and the draw directly. **What would change the
 * answer**: a device that reported validation without a promise, where every draw could
 * be watched and not the first alone.
 */
function watchRefusals(
  device: GPUDevice,
  frame: FrameGraph,
  onRefused?: (message: string, frame: FrameGraph) => void
): { compiling: Promise<boolean>[]; during: <R>(run: () => R) => R } {
  /** Whether each module was refused in the compiler's own words. */
  const compiling: Promise<boolean>[] = [];
  let told = false;
  let heard: Promise<void> = Promise.resolve();

  const hear = async (popped: Promise<GPUError | null>) => {
    const error = await popped;
    if (!error || told) return;
    if ((await Promise.all(compiling)).includes(true)) return;
    told = true;
    onRefused?.(`the graphics card refused the frame "${frame.id}": ${error.message}`, frame);
  };

  const during = <R>(run: () => R): R => {
    if (!onRefused) return run();
    device.pushErrorScope('validation');
    let stood = false;
    try {
      const made = run();
      stood = true;
      return made;
    } finally {
      // A device lost before it answers refuses the pop, and `device.lost` is where a
      // caller hears of that.
      const popped = device.popErrorScope().catch(() => null);
      // Calls that threw have told the caller already.
      if (stood) heard = heard.then(() => hear(popped));
    }
  };

  return { compiling, during };
}

/** Every document of the frame is compiled, and each is asked about itself rather
 * than the pipeline being asked: a pipeline made from a module that did not
 * compile is invalid, and every later call on it reports the invalidity instead
 * of the reason for it. With more than one document the message has to say which,
 * so the module's name is what it is labelled with and what the refusal is
 * prefixed by. */
function compileModules(
  device: GPUDevice,
  frame: FrameGraph,
  compiling: Promise<boolean>[],
  onRefused?: (message: string, frame: FrameGraph) => void
): Map<string, GPUShaderModule> {
  // A map keyed by the document's text, so a pipeline resolves a stage to the
  // module compiled for that text (item 99): a render pipeline carries its two
  // stages' text on its own source and a compute pipeline names a `ModuleHandle`,
  // and both resolve here by the text they carry. A document two pipelines share is
  // compiled once — the same file feeding a WGSL frame's vertex and fragment is one
  // text and one module. The device module carries the document's own name as its
  // label, kept for the trace and the refusal message a reader typing WGSL needs.
  const compiled = new Map<string, GPUShaderModule>();
  // WebGPU compiles WGSL, so every document it is handed carries WGSL text; the
  // backend guards a non-WGSL frame before here (item 94), and this narrows on the
  // same discriminant so the field it reads is the one the language names.
  if (frame.authored !== 'wgsl') return compiled;
  const documents: { name: string; text: string }[] = [];
  const seen = new Set<string>();
  const take = (name: string, text: string): void => {
    if (seen.has(text)) return;
    seen.add(text);
    documents.push({ name, text });
  };
  for (const module of frame.modules) take(module.name, module.wgsl);
  for (const spec of frame.pipelines) {
    if (spec.kind !== 'render') continue;
    // The two stage texts ride the source pair; the fetch keys ride the pipeline
    // (item 103). A fullscreen pipeline names no vertex stage.
    const pair = (spec.source as WgslRenderSource).wgsl;
    if (spec.vertex) take(spec.vertex.document, pair.vertex);
    take(spec.fragment.document, pair.fragment);
  }
  const many = documents.length > 1;
  for (const document of documents) {
    const built = device.createShaderModule({ label: document.name, code: document.text });
    compiled.set(document.text, built);
    compiling.push(
      built.getCompilationInfo().then((info) => {
        const said = refusal(info);
        if (said) onRefused?.(many ? `${document.name}: ${said}` : said, frame);
        return said !== null;
      })
    );
  }
  return compiled;
}

/** The formats whose only sample type is `unfilterable-float` on a device without
 * `float32-filterable`, which are the three 32 bit float colour formats the
 * WebGPU specification lists under that feature. */
const UNFILTERABLE_UNLESS_FEATURE: ReadonlySet<GPUTextureFormat> = new Set<GPUTextureFormat>([
  'r32float',
  'rg32float',
  'rgba32float',
]);

/** The pipelines the frame names, each with the group-0 layout its own bindings
 * ask for. The layout is built from what the description says rather than
 * inferred, so two pipelines can share a resource without each inferring a layout
 * of its own, and the wired layouts are handed back so the bind groups can be
 * made against them. */
function buildPipelines(
  device: GPUDevice,
  frame: FrameGraph,
  compiled: Map<string, GPUShaderModule>,
  geometryOf: (handle: VertexHandle) => DrawnGeometry,
  fullscreen: GPUShaderModule,
  cache: PipelineCache<CachedPipeline>
): {
  pipelines: Map<number, GPURenderPipeline | GPUComputePipeline>;
  wired: { index: number; layouts: GPUBindGroupLayout[]; bands: BindingSpec[][] }[];
} {
  // A render stage resolves to the module compiled for its own text (item 99); a
  // compute stage resolves its `ModuleHandle` to a module's text and then to the
  // same map. Both throw by the document's identity rather than silently drawing a
  // stage the frame never carried.
  const renderStage = (text: string, stage: RenderStage) => moduleFor(text, stage.document, stage.entry);
  const computeStage = (named: { module: ModuleHandle; entry: string }) => {
    const module = moduleOf(frame, named.module);
    return moduleFor(module ? (module as { wgsl: string }).wgsl : '', `module ${indexOf(named.module)}`, named.entry);
  };
  const moduleFor = (text: string, named: string, entry: string) => {
    const built = compiled.get(text);
    if (!built) throw new Error(`the frame for "${frame.id}" names a document ${named} it does not carry`);
    return { module: built, entryPoint: entry };
  };

  const STAGES = {
    vertex: GPUShaderStage.VERTEX,
    fragment: GPUShaderStage.FRAGMENT,
    compute: GPUShaderStage.COMPUTE,
  };

  /** What one binding points at, which is read off the resource the frame
   * declares rather than off the binding, so a layout cannot claim one kind
   * of thing while the description declares another. */
  const pointsAt = (at: BindingSpec) => {
    const src = indexOf(at.resource);
    const resource = resourceOf(frame, at.resource);
    if (!resource) throw new Error(`the frame for "${frame.id}" binds a resource ${src} it never declares`);
    if (resource.kind === 'texture' && !resource.use.includes('storage') && !resource.use.includes('sample')) {
      throw new Error(`the frame for "${frame.id}" binds resource ${src}, which it neither writes nor samples`);
    }
    // Geometry is read one vertex at a time by the stage the pipeline names it
    // on, so it reaches a layout through the pipeline rather than through a
    // group, and a binding pointing at it is a layout entry with no kind.
    if (resource.kind === 'vertices' || resource.kind === 'indices') {
      throw new Error(`the frame for "${frame.id}" binds resource ${src}, which is geometry rather than a binding`);
    }
    return resource;
  };

  /** What a layout says one binding is. A texture is written or read rather
   * than both, since a storage binding and a sampled binding are two entries
   * the card tells apart and a texture claiming neither reaches nothing. */
  const layoutEntry = (at: BindingSpec, visibility: number): GPUBindGroupLayoutEntry => {
    const resource = pointsAt(at);
    if (resource.kind === 'uniform') return { binding: at.binding, visibility, buffer: { type: 'uniform' } };
    if (resource.kind === 'sampler') return { binding: at.binding, visibility, sampler: { type: 'filtering' } };
    // A per-draw binding reads one slice of its buffer chosen by a dynamic
    // offset, which is a uniform binding the card is told to expect an offset for
    // rather than a storage binding it reads whole (item 27). The offset arrives
    // per draw at `setBindGroup`; the layout only has to declare that one comes.
    if (resource.kind === 'buffer' && at.perDraw) {
      return { binding: at.binding, visibility, buffer: { type: 'uniform', hasDynamicOffset: true } };
    }
    // A buffer the source only reads is a different entry from one it writes,
    // and a layout claiming the writable kind over a source that declared the
    // read-only one is a pipeline the card refuses by binding number. The
    // binding's own access wins, since one buffer may be written through one
    // declaration and read through another.
    if (resource.kind === 'buffer') {
      return {
        binding: at.binding,
        visibility,
        buffer: { type: (at.access ?? resource.access) === 'read' ? 'read-only-storage' : 'storage' },
      };
    }
    // How the binding reads it wins over what the resource is used for, since
    // a texture used both ways says nothing on its own and the two kinds are
    // entries the card tells apart.
    if (readsOf(at, resource) === 'storage') {
      return {
        binding: at.binding,
        visibility,
        storageTexture: { access: 'write-only', format: resource.format },
      };
    }
    // A 32 bit float format is one a card may read between pixels of only where
    // the device has `float32-filterable`. Without it the format's one sample
    // type is `unfilterable-float`, and a layout declaring `float` over it is a
    // bind group the card refuses, so the read half of an `r32float` pair could
    // not be bound at all. With it, `float` is kept, because it is the entry a
    // source that filters the texture needs and one that only loads accepts.
    // **To reverse**: return `float` for every format again. **What would change
    // the answer**: a sampled integer or depth format, whose sample types are
    // `uint`, `sint` or `depth` and which this still declares as `float`.
    const unfilterable = UNFILTERABLE_UNLESS_FEATURE.has(resource.format) && !device.features.has('float32-filterable');
    return {
      binding: at.binding,
      visibility,
      texture: { sampleType: unfilterable ? 'unfilterable-float' : 'float' },
    };
  };

  const wired: { index: number; layouts: GPUBindGroupLayout[]; bands: BindingSpec[][] }[] = [];
  const pipelines = new Map<number, GPURenderPipeline | GPUComputePipeline>();

  for (const [index, spec] of frame.pipelines.entries()) {
    // A pipeline is compiled from its structure and nothing else, so the whole
    // build below runs once per distinct structure through the cache and a repeat
    // request — another frame drawing the same shader — returns the pipeline and
    // layouts already made rather than compiling a second. The index a frame gives
    // the pipeline is a per-frame fact and stays out here; the pipeline, its
    // layouts and the bands they were built from are the static lifetime the cache
    // owns. This is where item 15 moves compilation off `createProgram` and onto
    // the module that owns pipeline structure.
    const { pipeline, layouts, bands } = cache.resolve(cache.request(pipelineStructureOf(frame, spec), () => {
      // The layout is built from what the description says rather than
      // inferred from the pipeline. A layout the driver infers belongs to the
      // pipeline it was inferred from, so two pipelines cannot share one and a
      // compute pass and a render pass reading the same resource would each
      // need their own group over the same buffer.
      //
      // One layout per bind group the source binds at, so a resource every copy of
      // a pipeline reads can sit in a group of its own that the draw sets once
      // rather than once per copy. The groups have to run from zero with no gap,
      // since a pipeline layout is a list the card reads by position.
      const grouped: BindingSpec[][] = [];
      for (const at of spec.bindings) (grouped[at.group] ??= []).push(at);
      const gap = [...grouped.keys()].find((group) => grouped[group] === undefined);
      if (gap !== undefined) {
        throw new Error(`the frame for "${frame.id}" binds pipeline ${index} past group ${gap} with no group ${gap}`);
      }
      const bands = grouped.length === 0 ? [[]] : grouped;
      const layouts = bands.map((entries, band) =>
        device.createBindGroupLayout({
          // The band is left off the label of a pipeline that binds only group
          // zero, so a shader with one group makes the calls it made before groups
          // past the first existed.
          label: bands.length > 1 ? `pipeline${index}-bindings-${band}` : `pipeline${index}-bindings`,
          entries: entries.map((at) =>
            layoutEntry(
              at,
              at.visibility.reduce((mask, reader) => mask | STAGES[reader], 0)
            )
          ),
        })
      );
      const pipelineLayout = device.createPipelineLayout({
        label: `pipeline${index}-layout`,
        bindGroupLayouts: layouts,
      });

      // The rung's numbers land here rather than in the text, because that is
      // where WGSL takes one: an `override` carries the source's own value
      // until a pipeline is created with another. Only the document the stage
      // names is given its own, since a constant naming nothing in the module
      // it is handed to is refused.
      if (spec.kind === 'compute') {
        const constants = moduleOf(frame, spec.compute.module)?.constants;
        return {
          pipeline: device.createComputePipeline({
            layout: pipelineLayout,
            compute: { ...computeStage(spec.compute), ...(constants ? { constants } : {}) },
          }),
          layouts,
          bands,
        };
      }

      // A render pipeline's rung numbers ride its own source now (item 99), and its
      // two stage texts ride the source's WGSL pair (item 103).
      const constants = spec.source.constants;
      const pair = (spec.source as WgslRenderSource).wgsl;
      // How one vertex is read out of the buffer, which is spent when the
      // pipeline is made and cannot be given at the draw. A pipeline naming no
      // geometry reads no buffer at all, which is the frame's own corners.
      const drawn = spec.geometry === undefined ? undefined : geometryOf(spec.geometry);
      const reads: GPUVertexBufferLayout[] = drawn
        ? [
            {
              arrayStride: drawn.vertices.stride,
              attributes: drawn.vertices.attributes.map((field) => ({
                shaderLocation: field.location,
                offset: field.offset,
                format: field.format,
              })),
            },
          ]
        : [];
      return {
        pipeline: device.createRenderPipeline({
          layout: pipelineLayout,
          vertex:
            spec.vertex === undefined
              ? { module: fullscreen, entryPoint: 'main' }
              : { ...renderStage(pair.vertex, spec.vertex), ...(drawn ? { buffers: reads } : {}) },
          fragment: {
            ...renderStage(pair.fragment, spec.fragment),
            // A pipeline naming its own targets writes textures rather than the
            // frame, so the frame's format is the backend's answer alone and a
            // description never carries a copy of it that could disagree.
            targets: spec.targets
              ? spec.targets.map((target) => ({
                  format: target.format,
                  ...(target.blend ? { blend: target.blend } : {}),
                }))
              : [{ format: FORMAT }],
            ...(constants ? { constants } : {}),
          },
          // The depth test is spent here for the same reason the vertex layout
          // is: the card compiles the comparison into the pipeline, so two
          // surfaces tested differently over one attachment are two pipelines
          // rather than one pipeline told twice.
          ...(spec.depth
            ? {
                depthStencil: {
                  format: spec.depth.format,
                  // The depth half is left out for a format that keeps none,
                  // where the card refuses a comparison rather than ignoring it.
                  ...(spec.depth.compare !== undefined
                    ? { depthCompare: spec.depth.compare, depthWriteEnabled: spec.depth.write ?? false }
                    : {}),
                  // The stencil half, read off the one table in `graph/types.ts`
                  // that says what a mode means (item 2). The two faces are
                  // spent separately because the specification carries them
                  // separately: `count` gives them opposite operations, which is
                  // the whole of how a winding number is counted.
                  ...(spec.depth.stencil
                    ? {
                        stencilFront: STENCIL_STATES[spec.depth.stencil].front,
                        stencilBack: STENCIL_STATES[spec.depth.stencil].back,
                        stencilReadMask: STENCIL_STATES[spec.depth.stencil].readMask,
                        stencilWriteMask: STENCIL_STATES[spec.depth.stencil].writeMask,
                      }
                    : {}),
                },
              }
            : {}),
          primitive: { topology: drawn ? drawn.vertices.topology : 'triangle-list' },
          // The count is spent here as well as on the attachment, because the
          // card takes it twice and reports a disagreement against whichever
          // call arrived second. Which count it is comes off the attachments
          // the pass writes, and the two are compared where the pass is read.
          ...(spec.samples ? { multisample: { count: spec.samples } } : {}),
        }),
        layouts,
        bands,
      };
    }));
    pipelines.set(index, pipeline);
    wired.push({ index, layouts, bands });
  }

  return { pipelines, wired };
}

