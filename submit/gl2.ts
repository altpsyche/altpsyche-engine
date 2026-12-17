/**
 * The executor for the WebGL 2 backend: the one pass it draws becomes the handful
 * of context calls that issue it.
 *
 * WebGL 2 has no command encoder to record onto — a call to the context is a
 * command the moment it is made — so this is `submit/`'s whole job here: bind the
 * program the pipeline compiled and the quad the arena allocated, and draw the
 * frame's own corners. It lived inside the backend's `createProgram` until
 * the pre-0.3.0 queue's item 13 gave the executor its own layer; the
 * calls are unchanged by the move.
 *
 * It names no DOM object, per RoadToPureEngine.md
 * §7 rule 3: the context and the resources it draws with are handed in, and the
 * canvas behind the context is the backend's.
 */

/** One buffer whose slices the draws of a pass read a record apiece from, and how
 * the slices are reached: the uniform buffer the records live in, the binding
 * point its block is bound to, one record's width, and the byte offset each draw
 * reads its record from, aligned to `vertices` (item 27). This is WebGL 2's arm
 * of `Draw.perDraw` — a `bindBufferRange` before each draw where WebGPU takes a
 * dynamic offset — so a thousand draws read a thousand records from one buffer. */
export interface GL2PerDraw {
  buffer: WebGLBuffer;
  binding: number;
  size: number;
  offsets: readonly number[];
}

/** The shader's own geometry a pass draws, resolved to the buffers and layout the
 * draw walks (item 77): the vertex buffer the backend uploaded, how the card steps
 * through it (`stride`, and each attribute's location, byte offset and the
 * arguments its format comes to), how many vertices it holds, and the index buffer that orders them
 * where the primitive carries one. A pass carrying this reads it rather than the
 * fullscreen quad, and draws `drawElements` where an index buffer is present and
 * `drawArrays` where it is not. `mode` is the GL draw mode the geometry's declared
 * `topology` maps to (item 83) — the backend resolves it once off the vertex
 * resource, so a strip is stepped through as a strip rather than as a triangle
 * list. */
export interface GL2Geometry {
  buffer: WebGLBuffer;
  stride: number;
  attributes: readonly { location: number; offset: number; components: number; type: number; normalized: boolean; whole: boolean }[];
  vertexCount: number;
  mode: number;
  index?: { buffer: WebGLBuffer; type: number; count: number };
}

/** Everything the one pass needs to become draw commands: the linked program the
 * pipeline produced, the quad buffer the arena allocated, the attribute the
 * positions arrive on, the corner count of each draw the pass carries, and the
 * size to draw at. `vertices` is a list because one pass carries many draws
 * (item 26); a fullscreen frame is the list of one. `perDraw` is present where the
 * pass reads a per-draw buffer, absent where its draws read the same records.
 *
 * `instances` is aligned to `vertices`: where a draw covers many instances it is
 * that count, drawn as one `drawArraysInstanced` (item 28), and where a draw
 * covers one it is `undefined` and drawn as a plain `drawArrays` — the call every
 * fullscreen shader on the site makes. It is the same one draw either way: a card
 * makes one draw call however many instances it reads, which is why `cost()`
 * counts it as one.
 *
 * `geometry` is present where the pass draws the shader's own vertex geometry
 * (item 77) rather than the fullscreen quad: the buffers and layout are the
 * geometry's and `vertices` is spent on the count of draws alone, each drawn from
 * the geometry's own vertex or index count, or from the part of it `ranges` names for
 * that draw, which is aligned to `vertices` as `instances` is. */
export interface GL2FrameExecution {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  quad: WebGLBuffer;
  attribute: number;
  vertices: readonly number[];
  instances?: readonly (number | undefined)[];
  ranges?: readonly ({ first: number; count: number } | undefined)[];
  width: number;
  height: number;
  perDraw?: GL2PerDraw;
  geometry?: GL2Geometry;
  /** The rectangle this pass may write into, in pixels from the **top-left** of the
   * attachment, which is the origin `ScissorRect` is declared in and WebGPU's own.
   *
   * `null` is a pass of a scissoring frame that names no rectangle of its own, and it
   * turns the test off — WebGL 2 keeps one scissor on the context, so a pass after a
   * scissored one would otherwise inherit its rectangle. **Absent** is a frame where
   * no pass scissors at all, and it touches no scissor state whatever, so every frame
   * that drew before item 16 has the call stream it had. That is the rule item 11 set
   * for blend.
   *
   * This is the one place the flip to WebGL 2's bottom-left origin happens, beside the
   * flip `readPixels` needs for the same reason. */
  scissor?: { x: number; y: number; width: number; height: number } | null;
  /**
   * Whether this frame's vertex stages left the rows top-first in the framebuffer
   * (item 20), which decides whether the scissor's `y` is turned over below.
   *
   * A frame translated from WGSL carries a clip-space y negation — half of the
   * only way WebGL 2 has of giving WGSL its own top-left framebuffer origin — so
   * its framebuffer already counts rows the way `ScissorRect` declares them and
   * the flip would move the rectangle to the wrong end. A hand-authored GLSL
   * frame is stored GL-native and still needs it.
   */
  framebufferTopFirst?: boolean;
}

/** Draws the frame's one pass, exactly as the backend's `draw` did before this
 * was its own layer. The program, the quad and the viewport are set once, and one
 * draw follows for each draw the pass carries. A draw covering many instances is
 * one `drawArraysInstanced` (item 28) — one draw call reading its instance count —
 * and a draw covering one is a plain `drawArrays`. Where the pass reads a
 * per-draw buffer, a `bindBufferRange` before each draw points its uniform block
 * at that draw's record, which is WebGL 2's dynamic offset (item 27); where it
 * does not, the draws read whatever the block was last bound to. It disables the
 * attribute arrays it enabled once its draws are issued, so a pass leaves the
 * vertex attribute state as it found it and the next pass cannot read this one's
 * layout (item 84). */
export function drawGL2Frame(exec: GL2FrameExecution): void {
  const { gl, program, quad, attribute, vertices, instances, ranges, width, height, perDraw, geometry } = exec;
  gl.useProgram(program);
  if (geometry) {
    // The geometry's own vertex buffer, stepped through by the layout the
    // generator wrote it under: each attribute enabled at the location the source
    // reads it, and the index buffer bound where the primitive carries one.
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry.buffer);
    for (const attr of geometry.attributes) {
      gl.enableVertexAttribArray(attr.location);
      // An attribute the shader declares as an integer has a call of its own. Sent
      // through the other one it arrives as a float and the shader reads garbage.
      if (attr.whole) gl.vertexAttribIPointer(attr.location, attr.components, attr.type, geometry.stride, attr.offset);
      else gl.vertexAttribPointer(attr.location, attr.components, attr.type, attr.normalized, geometry.stride, attr.offset);
    }
    if (geometry.index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geometry.index.buffer);
  } else if (attribute >= 0) {
    // A vertex stage that works its corners out from the vertex number declares no
    // `position`, and the context answers -1 for where that is. Enabling -1 is an
    // error it raises on every draw, over a picture that is right.
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, 0, 0);
  }
  gl.viewport(0, 0, width, height);
  // The rectangle this pass may write into. WebGL 2 counts a scissor from the
  // bottom-left where `ScissorRect` is declared from the top-left, so `y` becomes
  // `height - y - height_of_rect`: the distance from the bottom edge to the bottom of
  // the rectangle. Measured agreeing with WebGPU's `setScissorRect` to zero channels
  // over an off-centre rectangle, which is what says the flip is right rather than
  // merely symmetric — a rectangle centred vertically would agree under a wrong flip
  // too.
  //
  // Clamped to the attachment rather than refused, for the reason the WebGPU side is:
  // `validate` cannot see a frame's pixel size, because a texture may follow the
  // frame.
  //
  // The test is disabled where the pass names none, because scissor state is the
  // context's rather than the pass's: WebGL 2 keeps one, so a pass that set a
  // rectangle would otherwise clip every pass after it in the same frame.
  if (exec.scissor === undefined) {
    // No pass of this frame scissors: leave the state alone entirely.
  } else if (exec.scissor === null) {
    gl.disable(gl.SCISSOR_TEST);
  } else {
    const x = Math.min(Math.max(exec.scissor.x, 0), width);
    const top = Math.min(Math.max(exec.scissor.y, 0), height);
    const w = Math.min(exec.scissor.width, width - x);
    const h = Math.min(exec.scissor.height, height - top);
    gl.enable(gl.SCISSOR_TEST);
    // A frame already stored top-first counts rows the way `ScissorRect` does, so
    // the flip above would put the rectangle at the wrong end of the frame
    // (item 20). This is the second of the two places the framebuffer origin is
    // reconciled; the other is `readPixels`, and both read the same fact.
    gl.scissor(x, exec.framebufferTopFirst ? top : height - top - h, w, h);
  }
  vertices.forEach((count, at) => {
    if (perDraw) {
      gl.bindBufferRange(gl.UNIFORM_BUFFER, perDraw.binding, perDraw.buffer, perDraw.offsets[at] ?? 0, perDraw.size);
    }
    const copies = instances?.[at];
    if (geometry) {
      // The count is the geometry's — its index count where it is ordered, its
      // vertex count where it is drawn straight through — and one draw call reads
      // its instance count, so a draw covering many copies is one
      // `drawElementsInstanced`/`drawArraysInstanced` (item 28). The mode is the
      // one the geometry's declared topology maps to (item 83), so a strip draws
      // as a strip rather than as a triangle list of the same vertices.
      const { first, count: many } = ranges?.[at] ?? { first: 0, count: geometry.index?.count ?? geometry.vertexCount };
      if (geometry.index) {
        // This call counts where to start in bytes, where WebGPU's counts in indices.
        const from = first * (geometry.index.type === gl.UNSIGNED_INT ? 4 : 2);
        if (copies === undefined) gl.drawElements(geometry.mode, many, geometry.index.type, from);
        else gl.drawElementsInstanced(geometry.mode, many, geometry.index.type, from, copies);
      } else if (copies === undefined) gl.drawArrays(geometry.mode, first, many);
      else gl.drawArraysInstanced(geometry.mode, first, many, copies);
      return;
    }
    // The fullscreen corners are the backend's own quad, a triangle list by
    // construction (item 83: `gl.TRIANGLES` here is the quad's own topology, not a
    // declared geometry's read as one).
    if (copies === undefined) gl.drawArrays(gl.TRIANGLES, 0, count);
    else gl.drawArraysInstanced(gl.TRIANGLES, 0, count, copies);
  });
  // Leave the vertex attribute arrays as the pass found them, so the next pass
  // over this context cannot read this pass's layout (item 84). Each arm above
  // enabled exactly the locations it draws through — the geometry's every
  // declared location, the corners' single one — so disabling those same
  // locations here clears what this pass turned on and nothing it did not. A
  // frame mixing a geometry pass with a corners pass therefore runs the second
  // with the first's arrays disabled rather than still enabled and still
  // pointing at the first's buffer; the invariant holds by induction from the
  // context's own all-disabled initial state.
  if (geometry) {
    for (const attr of geometry.attributes) gl.disableVertexAttribArray(attr.location);
  } else if (attribute >= 0) {
    gl.disableVertexAttribArray(attribute);
  }
}
