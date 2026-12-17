/**
 * The one picture every WebGL 2 frame lands in, and the ways it leaves: onto the canvas
 * and into bytes (item 36 step 2).
 */
import { compile } from './webgl2-pipelines.js';

/** The pair an sRGB picture is shown through: the three corners worked out from the vertex
 * number, and the texel under each pixel encoded the way the format stores it. */
const ENCODE_VERTEX = `#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID & 1) * 4 - 1), float((gl_VertexID >> 1) * 4 - 1), 0.0, 1.0); }`;
const ENCODE_FRAGMENT = `#version 300 es
precision highp float;
uniform highp sampler2D u_shown;
uniform vec2 u_scale;
out vec4 stored;
void main() {
  vec4 light = texelFetch(u_shown, ivec2(gl_FragCoord.xy * u_scale), 0);
  stored = vec4(mix(light.rgb * 12.92, 1.055 * pow(light.rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, light.rgb)), light.a);
}`;

/** The surface itself, at the size it was last specified at. */
export interface SurfaceTarget {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
}

/** What a backend and its programs do with the surface. */
export interface Surface {
  /** The surface at the canvas's size now. */
  at(): SurfaceTarget;
  /** The surface for a frame about to draw, saying which way up that frame lands. */
  begin(topFirst: boolean): SurfaceTarget;
  present(from: SurfaceTarget): void;
  showEncoded(texture: WebGLTexture, across: number, down: number, onto: SurfaceTarget): void;
  /** The picture as bytes, top row first. */
  read(): Uint8Array<ArrayBuffer>;
  dispose(): void;
}

/** Makes the surface of one context. `size` is the canvas's, which a resize changes in place. */
export function frameSurface(gl: WebGL2RenderingContext, size: Readonly<{ width: number; height: number }>): Surface {
  /**
   * The colour target every frame lands in, and the blit that puts it on the
   * screen — the presentation step this backend owns (item 20, decided 2026-09-12).
   *
   * **A pass naming no colour target used to draw the default framebuffer
   * directly and now draws this**, and the last thing `draw` does is blit this
   * onto the canvas. Nothing in the frame reaches the canvas any other way: a
   * frame that presents a texture blits it into here rather than onto the canvas,
   * so `readPixels` has one source whatever the frame did.
   *
   * **Why a backend that draws into the caller's canvas needs one anyway.** The
   * two backends disagree about `@builtin(position)` — WebGPU counts its y from
   * the top of the target and `gl_FragCoord` counts from the bottom — and the fix
   * the specification names for OpenGL is to negate y in the vertex stage and
   * invert the winding, which lands the whole pipeline in WebGPU's orientation.
   * Two attempts on 2026-09-12 proved that is the only fix that leaves render-to-
   * texture and the coordinate agreeing with each other, and that it cannot work
   * while the canvas is drawn directly: a WebGL canvas displays its default
   * framebuffer bottom row first and there is no step in between to turn the
   * picture back over. wgpu and ANGLE both do this flip and both own a
   * presentation step; this is that step. The flip itself is the step after this
   * one, which is why nothing here turns anything over yet.
   *
   * **Always, not only for a frame that needed translating.** Measured on an RTX
   * 5080 at 800x600, 200 frames a round over five interleaved rounds: 0.0020 ms a
   * frame straight to the canvas, 0.0125 offscreen and copied, 0.0148 offscreen
   * and copied turned over. Against the same gate's 1.10-1.30 ms scene frame that
   * is about 1% of a frame, which is too little to buy a second mode with — and a
   * second mode is what made conditioning `readPixels` on how a frame was drawn
   * uncomfortable in the first attempt. The cost scales with pixels rather than
   * with the scene, so a 3840x2160 frame is about 17 times the area and near
   * 0.22 ms, which is arithmetic off one card rather than a reading.
   *
   * **Not through an arena**, unlike everything else this file allocates. An arena
   * catches a handle naming an object that was freed, and this object is named by
   * no handle: it is reached through this closure alone and lives exactly as long
   * as the backend. It is deleted in the backend's own `dispose` beside the quad.
   *
   * **To reverse**: bind `null` for a pass with no targets, point the present blit
   * at `null` again, and drop the blit at the end of `draw`. **What would change
   * the answer**: `layout(origin_upper_left)` reaching GLSL ES, which would make
   * the fragment say what it means and leave nothing for the flip to fix.
   */
  let surface: SurfaceTarget | null = null;

  /**
   * Which way up the last draw left the rows on the surface (item 20, step 2d).
   *
   * A frame translated from WGSL carries the build-time translation's clip-space y
   * negation, so it rasterises the same way up as WebGPU does and its rows land
   * top-first. A hand-authored GLSL frame carries no such negation and lands
   * GL-native, bottom row first. **Exactly one of the two conversions out of the
   * surface is a flip, and which one it is is this fact**: the readback turns a
   * bottom-first surface over to hand rows back top-first, and the blit onto the
   * canvas turns a top-first surface over because the canvas displays its own row
   * 0 at the bottom.
   *
   * **It is backend state rather than a parameter because `readPixels` takes no
   * frame.** It reads what is on the surface, and what is on the surface is
   * whatever last drew — so the draw is the only place that knows, and this is
   * where it says so. It starts `false`, the GL-native answer, which is what a
   * readback before any draw should get.
   */
  let framebufferTopFirst = false;

  /**
   * The surface at the canvas's current size, built on the first call and
   * respecified where the canvas has changed size since.
   *
   * **Called once when the backend is built and again from `resize`**, so by the
   * time a frame draws the surface is already the right size and `draw` issues no
   * build calls — the first frame costs what every later frame costs. It is called
   * from `draw` and `readPixels` as well, where it is a size comparison and
   * nothing more, so neither depends on a resize having happened first. The price
   * of building it eagerly is one canvas-sized colour texture for a backend that
   * is built and never drawn — `probe` builds one per backend it trials — which is
   * 180 KB at a default 300x150 canvas and is freed by that backend's `dispose`.
   */
  const at = (): SurfaceTarget => {
    const { width, height } = size;
    if (surface !== null && surface.width === width && surface.height === height) return surface;
    if (surface === null) {
      surface = { texture: gl.createTexture() as WebGLTexture, framebuffer: gl.createFramebuffer() as WebGLFramebuffer, width, height };
    }
    surface.width = width;
    surface.height = height;
    gl.bindTexture(gl.TEXTURE_2D, surface.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    // Nothing ever samples between this texture's pixels: it is blitted at its own
    // size onto a canvas of the same size, so the filter is the plain one and the
    // wrap never comes up. A texture with no ladder and no filter set is incomplete
    // on some drivers, so both are set rather than left at their defaults.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, surface.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, surface.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return surface;
  };

  /**
   * Puts the surface on the screen: one blit of the whole frame onto the default
   * framebuffer, at the end of every draw. Both read and draw bindings are
   * restored to the canvas afterwards, so a caller finding the context between
   * frames finds it as it was — and so `readPixels` reads what it binds rather
   * than whatever the last blit happened to leave bound, which is what it read
   * before this step.
   */
  const present = (from: SurfaceTarget) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    // **The y flip lives here** (item 20, step 2d). The default framebuffer
    // displays its row 0 at the bottom of the window, so a surface whose row 0 is
    // the top of the picture — which is what a frame translated from WGSL leaves,
    // since its vertex stages negate y — has to be turned over on the way to the
    // screen or the reader sees it upside down. The source y range is reversed
    // rather than the destination's, which is the same blit either way and reads
    // as "take the surface from the top".
    //
    // A hand-authored GLSL frame is stored GL-native and goes straight across.
    // This is the reason the presentation step had to land first: a frame drawing
    // the default framebuffer directly has no blit, so there was nowhere to put
    // this, which is what the two reverted attempts of 2026-09-12 proved between
    // them.
    const [top, bottom] = framebufferTopFirst ? [from.height, 0] : [0, from.height];
    gl.blitFramebuffer(0, top, from.width, bottom, 0, 0, size.width, size.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  };

  /** The program an sRGB picture is shown through, made for the first frame that shows
   * one and deleted with the backend. */
  let encoder: { program: WebGLProgram; scale: WebGLUniformLocation | null } | null = null;

  /**
   * Lands a picture kept in an sRGB format on the surface as the bytes it was stored in.
   *
   * **A blit cannot do it.** WebGL 2 turns an sRGB source back to light on the way
   * through a blit and stores that in a surface that is not sRGB, so every shade came
   * out darker than WebGPU's, whose copy moves bytes. This reads the light and encodes it
   * again. **To reverse**, send these formats through the blit with the rest. **What
   * would change the answer**: a surface that is itself sRGB, which would need the canvas
   * to be one too.
   */
  const showEncoded = (texture: WebGLTexture, across: number, down: number, onto: SurfaceTarget) => {
    if (encoder === null) {
      const program = gl.createProgram() as WebGLProgram;
      for (const [type, source] of [[gl.VERTEX_SHADER, ENCODE_VERTEX], [gl.FRAGMENT_SHADER, ENCODE_FRAGMENT]] as const) {
        const shader = compile(gl, type, source);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      encoder = { program, scale: gl.getUniformLocation(program, 'u_scale') };
    }
    // Every test is off by here: the frame turns off what its passes left on first.
    gl.bindFramebuffer(gl.FRAMEBUFFER, onto.framebuffer);
    gl.viewport(0, 0, onto.width, onto.height);
    gl.useProgram(encoder.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindSampler(0, null);
    gl.uniform2fv(encoder.scale, [across / onto.width, down / onto.height]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const read = () => {
    const { width, height } = size;
    // The frame's picture is on the surface whatever the frame did — a pass with
    // no colour target drew it and a present blitted it there — so the readback
    // binds that and reads it (item 20). **It used to read whatever framebuffer
    // was left bound**, which was the canvas for a frame drawing it directly and
    // the present texture's own framebuffer for a frame presenting one, since the
    // present blit left its read binding behind. The two agreed, so nothing was
    // wrong with the bytes; what was wrong is that the source depended on what the
    // frame happened to be, which is the condition the presentation step removes.
    const shownSurface = at();
    const raw = new Uint8Array(width * height * 4);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, shownSurface.framebuffer);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    // A frame whose vertex stages negated y is already stored top-first, so
    // turning it over here would mirror it (item 20, step 2d). That pairing —
    // the negation kept and the flip kept — is what item 107 measured as a mirror
    // at 344,146 of 1,440,000 channels and wrongly blamed on the negation. The
    // blit onto the canvas takes the opposite branch of the same fact, which is
    // why neither is a mode: one conversion out of the surface is a flip and the
    // other is not, whichever kind of frame drew.
    if (framebufferTopFirst) return raw;
    const rows = new Uint8Array(raw.length);
    const stride = width * 4;
    for (let y = 0; y < height; y++) {
      rows.set(raw.subarray((height - 1 - y) * stride, (height - y) * stride), y * stride);
    }
    return rows;
  };

  return {
    at,
    begin(topFirst) {
      framebufferTopFirst = topFirst;
      return at();
    },
    present,
    showEncoded,
    read,
    dispose() {
      // The surface and its framebuffer are the backend's own rather than any
      // program's (item 20), so they are deleted here beside the quad. They are
      // named by no handle and reached through the closure alone, which is why
      // there is a `gl.delete*` here and no arena free — and why `dispose`
      // in `webgl2.ts` loses no context: every object this backend allocates has a
      // delete of its own, so losing it reclaims nothing extra.
      if (surface !== null) {
        gl.deleteFramebuffer(surface.framebuffer);
        gl.deleteTexture(surface.texture);
        surface = null;
      }
      if (encoder !== null) {
        gl.deleteProgram(encoder.program);
        encoder = null;
      }
    },
  };
}
