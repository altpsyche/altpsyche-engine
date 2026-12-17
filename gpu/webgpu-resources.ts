/**
 * The resources one program holds on WebGPU: its uniform block, buffers, query sets,
 * textures and samplers (item 36 step 2).
 *
 * Each is made from what the frame declares and handed back by its index in
 * `frame.resources`, which is the handle a pass or a pipeline names it by (item 87). What
 * reads them is `webgpu-pipelines.ts` and `webgpu-passes.ts`.
 */
import type { FrameGraph, IndexResource, SamplerResource, TextureResource, UniformValue } from '../graph/types.js';
import { isRenderPass, resourceOf, uniformResourceOf } from '../graph/types.js';
import type { VertexHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import type { Turns } from '../graph/turns.js';
import { fedTextures } from '../graph/fed.js';
import { bufferPurposes } from '../graph/purposes.js';
import type { BufferPurposes } from '../graph/purposes.js';
import { followsFrame, sizeAt } from '../graph/refs.js';
import { bytesPerPixel } from '../graph/cost.js';
import { blockWords, writeUniform } from '../graph/uniforms.js';
import { reflect } from '../toy/reflect.js';
import type { Arena, Handle } from '../resource/arena.js';
import type { Refillable } from '../resource/refill.js';
import type { DrawnGeometry } from '../submit/plan.js';
import type { FillLadder } from './webgpu-ladder.js';
import { levelsOf } from './webgpu-ladder.js';

/** What this backend allocates through the arena: the resident resources of §5,
 * which is everything with a lifetime longer than a compilation and shorter than
 * the program is not — a pipeline is the static lifetime and stays with the
 * pipeline cache. A sampler alone has no `destroy`, so the disposer skips it and
 * frees the rest through the object the way the backend used to. */
export type GpuResource = GPUBuffer | GPUTexture | GPUSampler | GPUQuerySet;
export const disposeGpuResource = (resource: GpuResource): void => {
  if ('destroy' in resource) (resource as GPUBuffer | GPUTexture | GPUQuerySet).destroy();
};

/** A uniform block is written in whole 16 byte lumps whatever its members
 * measure, so the buffer is rounded up to one. */
const BLOCK_ALIGNMENT = 16;

/** The optional part of the API a timed pass needs. A device without it draws the
 * pass and leaves its buffer alone, since a picture that arrives untimed is still
 * the picture. */
const TIMING = 'timestamp-query';

const USES = () => ({
  storage: GPUTextureUsage.STORAGE_BINDING,
  sample: GPUTextureUsage.TEXTURE_BINDING,
  attachment: GPUTextureUsage.RENDER_ATTACHMENT,
});

// What the specification calls each of the three ways of running off the
// edge of a texture, which the description names in the words a reader of
// it would use.
const WRAPS: Record<SamplerResource['wrap'], GPUAddressMode> = {
  clamp: 'clamp-to-edge',
  repeat: 'repeat',
  mirror: 'mirror-repeat',
};

/** What one program has allocated, and the one way it gives it back. */
export interface Holdings {
  device: GPUDevice;
  arena: Arena<GpuResource>;
  /** Makes a resource that lives as long as the program, and says which slot it is in. */
  hold(make: () => GpuResource): Handle;
  /** The same, handing back the resource itself. */
  own<R extends GpuResource>(make: () => R): R;
  /** Makes the resource at an index of the frame, in the place of the one that was there. */
  at<R extends GpuResource>(index: number, make: () => R): R;
  /** Gives back everything this program allocated, which `dispose` runs and so does a
   * build that throws (item 29): a caller is handed no program by one, so nothing
   * outside it could free what it had made. `validate` runs through the pass plan,
   * after every buffer and texture exists, so a frame it refuses is one of these.
   * The backend's own ladder sampler is not in here and outlives the program. */
  release(): void;
}

/** Every resident resource this program allocates goes through the arena and
 * is freed through it on dispose. `own` covers the ones freed only then —
 * the uniform block, the samplers and the query sets — by collecting their
 * handles here. A texture is freed on a resize as well as on dispose, and a
 * buffer where its contents change length, so each is kept by its index instead
 * and making it again frees the old before allocating the new. */
export function holdingsOf(device: GPUDevice, arena: Arena<GpuResource>): Holdings {
  const owned: Handle[] = [];
  const placed = new Map<number, Handle>();
  const hold = (make: () => GpuResource): Handle => {
    const handle = arena.allocate(make);
    owned.push(handle);
    return handle;
  };
  return {
    device,
    arena,
    hold,
    own: <R extends GpuResource>(make: () => R): R => arena.resolve(hold(make)) as R,
    at<R extends GpuResource>(index: number, make: () => R): R {
      // A texture that follows the frame is freed and remade on every resize,
      // which is the arena's `resize`: the old slot's contents go with it and
      // the new handle is what the maps below read. The first build has no
      // prior handle for the index and allocates outright.
      const prior = placed.get(index);
      const handle = prior === undefined ? arena.allocate(make) : arena.resize(prior, make);
      placed.set(index, handle);
      return arena.resolve(handle) as R;
    },
    release() {
      for (const handle of owned) arena.free(handle);
      owned.length = 0;
      for (const handle of placed.values()) arena.free(handle);
      placed.clear();
    },
  };
}

/** The frame's one uniform block, and the way a value gets into it. */
export interface UniformBlock {
  buffer: GPUBuffer;
  /** Puts each value it has a place for into the block and queues the block's upload. */
  feed(values: Record<string, UniformValue>): void;
}

export function uniformBlock({ device, arena, hold }: Holdings, frame: FrameGraph): UniformBlock {
  const block = uniformResourceOf(frame)?.block ?? [];
  const end = block.reduce((most, slot) => Math.max(most, slot.offset + slot.size), 0);
  const bytes = Math.ceil(end / BLOCK_ALIGNMENT) * BLOCK_ALIGNMENT;
  const words = blockWords(bytes);
  // What the source declares each uniform as, since a block's positions say where a
  // value goes and not what kind of number it is.
  const typeOf = new Map(reflect(frame).map(({ name, type }) => [name, type]));
  // The uniform block's handle is kept, not just the resolved buffer, so
  // `feed` can queue its write against the arena and the draw can
  // play it back in order rather than the write landing whenever the page
  // happened to hand the values in. It is held like any resident buffer.
  const handle = hold(() =>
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
  // Where each value goes is read off the layout the compiler reported, so
  // nothing here works a position out from the order the shader declares
  // its uniforms in. The driver decides that order and it has been measured
  // not to be the source's.
  const at = new Map(block.map((slot) => [slot.name, slot.offset / 4]));

  return {
    buffer: arena.resolve(handle) as GPUBuffer,
    feed(values) {
      for (const [name, value] of Object.entries(values)) {
        const start = at.get(name);
        if (start === undefined) continue;
        writeUniform(words, start, typeOf.get(name) ?? 'float', value);
      }
      // Queued rather than written here, so the draw plays it back against the
      // frame it feeds — the write lands before the pass that reads it because
      // the draw flushes before it records, not because the page happened to
      // call this before drawing.
      arena.upload(handle, words.floats.byteLength, (target) =>
        device.queue.writeBuffer(target as GPUBuffer, 0, words.floats)
      );
    },
  };
}

/** The geometry one pipeline reads and the indices that order it, looked up
 * where the pipeline is made rather than where the pass draws, so a handle
 * pointing at the wrong kind of resource is refused once and by index. */
export const geometryIn =
  (frame: FrameGraph) =>
  (handle: VertexHandle): DrawnGeometry => {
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

/** Every buffer but the uniform block, by its resource's index. */
export interface FrameBuffers {
  buffers: Map<number, GPUBuffer>;
  /**
   * Every buffer whose contents came from a resource's `data`, by the
   * resource's index, with the length it was built for (item 18, step 3).
   *
   * **This is what lets a program be drawn with a frame other than the one
   * it was built from.** Geometry that moves gives a fresh `data` every
   * tick, and a program built from tick one holds tick one's bytes; the
   * length is kept beside the buffer because a buffer is allocated for a
   * size, so one that changed length goes through `fit` first and is never
   * written past the end of.
   *
   * `frameTextures` adds the textures a frame only samples to the same map.
   */
  refillable: Refillable;
  /** Makes every buffer again that another frame holds at another length, and says which
   * (item 35 step 5). Each is empty until `refill` writes it, and whatever held the old one
   * has to be made again. */
  fit(next: FrameGraph): Set<number>;
}

/** The sets a pass's queries are answered into, each by the buffer it resolves to. */
export interface QuerySets {
  times: Map<number, GPUQuerySet>;
  counting: Map<number, GPUQuerySet>;
}

export function frameBuffers(held: Holdings, frame: FrameGraph): FrameBuffers & QuerySets {
  const into: Placing = { buffers: new Map(), refillable: new Map(), usages: new Map() };
  // What each buffer is for, which is what its usage flags are read off. That two
  // queries never share one, and that each is long enough for its answers, are rules
  // `validate` owns (item 19).
  const purposes = bufferPurposes(frame);
  geometryBuffers(held, frame, into);
  const sets = querySets(held, frame);
  holdCounts(frame, purposes);
  storageBuffers(held, frame, purposes, into);
  const { buffers, refillable } = into;
  return {
    buffers,
    refillable,
    ...sets,
    // **At the length of the contents, with no room to spare.** A scene that adds an object
    // a frame makes a buffer a frame this way, and room would save most of those. It would
    // save none of the bind groups, because a group says how much of a buffer it binds and a
    // shader reads that back as `arrayLength`. So room saves one of the two calls, holds
    // memory nothing reads, and needs the length said wherever a buffer is bound. **To reverse**: make it longer than asked here, and bind each at its own
    // length. **What would change the answer**: a card reading where making the buffer is
    // what a frame waits on.
    fit(next) {
      const remade = new Set<number>();
      for (const [index, slot] of refillable) {
        const resource = next.resources[index]!;
        const data = 'data' in resource ? resource.data : undefined;
        const usage = into.usages.get(index);
        if (!data || usage === undefined) continue;
        const size = resource.kind === 'buffer' ? resource.bytes : wordsFor(data.byteLength);
        if (data.byteLength === slot.bytes && size === buffers.get(index)!.size) continue;
        place(held, into, index, size, usage);
        slot.bytes = data.byteLength;
        slot.last = undefined;
        remade.add(index);
      }
      return remade;
    },
  };
}

/** The buffers while they are being made, with what each is allowed to be used for. */
interface Placing extends Pick<FrameBuffers, 'buffers' | 'refillable'> {
  usages: Map<number, GPUBufferUsageFlags>;
}

/** Makes the buffer at an index, in the place of the one that was there. */
function place(held: Holdings, { buffers, usages }: Placing, index: number, size: number, usage: GPUBufferUsageFlags): void {
  buffers.set(index, held.at(index, () => held.device.createBuffer({ label: `buffer${index}`, size, usage })));
  usages.set(index, usage);
}

/** The same bytes with zeros to the end of the last word. WebGPU writes a buffer in whole
 * words, and an odd count of short indices is half a word over (item 40). Nothing reads the
 * zeros, since a draw counts indices and not bytes. */
function inWords(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const length = wordsFor(bytes.byteLength);
  if (length === bytes.byteLength) return bytes;
  const whole = new Uint8Array(length);
  whole.set(bytes);
  return whole;
}
const wordsFor = (bytes: number) => Math.ceil(bytes / 4) * 4;

/** Writes a buffer's first contents, and keeps it as one a later frame may write again. */
function fill({ device, arena }: Holdings, { buffers, refillable }: Placing, index: number, data: Uint8Array<ArrayBuffer>): void {
  const write = (bytes: Uint8Array<ArrayBuffer>) => device.queue.writeBuffer(buffers.get(index)!, 0, inWords(bytes));
  write(data);
  arena.wrote(data.byteLength);
  refillable.set(index, { bytes: data.byteLength, last: data, write });
}

/** Every buffer of geometry the description names, filled once from the bytes
 * that came with it. Neither buffer follows the frame, since geometry is the
 * same shape however big the window is and what moves it is the vertex stage. */
function geometryBuffers(held: Holdings, frame: FrameGraph, into: Placing): void {
  for (const [index, resource] of frame.resources.entries()) {
    if (resource.kind !== 'vertices' && resource.kind !== 'indices') continue;
    if (!resource.data) {
      throw new Error(`the frame for "${frame.id}" draws resource ${index} and carries no bytes for it`);
    }
    const usage = (resource.kind === 'vertices' ? GPUBufferUsage.VERTEX : GPUBufferUsage.INDEX) | GPUBufferUsage.COPY_DST;
    place(held, into, index, wordsFor(resource.data.byteLength), usage);
    fill(held, into, index, resource.data);
  }
}

/** The query sets are the backend's own: nothing about how many answers a
 * pass needs, or which kind, is a choice a source or an entry could make, so
 * they are worked out from the passes and destroyed with the program. One set
 * per timed pass rather than one shared, because a pass writes its pair at
 * fixed places in the set it was given. */
function querySets({ device, own }: Holdings, frame: FrameGraph): QuerySets {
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
  return { times, counting };
}

/** Refuses counts read out of something that is no buffer, or is too short for them. */
export function holdCounts(frame: FrameGraph, purposes: BufferPurposes): void {
  for (const [index, needed] of purposes.counts) {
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
}

/** Every block of bytes the description names, handed out empty. WebGPU zeroes
 * a new buffer, so a pass reading one before anything has written it reads
 * zeros rather than whatever the memory held, which is what lets a frame
 * whose first pass fills it be the same picture on every run. */
function storageBuffers(held: Holdings, frame: FrameGraph, purposes: BufferPurposes, into: Placing): void {
  for (const [index, resource] of frame.resources.entries()) {
    if (resource.kind !== 'buffer') continue;
    // That a buffer is a whole number of four-byte words, and that a buffer
    // a query resolves into is long enough to hold its answers, are rules the
    // graph carries on its own; both are checked once in `validate`, reached
    // through `planFramePasses` before any of this is drawn with (item 19).
    place(
      held,
      into,
      index,
      resource.bytes,
      // A buffer a pass reads its counts out of carries the flag for that as
      // well as the one for the shader writing it, and a flag nothing asked
      // for is a call the card refuses over a usage rather than over the name
      // the description gave it. Every one of them may also be copied out of,
      // because a number the card worked out for itself is a number a caller
      // has no other way of seeing, and the copy is refused over a usage as
      // well. A buffer the build filled is written into once here, so it
      // carries the flag for that as the shader-written textures do.
      purposes.slices.has(index)
        ? // A per-draw buffer is bound as a uniform and read one slice at a
          // time by a dynamic offset, so it carries UNIFORM rather than the
          // storage flags, and COPY_DST because its records arrive from this
          // side (its first contents, and any the page replaces later).
          GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        : GPUBufferUsage.STORAGE |
          GPUBufferUsage.COPY_SRC |
          (purposes.counts.has(index) ? GPUBufferUsage.INDIRECT : 0) |
          (purposes.times.has(index) || purposes.samples.has(index) ? GPUBufferUsage.QUERY_RESOLVE : 0) |
          (resource.data ? GPUBufferUsage.COPY_DST : 0)
    );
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
    if (resource.data) fill(held, into, index, resource.data);
  }
}

/** The textures of one program, remade where the frame they follow changes size. */
export interface FrameTextures {
  /** By its resource's index, the one a resize has just made included. */
  textures: Map<number, GPUTexture>;
  /** Whether any of them follows the frame. */
  follow: boolean;
  /** Makes every texture, or only the ones that follow the frame. */
  build(size: { width: number; height: number }, following: boolean): void;
}

/** A program owns every texture its description names, which is what lets it
 * be disposed on its own while the backend keeps the target it draws into.
 * Each texture is carried with its index in `frame.resources`, since that
 * index is the handle every attachment, present and swap resolves it by
 * (item 87) and the resource itself no longer carries a name.
 *
 * **What a declared texture may and may not be is `graph/validate.ts`'s**
 * (item 4). Five rules stood here — a ladder over a texture a pass writes,
 * contents against several samples a pixel, and a multisample texture bound to
 * a shader or shown, and contents against the frame's own size — each of them
 * also written out in `gpu/webgl2.ts`, and two of the pairs had already
 * drifted over what *contents* means. A sixth, a ladder over a texture with
 * nothing in it to average, was in that backend alone and missing here
 * entirely, so this backend built the levels of an empty texture and said
 * nothing. All six are one wording there now, reached from this path through
 * `submit/plan.ts`'s `validate(frame)` before anything here is drawn. A
 * seventh refusal here, that the shown resource is one the frame declares, was
 * deleted rather than moved: the handle safety net at the top of `validate`
 * had been refusing it all along, in its own words.
 *
 * Where the two predicates differed, the broader one moved: this backend
 * counted a storage texture among the textures a pass writes and WebGL 2
 * counted only an attachment, and a storage texture is written every frame,
 * so a ladder over one is as stale as a ladder over an attachment. */
export function frameTextures(held: Holdings, frame: FrameGraph, turns: Turns, fillLadder: FillLadder, refillable: Refillable): FrameTextures {
  const fed = fedTextures(frame);
  const declared: { index: number; resource: TextureResource }[] = [];
  frame.resources.forEach((resource, index) => {
    if (resource.kind === 'texture') declared.push({ index, resource });
  });
  const shownIndex = frame.present === undefined ? undefined : indexOf(frame.present);
  const textures = new Map<number, GPUTexture>();
  const flags = USES();

  /** What a texture is made able to do, which for half of a pair is what either
   * half is asked for (item 30). The halves trade places every frame, so a pass
   * binds, writes or copies out of each of them in turn, and a half carrying only
   * its own flags is refused on the second frame and not on the first. Contents
   * and a ladder are not in here, since both are written into the one texture that
   * declares them, when it is made.
   *
   * Textures alone, because `validate` holds both buffers of a pair to one access and
   * to no use outside a binding, so their flags are already the same. **To reverse**:
   * read `index` and nothing else, and have `validate` refuse halves that declare
   * different uses. */
  const flagsFor = (index: number): number => {
    const other = turns.partner(index);
    return declared
      .filter((one) => one.index === index || one.index === other)
      .flatMap((one) => [
        one.index === shownIndex ? GPUTextureUsage.COPY_SRC : 0,
        ...one.resource.use.map((use) => flags[use]),
      ])
      .reduce((mask, flag) => mask | flag, 0);
  };

  const build: FrameTextures['build'] = (size, following) => {
    for (const { index, resource } of declared) {
      if (following && !followsFrame(resource.size)) continue;
      const { width: across, height: down } = sizeAt(resource.size, size);
      const levels = resource.mips ? levelsOf(across, down) : 1;
      const built = held.at(index, () =>
        held.device.createTexture({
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
        })
      );
      textures.set(index, built);

      if (!resource.data) continue;
      const write = (data: Uint8Array<ArrayBuffer>) => {
        const bytesPerRow = across * bytesPerPixel(resource.format);
        held.device.queue.writeTexture({ texture: built }, data, { bytesPerRow }, [across, down]);
        // After the contents, because each level is an average of the level
        // above it and the first level is what arrived.
        if (levels > 1) fillLadder(built, levels);
      };
      write(resource.data);
      // A texture with contents never follows the frame, so the one written here is the
      // one the program keeps.
      if (fed.has(index)) refillable.set(index, { bytes: resource.data.byteLength, last: resource.data, write });
    }
  };

  return { textures, follow: declared.some((one) => followsFrame(one.resource.size)), build };
}

/** One sampler per name the description carries. A filtering layout takes
 * either kind of sampler where a non-filtering one refuses a smooth
 * sampler, so a pipeline's layout says filtering whatever this asks for and
 * the sampler alone decides whether the card reads between pixels. */
export function frameSamplers({ device, own }: Holdings, frame: FrameGraph): Map<number, GPUSampler> {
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
  return samplers;
}
