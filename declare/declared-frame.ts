/**
 * What a fixture's entry declares about its frame, which is the handful of things
 * a shader source cannot say about itself.
 *
 * It lives beside the corpus rather than on the package door. Nothing a consumer
 * installs needs it today, because every shader outside this directory is one pass
 * over the whole frame, and a type on the door is a promise about a published
 * surface. A shader a reader can reach declaring a frame of its own is what would
 * move it.
 */
import type { GeometryPrimitive } from '../shader-geometry.js';
import type { StencilMode } from '../graph/types.js';
import type { DeclaredCount } from './count.js';

export type { DeclaredCount } from './count.js';

/** How big a resource is: a share of the frame, or a width and a height that may
 * each be a count the source declares, so a field the source sizes at `FIELD` is
 * declared `{ width: 'FIELD', height: 'FIELD' }` and follows it. */
export type DeclaredSize = { scale: number } | { width: DeclaredCount; height: DeclaredCount };

/**
 * What a shader's entry says about its frame that its own source cannot.
 *
 * A source declares its bindings, the format of every texture it writes and the
 * block size a compute entry point runs in. What it cannot say is how big a
 * resource is, how much of a pipeline to run, and which resource a reader is
 * meant to see, so those three are declared here and nothing else is.
 *
 * Absent on every shader that is one pass over the whole frame, which is what the
 * build describes when this is not declared.
 */
export interface DeclaredFrame {
  /** Every texture the frame owns, by the name its source binds it under. A name
   * the source never writes stops the build rather than leaving a picture that is
   * whatever the memory held. */
  textures?: {
    name: string;
    /** Every other name the source binds this same texture under. A texture a
     * compute stage stores into and a fragment stage samples is two declarations
     * in the source, since one binding cannot be both kinds, and without this the
     * two names would be two textures with nothing written into the second.
     * The texture carries the use of every name, and each binding the use of its
     * own. */
    aliases?: string[];
    size: DeclaredSize;
    /** The picture this texture is handed before anything reads it, absent for a
     * texture the shader itself writes. A texture with one is a texture the source
     * samples through every name, and one without is a texture the source stores
     * into through at least one, so this is also what says which of the two it is.
     *
     * **It carries the format and the address rather than naming a generator,
     * because a generator's name is the data it generates.** The pictures this
     * repository's corpus samples are value noise, draw lists and material
     * tables, and a declaration naming one of those would put `'draw-list-models'`
     * on a published surface and hand the corpus to every consumer with it. The
     * two travel as one field because the bytes and the format are one answer: a
     * picture written as four bytes a pixel and declared as anything else is a
     * texture the card reads as garbage, so whatever supplies the bytes supplies
     * the format beside them.
     *
     * **`geometry` below is the contrast, and it is what says this is not a rule
     * about generators.** It still names one, because `GEOMETRY_PRIMITIVE` is on
     * the door: a generator a consumer can already reach is one a declaration may
     * name. What may not cross is a name only this repository holds.
     *
     * **What would change the answer.** A consumer wanting to sample a texture it
     * fills at run time rather than fetches from an address. Nothing expresses
     * that today — a fetched address is the only way a sampled texture gets bytes
     * — so this field is exactly as wide as the path beneath it, and widening
     * both is its own item rather than a line here. */
    sampled?: { format: GPUTextureFormat; source: string };
    /** Whether it carries a ladder of smaller copies of itself, each half the size
     * of the one above it, so it can be read at any size without the picture
     * sparkling as it shrinks. The backend draws the levels, and how many there
     * are comes off the size rather than being declared. */
    mips?: 'generate';
  }[];
  /** Two textures, or two buffers, that trade places every frame, which is what a field growing
   * out of its own last state needs: a shader cannot read the texture it is
   * writing. The source samples the first name and stores into the second, and
   * the backend hands it a different one of the pair each frame. One declaration
   * rather than two, because both halves are the same size and the same format
   * and are used both ways, and saying that twice is saying it twice.
   *
   * An entry with `bytes` is a pair of buffers, each that long and starting empty. The
   * source declares the first name as a storage buffer and the second as one it may
   * write. `bufferNamed` finds either, and a name reads back what it meant in the frame
   * just drawn.
   *
   * `aliases` are the other names the source binds each half under, as they are on a
   * texture or a buffer alone. They are how a pass reads what an earlier pass of the same
   * frame wrote: the `write` name is bound to be written, which a vertex stage may not
   * hold and a fragment stage cannot sample, so the reader declares a name of its own. */
  pairs?: ({ read: string; write: string; aliases?: { read?: string[]; write?: string[] } } & (
    | { size: DeclaredSize }
    | { bytes: DeclaredCount }
  ))[];
  /** Every block of bytes the frame owns, by the name its source binds it under.
   * How big it is is here because the type a source declares may be an array with
   * no length at all, and whether the shader may write into it is the source's, so
   * nothing about it is said twice. It is where a number the card worked out for
   * itself lives, which is what a pass reading its own counts needs. */
  buffers?: {
    name: string;
    /** Every other name the source binds this same buffer under, which is how a
     * buffer a compute stage writes reaches a vertex or fragment stage: WGSL
     * refuses a `read_write` storage buffer in a vertex stage, so the reader
     * declares its own `var<storage, read>` at another binding. Each binding takes
     * the access its own declaration names, and the buffer is writable if any of
     * them is. */
    aliases?: string[];
    bytes: DeclaredCount;
    /** Where the numbers this buffer is handed before anything reads it are
     * fetched from, absent for a buffer a pass fills or a query resolves into. A
     * buffer with one is a buffer the shader only reads, and it is what a copy of
     * a pipeline is handed when it carries numbers of its own rather than working
     * them out from its number.
     *
     * An address and no format, where a sampled texture's is an address and a
     * format both: `bytes` above already says how much there is, and how those
     * bytes are read is the source's own type. The reason it is an address rather
     * than the name of a generator is the one written at `sampled`. */
    source?: string;
  }[];
  /** How the card reads a texture between its own pixels. The source declares
   * that a sampler exists and where it is bound and nothing else, so the two
   * choices a picture depends on are made here. */
  samplers?: { name: string; filter: 'nearest' | 'linear'; wrap: 'clamp' | 'repeat' | 'mirror' }[];
  /** Geometry the build generates, since a buffer's contents are numbers and no
   * source file holds them. The entry names a primitive and how big it is and the
   * build writes both buffers, their layout and their counts, so nothing about
   * the bytes is written down where it could disagree with them. One declaration
   * rather than one per buffer, because the indices address exactly these
   * vertices and saying that twice is saying it twice. */
  geometry?: {
    name: string;
    primitive: GeometryPrimitive;
    /** How many quads across and down, for a grid. What the two numbers mean is
     * the primitive's, since it is what turns them into vertices. */
    size: [number, number];
  }[];
  /** Every texture a pass draws into, which is the frame's colours and the depth
   * it keeps, by the name the pass gives it. They are declared apart from the
   * textures above because nothing binds them: a colour attachment is a number the
   * fragment stage returns and the depth is not in the source at all, so their
   * formats are the entry's answer rather than being read off a declaration. */
  attachments?: {
    name: string;
    size: DeclaredSize;
    format: GPUTextureFormat;
    /** How many readings of each pixel it keeps, absent for the one every other
     * attachment keeps. Four of them is what turns the staircase a slanted edge
     * comes out as into a gradient, because the average of four readings inside a
     * pixel is however much of that pixel the triangle covered.
     *
     * Nothing can read an attachment keeping several, so the pass writing it says
     * where they are averaged, and every attachment of one pass keeps the same
     * number. It is four or nothing because those are the two counts core WebGPU
     * guarantees. */
    samples?: 4;
  }[];
  /** The passes in the order they run. A pass names an entry point the source
   * declares, and a compute pass carries `groups`: the whole workgroup count, the
   * work it covers in whole blocks of the entry point's own workgroup size, or a
   * buffer to read that count from. A pass naming geometry draws it through a
   * vertex entry point of the shader's own, as many instances over as it asks
   * for, and a pass naming a vertex entry point alone places `vertices` corners
   * that many times over. A pass with none of these draws the backend's own three
   * corners, and which kind of work a pass is comes off the stage the source
   * declares its entry point at. */
  passes: {
    pipeline: string;
    /** The whole workgroup count, or the buffer to read it from named the way this
     * declaration names every buffer — by the name its source binds it under (item
     * 87). `declaredFrame` lowers that name to the buffer's handle on the frame; the
     * engine `Groups` type carries the handle, which a name-based declaration cannot,
     * so the shape is spelled out here rather than imported.
     *
     * `cover` is the amount of work along each axis, and the count is that work in
     * whole blocks of the entry point's own `@workgroup_size`, rounded up, which is
     * `groupsToCover` read against the source rather than against a size the
     * caller copied out of it. An axis left out is one. */
    groups?:
      | [DeclaredCount, DeclaredCount, DeclaredCount]
      | { indirect: string }
      | { cover: [DeclaredCount] | [DeclaredCount, DeclaredCount] | [DeclaredCount, DeclaredCount, DeclaredCount] };
    /** The vertex entry point this pass draws through, absent where the backend's
     * own three corners cover the frame. With `geometry` it reads that geometry a
     * vertex at a time. Without it, it places `vertices` corners from its builtins
     * alone, so it may read no field at a location and no vertex buffer is bound. */
    vertex?: string;
    geometry?: string;
    /** How many corners a vertex stage with no geometry places per copy. Required
     * for that pass, unless it reads its counts from `indirect`, and refused
     * anywhere else, since geometry carries its own count and the backend's
     * corners are always three. */
    vertices?: DeclaredCount;
    /** How many copies of that geometry, or of those corners, to draw. One where it
     * is left out. Refused on a pass it cannot reach: the backend's own corners
     * carry no copy number to a shader, and a dispatch draws nothing. */
    instances?: DeclaredCount;
    /** Which face of a triangle this pass throws away, and which way its front is wound,
     * in the card's own words. Absent, both faces are drawn and the front is
     * counter-clockwise. They belong to the pipeline this becomes, so two passes over one
     * fragment stage say the same thing, and a pass that places no triangle of its own
     * may not name them. `RenderPipelineSpec` says what each does. */
    cullMode?: GPUCullMode;
    frontFace?: GPUFrontFace;
    /** That this pass draws its geometry once per record of a per-draw uniform
     * buffer, each draw pointed at one slice by the byte offset it names. `buffer`
     * is the uniform the source binds the record through, `slice` is the width of
     * one record, and `offsets` is one byte offset per draw — a whole number of
     * 256-byte alignments, the alignment a dynamic offset is taken at. A pass with
     * this draws `offsets.length` times over rather than the once an instance count
     * draws, and it names no instance count, since the two are different ways of
     * repeating a draw and a pass does one or the other. */
    perDraw?: { buffer: string; slice: number; offsets: number[] };
    /** The buffer this pass reads its own counts out of, which is what an earlier
     * pass of the same frame wrote there. A pass naming one says nothing about how
     * much work it does, so it names no instance count either. */
    indirect?: string;
    /** The attachments this pass writes its colours into, in the order the
     * fragment stage returns them, absent where it writes the frame the reader
     * sees. An attachment with a clear value is emptied to it first and one
     * without keeps what the pass before it drew, which is what a surface drawn
     * over another one needs. `blend` is how the colour arrives in it, in the
     * card's own fields rather than by a name this package holds: `BLEND_MODE`
     * carries the ones worth naming and says at its own doc comment why this
     * field is not narrowed to them. */
    colour?: {
      resource: string;
      clear?: [number, number, number, number];
      blend?: GPUBlendState;
      /** Where the readings an attachment keeps several of are averaged into one
       * picture, which is another attachment of the same size and format keeping
       * one. Absent for an attachment keeping one already, and required for one
       * keeping several, since nothing else can read it. */
      resolve?: string;
    }[];
    /** The rectangle this pass may write into, in pixels from the top-left of the
     * attachment it draws to, absent for a pass that may write the whole of it.
     * Core on both backends, so it is pass state rather than a capability and no
     * frame is refused for asking. The reason it is on the pass and not on a draw
     * is at `RenderPassSpec.scissor`, which this lowers to unchanged. */
    scissor?: { x: number; y: number; width: number; height: number };
    /** The buffer this pass writes the two times it took into: one as it opens
     * and one as it closes, so what lands there is a period rather than a clock
     * reading. It is 16 bytes, since each of the two is a count of 64 bits, and a
     * buffer holding fewer stops the build.
     *
     * A device without the optional part of the API for it draws the pass anyway
     * and leaves the buffer alone, so a frame asking to be timed is not a frame
     * only some cards can draw. */
    timed?: string;
    /** The buffer this pass writes the count of samples its draw got through
     * into, which is how much of what was drawn came out in front of everything
     * else. It is 8 bytes, one count of 64 bits, and a buffer holding fewer stops
     * the build. It is the one reading here that no picture shows: a sheet hidden
     * behind another one is a number that falls while the frame looks the same.
     *
     * A compute pass cannot have one, since nothing in one is drawn for something
     * else to cover. */
    visible?: string;
    /** Where this pass keeps how far away each pixel it drew is and the mask it
     * cuts with, which are one attachment on the card however many halves the
     * format has. `compare` and `write` are the depth half, absent for a format
     * that keeps no depth, and `write` is whether passing leaves the new distance
     * behind, so a nearer surface drawn with it off lets the further one show
     * through rather than hiding it. The format is the attachment's, so a pass and
     * a texture cannot disagree about it. */
    depth?: {
      resource: string;
      clear?: number;
      compare?: GPUCompareFunction;
      write?: boolean;
      /** What this pass does to the mask the attachment keeps, absent for an
       * attachment in a format that keeps none. `mark` leaves the mask behind
       * everywhere the pass draws and `inside` draws only where an earlier pass
       * marked, so a shape cut out of a surface is two passes over one
       * attachment.
       *
       * The value the mask carries is the mode's own rather than a number
       * declared here, so nothing can carry one that disagrees with the mode
       * beside it. */
      stencil?: StencilMode;
      /** What the mask is emptied to before this pass, absent for a pass that
       * keeps what the pass before it left. It is the same rule the colour and
       * depth halves follow, and keeping a mask nothing wrote is what the pass
       * drawn inside a mark needs. */
      stencilClear?: number;
    };
  }[];
  /** Runs of those passes that go round more than once before the frame goes on, each from
   * one pass to another by its place in `passes`, counted from 0 and both included. The
   * count is the declaration's own, or a number the frame is fed under the name `uniform`.
   * A fed one is rounded down and held between 0 and `max`, 0 skips the run, and `default`
   * is what a feed that leaves the name out gets. `PassRepeat` is what this becomes. */
  repeat?: {
    from: number;
    to: number;
    count: DeclaredCount | { uniform: string; max: DeclaredCount; default: DeclaredCount };
  }[];
  /** Which texture or attachment holds the picture once every pass has run. A compute pass
   * writes a texture rather than an attachment, and a storage texture cannot be
   * the attachment of the pass writing it, so the frame says which one is the
   * picture and the backend copies it out. */
  present?: string;
}
