/**
 * The WebGL 2 backend.
 *
 * WebGL 2 rather than WebGL 1, and that is forced rather than preferred: a
 * compiler gathers every uniform into one block and WebGL 1 has no uniform
 * blocks at all. Nothing that runs today needs WebGL 1 either, since the
 * capability probe has always asked for `webgl2` first and recorded the answer
 * without anything reading it.
 *
 * `preserveDrawingBuffer` is deliberately off. It makes the browser keep every
 * finished frame in case something reads it back later, which costs a copy per
 * frame on every reader's device so that a build script can screenshot after the
 * fact. A caller that wants pixels draws and reads in the same step instead.
 */
import type { Backend, DeviceReport, FrameGraph, FrameTraffic } from '../graph/types.js';
import { Arena } from '../resource/arena.js';
import type { RendererOptions } from './renderer.js';
import { webgl2Report } from './report.js';
import { createProgram } from './webgl2-program.js';
import { frameSurface } from './webgl2-surface.js';

/** A single triangle covering the frame. Two triangles would draw the diagonal
 * twice, and there is no geometry here beyond filling the screen. */
const FULLSCREEN_TRIANGLE = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

export function createWebGL2Backend(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  { pixelsOnly = false }: Pick<RendererOptions, 'pixelsOnly'> = {}
): Backend | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false }) as WebGL2RenderingContext | null;
  if (!gl) return null;

  // WebGL gives a context an extension only once it is asked for by name, and
  // `gpu/select.ts` reads `float-target` and `float-blend` off the list of what it could
  // have. Asking here is what makes that answer true. A context with none of them
  // answers null and draws everything else.
  for (const name of ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear']) gl.getExtension(name);

  // One arena for the backend's whole life. Every buffer this backend allocates —
  // the quad it shares across programs, the uniform block each program owns, the
  // per-draw slices (item 27) and the read-only storage buffers (item 92) — is
  // allocated and freed through here, so a handle to a deleted buffer is caught
  // rather than naming whatever the context hands back next.
  const arena = new Arena<WebGLBuffer>((buffer) => gl.deleteBuffer(buffer));

  const quadHandle = arena.allocate(() => gl.createBuffer() as WebGLBuffer);
  const quad = arena.resolve(quadHandle);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_TRIANGLE, gl.STATIC_DRAW);
  arena.wrote(FULLSCREEN_TRIANGLE.byteLength);

  /** The canvas's size, which `resize` changes in place and every program reads. */
  const size = { width: canvas.width, height: canvas.height };
  const surface = frameSurface(gl, size);
  surface.at();

  const backend = {
    name: 'webgl2' as const,
    target: 'glsl' as const,

    report(): DeviceReport {
      return webgl2Report(gl);
    },

    // The resident traffic this backend's arena has seen since the last reset,
    // bytes written and uploaded reported apart (item 22). Answered from the
    // arena on this backend exactly as on WebGPU, so a caller reads it without
    // knowing which backend it holds.
    traffic(): FrameTraffic {
      return arena.traffic();
    },
    resetTraffic(): void {
      arena.resetTraffic();
    },

    program: (frame: FrameGraph) => createProgram({ gl, arena, quad, size, surface, pixelsOnly }, frame),

    resize(w: number, h: number) {
      size.width = w;
      size.height = h;
      canvas.width = w;
      canvas.height = h;
      // The surface follows the canvas, so it is respecified here rather than on
      // the next draw (item 20). Its contents are gone when it is respecified, the
      // same as every frame-following texture a program holds, and every frame
      // writes it whole before it is read.
      surface.at();
    },

    async readPixels(from?: GPUTexture) {
      // The same caller mistake as `draw`'s `into`: a WebGPU texture read back
      // through the WebGL 2 backend is refused by name rather than silently
      // read as this backend's own framebuffer (item 29).
      if (from !== undefined) {
        throw new Error('WebGL 2 was handed a WebGPU texture to read back, which it cannot read a frame from');
      }
      return surface.read();
    },

    /**
     * Releases what this backend allocated and leaves the caller's canvas alone
     * (decided 2026-09-11, item 14).
     *
     * **It used to call `gl.getExtension('WEBGL_lose_context')?.loseContext()` here
     * and that has been removed.** A canvas hands back the same graphics context for
     * as long as it exists, so losing it is not a thing the caller can undo: the next
     * `getContext('webgl2')` on that canvas returns the lost one, where every
     * `getParameter` answers null and draw calls are accepted while the picture stops
     * moving. The WebGPU backend's `dispose` calls `context.unconfigure()`, which is
     * reversible. So one name on one interface meant two different things, and the
     * one a caller could not recover from was the unannounced one.
     *
     * **The canvas is not this renderer's to destroy.** `docs/ARCHITECTURE.md`'s three
     * lifetimes say what a renderer owns, and the canvas is not among them — it is
     * handed in as a parameter. `host/surface.ts`'s `setGraph` exists because of the
     * old behaviour, and a workaround is where that fact used to be written.
     *
     * **The cost that was argued for keeping it does not exist here, and this was
     * measured rather than assumed.** The reason to lose a context is to hand card
     * memory back promptly in a backend with no explicit free. This backend has one
     * and uses it everywhere: every program's own `dispose` deletes its textures,
     * framebuffers, renderbuffers and programs through `gl.delete*`, and
     * `gpu/renderer.ts`'s `dispose` runs all of those before reaching this line, which
     * then frees the quad buffer. By the time control arrived here every GL object
     * this backend created had already been deleted. What `loseContext` uniquely
     * reclaimed was the context and its drawing buffer — which belong to the caller's
     * canvas, not to this.
     *
     * **A caller who does want the context gone owns the canvas and can say so** in
     * one line: `canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()`.
     * That is the escape hatch, and it costs nothing because the object is theirs.
     *
     * **To reverse**: put the `loseContext()` call back on the line after the free.
     * **What would change the answer**: a resource this backend allocates that has no
     * `gl.delete*` of its own, which would make losing the context the only way to
     * reclaim it — there is none today.
     */
    dispose() {
      arena.free(quadHandle);
      surface.dispose();
    },
  };
  return backend;
}
