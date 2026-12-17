/**
 * A stand-in for a WebGL 2 context, so the fast suite can hold the other backend
 * to its calls.
 *
 * jsdom answers `getContext('webgl2')` with null, so without this the WebGL 2
 * backend has nothing to be built over at all and every one of its behaviours is
 * held by a browser gate that cannot say which call was wrong.
 *
 * It is not held by a trace contract the way the WebGPU double is. There is
 * nothing here a real driver has to agree with call for call, because the
 * interesting answers are the driver's own: which uniforms survived, where the
 * block put them, whether a program linked. What holds those is `backends.mjs`
 * drawing the corpus on a real context. So this describes what the backend does
 * with an answer rather than claiming what the answer will be.
 */

/** The enum values this backend reads. They are the specification's own numbers
 * so a test asserting one is asserting the same thing a driver would see. */
const CONSTANTS = {
  VERTEX_SHADER: 0x8b31,
  FRAGMENT_SHADER: 0x8b30,
  COMPILE_STATUS: 0x8b81,
  LINK_STATUS: 0x8b82,
  ACTIVE_UNIFORMS: 0x8b86,
  ACTIVE_UNIFORM_BLOCKS: 0x8a36,
  UNIFORM_OFFSET: 0x8a3b,
  UNIFORM_BLOCK_INDEX: 0x8a3a,
  UNIFORM_BLOCK_DATA_SIZE: 0x8a40,
  ARRAY_BUFFER: 0x8892,
  ELEMENT_ARRAY_BUFFER: 0x8893,
  UNIFORM_BUFFER: 0x8a11,
  COPY_READ_BUFFER: 0x8f36,
  STATIC_DRAW: 0x88e4,
  DYNAMIC_DRAW: 0x88e8,
  // The draw modes a declared topology maps to (item 83): WebGL 2 draws all five
  // members of GPUPrimitiveTopology, so a strip reaches the card as a strip rather
  // than a triangle list of the same vertices.
  POINTS: 0x0000,
  LINES: 0x0001,
  LINE_STRIP: 0x0003,
  TRIANGLES: 0x0004,
  TRIANGLE_STRIP: 0x0005,
  FLOAT: 0x1406,
  FLOAT_VEC2: 0x8b50,
  FLOAT_VEC3: 0x8b51,
  FLOAT_VEC4: 0x8b52,
  INT_VEC2: 0x8b53,
  INT_VEC3: 0x8b54,
  INT_VEC4: 0x8b55,
  BOOL: 0x8b56,
  FLOAT_MAT2: 0x8b5a,
  FLOAT_MAT3: 0x8b5b,
  FLOAT_MAT4: 0x8b5c,
  UNSIGNED_INT_VEC2: 0x8dc6,
  UNSIGNED_INT_VEC3: 0x8dc7,
  UNSIGNED_INT_VEC4: 0x8dc8,
  UNIFORM_TYPE: 0x8a37,
  BYTE: 0x1400,
  SHORT: 0x1402,
  INT: 0x1404,
  HALF_FLOAT: 0x140b,
  UNSIGNED_INT_2_10_10_10_REV: 0x8368,
  UNSIGNED_INT_10F_11F_11F_REV: 0x8c3b,
  RED: 0x1903,
  RG: 0x8227,
  RGB: 0x1907,
  R8: 0x8229,
  RG8: 0x822b,
  SRGB8_ALPHA8: 0x8c43,
  RGB10_A2: 0x8059,
  R11F_G11F_B10F: 0x8c3a,
  R16F: 0x822d,
  RG16F: 0x822f,
  RGBA16F: 0x881a,
  R32F: 0x822e,
  RG32F: 0x8230,
  RGBA32F: 0x8814,
  DEPTH_COMPONENT16: 0x81a5,
  DEPTH_COMPONENT32F: 0x8cac,
  DEPTH32F_STENCIL8: 0x8cad,
  // The index widths a drawn primitive is ordered by (item 77): `quad-grid` writes
  // uint16, so `drawElements` reads its indices as `UNSIGNED_SHORT`.
  UNSIGNED_SHORT: 0x1403,
  UNSIGNED_INT: 0x1405,
  RGBA: 0x1908,
  RGBA8: 0x8058,
  UNSIGNED_BYTE: 0x1401,
  // The names a multi-pass frame draws through: a texture bound to a unit, a
  // framebuffer a pass draws into, and the blit that shows one on the canvas
  // (item 46). Each is the specification's own number, so a test reading one
  // reads the value a driver would see.
  TEXTURE_2D: 0x0de1,
  UNPACK_ALIGNMENT: 0x0cf5,
  TEXTURE0: 0x84c0,
  TEXTURE_MIN_FILTER: 0x2801,
  TEXTURE_MAG_FILTER: 0x2800,
  TEXTURE_WRAP_S: 0x2802,
  TEXTURE_MAX_LEVEL: 0x813d,
  TEXTURE_WRAP_T: 0x2803,
  NEAREST: 0x2600,
  LINEAR: 0x2601,
  // The min filters a ladder is read through (item 50): trilinear mixes the two
  // levels either side of the wanted size, the plain mip filter reads the nearest.
  NEAREST_MIPMAP_NEAREST: 0x2700,
  LINEAR_MIPMAP_LINEAR: 0x2703,
  CLAMP_TO_EDGE: 0x812f,
  REPEAT: 0x2901,
  MIRRORED_REPEAT: 0x8370,
  FRAMEBUFFER: 0x8d40,
  READ_FRAMEBUFFER: 0x8ca8,
  DRAW_FRAMEBUFFER: 0x8ca9,
  COLOR_ATTACHMENT0: 0x8ce0,
  FRAMEBUFFER_COMPLETE: 0x8cd5,
  COLOR_BUFFER_BIT: 0x4000,
  // The buffer kind `clearBufferfv` empties, for a multiple-target pass clearing
  // each attachment through its own colour point (item 47).
  COLOR: 0x1800,
  // Depth and stencil (item 48). A renderbuffer holds the depth or the mask, since
  // nothing here samples one; it is attached to the pass's framebuffer at the point
  // its format keeps, and the state a pipeline tests under is set per pass. The
  // buffer kinds are what `clearBufferfv`/`clearBufferiv`/`clearBufferfi` empty a
  // depth or a stencil through, apart from the colour point above.
  RENDERBUFFER: 0x8d41,
  DEPTH_COMPONENT24: 0x81a6,
  STENCIL_INDEX8: 0x8d48,
  DEPTH24_STENCIL8: 0x88f0,
  DEPTH_ATTACHMENT: 0x8d00,
  STENCIL_ATTACHMENT: 0x8d20,
  DEPTH_STENCIL_ATTACHMENT: 0x821a,
  DEPTH_TEST: 0x0b71,
  // Which way round a triangle's corners have to be traversed to count as a front
  // face (item 20). The backend inverts this for a frame whose vertex stages negate
  // clip-space y, because negating y reverses the traversal order.
  CW: 0x0900,
  CCW: 0x0901,
  SCISSOR_TEST: 0x0c11,
  STENCIL_TEST: 0x0b90,
  // Blend (item 11): the enable bit, the five equations, and the factors a
  // `GPUBlendState` maps onto. The specification's own numbers, so a test reading
  // a recorded call against `gl.SRC_ALPHA` is reading the value a card would have
  // been given rather than one this file invented.
  BLEND: 0x0be2,
  CULL_FACE: 0x0b44,
  FUNC_ADD: 0x8006,
  FUNC_SUBTRACT: 0x800a,
  FUNC_REVERSE_SUBTRACT: 0x800b,
  MIN: 0x8007,
  MAX: 0x8008,
  ZERO: 0,
  ONE: 1,
  SRC_COLOR: 0x0300,
  ONE_MINUS_SRC_COLOR: 0x0301,
  SRC_ALPHA: 0x0302,
  ONE_MINUS_SRC_ALPHA: 0x0303,
  DST_ALPHA: 0x0304,
  ONE_MINUS_DST_ALPHA: 0x0305,
  DST_COLOR: 0x0306,
  ONE_MINUS_DST_COLOR: 0x0307,
  SRC_ALPHA_SATURATE: 0x0308,
  CONSTANT_COLOR: 0x8001,
  ONE_MINUS_CONSTANT_COLOR: 0x8002,
  DEPTH: 0x1801,
  STENCIL: 0x1802,
  DEPTH_STENCIL: 0x84f9,
  // The comparisons a depth test runs, the specification's own numbers so a test
  // asserting `depthFunc` reads what a driver would see.
  NEVER: 0x0200,
  LESS: 0x0201,
  EQUAL: 0x0202,
  LEQUAL: 0x0203,
  GREATER: 0x0204,
  NOTEQUAL: 0x0205,
  GEQUAL: 0x0206,
  ALWAYS: 0x0207,
  // The stencil operations the modes are built from, the specification's own
  // numbers: keep what is there, replace it with the reference, or move the
  // counter a step in either direction (item 2). `INVERT` is here, and `ZERO`
  // already above, because `STENCIL_OP` translates every operation the
  // specification names rather than only the ones a mode happens to use today.
  KEEP: 0x1e00,
  REPLACE: 0x1e01,
  INCR: 0x1e02,
  DECR: 0x1e03,
  INVERT: 0x150a,
  INCR_WRAP: 0x8507,
  DECR_WRAP: 0x8508,
  // Which face of a triangle a separate stencil call is about, which is what
  // makes a counting mode expressible here at all.
  FRONT: 0x0404,
  BACK: 0x0405,
};

/** The ceilings the report asks this context for, by the names the specification
 * gives them. The pname numbers below are this file's own rather than a driver's,
 * because the report reads a ceiling by name and nothing asserts a number: what
 * has to agree is that every name the backend asks for is a name this answers,
 * and a name missing from here comes back absent from the report.
 *
 * The values are the specification's floors for WebGL 2, so a test reading one is
 * reading the least a context may report. */
const CEILINGS: [string, number][] = [
  ['MAX_TEXTURE_SIZE', 2048],
  ['MAX_3D_TEXTURE_SIZE', 256],
  ['MAX_ARRAY_TEXTURE_LAYERS', 256],
  ['MAX_CUBE_MAP_TEXTURE_SIZE', 2048],
  ['MAX_RENDERBUFFER_SIZE', 2048],
  ['MAX_COLOR_ATTACHMENTS', 4],
  ['MAX_DRAW_BUFFERS', 4],
  ['MAX_SAMPLES', 4],
  ['MAX_VERTEX_ATTRIBS', 16],
  ['MAX_TEXTURE_IMAGE_UNITS', 16],
  ['MAX_VERTEX_TEXTURE_IMAGE_UNITS', 16],
  ['MAX_UNIFORM_BUFFER_BINDINGS', 24],
  ['MAX_UNIFORM_BLOCK_SIZE', 16384],
  ['MAX_VERTEX_UNIFORM_COMPONENTS', 1024],
  ['MAX_FRAGMENT_UNIFORM_COMPONENTS', 896],
  ['MAX_VARYING_COMPONENTS', 60],
  ['MAX_ELEMENTS_INDICES', 65536],
  ['MAX_ELEMENTS_VERTICES', 65536],
  ['UNIFORM_BUFFER_OFFSET_ALIGNMENT', 256],
];

export interface FakeGLCall {
  call: string;
  [field: string]: unknown;
}

/** The kinds of object a context hands out and takes back through a delete of its own. */
export type GLObjectKind = 'buffer' | 'sampler' | 'texture' | 'framebuffer' | 'renderbuffer' | 'program' | 'shader';

export interface FakeGL {
  canvas: HTMLCanvasElement;
  /** How many objects of each kind were made and not yet deleted, which is what
   * `Lifetimes` says on the other double. Counted by identity, so deleting one
   * object twice does not hide another that was never deleted. */
  alive(): Record<GLObjectKind, number>;
  calls: FakeGLCall[];
  of(name: string): FakeGLCall[];
  /** The attributes the backend asked the canvas for, which is where
   * `preserveDrawingBuffer` being off is decided. */
  attributes: Record<string, unknown> | undefined;
  /** What the next compile reports. A string is the log a refusal comes back
   * with. */
  compileLog: string | null;
  linkLog: string | null;
  /** The block the linked program reports, or null for a program whose uniforms
   * are loose. Offsets are in bytes, the way a driver gives them. */
  block: { name: string; offset: number }[] | null;
  blockBytes: number;
  /** Several blocks the linked program reports, for a per-draw frame whose program
   * links a shared uniform block and a per-draw one (item 27). Each carries its
   * members — the name a driver gives back, `_group_G_binding_B`-qualified so the
   * backend can tell one block from another — and its data size. Set this instead
   * of `block`/`blockBytes` to model more than one block; left null, the single
   * `block` above is what the program reports. */
  blocks: { bytes: number; members: { name: string; offset: number }[] }[] | null;
  /** Names the linked program has no location for, which is what a compiler
   * dropping an unread uniform looks like from outside. */
  missing: string[];
  /** What the next `readPixels` fills the buffer with, bottom row first, the way
   * the driver hands a frame over. */
  frame: Uint8Array | null;
  /** How many times `WEBGL_lose_context.loseContext()` was called on this context,
   * and — since item 14 — whether the context is actually dead afterwards.
   *
   * Counting the call was not enough to hold item 14's property. A lost context is
   * not a call that happened; it is a canvas that cannot be drawn on again, and a
   * double that records the call and then answers every question normally lets a
   * test assert "the canvas is still usable" against something that was never
   * unusable. `getParameter` now answers null once this is non-zero, which is what a
   * browser does, so a test can ask the question a caller would ask. */
  lostContext: number;
  /** The names of the ceilings this context answers, which is what the report is
   * held against: a name the backend asks for and this does not carry is absent
   * from the report rather than reported as a zero. */
  ceilings: string[];
  /** What the extension list comes back as. Empty stands for a context with
   * nothing optional, which is a real context rather than a broken one. */
  extensions: string[];
  /** Ceiling values a test overrides, by name. A device reporting a lower limit
   * than the specification's floor is what the multiple-target refusal reads
   * (item 47): set `MAX_DRAW_BUFFERS` here to make a given attachment count the
   * one that goes over. A name absent here answers with its floor above. */
  limits: Record<string, number>;
}

export function createFakeGL({ context = true } = {}): FakeGL {
  const calls: FakeGLCall[] = [];
  const state = {
    calls,
    attributes: undefined,
    compileLog: null,
    linkLog: null,
    block: null,
    blockBytes: 0,
    blocks: null,
    missing: [],
    frame: null,
    lostContext: 0,
    ceilings: CEILINGS.map(([name]) => name),
    extensions: ['EXT_color_buffer_float', 'OES_texture_float_linear'],
    limits: {},
  } as unknown as FakeGL;

  /** Each ceiling by the number the context answers it under, so a report reading
   * a name through the context and then asking for that number gets an answer
   * the same way it would off a driver. A name a test has taken out of `ceilings`
   * answers with nothing, which is what a driver does for a ceiling it does not
   * have. */
  const answers = new Map<number, [string, number]>(CEILINGS.map(([name, value], at) => [0x9000 + at, [name, value]]));
  const pnames = Object.fromEntries(CEILINGS.map(([name], at) => [name, 0x9000 + at]));

  const live: Record<GLObjectKind, Set<object>> = {
    buffer: new Set(),
    sampler: new Set(),
    texture: new Set(),
    framebuffer: new Set(),
    renderbuffer: new Set(),
    program: new Set(),
    shader: new Set(),
  };
  const born = <T extends object>(kind: GLObjectKind, made: T): T => {
    live[kind].add(made);
    return made;
  };
  const died = (kind: GLObjectKind, held: object | null) => {
    if (held) live[kind].delete(held);
  };
  state.alive = () =>
    Object.fromEntries(Object.entries(live).map(([kind, held]) => [kind, held.size])) as Record<GLObjectKind, number>;

  const record = (call: string, fields: Record<string, unknown> = {}) => calls.push({ call, ...fields });

  /** The framebuffers this context has handed out and which of them is bound, so an
   * attachment records the framebuffer it landed in and not only the point (item 21).
   * `null` is the canvas, which is what a real context calls framebuffer zero. */
  let framebuffers = 0;
  let samplers = 0;
  let boundFramebuffer: number | null = null;

  /** Which buffer each target holds and the bytes each was given, so one read back
   * answers with what was put in it. */
  const bound = new Map<number, object | null>();
  const contents = new WeakMap<object, Uint8Array>();
  const bytesOf = (data: ArrayBufferView) => new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

  /** Every uniform a program reports, flattened across its blocks in block order,
   * each carrying which block it sits in. A program with `blocks` set reports those
   * members; one with the legacy single `block` reports it as block 0, so a test
   * that only ever set `block` sees no change. */
  const flatMembers = (): { name: string; offset: number; block: number }[] => {
    if (state.blocks) {
      return state.blocks.flatMap((one, block) => one.members.map((member) => ({ ...member, block })));
    }
    return (state.block ?? []).map((member) => ({ ...member, block: 0 }));
  };

  const TYPES: Record<string, number> = {
    float: CONSTANTS.FLOAT,
    vec2: CONSTANTS.FLOAT_VEC2,
    vec3: CONSTANTS.FLOAT_VEC3,
    vec4: CONSTANTS.FLOAT_VEC4,
    int: CONSTANTS.INT,
    ivec2: CONSTANTS.INT_VEC2,
    uint: CONSTANTS.UNSIGNED_INT,
    uvec3: CONSTANTS.UNSIGNED_INT_VEC3,
    mat3: CONSTANTS.FLOAT_MAT3,
    mat4: CONSTANTS.FLOAT_MAT4,
  };
  const written = () => calls.filter(({ call }) => call === 'shaderSource').map(({ source }) => source as string);
  /** What a driver says a uniform was declared as, read off the sources it was handed. A
   * block set by a test may name a member no source declares, which is a float. */
  const typeOf = (name: string): number => {
    const member = name.replace(/^.*\./, '');
    const declared = written().flatMap((source) => [...source.matchAll(new RegExp(`(\\w+)\\s+${member}\\s*;`, 'g'))]).at(-1);
    return TYPES[declared?.[1] ?? 'float'] ?? CONSTANTS.FLOAT;
  };
  /** The uniforms outside any block, which a program reports when no block is set. */
  const looseMembers = (): string[] => [
    ...new Set(written().flatMap((source) => [...source.matchAll(/\buniform\s+\w+\s+(\w+)\s*;/g)].map(([, name]) => name!))),
  ];

  const gl = {
    ...CONSTANTS,
    ...pnames,

    getParameter: (pname: number) => {
      // A lost context answers null to everything, which is exactly how a lost
      // context is detected and is what makes losing one unrecoverable for a
      // caller holding the canvas (item 14).
      if (state.lostContext > 0) return null;
      const answer = answers.get(pname);
      if (!answer || !state.ceilings.includes(answer[0])) return null;
      return state.limits[answer[0]] ?? answer[1];
    },
    getSupportedExtensions: () => state.extensions,

    createBuffer: () => born('buffer', { buffer: true }),
    deleteBuffer: (held: object | null) => {
      died('buffer', held);
      record('deleteBuffer');
    },
    bindBuffer: (target: number, held: object | null) => {
      bound.set(target, held);
      record('bindBuffer', { target });
    },
    /** A read past what was uploaded is an error a context raises and nothing is
     * written, so the double refuses it. */
    getBufferSubData: (target: number, offset: number, into: Uint8Array) => {
      const held = contents.get(bound.get(target) as object);
      if (!held || offset + into.byteLength > held.byteLength) throw new Error('INVALID_VALUE: the read runs past the buffer');
      if (state.lostContext === 0) into.set(held.subarray(offset, offset + into.byteLength));
      record('getBufferSubData', { target, offset, byteLength: into.byteLength });
    },
    isContextLost: () => state.lostContext > 0,
    /** Which winding counts as a front face (item 20). A frame translated from
     * WGSL carries naga's clip-space y negation, which reverses the order a
     * triangle's corners are traversed in, so the backend inverts this to match —
     * and a preset that cuts a hole by winding, as `core-count` does with the
     * stencil, cuts it in the wrong square if this is left alone. */
    frontFace: (mode: number) => record('frontFace', { mode }),
    cullFace: (face: number) => record('cullFace', { face }),
    /** A write into a buffer that already exists, which is what a refill is
     * (item 18). Kept apart from `bufferData` on purpose: the distinction the
     * backend is making is exactly that it does *not* respecify the store, and a
     * double that recorded both under one name could not show the difference. The
     * first byte is carried because it is what the refill tests move. */
    bufferSubData: (target: number, offset: number, data: ArrayBufferView) => {
      contents.get(bound.get(target) as object)?.set(bytesOf(data), offset);
      record('bufferSubData', {
        target,
        offset,
        bytes: data instanceof Uint8Array ? data.byteLength : undefined,
        first: data instanceof Uint8Array ? data[0] : undefined,
      });
    },
    bufferData: (target: number, data: ArrayBufferView, usage: number) => {
      contents.set(bound.get(target) as object, bytesOf(data).slice());
      record('bufferData', {
        target,
        usage,
        floats: data instanceof Float32Array ? [...data] : undefined,
        // The same bytes read as signed 32-bit words, so a test can see an `int`
        // block member land as its integer value rather than the float bit
        // pattern the `floats` view reads it back as (item 61).
        words: data instanceof Float32Array ? [...new Int32Array(data.buffer)] : undefined,
        // How many bytes a geometry buffer carries, so a test can see the vertex or
        // index bytes reach the card (item 77); the block path hands a Float32Array
        // and reads it through `floats` instead.
        byteLength: (data as ArrayBufferView | undefined)?.byteLength,
      });
    },
    bindBufferBase: (target: number, index: number) => record('bindBufferBase', { target, index }),
    bindBufferRange: (target: number, index: number, _buffer: unknown, offset: number, size: number) =>
      record('bindBufferRange', { target, index, offset, size }),
    uniformBlockBinding: (_program: unknown, block: number, binding: number) =>
      record('uniformBlockBinding', { block, binding }),

    createShader: (type: number) => born('shader', { type }),
    shaderSource: (shader: { type: number }, source: string) => record('shaderSource', { type: shader.type, source }),
    compileShader: () => record('compileShader'),
    deleteShader: (held: object | null) => {
      died('shader', held);
      record('deleteShader');
    },
    getShaderParameter: () => state.compileLog === null,
    getShaderInfoLog: () => state.compileLog,

    createProgram: () => born('program', { program: true }),
    attachShader: () => record('attachShader'),
    linkProgram: () => record('linkProgram'),
    deleteProgram: (held: object | null) => {
      died('program', held);
      record('deleteProgram');
    },
    useProgram: () => record('useProgram'),
    getProgramInfoLog: () => state.linkLog,
    getProgramParameter: (_program: unknown, name: number) => {
      if (name === CONSTANTS.LINK_STATUS) return state.linkLog === null;
      if (name === CONSTANTS.ACTIVE_UNIFORM_BLOCKS) return state.blocks ? state.blocks.length : state.block ? 1 : 0;
      // Every member across every block a program reports, in block order, which is
      // one uniform apiece the way a driver counts them.
      if (state.blocks) return state.blocks.reduce((total, block) => total + block.members.length, 0);
      return state.block?.length ?? looseMembers().length;
    },

    getActiveUniform: (_program: unknown, at: number) => {
      const slot = flatMembers()[at];
      const name = slot?.name ?? looseMembers()[at];
      return name === undefined ? null : { name, type: typeOf(name) };
    },
    getUniformIndices: (_program: unknown, names: string[]) => names.map((_name, at) => at),
    getActiveUniforms: (_program: unknown, indices: number[], pname?: number) => {
      const members = flatMembers();
      // The block each member sits in, for a backend telling a per-draw block from
      // the shared one (item 27); otherwise the byte offset each member sits at.
      if (pname === CONSTANTS.UNIFORM_TYPE) return indices.map((at) => typeOf(members[at]?.name ?? ''));
      if (pname === CONSTANTS.UNIFORM_BLOCK_INDEX) return indices.map((at) => members[at]?.block ?? -1);
      return indices.map((at) => members[at]?.offset ?? -1);
    },
    getActiveUniformBlockParameter: (_program: unknown, block: number) =>
      state.blocks ? (state.blocks[block]?.bytes ?? 0) : state.blockBytes,

    getAttribLocation: () => 0,
    // A block's member has none, on a driver and here.
    getUniformLocation: (_program: unknown, name: string) =>
      state.missing.includes(name) || flatMembers().some((member) => member.name === name) ? null : { name },
    uniform1f: (location: { name: string }, value: number) => record('uniform1f', { name: location.name, value }),
    uniform1i: (location: { name: string }, value: number) => record('uniform1i', { name: location.name, value }),
    uniform1ui: (location: { name: string }, value: number) => record('uniform1ui', { name: location.name, value }),
    uniform2iv: (location: { name: string }, value: number[]) => record('uniform2iv', { name: location.name, value: [...value] }),
    uniform3uiv: (location: { name: string }, value: number[]) => record('uniform3uiv', { name: location.name, value: [...value] }),
    uniformMatrix3fv: (location: { name: string }, transpose: boolean, value: number[]) =>
      record('uniformMatrix3fv', { name: location.name, transpose, value: [...value] }),
    uniform2fv: (location: { name: string }, value: number[]) =>
      record('uniform2fv', { name: location.name, value: [...value] }),
    uniform3fv: (location: { name: string }, value: number[]) =>
      record('uniform3fv', { name: location.name, value: [...value] }),
    uniform4fv: (location: { name: string }, value: number[]) =>
      record('uniform4fv', { name: location.name, value: [...value] }),

    enableVertexAttribArray: (index: number) => record('enableVertexAttribArray', { index }),
    disableVertexAttribArray: (index: number) => record('disableVertexAttribArray', { index }),
    vertexAttribPointer: (index: number, size: number, type: number, normalized: boolean, stride: number, offset: number) =>
      record('vertexAttribPointer', { index, size, type, normalized, stride, offset }),
    vertexAttribIPointer: (index: number, size: number, type: number, stride: number, offset: number) =>
      record('vertexAttribIPointer', { index, size, type, stride, offset }),
    viewport: (x: number, y: number, width: number, height: number) => record('viewport', { x, y, width, height }),
    // The rectangle a pass clips itself to, in the bottom-left origin the card
    // counts in — `submit/gl2.ts` owns the flip from the top-left origin a pass
    // declares one in. Recorded rather than acted on, like every other state call
    // here, so a test reads what the backend asked the card for.
    scissor: (x: number, y: number, width: number, height: number) => record('scissor', { x, y, width, height }),
    drawArrays: (mode: number, first: number, count: number) => record('drawArrays', { mode, first, count }),
    drawArraysInstanced: (mode: number, first: number, count: number, instances: number) =>
      record('drawArraysInstanced', { mode, first, count, instances }),
    // The shader's own geometry, drawn by the indices that order it (item 77): one
    // `drawElements` per draw, or one `drawElementsInstanced` reading its instance
    // count. `offset` is the byte into the index buffer the draw starts at.
    drawElements: (mode: number, count: number, type: number, offset: number) =>
      record('drawElements', { mode, count, type, offset }),
    drawElementsInstanced: (mode: number, count: number, type: number, offset: number, instances: number) =>
      record('drawElementsInstanced', { mode, count, type, offset, instances }),

    readPixels: (
      _x: number,
      _y: number,
      _width: number,
      _height: number,
      _format: number,
      _type: number,
      into: Uint8Array
    ) => {
      record('readPixels');
      if (state.frame) into.set(state.frame.subarray(0, into.length));
    },

    // Textures a pass writes and a later pass samples (item 46). The fake keeps no
    // pixels — a real driver's are `backends.mjs`'s to hold — so these record what
    // the backend asked for and hand back an object the backend can bind again.
    createTexture: () => born('texture', { texture: true }),
    deleteTexture: (held: object | null) => {
      died('texture', held);
      record('deleteTexture');
    },
    // A sampler object, which says how a texture bound to the same unit is read. The
    // identity is carried so a test can say which sampler a unit was given.
    createSampler: () => born('sampler', { sampler: samplers++ }),
    deleteSampler: (held: object | null) => {
      died('sampler', held);
      record('deleteSampler');
    },
    samplerParameteri: (held: { sampler: number }, pname: number, param: number) =>
      record('samplerParameteri', { sampler: held.sampler, pname, param }),
    bindSampler: (unit: number, held: { sampler: number } | null) => record('bindSampler', { unit, sampler: held?.sampler ?? null }),
    bindTexture: (target: number) => record('bindTexture', { target }),
    activeTexture: (unit: number) => record('activeTexture', { unit }),
    texImage2D: (
      target: number,
      level: number,
      internal: number,
      width: number,
      height: number,
      border: number,
      format: number,
      type: number,
      pixels?: ArrayBufferView | null
    ) =>
      record('texImage2D', {
        target,
        level,
        internal,
        width,
        height,
        format,
        type,
        // How many bytes of first contents reached the card, so a test can see a
        // resident image uploaded (item 78); undefined for a scratch attachment
        // built empty with null pixels.
        byteLength: (pixels as ArrayBufferView | null | undefined)?.byteLength,
      }),
    /** Contents written into a texture that exists, kept apart from `texImage2D` for the
     * reason `bufferSubData` is kept apart from `bufferData`. */
    texSubImage2D: (target: number, _level: number, _x: number, _y: number, width: number, height: number, _format: number, _type: number, pixels: ArrayBufferView) =>
      record('texSubImage2D', { target, width, height, byteLength: pixels.byteLength, first: bytesOf(pixels)[0] }),
    texParameteri: (target: number, pname: number, param: number) =>
      record('texParameteri', { target, pname, param }),
    // The card averages a ladder off level 0 (item 50); the fake records the call
    // so a test can see the ladder generated when the contents arrive.
    pixelStorei: (pname: number, value: number) => record('pixelStorei', { pname, value }),
    generateMipmap: (target: number) => record('generateMipmap', { target }),

    // Framebuffers, one per texture a pass draws into, and the blit that shows a
    // texture on the canvas (item 46). `checkFramebufferStatus` answers complete,
    // since the fake attaches a texture of the right shape by construction.
    //
    // **Each framebuffer carries an identity** (item 21). A recorded attachment used
    // to say which point it landed on and not which framebuffer it landed in, so a
    // test could see that a depth was attached somewhere and not that it joined the
    // colour it draws beside — which is the difference between a complete
    // framebuffer and `FRAMEBUFFER_INCOMPLETE_MULTISAMPLE`. `fbo` is the number the
    // fake gave the framebuffer bound at the time, `null` for the canvas.
    createFramebuffer: () => born('framebuffer', { framebuffer: true, fbo: framebuffers++ }),
    deleteFramebuffer: (held: object | null) => {
      died('framebuffer', held);
      record('deleteFramebuffer');
    },
    bindFramebuffer: (target: number, framebuffer: unknown) => {
      boundFramebuffer = (framebuffer as { fbo?: number } | null)?.fbo ?? null;
      // The record keeps `bound` and not the number: which framebuffer is bound is
      // read off the attachment calls, and adding a field here would change what
      // every existing `bindFramebuffer` assertion compares.
      return record('bindFramebuffer', { target, bound: framebuffer ? 'texture' : 'canvas' });
    },
    framebufferTexture2D: (target: number, attachment: number) =>
      record('framebufferTexture2D', { target, attachment, fbo: boundFramebuffer }),
    checkFramebufferStatus: () => CONSTANTS.FRAMEBUFFER_COMPLETE,
    blitFramebuffer: (
      sx0: number,
      sy0: number,
      sx1: number,
      sy1: number,
      dx0: number,
      dy0: number,
      dx1: number,
      dy1: number,
      mask: number,
      filter: number
    ) => record('blitFramebuffer', { sx1, sy1, dx1, dy1, mask, filter }),
    clearColor: (r: number, g: number, b: number, a: number) => record('clearColor', { r, g, b, a }),
    clear: (mask: number) => record('clear', { mask }),
    // A multiple-target pass names the fragment stage's output i to colour point i
    // and clears each attachment through its own point (item 47). The fake keeps no
    // pixels, so these record what the backend asked for.
    drawBuffers: (buffers: number[]) => record('drawBuffers', { buffers: [...buffers] }),
    clearBufferfv: (buffer: number, drawbuffer: number, values: number[]) =>
      record('clearBufferfv', { buffer, drawbuffer, values: [...values] }),
    // A depth is emptied through `clearBufferfv`'s DEPTH point, a stencil through
    // `clearBufferiv`'s STENCIL, and a combined depth-stencil through the one
    // `clearBufferfi` that takes both at once (item 48).
    clearBufferiv: (buffer: number, drawbuffer: number, values: number[]) =>
      record('clearBufferiv', { buffer, drawbuffer, values: [...values] }),
    clearBufferfi: (buffer: number, drawbuffer: number, depth: number, stencil: number) =>
      record('clearBufferfi', { buffer, drawbuffer, depth, stencil }),

    // The renderbuffer a depth or a stencil is kept in (item 48), attached to a
    // pass's framebuffer at the point its format keeps. The fake keeps no pixels —
    // a real driver's are `backends.mjs`'s to hold — so these record what the
    // backend asked for and hand back an object it can bind and attach again.
    createRenderbuffer: () => born('renderbuffer', { renderbuffer: true }),
    deleteRenderbuffer: (held: object | null) => {
      died('renderbuffer', held);
      record('deleteRenderbuffer');
    },
    bindRenderbuffer: (target: number) => record('bindRenderbuffer', { target }),
    renderbufferStorage: (target: number, internal: number, width: number, height: number) =>
      record('renderbufferStorage', { target, internal, width, height }),
    // The multisample colour renderbuffer a pass keeps several samples of a pixel
    // in (item 80), averaged into a single-sample resolve target through a blit.
    // The fake keeps no pixels — a real driver's are `backends.mjs`'s to hold — so
    // this records the sample count and format the backend asked for.
    renderbufferStorageMultisample: (target: number, samples: number, internal: number, width: number, height: number) =>
      record('renderbufferStorageMultisample', { target, samples, internal, width, height }),
    framebufferRenderbuffer: (target: number, attachment: number) =>
      record('framebufferRenderbuffer', { target, attachment, fbo: boundFramebuffer }),

    // The depth and stencil test state a pass draws under (item 48). `enable`/
    // `disable` turn each test on or off, and the funcs, masks and ops are what a
    // pipeline's `compare`/`write`/`stencil` compile to. State leaks between passes
    // on a real context, so the backend sets all of it every pass a depth frame
    // draws, which is what these record.
    enable: (cap: number) => record('enable', { cap }),
    disable: (cap: number) => record('disable', { cap }),
    depthFunc: (func: number) => record('depthFunc', { func }),
    depthMask: (flag: boolean) => record('depthMask', { flag }),
    stencilFunc: (func: number, ref: number, mask: number) => record('stencilFunc', { func, ref, mask }),
    stencilOp: (fail: number, zfail: number, zpass: number) => record('stencilOp', { fail, zfail, zpass }),
    // The per-face pair (item 2). The backend spends only these now, since the
    // single-face calls above set both faces at once and a counting mode gives
    // the two faces opposite operations. The face is recorded with the rest, so
    // a test can say which face it is asserting about.
    stencilFuncSeparate: (face: number, func: number, ref: number, mask: number) =>
      record('stencilFuncSeparate', { face, func, ref, mask }),
    stencilOpSeparate: (face: number, fail: number, zfail: number, zpass: number) =>
      record('stencilOpSeparate', { face, fail, zfail, zpass }),
    stencilMask: (mask: number) => record('stencilMask', { mask }),
    blendEquationSeparate: (colour: number, alpha: number) => record('blendEquationSeparate', { colour, alpha }),
    blendFuncSeparate: (srcRGB: number, dstRGB: number, srcAlpha: number, dstAlpha: number) =>
      record('blendFuncSeparate', { srcRGB, dstRGB, srcAlpha, dstAlpha }),
    blendColor: (red: number, green: number, blue: number, alpha: number) =>
      record('blendColor', { red, green, blue, alpha }),

    getExtension: (name: string) =>
      name === 'WEBGL_lose_context'
        ? {
            loseContext: () => {
              state.lostContext += 1;
            },
          }
        : null,
  };

  state.canvas = {
    width: 800,
    height: 600,
    getContext(kind: string, attributes: Record<string, unknown>) {
      record('getContext', { kind });
      if (kind !== 'webgl2' || !context) return null;
      state.attributes = attributes;
      return gl;
    },
  } as unknown as HTMLCanvasElement;

  state.of = (name: string) => calls.filter((entry) => entry.call === name);

  return state;
}

/** A frame the driver hands over bottom row first, each pixel carrying the row it
 * came from, so a flip that is skipped or done twice is visible in the result. */
export function bottomUpFrame(width: number, height: number): Uint8Array {
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width * 4; x++) pixels[y * width * 4 + x] = height - y;
  }
  return pixels;
}
