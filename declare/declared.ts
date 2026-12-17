/**
 * The frame a shader's entry declares, turned into the description the build
 * writes.
 *
 * Almost nothing here comes from the entry. The source declares its own
 * bindings, the format of every texture it writes, the block size a compute
 * entry point runs in and which stage each entry point is, and all of that is
 * read off the file. What an entry declares is the handful of things a source
 * cannot say: how big each resource is, which pipeline runs at what dispatch,
 * which resource is the picture, which picture a sampled texture starts with,
 * and how the card reads that texture between its own pixels and past its last.
 *
 * A shader that declares no frame is one pass over the whole frame, and that
 * description is built without any of this.
 */
import { WGSL_DOCUMENT } from '../toy/frame.js';
import { uniformBindingOf } from '../wgsl-binding.js';
import { namesReachedBy } from '../wgsl-references.js';
import { buffer, indices, moduleHandle, pipelineHandle, sampler, texture, uniform, vertices } from '../graph/handles.js';
import type { BufferHandle, ResourceHandle, TextureHandle } from '../graph/handles.js';
import {
  computeEntriesOf,
  declaredValuesOf,
  hasEntry,
  locatedInputsOf,
  sampledTexturesOf,
  samplersOf,
  storageBuffersOf,
  storageTexturesOf,
  uniformBlocksOf,
  vertexInputsOf,
} from '../wgsl-pipelines.js';
import { GEOMETRY_PRIMITIVE } from '../shader-geometry.js';
import { groupsToCover } from '../graph/refs.js';
import { repeats } from '../graph/validate.js';
import type { TransientSize } from '../graph/refs.js';
import { countOf } from './count.js';
import type { DeclaredCount } from './count.js';
import type {
  BindingSpec,
  FrameGraph,
  PassRepeat,
  PassSpec,
  PipelineSpec,
  RenderPassSpec,
  RenderPipelineSpec,
  ResourceSpec,
} from '../graph/types.js';
import type { DeclaredFrame, DeclaredSize } from './declared-frame.js';

/** What one pipeline draws its colours into and how each one is mixed, which is
 * read off the attachments its pass writes rather than declared beside it. */
type RenderPipelineTargets = NonNullable<RenderPipelineSpec['targets']>;

/** The depth test one pipeline runs, which is the entry's two answers plus the
 * format of the attachment its pass keeps the depth in. */
type RenderPipelineDepth = NonNullable<RenderPipelineSpec['depth']>;

/** The three corners the backend supplies, which is what a render pass declared
 * with no geometry of its own covers the frame with. */
const FULLSCREEN_VERTICES = 3;

/** How many copies of its geometry a pass draws when it asks for no number. */
const ONE_INSTANCE = 1;

/** Every name one texture or buffer is bound under, its own first. */
const namesOf = (one: { name: string; aliases?: string[] }): string[] => [one.name, ...(one.aliases ?? [])];

/** The two resources of a pair, each with the other names its source binds it under. */
const halvesOf = ({ read, write, aliases }: NonNullable<DeclaredFrame['pairs']>[number]): { name: string; aliases?: string[] }[] => [
  { name: read, ...(aliases?.read ? { aliases: aliases.read } : {}) },
  { name: write, ...(aliases?.write ? { aliases: aliases.write } : {}) },
];

/** Where one buffer of a generated primitive is fetched from. The role is in the
 * name because a primitive is two files and both are the same shader's, and it is
 * one address per shader and primitive for the reason a picture's is: the numbers
 * do not change with the depth a phone marches to.
 *
 * It is the one address this module still writes, and the reason is the one
 * written at `DeclaredFrame.textures[].sampled`: a primitive's generator is
 * `GEOMETRY_PRIMITIVE`, which is on the door, so a declaration may name it and
 * the reader may say where its bytes land. A picture's and a run of numbers'
 * generators are this repository's own, so their addresses are declared rather
 * than derived and those two helpers live beside the data they name. */
export const geometryFileName = (id: string, name: string, role: 'vertices' | 'indices'): string =>
  `${id}-${name}.${role}.bin`;

/** The name the index buffer of one primitive carries on the description. It
 * comes off the primitive's own name rather than being declared, because the
 * indices address exactly those vertices and nothing else may point at them. */
export const indexResourceName = (name: string): string => `${name}-indices`;

/**
 * What the entry declared, checked against what the source declares, as a
 * description.
 *
 * Every disagreement between the two stops the build rather than reaching the
 * card, because each of them is silent there: a dispatch of an entry point that
 * is not in the file is a pipeline the driver refuses after the fact, a texture
 * nothing binds is a picture that stays whatever the memory held, and a present
 * naming nothing is a frame that copies out the wrong texture.
 *
 * `values` is the number a caller hands a pipeline for an `override` the source
 * declares, which the text still carries its own number for. A count naming that
 * override is worked out with the caller's number, because a buffer sized off the
 * text alone reserves room for a population the pipeline was told to ignore. A
 * value for a `const` has to be the number the text already carries, and a value
 * for a name the source never declares is refused. The values size the frame and
 * nothing else: handing them to the pipeline is still the caller's.
 */
export function declaredFrame(
  id: string,
  code: string,
  declared: DeclaredFrame,
  values: Readonly<Record<string, number>> = {}
): FrameGraph {
  const entries = new Map(computeEntriesOf(code).map((found) => [found.entry, found]));

  // The numbers a count may name, checked against what the caller handed in
  // before any count is worked out, so a wrong value is refused whether or not
  // anything is sized by it.
  const sourceValues = declaredValuesOf(code);
  for (const [name, value] of Object.entries(values)) {
    const found = sourceValues.get(name);
    if (!found) throw new Error(`the frame for "${id}" is handed a value for "${name}", which its source never declares`);
    if (found.kind === 'const' && found.value !== value) {
      throw new Error(
        `the frame for "${id}" is handed ${value} for "${name}", which its source fixes as a const at ${found.value ?? 'something other than a number'}`
      );
    }
  }
  const valueOf = (name: string): number => {
    const found = sourceValues.get(name);
    if (!found) throw new Error(`the frame for "${id}" is sized by "${name}", which its source never declares`);
    const value = (found.kind === 'override' && Object.hasOwn(values, name) ? values[name] : undefined) ?? found.value;
    if (value === undefined) {
      throw new Error(
        found.kind === 'override'
          ? `the frame for "${id}" is sized by the override "${name}", which carries no number in its source and was handed none`
          : `the frame for "${id}" is sized by "${name}", which its source declares as something other than a number`
      );
    }
    return value;
  };
  const count = (what: string, written: DeclaredCount): number => countOf(id, what, written, valueOf);
  const sized = (what: string, size: DeclaredSize): TransientSize =>
    'scale' in size
      ? size
      : { width: count(`the width of ${what}`, size.width), height: count(`the height of ${what}`, size.height) };

  // A pair is textures or buffers by what its entry says about it, a size or a count of
  // bytes. Two buffers that trade places are two buffers everywhere but in `swap`, so
  // they join the others here and every rule about a buffer is asked of them too.
  const texturePairs = (declared.pairs ?? []).filter((pair) => 'size' in pair);
  const bufferPairs = (declared.pairs ?? []).filter((pair) => 'bytes' in pair);
  const buffers: NonNullable<DeclaredFrame['buffers']> = [
    ...(declared.buffers ?? []),
    ...bufferPairs.flatMap((pair) => halvesOf(pair).map((half) => ({ ...half, bytes: pair.bytes }))),
  ];
  const textureHalves = texturePairs.flatMap(halvesOf);

  // One name is one resource. A name declared twice, as an alias or otherwise,
  // would have two resources answer one binding and only the last be bound.
  const everyName = [
    ...(declared.textures ?? []).flatMap(namesOf),
    ...textureHalves.flatMap(namesOf),
    ...buffers.flatMap(namesOf),
    ...(declared.samplers ?? []).map((one) => one.name),
    ...(declared.attachments ?? []).map((one) => one.name),
  ];
  const twice = everyName.find((name, at) => everyName.indexOf(name) !== at);
  if (twice !== undefined) throw new Error(`the frame for "${id}" declares "${twice}" twice`);

  // One pipeline per entry point a pass names, in the order the passes name them,
  // and a pipeline named by two passes is built once and run twice.
  const named = [...new Set(declared.passes.map((pass) => pass.pipeline))];

  // Each pipeline's handle: the index it sits at in the `pipelines` array, which is
  // built from `named` in this order, so a pass names its pipeline by the handle
  // the index it appears at here becomes (item 87).
  const pipelineHandleOf = new Map(named.map((name, index) => [name, pipelineHandle(index)]));

  // Which kind of pipeline a pass runs is the source's answer rather than the
  // entry's, for the reason every other number here is: a pass claiming one kind
  // while the file declares the other is a pipeline the driver refuses after the
  // fact, with a message about a stage rather than about the description.
  const stages = new Map(
    named.map((name) => {
      const compute = entries.get(name);
      if (!compute && !hasEntry(code, 'fragment', name)) {
        throw new Error(`the frame for "${id}" runs "${name}" and its source declares no such entry`);
      }
      return [name, compute];
    })
  );
  for (const pass of declared.passes) {
    const compute = stages.get(pass.pipeline);
    if (compute && (pass.instances !== undefined || pass.vertices !== undefined)) {
      throw new Error(`the frame for "${id}" dispatches "${pass.pipeline}" and counts what it draws, which a dispatch has no use for`);
    }
    if (compute && pass.groups === undefined) {
      throw new Error(`the frame for "${id}" runs the compute entry "${pass.pipeline}" with no groups`);
    }
    if (!compute && pass.groups !== undefined) {
      throw new Error(
        `the frame for "${id}" dispatches "${pass.pipeline}", which its source declares as a fragment stage`
      );
    }
  }

  // Which primitive each pass draws and which vertex stage reads it. A pass
  // naming geometry without a vertex stage has nothing to read it, and a vertex
  // stage with no geometry places its corners from builtins alone, so it has to
  // say how many and may read no field at a location. Each mistake is a pipeline
  // the driver refuses after the fact rather than a picture that comes out wrong.
  const primitives = new Map((declared.geometry ?? []).map((one) => [one.name, one]));
  const drawn = new Map<string, { geometry?: string; vertex: string } & Pick<RenderPipelineSpec, 'cullMode' | 'frontFace'>>();
  for (const pass of declared.passes) {
    if (pass.vertices !== undefined && pass.vertex === undefined) {
      throw new Error(`the pass on "${pass.pipeline}" of "${id}" places ${pass.vertices} corners and names no vertex stage to place them`);
    }
    // Those corners are one triangle over the whole frame, so a face culled there is
    // all of the picture or none of it, and a dispatch draws no triangle at all.
    const facing = pass.cullMode !== undefined ? 'cullMode' : pass.frontFace !== undefined ? 'frontFace' : undefined;
    if (facing && pass.vertex === undefined) {
      throw new Error(`the pass on "${pass.pipeline}" of "${id}" names a ${facing} and places no triangle of its own`);
    }
    // The backend's own corners carry no copy number to the shader, so every copy
    // past the first draws the same pixels again. A pass slicing a buffer per draw
    // or reading its counts is refused for naming one below, in its own words.
    if (
      pass.instances !== undefined &&
      pass.vertex === undefined &&
      pass.perDraw === undefined &&
      pass.indirect === undefined &&
      !stages.get(pass.pipeline)
    ) {
      throw new Error(
        `the pass on "${pass.pipeline}" of "${id}" draws the backend's own corners and names ${pass.instances} instances, which they carry to no stage of the shader`
      );
    }
    if (pass.geometry === undefined && pass.vertex === undefined) continue;
    if (pass.vertex === undefined) {
      throw new Error(`the pass on "${pass.pipeline}" of "${id}" draws through a vertex stage it does not name`);
    }
    if (stages.get(pass.pipeline)) {
      throw new Error(
        pass.geometry !== undefined
          ? `the frame for "${id}" draws geometry through "${pass.pipeline}", which is a compute stage`
          : `the frame for "${id}" draws through "${pass.vertex}" into "${pass.pipeline}", which is a compute stage`
      );
    }
    if (pass.geometry === undefined) {
      if (!hasEntry(code, 'vertex', pass.vertex)) {
        throw new Error(`the pass on "${pass.pipeline}" of "${id}" draws through "${pass.vertex}", which its source declares as no vertex stage`);
      }
      const reads = locatedInputsOf(code, pass.vertex);
      if (reads.length > 0) {
        throw new Error(
          `the vertex stage "${pass.vertex}" of "${id}" reads a vertex at location ${reads[0]?.location} and the pass on "${pass.pipeline}" names no geometry to read it from`
        );
      }
      if (pass.vertices === undefined && pass.indirect === undefined) {
        throw new Error(
          `the pass on "${pass.pipeline}" of "${id}" draws through "${pass.vertex}" with no geometry and says neither how many corners it places nor where it reads its counts`
        );
      }
      if (pass.vertices !== undefined && pass.indirect !== undefined) {
        throw new Error(
          `the pass on "${pass.pipeline}" of "${id}" reads its counts from "${pass.indirect}" and names a count of corners`
        );
      }
    } else {
      if (pass.vertices !== undefined) {
        throw new Error(
          `the pass on "${pass.pipeline}" of "${id}" draws "${pass.geometry}", which carries its own count of vertices, and names ${pass.vertices} corners besides`
        );
      }
      const primitive = primitives.get(pass.geometry);
      if (!primitive) {
        throw new Error(
          `the pass on "${pass.pipeline}" of "${id}" draws "${pass.geometry}", which the frame never declares`
        );
      }
      // What the source reads out of one vertex against what the generator wrote
      // into it. A stage reading a field the bytes do not carry reads every vertex
      // after the first out of the middle of the last one, and the card says nothing.
      const reads = vertexInputsOf(code, pass.vertex);
      const holds = GEOMETRY_PRIMITIVE[primitive.primitive].attributes;
      const written_ = holds.map((field) => `${field.location}:${field.format}`).join(', ');
      const read = reads.map((field) => `${field.location}:${field.format}`).join(', ');
      if (written_ !== read) {
        throw new Error(
          `the vertex stage "${pass.vertex}" of "${id}" reads ${read} and "${pass.geometry}" holds ${written_}`
        );
      }
    }
    const already = drawn.get(pass.pipeline);
    if (already && (already.geometry !== pass.geometry || already.vertex !== pass.vertex)) {
      throw new Error(`the frame for "${id}" runs "${pass.pipeline}" over two different geometries`);
    }
    if (already && (already.cullMode !== pass.cullMode || already.frontFace !== pass.frontFace)) {
      throw new Error(`the frame for "${id}" runs "${pass.pipeline}" under two different faces`);
    }
    drawn.set(pass.pipeline, {
      ...(pass.geometry !== undefined ? { geometry: pass.geometry } : {}),
      vertex: pass.vertex,
      ...(pass.cullMode !== undefined ? { cullMode: pass.cullMode } : {}),
      ...(pass.frontFace !== undefined ? { frontFace: pass.frontFace } : {}),
    });
  }
  // A pipeline is built once with whatever vertex stage a pass gave it, so a pass
  // naming none would run that stage over the backend's three corners.
  for (const pass of declared.passes) {
    const run = drawn.get(pass.pipeline);
    if (pass.vertex === undefined && run !== undefined) {
      throw new Error(
        `the pass on "${pass.pipeline}" of "${id}" names no vertex stage, and another pass draws that pipeline through "${run.vertex}"`
      );
    }
  }
  const unused = (declared.geometry ?? []).find((one) => ![...drawn.values()].some((run) => run.geometry === one.name));
  if (unused) throw new Error(`the frame for "${id}" declares geometry "${unused.name}" no pass of it draws`);

  // Every attachment the entry declares, and what each pass writes into. An
  // attachment is not a binding, so nothing in the source names one and the entry
  // is the only thing that can say how big it is and what format it holds.
  const attachments = new Map((declared.attachments ?? []).map((one) => [one.name, one]));
  const attached = (pass: DeclaredFrame['passes'][number], name: string, role: string) => {
    const found = attachments.get(name);
    if (!found) {
      throw new Error(`the pass on "${pass.pipeline}" of "${id}" ${role} "${name}", which the frame never declares`);
    }
    return found;
  };
  /** What a pipeline draws under, which is the formats and the blending of its
   * colours and the depth test it runs, all read off the attachments its pass
   * writes so no format is declared twice. */
  const under = new Map<
    string,
    { targets: RenderPipelineTargets; samples?: RenderPipelineSpec['samples']; depth?: RenderPipelineDepth }
  >();
  for (const pass of declared.passes) {
    if (pass.colour === undefined && pass.depth === undefined) continue;
    if (stages.get(pass.pipeline)) {
      throw new Error(`the frame for "${id}" draws attachments through "${pass.pipeline}", which is a compute stage`);
    }
    const targets = (pass.colour ?? []).map((one) => ({
      format: attached(pass, one.resource, 'writes colour into').format,
      ...(one.blend ? { blend: one.blend } : {}),
    }));
    // Every attachment a pass opens keeps the same number of readings of each
    // pixel, so the number the pipeline is built under is theirs. Only the entry
    // can see a pass whose attachments disagree, because the pipeline is given
    // this one answer and a card comparing it against an attachment would be
    // comparing it against the answer it came from.
    const counts = new Set(
      [...(pass.colour ?? []).map((one) => one.resource), ...(pass.depth ? [pass.depth.resource] : [])].map(
        (name) => attached(pass, name, 'draws into').samples ?? 1
      )
    );
    if (counts.size > 1) {
      throw new Error(
        `the frame for "${id}" draws "${pass.pipeline}" into attachments keeping ${[...counts].sort().join(' and ')} samples a pixel`
      );
    }
    // Where the readings are averaged has to be an attachment the entry declared,
    // and the rest of what it has to be is the renderer's to refuse against the
    // description: the same picture keeping one reading of every pixel.
    for (const one of pass.colour ?? []) {
      if (one.resolve !== undefined) attached(pass, one.resolve, 'averages its samples into');
    }
    const kept = pass.depth;
    const keptFormat = kept ? attached(pass, kept.resource, 'keeps depth in').format : undefined;
    // A depth attachment in a colour format is a pipeline the card refuses over a
    // format rather than over the name the entry gave it, and a colour attachment
    // in a depth format is the same mistake the other way round. A format keeping
    // a mask alone is the third shape, since a pass may cut with one and test no
    // distances at all.
    if (keptFormat && !keptFormat.startsWith('depth') && !keptFormat.startsWith('stencil')) {
      throw new Error(`the frame for "${id}" keeps depth in "${kept?.resource}", which is no depth format`);
    }
    // That each half a pass names is a half the format keeps — depth operations
    // only over a depth format, a mask only over a stencil one — is a rule the
    // graph carries on its own, so it is checked once in the renderer's `validate`
    // rather than restated here against the declared shape (item 19).
    const draws = {
      targets,
      ...(counts.has(4) ? { samples: 4 as const } : {}),
      ...(kept && keptFormat
        ? {
            depth: {
              format: keptFormat,
              ...(kept.compare !== undefined ? { compare: kept.compare, write: kept.write ?? false } : {}),
              ...(kept.stencil !== undefined ? { stencil: kept.stencil } : {}),
            },
          }
        : {}),
    };
    const already = under.get(pass.pipeline);
    // A pipeline is built once and run by every pass naming it, so two passes
    // asking it to draw under different rules is a description with two answers
    // and only the first would be built.
    if (already && JSON.stringify(already) !== JSON.stringify(draws)) {
      throw new Error(`the frame for "${id}" runs "${pass.pipeline}" under two different sets of attachments`);
    }
    under.set(pass.pipeline, draws);
  }
  // A source sampling a name the entry never declares is caught where every other
  // binding is, since the resource would be absent from the description. What is
  // caught here is the other way round: an attachment nothing writes.
  const unwritten = (declared.attachments ?? []).find(
    (one) =>
      !declared.passes.some(
        (pass) =>
          pass.depth?.resource === one.name ||
          // An attachment averaged into is written by the pass that averages into
          // it, which is the one way an attachment is filled without being named
          // as a colour the fragment stage returns.
          (pass.colour ?? []).some((at) => at.resource === one.name || at.resolve === one.name)
      )
  );
  if (unwritten) {
    throw new Error(`the frame for "${id}" declares an attachment "${unwritten.name}" no pass of it writes`);
  }

  const written = new Map(storageTexturesOf(code).map((found) => [found.name, found]));
  const sampled = new Map(sampledTexturesOf(code).map((found) => [found.name, found]));
  const declaredSamplers = new Map(samplersOf(code).map((found) => [found.name, found]));
  const stored = new Map(storageBuffersOf(code).map((found) => [found.name, found]));
  // Asked before anything else about a buffer, so a name that is none is told it is half
  // of a pair and not that it was given a size.
  for (const { read, write } of bufferPairs) {
    if (!stored.has(read)) {
      throw new Error(`the frame for "${id}" reads a pair of buffers through "${read}", which its source declares as no storage buffer`);
    }
    if (stored.get(write)?.access !== 'read-write') {
      throw new Error(`the frame for "${id}" writes a pair of buffers through "${write}", which its source declares as no storage buffer it may write`);
    }
  }

  // The per-draw uniform buffers a pass slices, one record a draw (§8). Where each
  // sits is read off the source's own `var<uniform>` declaration rather than the
  // entry, for the reason every binding is: a group or binding written twice can
  // disagree while the shader still compiles. The record width is the entry's,
  // since a source's `array` type does not carry the slice one draw reads. A pass
  // slicing a buffer the source binds as no uniform block is refused by name, since
  // its records would have no stage reading them.
  const uniformBlocks = new Map(uniformBlocksOf(code).map((block) => [block.name, block]));
  const perDrawBuffers = new Map<string, { slice: number; group: number; binding: number }>();
  for (const pass of declared.passes) {
    if (!pass.perDraw) continue;
    if (pass.instances !== undefined) {
      throw new Error(`the pass on "${pass.pipeline}" of "${id}" slices "${pass.perDraw.buffer}" per draw and names an instance count`);
    }
    const block = uniformBlocks.get(pass.perDraw.buffer);
    if (!block) {
      throw new Error(
        `the pass on "${pass.pipeline}" of "${id}" slices "${pass.perDraw.buffer}" per draw, which its source binds as no uniform block`
      );
    }
    perDrawBuffers.set(pass.perDraw.buffer, { slice: pass.perDraw.slice, group: block.group, binding: block.binding });
  }

  // A texture declaring a picture is one the source samples and a texture without
  // one is one the source stores into, so the entry saying which it is has to agree
  // with the file. Either way round the picture is silently wrong: a sampled name
  // sized as a storage one is a binding the layout declares as the other kind,
  // and a stored name given a picture is bytes written into a texture the shader
  // overwrites before anything reads it.
  //
  // A texture bound under several names is held to the same rule over all of
  // them: one given contents is sampled through every name, and one without is
  // stored into through at least one and bound as a texture through the rest.
  for (const texture of declared.textures ?? []) {
    if (texture.sampled) {
      if (!sampled.has(texture.name)) {
        throw new Error(`the frame for "${id}" sizes a texture "${texture.name}" its source never samples`);
      }
      const stores = (texture.aliases ?? []).find((alias) => !sampled.has(alias));
      if (stores !== undefined) {
        throw new Error(
          `the frame for "${id}" gives "${texture.name}" contents and binds it as "${stores}", which its source never samples`
        );
      }
    } else {
      const names = namesOf(texture);
      if (!names.some((name) => written.has(name))) {
        throw new Error(`the frame for "${id}" sizes a texture "${texture.name}" its source never writes`);
      }
      const unbound = names.find((name) => !written.has(name) && !sampled.has(name));
      if (unbound !== undefined) {
        throw new Error(`the frame for "${id}" binds "${texture.name}" as "${unbound}", which its source binds as no texture`);
      }
      // The format is the store's, so two stores naming two formats leave the
      // texture with two answers and the card refuses whichever binding is second.
      const formats = [...new Set(names.filter((name) => written.has(name)).map((name) => written.get(name)!.format))];
      if (formats.length > 1) {
        throw new Error(`the frame for "${id}" stores into "${texture.name}" in two formats, ${formats.join(' and ')}`);
      }
    }
    if (texture.sampled && 'scale' in texture.size) {
      throw new Error(`the frame for "${id}" gives "${texture.name}" contents and the frame's own size`);
    }
  }
  // Which buffer each pass writes what the card says about it into, refused here
  // where the frame declares no such buffer because a source names none. Whether
  // that buffer is long enough for its answers, and whether two queries land in
  // one buffer, are rules the graph carries on its own and are checked once in the
  // renderer's `validate` rather than restated here (item 19).
  const answers = new Map<string, string>();
  for (const pass of declared.passes) {
    const takes: [string | undefined, string][] = [
      [pass.timed, 'the two times it took'],
      [pass.visible, 'the samples its draw got through'],
    ];
    for (const [named, what] of takes) {
      if (named === undefined) continue;
      const buffer = buffers.find((one) => namesOf(one).includes(named));
      if (!buffer) {
        throw new Error(
          `the pass on "${pass.pipeline}" of "${id}" writes ${what} into "${named}", which the frame never declares`
        );
      }
      answers.set(named, what);
    }
    if (pass.visible !== undefined && stages.get(pass.pipeline)) {
      throw new Error(`the frame for "${id}" counts the samples of "${pass.pipeline}", which is a compute stage`);
    }
  }

  // A buffer the entry sizes and the source never declares is bytes nothing reads,
  // and one the source declares and the entry never sizes is a binding with no
  // buffer behind it, which the card refuses over a group rather than over a name.
  // A buffer a query resolves into is the one kind nothing in the source touches,
  // since the card writes it and a caller reads it back.
  for (const buffer of buffers) {
    if (!stored.has(buffer.name) && !answers.has(buffer.name) && !perDrawBuffers.has(buffer.name)) {
      throw new Error(`the frame for "${id}" sizes a buffer "${buffer.name}" its source never declares`);
    }
    // Only a storage buffer is bound under several names. A query's answers and a
    // per-draw slice are each read through one binding by construction.
    if ((buffer.aliases ?? []).length > 0 && !stored.has(buffer.name)) {
      throw new Error(`the frame for "${id}" binds "${buffer.name}" under several names, and only a storage buffer is bound that way`);
    }
    const unbound = (buffer.aliases ?? []).find((alias) => !stored.has(alias));
    if (unbound !== undefined) {
      throw new Error(
        `the frame for "${id}" binds the buffer "${buffer.name}" as "${unbound}", which its source declares as no storage buffer`
      );
    }
  }
  const unsized = [...stored.keys()].find((name) => !buffers.some((one) => namesOf(one).includes(name)));
  if (unsized !== undefined) {
    throw new Error(`the frame for "${id}" declares a buffer "${unsized}" in its source and no size for it`);
  }
  // Where each pass reads its own counts, if it does. A name here is a buffer the
  // entry sized, and a count beside it is two answers to one question: the words
  // in the buffer are what the card reads and nothing on this side can see them.
  for (const pass of declared.passes) {
    const named =
      pass.indirect ??
      (pass.groups !== undefined && !Array.isArray(pass.groups) && 'indirect' in pass.groups
        ? pass.groups.indirect
        : undefined);
    if (named === undefined) continue;
    if (!buffers.some((one) => namesOf(one).includes(named))) {
      throw new Error(
        `the pass on "${pass.pipeline}" of "${id}" reads its counts from "${named}", which the frame never declares`
      );
    }
    if (pass.indirect !== undefined && pass.instances !== undefined) {
      throw new Error(
        `the pass on "${pass.pipeline}" of "${id}" reads its counts from "${named}" and names an instance count`
      );
    }
    if (pass.indirect !== undefined && stages.get(pass.pipeline)) {
      throw new Error(`the frame for "${id}" draws "${pass.pipeline}" indirectly, which is a compute stage`);
    }
  }

  for (const sampler of declared.samplers ?? []) {
    if (!declaredSamplers.has(sampler.name)) {
      throw new Error(`the frame for "${id}" describes a sampler "${sampler.name}" its source never declares`);
    }
  }

  // A pair is read through one name and written through the other, so the source
  // has to sample the first and store into the second. The two the wrong way
  // round is a layout declaring each binding as the other kind of thing, which the
  // card refuses with a message about a binding rather than about the pair.
  for (const pair of texturePairs) {
    if (!sampled.has(pair.read)) {
      throw new Error(`the frame for "${id}" reads a pair through "${pair.read}", which its source never samples`);
    }
    if (!written.has(pair.write)) {
      throw new Error(
        `the frame for "${id}" writes a pair through "${pair.write}", which its source never stores into`
      );
    }
  }
  // The format is read off the one name that stores, so another is there to read by.
  const unsampled = textureHalves.flatMap((half) => half.aliases ?? []).find((alias) => !sampled.has(alias));
  if (unsampled !== undefined) {
    throw new Error(`the frame for "${id}" binds half of a pair as "${unsampled}", which its source never samples`);
  }
  if (
    declared.present !== undefined &&
    !(declared.textures ?? []).some((one) => namesOf(one).includes(declared.present!)) &&
    !attachments.has(declared.present)
  ) {
    throw new Error(`the frame for "${id}" shows "${declared.present}" and declares no texture by that name`);
  }

  const boundAt = (name: string) =>
    written.get(name) ??
    sampled.get(name) ??
    stored.get(name) ??
    perDrawBuffers.get(name) ??
    (declaredSamplers.get(name) as { group: number; binding: number });

  /** What the entry says the frame is made of, which is every texture, every half
   * of every pair and every sampler. */

  // What each entry point reaches, following the functions it calls, which is
  // what its layout may name. One binding short of that and the driver refuses
  // the pipeline; one over and it is accepted while claiming the stage reads
  // something it never touches, which is the half nothing on the card reports.
  const reaches = new Map(
    [...named, ...[...drawn.values()].map((run) => run.vertex)].map((name) => [name, namesReachedBy(code, name)])
  );

  const at = uniformBindingOf(code);
  const paired = textureHalves.flatMap((half) => namesOf(half).map((name) => ({ name })));
  // An attachment a later pass samples is bound like any other picture, so it is
  // among what a layout may name. One a pass only writes is not: nothing binds an
  // attachment, and putting it here would have every pipeline claim to read it.
  const read = (declared.attachments ?? []).filter((one) => sampled.has(one.name));
  // A shader reads an attachment keeping several readings of a pixel only through
  // a binding declared as multisampled, which nothing here writes, so a source
  // sampling one is refused where the source is in hand rather than as a layout
  // the card reports the kind of.
  const bound = read.find((one) => one.samples !== undefined);
  if (bound) {
    throw new Error(`the frame for "${id}" samples "${bound.name}", which keeps several samples a pixel`);
  }
  const described = [
    ...(declared.textures ?? []).flatMap((one) => namesOf(one).map((name) => ({ name }))),
    ...paired,
    ...read,
    // A buffer only the card writes is left out, because no stage reads it and the
    // check below is about a resource the frame described for a stage that never
    // asks for it. A per-draw uniform buffer is read — one slice a draw — so it is
    // among what a layout may name and carries its per-draw binding below.
    ...buffers
      .filter((buffer) => stored.has(buffer.name) || perDrawBuffers.has(buffer.name))
      .flatMap((one) => namesOf(one).map((name) => ({ name }))),
    ...(declared.samplers ?? []),
  ];

  // A resource no entry point reaches is a resource this frame has no stage for.
  // It is refused rather than dropped, because the entry sized it or chose how it
  // is read, and both of those are answers to a question the picture never asks.
  // The vertex stages are among the readers, since a resource a copy of a pipeline
  // reads to place itself is reached by the vertex entry point alone.
  const everyReader = [...named, ...[...drawn.values()].map((run) => run.vertex)];
  const unread = described.find((resource) => !everyReader.some((name) => reaches.get(name)?.has(resource.name)));
  if (unread) {
    throw new Error(`the frame for "${id}" describes "${unread.name}", which no pass of it reads`);
  }

  // Whether a buffer is written through any of its names, which is the access the
  // resource carries. A binding whose own declaration is read-only says so on the
  // binding, since that is the only kind a vertex stage may hold.
  const bufferAccess = new Map<string, 'read' | 'read-write'>();
  for (const one of buffers) {
    const access = namesOf(one).some((name) => stored.get(name)?.access === 'read-write') ? 'read-write' : 'read';
    for (const name of namesOf(one)) bufferAccess.set(name, access);
  }
  // Each half is the written one on every other frame, and the binding that only reads
  // says so for itself.
  for (const half of bufferPairs.flatMap(halvesOf)) for (const name of namesOf(half)) bufferAccess.set(name, 'read-write');

  // One pipeline reaching a resource through two names, one of which writes it,
  // is a dispatch or a pass using one resource as writable storage and as
  // something else at once, which the card refuses as a usage conflict naming
  // neither name.
  for (const name of named) {
    const entriesRun = stages.get(name) ? [name] : [name, ...(drawn.has(name) ? [drawn.get(name)!.vertex] : [])];
    const reachedHere = new Set(entriesRun.flatMap((entry) => [...(reaches.get(entry) ?? [])]));
    for (const one of [...(declared.textures ?? []), ...textureHalves, ...buffers]) {
      const through = namesOf(one).filter((alias) => reachedHere.has(alias));
      const writes = through.some((alias) => written.has(alias) || stored.get(alias)?.access === 'read-write');
      if (through.length > 1 && writes) {
        throw new Error(
          `the frame for "${id}" runs "${name}" over "${one.name}" through both "${through[0]}" and "${through[1]}", and one of them writes it`
        );
      }
    }
  }

  // Each resource's handle: the index it sits at in the `resources` array below,
  // branded by its kind (item 87). `resourceHandleOf` answers a binding, which names
  // a resource of whatever kind, and `nameIndex` answers a typed reference — a
  // colour attachment, a per-draw buffer, a pass's geometry — that takes the same
  // index through the constructor its own kind wants. Both are built in the exact
  // order `resources` is, resource 0 the uniform block, so a handle and the resource
  // it names cannot drift apart.
  const nameIndex = new Map<string, number>();
  const resourceHandleOf = new Map<string, ResourceHandle>();
  let handleAt = 1;
  const registerResource = (name: string, brand: (index: number) => ResourceHandle): void => {
    nameIndex.set(name, handleAt);
    resourceHandleOf.set(name, brand(handleAt));
    handleAt += 1;
  };
  // An alias answers to the handle of the resource it names, which is what makes
  // it one resource rather than two.
  const registerAliases = (one: { name: string; aliases?: string[] }): void => {
    for (const alias of one.aliases ?? []) {
      nameIndex.set(alias, nameIndex.get(one.name)!);
      resourceHandleOf.set(alias, resourceHandleOf.get(one.name)!);
    }
  };
  for (const one of declared.textures ?? []) {
    registerResource(one.name, texture);
    registerAliases(one);
  }
  for (const half of textureHalves) {
    registerResource(half.name, texture);
    registerAliases(half);
  }
  for (const one of buffers) {
    registerResource(one.name, buffer);
    registerAliases(one);
  }
  for (const one of declared.samplers ?? []) registerResource(one.name, sampler);
  for (const one of declared.attachments ?? []) registerResource(one.name, texture);
  for (const one of declared.geometry ?? []) {
    registerResource(one.name, vertices);
    registerResource(indexResourceName(one.name), indices);
  }

  /** What one pipeline's layout names, which is every resource its own entry
   * point reaches and nothing the other pipelines read. The visibility is the
   * stage that pipeline runs at, since a layout is built per pipeline and each of
   * them sees the same resource from its own stage. */
  const bindingsOf = (name: string): BindingSpec[] => {
    // Which stages of this pipeline reach one resource, which is the visibility a
    // layout entry carries: a drawn pipeline runs two stages out of the same file
    // and each of them reaches its own half of what the file binds.
    const running: { stage: BindingSpec['visibility'][number]; entry: string }[] = stages.get(name)
      ? [{ stage: 'compute', entry: name }]
      : [
          { stage: 'fragment', entry: name },
          ...(drawn.has(name)
            ? [{ stage: 'vertex' as const, entry: (drawn.get(name) as { vertex: string }).vertex }]
            : []),
        ];
    const readers = (resource: string): BindingSpec['visibility'] =>
      running.filter((run) => reaches.get(run.entry)?.has(resource)).map((run) => run.stage);
    const reached = new Set(running.flatMap((run) => [...(reaches.get(run.entry) ?? [])]));
    return [
      ...(at && reached.has(at.name)
        ? [{ group: at.group, binding: at.binding, resource: uniform(0), visibility: readers(at.name) }]
        : []),
      ...described
        .filter((resource) => reached.has(resource.name))
        .map((resource) => {
          const source = boundAt(resource.name);
          return {
            group: source.group,
            binding: source.binding,
            resource: resourceHandleOf.get(resource.name)!,
            visibility: readers(resource.name),
            // Which kind of thing the source declared this name as, which is the
            // only answer for a name the frame uses both ways.
            ...(written.has(resource.name) ? { reads: 'storage' as const } : {}),
            ...(sampled.has(resource.name) ? { reads: 'sample' as const } : {}),
            // A buffer bound read-only through this name and written through
            // another carries its own access, which the resource's cannot say.
            ...(stored.has(resource.name) && stored.get(resource.name)!.access !== bufferAccess.get(resource.name)
              ? { access: stored.get(resource.name)!.access }
              : {}),
            // A per-draw uniform buffer carries the width of the one slice a draw
            // reads of it, so the backend binds one record's worth at the draw's
            // offset rather than the whole buffer.
            ...(perDrawBuffers.has(resource.name)
              ? { perDraw: { size: (perDrawBuffers.get(resource.name) as { slice: number }).slice } }
              : {}),
          };
        }),
    ];
  };

  const resources: ResourceSpec[] = [
    { kind: 'uniform' },
    ...(declared.textures ?? []).map((texture): ResourceSpec => {
      // A stored texture's format is the source's, because the shader declares it
      // on the store. A sampled one's is the declaration's, because the bytes and
      // the format are one answer and the source samples without naming either.
      // Its uses are every name's together, and each binding says which it does.
      const names = namesOf(texture);
      const store = names.find((name) => written.has(name));
      return {
        kind: 'texture',
        size: sized(`the texture "${texture.name}"`, texture.size),
        format: texture.sampled ? texture.sampled.format : written.get(store!)!.format,
        use: [
          ...(store !== undefined ? (['storage'] as const) : []),
          ...(texture.sampled || names.some((name) => sampled.has(name)) ? (['sample'] as const) : []),
        ],
        ...(texture.mips ? { mips: texture.mips } : {}),
        ...(texture.sampled ? { source: texture.sampled.source } : {}),
      };
    }),
    ...texturePairs.flatMap((pair): ResourceSpec[] =>
      // Both halves are written by one pass and read by the next frame's, so each
      // of them carries the flags for both and the format is the one the source
      // declares on the half it stores into: a sampled declaration names none.
      [pair.read, pair.write].map(() => ({
        kind: 'texture',
        size: sized(`the pair "${pair.read}" and "${pair.write}"`, pair.size),
        format: (written.get(pair.write) as { format: GPUTextureFormat }).format,
        use: ['storage', 'sample'],
      }))
    ),
    // A buffer's size is the entry's and its access is the source's, since a
    // declaration says whether the shader may write and no entry could.
    ...buffers.map(
      (buffer): ResourceSpec => ({
        kind: 'buffer',
        name: buffer.name,
        bytes: count(`the buffer "${buffer.name}"`, buffer.bytes),
        // A buffer the source binds says whether the shader may write it, through
        // any of its names. One only a query resolves into is read by nobody on
        // this side of the card, so it takes the access that names no writing.
        access: bufferAccess.get(buffer.name) ?? 'read',
        // A buffer that is filled before the frame runs carries the address its
        // bytes live at, the same split a picture and a run of vertices carry: the
        // description names where they live and the runtime fetches them.
        ...(buffer.source ? { source: buffer.source } : {}),
      })
    ),
    ...(declared.samplers ?? []).map(
      (one): ResourceSpec => ({ kind: 'sampler', filter: one.filter, wrap: one.wrap })
    ),
    // An attachment is written by a pass rather than bound by a stage, so it
    // carries the one flag that says so and its format is the entry's. A later
    // pass may also read what an earlier one drew, and the source saying so is
    // what adds the second flag: the entry never repeats a fact the file already
    // carries, and a texture short of the flag for how it is used is a pipeline
    // the driver refuses over a usage rather than over a name.
    ...(declared.attachments ?? []).map(
      (one): ResourceSpec => ({
        kind: 'texture',
        size: sized(`the attachment "${one.name}"`, one.size),
        format: one.format,
        use: sampled.has(one.name) ? ['attachment', 'sample'] : ['attachment'],
        ...(one.samples ? { samples: one.samples } : {}),
      })
    ),
    // The layout and both counts are the generator's, so the entry's numbers are
    // spent here and never written into the description beside the bytes they
    // would have to agree with.
    ...(declared.geometry ?? []).flatMap((one): ResourceSpec[] => {
      const primitive = GEOMETRY_PRIMITIVE[one.primitive];
      const made = primitive.bytes(one.size[0], one.size[1]);
      return [
        {
          kind: 'vertices',
          stride: primitive.stride,
          attributes: primitive.attributes,
          topology: primitive.topology,
          count: made.vertexCount,
          indices: indices(nameIndex.get(indexResourceName(one.name))!),
          source: geometryFileName(id, one.name, 'vertices'),
        },
        {
          kind: 'indices',
          format: primitive.indexFormat,
          count: made.indexCount,
          source: geometryFileName(id, one.name, 'indices'),
        },
      ];
    }),
  ];

  const pipelines: PipelineSpec[] = named.map((name) => {
    const compute = stages.get(name);
    const draws = under.get(name);
    return compute
      ? {
          kind: 'compute',
          compute: { module: moduleHandle(0), entry: compute.entry },
          bindings: bindingsOf(name),
          workgroup: compute.workgroup,
        }
      : {
          kind: 'render',
          // Each render pipeline carries its own source (item 99): both stages read
          // the one WGSL document a preset compiles from, so the pair holds that one
          // file's text twice once filled — the common case item 102 records. The
          // pair's text is empty until `frameOf` fills it. The fetch key and each
          // stage's entry point ride the pipeline (item 103): the vertex the pass
          // draws where one is drawn, this pipeline's fragment otherwise, and no
          // vertex stage at all where the backend covers the frame with its corners.
          source: { wgsl: { vertex: '', fragment: '' } },
          fragment: { document: WGSL_DOCUMENT, entry: name },
          ...(drawn.has(name) ? { vertex: { document: WGSL_DOCUMENT, entry: drawn.get(name)!.vertex } } : {}),
          ...(drawn.get(name)?.geometry !== undefined
            ? { geometry: vertices(nameIndex.get(drawn.get(name)!.geometry!)!) }
            : {}),
          ...(drawn.get(name)?.cullMode !== undefined ? { cullMode: drawn.get(name)!.cullMode } : {}),
          ...(drawn.get(name)?.frontFace !== undefined ? { frontFace: drawn.get(name)!.frontFace } : {}),
          bindings: bindingsOf(name),
          ...(draws && draws.targets.length > 0 ? { targets: draws.targets } : {}),
          ...(draws?.samples ? { samples: draws.samples } : {}),
          ...(draws?.depth ? { depth: draws.depth } : {}),
        };
  });

  // The one WGSL document survives in `modules` only where a compute stage names it
  // by `ModuleHandle` (item 99); a render-only preset carries none, its source
  // living on each pipeline. Both a compute module and a render source name the same
  // file, so a loader fetches it once whichever holds it.
  const hasCompute = pipelines.some((spec) => spec.kind === 'compute');

  const coverOf = (
    pipeline: string,
    cover: DeclaredCount[],
    workgroup: [number, number, number]
  ): [number, number, number] => {
    if (cover.length === 0 || cover.length > 3) {
      throw new Error(`the frame for "${id}" covers ${cover.length} axes with "${pipeline}", where one to three are wanted`);
    }
    const [width, height = 1, depth = 1] = cover.map((one, axis) =>
      count(`axis ${axis} of the work "${pipeline}" covers`, one)
    );
    const [across, down] = groupsToCover({ width: width!, height }, workgroup);
    return [across, down, Math.ceil(depth / workgroup[2])];
  };

  const passes: PassSpec[] = declared.passes.map((pass) => {
    // What the card is asked to say about this pass, carried through as the names
    // the entry gave, since where an answer lands is the entry's and how many
    // answers there are is the backend's.
    const said = {
      // Carried through unchanged: the declaration and the graph both count a
      // scissor from the top-left, so there is nothing to lower (item 16).
      ...(pass.scissor !== undefined ? { scissor: pass.scissor } : {}),
      ...(pass.timed !== undefined ? { timed: buffer(nameIndex.get(pass.timed)!) } : {}),
      ...(pass.visible !== undefined ? { visible: buffer(nameIndex.get(pass.visible)!) } : {}),
    };
    const pipeline = pipelineHandleOf.get(pass.pipeline)!;
    if (pass.groups !== undefined) {
      // A count read out of a buffer names it by the buffer's handle, the same way a
      // binding does — the name the declaration gave the buffer lowered to its index.
      // A cover is the work along each axis in whole blocks of the entry point's
      // own size, so the block size is read off the source rather than copied.
      const workgroup = stages.get(pass.pipeline)!.workgroup;
      const groups = Array.isArray(pass.groups)
        ? (pass.groups.map((one, axis) => count(`axis ${axis} of the groups of "${pass.pipeline}"`, one)) as [
            number,
            number,
            number,
          ])
        : 'indirect' in pass.groups
          ? { indirect: buffer(nameIndex.get(pass.groups.indirect)!) }
          : coverOf(pass.pipeline, pass.groups.cover, workgroup);
      return { pipeline, groups, ...said };
    }
    // What a pass attaches, carrying only what the entry said: a clear value where
    // it named one, and nothing where it means the attachment is kept.
    const attaches: Pick<RenderPassSpec, 'colour' | 'depth'> = {
      ...(pass.colour
        ? {
            colour: pass.colour.map((one) => ({
              resource: texture(nameIndex.get(one.resource)!),
              ...(one.clear ? { clear: one.clear } : {}),
              ...(one.resolve ? { resolve: texture(nameIndex.get(one.resolve)!) } : {}),
            })),
          }
        : {}),
      ...(pass.depth
        ? {
            depth: {
              resource: texture(nameIndex.get(pass.depth.resource)!),
              ...(pass.depth.clear !== undefined ? { clear: pass.depth.clear } : {}),
              ...(pass.depth.stencilClear !== undefined ? { stencilClear: pass.depth.stencilClear } : {}),
            },
          }
        : {}),
    };
    // A pass reading its counts out of a buffer carries the buffer alone, since
    // every number the card needs is in there and an instance count beside it
    // would be a second answer to the same question.
    if (pass.indirect !== undefined) {
      return { pipeline, draws: [{ indirect: buffer(nameIndex.get(pass.indirect)!) }], ...attaches, ...said };
    }
    // A pass slicing a per-draw buffer draws its geometry once per record, each
    // draw naming the byte offset of its slice (§8). One draw per offset, each a
    // single instance, so the record — not the copy number — is what one draw
    // reads of its own.
    const corners =
      pass.vertices === undefined ? undefined : count(`the corners "${pass.vertex}" places`, pass.vertices);
    const copies =
      pass.instances === undefined ? undefined : count(`the instances of "${pass.pipeline}"`, pass.instances);
    if (pass.perDraw !== undefined) {
      return {
        pipeline,
        draws: pass.perDraw.offsets.map((offset) =>
          corners !== undefined ? { vertices: corners, perDraw: offset } : { instances: 1, perDraw: offset }
        ),
        ...attaches,
        ...said,
      };
    }
    // How many vertices a drawn pass covers is the buffer's, so the pass carries
    // the instance count alone and the count of vertices stays where the bytes are.
    if (pass.geometry !== undefined) {
      return { pipeline, draws: [{ instances: copies ?? ONE_INSTANCE }], ...attaches, ...said };
    }
    // A vertex stage with no geometry places as many corners as the pass says, as
    // many times over as it asks, and the instance index is how each copy finds
    // its own record.
    if (corners !== undefined) {
      return {
        pipeline,
        draws: [{ vertices: corners, ...(copies !== undefined ? { instances: copies } : {}) }],
        ...attaches,
        ...said,
      };
    }
    return { pipeline, draws: [{ vertices: FULLSCREEN_VERTICES }], ...attaches, ...said };
  });

  const repeat = declared.repeat?.map(({ from, to, count: times }): PassRepeat => {
    const round = `the times passes ${from} to ${to} go round`;
    // A count is one or more everywhere else, and a run may be fed none or start with none.
    // So a plain number goes to the rule about runs, which says what each may be.
    const read = (what: string, written: DeclaredCount) => (typeof written === 'number' ? written : count(what, written));
    if (typeof times !== 'object') return { from, to, count: read(round, times) };
    return {
      from,
      to,
      count: {
        uniform: times.uniform,
        max: read(`the most ${round}`, times.max),
        default: read(`${round} by default`, times.default),
      },
    };
  });
  if (repeat) repeats({ id, passes, repeat });

  return {
    authored: 'wgsl',
    resources,
    modules: hasCompute ? [{ name: WGSL_DOCUMENT, wgsl: '' }] : [],
    pipelines,
    passes,
    ...(declared.present !== undefined ? { present: texture(nameIndex.get(declared.present)!) } : {}),
    ...((declared.pairs ?? []).length > 0
      ? {
          swap: (declared.pairs ?? []).map((pair) => {
            const [read, write] = [nameIndex.get(pair.read)!, nameIndex.get(pair.write)!];
            return 'bytes' in pair
              ? ([buffer(read), buffer(write)] satisfies [BufferHandle, BufferHandle])
              : ([texture(read), texture(write)] satisfies [TextureHandle, TextureHandle]);
          }),
        }
      : {}),
    ...(repeat && repeat.length > 0 ? { repeat } : {}),
  };
}
