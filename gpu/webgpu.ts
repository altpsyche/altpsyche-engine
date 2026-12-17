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
import type { Backend, DeviceReport, FrameGraph, FrameTraffic } from '../graph/types.js';
import type { RendererOptions } from './renderer.js';
import { Arena } from '../resource/arena.js';
import type { Handle } from '../resource/arena.js';
import { PIPELINE_CACHE_LIMIT, PipelineCache } from '../pipeline/cache.js';
import { webgpuReport } from './report.js';
import { createLadder } from './webgpu-ladder.js';
import { FORMAT } from './webgpu-pipelines.js';
import type { CachedPipeline } from './webgpu-pipelines.js';
import { createProgram } from './webgpu-program.js';
import { disposeGpuResource } from './webgpu-resources.js';
import type { GpuResource } from './webgpu-resources.js';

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

/** A texture is copied back in rows padded to this, so the rows are repacked
 * before anything reads them. */
const ROW_ALIGNMENT = 256;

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

  // One buffer's bytes, back off the card. The buffer is copied into a
  // staging buffer, since one a shader writes cannot be mapped and mapping the frame's own
  // would take it from the next frame. The bytes are copied out of the mapping because its
  // memory is gone the moment it is given up.
  const copiedBack = async (source: GPUBuffer, { offset, length }: { offset: number; length: number }): Promise<ArrayBuffer> => {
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

  /** The same, or null where the card went before the bytes came back. */
  const readBack = async (source: GPUBuffer, range: { offset: number; length: number }): Promise<ArrayBuffer | null> => {
    try {
      return await copiedBack(source, range);
    } catch (cause) {
      if (await gone(device)) return null;
      throw cause;
    }
  };

  // One arena for the backend's whole life. Every buffer, texture, sampler and
  // query set it allocates is allocated through here and freed through here, so a
  // handle to a freed slot is caught rather than resolving to the slot's next
  // occupant. A program allocates into it and frees its own handles on dispose;
  // the backend's own target and averaging sampler outlive every program and are
  // freed when the backend is.
  const arena = new Arena<GpuResource>(disposeGpuResource);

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
  const fillLadder = createLadder(device, arena, fullscreen);

  // The frame's size. Changed in place and not replaced, since every program reads it.
  const size = { width: canvas.width, height: canvas.height };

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
    if (!target || target.width !== size.width || target.height !== size.height) {
      const make = () =>
        device.createTexture({
          label: 'frame',
          size: [size.width, size.height],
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
    encoder.copyTextureToTexture({ texture: source }, { texture: drawable }, [size.width, size.height]);
  };

  const backend = {
    name: 'webgpu' as const,
    target: 'wgsl' as const,

    report(): DeviceReport {
      return webgpuReport(device);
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
      return createProgram({ device, arena, pipelines: pipelineCache, fullscreen, fillLadder, size, surface, viewOf, composite, readBack, onRefused }, frame);
    },

    resize(w: number, h: number) {
      size.width = w;
      size.height = h;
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
      const { width, height } = size;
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
