/**
 * Every rule about a graph that was once written out twice — once by the build
 * as it turned a source into a description, once by a backend as it drew the
 * frame that description became — held here in one pure function so the two can
 * no longer drift apart. Where a rule lived in two wordings the numbers could
 * disagree and only one of them be right; where it lives here it is one wording
 * a build refuses and a backend refuses by the same words.
 *
 * It reads the graph and nothing else: no device, no arena, no pipeline cache.
 * A frame that fails it is a frame that would draw the wrong picture or one the
 * card would refuse at a call with a message naming a size rather than the name
 * the description gave it, so it is stopped here first, before anything is built.
 *
 * This absorbs the whole of what `renderer/frame-rules.ts` was — the byte widths
 * a query resolves and the whole-words a storage buffer must be — per
 * the pre-0.3.0 queue's item 19. What is *not* here is a rule that only
 * ever had one home: the source-against-declaration checks the build alone can
 * make (a texture the source never samples, a binding no resource backs) stay in
 * the build, because a graph carries no source to check them against.
 */
import type { BufferResource, DrawSpec, FrameGraph, PassRepeat, RenderPipelineSpec, ResourceSpec, TextureResource } from './types.js';
import { isRenderPass, perDrawBinding, resourceOf, drawsCorners, drawsIndirectly, groupsIndirectly } from './types.js';
import type { BufferHandle, ModuleHandle, PipelineHandle, ResourceHandle, TextureHandle } from './handles.js';
import { indexOf } from './handles.js';
import { followsFrame, sizeKey } from './refs.js';

/** A dynamic offset into a uniform buffer is taken at this alignment on both
 * backends — WebGPU's default `minUniformBufferOffsetAlignment` and WebGL 2's
 * `UNIFORM_BUFFER_OFFSET_ALIGNMENT` — so a per-draw offset that is not a whole
 * number of these is refused here rather than at a card call that names a byte
 * count and neither the draw nor the buffer. */
const PER_DRAW_ALIGNMENT = 256;

/** How many bytes one query answer takes in the buffer a pass resolves it into.
 * A timestamp and an occlusion count are each this wide. */
const QUERY_BYTES = 8;

/** A timed pass writes a time at each end of itself, so it resolves two of them. */
const TIMED_QUERY_BYTES = 2 * QUERY_BYTES;

/** A visible pass counts the samples of its draw that got through, which is one
 * answer. */
const VISIBLE_QUERY_BYTES = QUERY_BYTES;

/**
 * Refuse a graph the card would draw wrong or reject obscurely. Throws naming the
 * index the description gave the offending piece; returns nothing when the graph
 * is sound.
 */
export function validate(graph: FrameGraph): void {
  const id = graph.id;

  // The handle safety net: every handle a frame carries must be in range and name
  // a member of the right list, and where a field wants a particular kind of
  // resource the resource its handle points at must be of that kind. The branded
  // handle types already catch a texture handle handed to a field wanting a buffer
  // one at compile time; this catches the two mistakes a brand cannot see — an
  // index past the end of the list, and a same-brand resource of the wrong kind —
  // turning what would be an `undefined` read deep in a backend into a loud throw
  // that names the offending index. It runs first, so every lookup below can trust
  // its handles resolve.
  const wantsResource = (handle: ResourceHandle, kind: ResourceSpec['kind'] | undefined, verb: string): void => {
    const resource = graph.resources[indexOf(handle)];
    if (resource === undefined) {
      throw new Error(`the frame for "${id}" ${verb} resource ${indexOf(handle)}, which it does not declare`);
    }
    if (kind !== undefined && resource.kind !== kind) {
      throw new Error(
        `the frame for "${id}" ${verb} resource ${indexOf(handle)}, which is a ${resource.kind} where a ${kind} was wanted`
      );
    }
  };
  const wantsPipeline = (handle: PipelineHandle, verb: string): void => {
    if (graph.pipelines[indexOf(handle)] === undefined) {
      throw new Error(`the frame for "${id}" ${verb} pipeline ${indexOf(handle)}, which it does not declare`);
    }
  };
  const wantsModule = (handle: ModuleHandle, verb: string): void => {
    if (graph.modules[indexOf(handle)] === undefined) {
      throw new Error(`the frame for "${id}" ${verb} module ${indexOf(handle)}, which it does not declare`);
    }
  };

  for (const resource of graph.resources) {
    if (resource.kind === 'vertices' && resource.indices !== undefined) {
      wantsResource(resource.indices, 'indices', 'orders vertices with');
    }
  }
  for (const spec of graph.pipelines) {
    for (const binding of spec.bindings) {
      wantsResource(binding.resource, undefined, 'binds');
      // A binding's own access narrows its buffer's and may not widen it: the
      // capability a write needs is read off the resource, so a binding writing a
      // buffer declared read-only would reach a device that cannot write one.
      if (binding.access !== undefined) {
        wantsResource(binding.resource, 'buffer', 'binds by its access');
        const held = graph.resources[indexOf(binding.resource)] as { access: 'read' | 'read-write' };
        if (binding.access === 'read-write' && held.access === 'read') {
          throw new Error(
            `the frame for "${id}" writes resource ${indexOf(binding.resource)} through binding ${binding.binding}, and it declares that buffer read-only`
          );
        }
      }
    }
    if (spec.kind === 'render') {
      // A render pipeline carries its own source (item 99) rather than a
      // `ModuleHandle` into a shared pool, so there is no dangling module index to
      // check — the source is the pipeline's own by construction.
      if (spec.geometry !== undefined) wantsResource(spec.geometry, 'vertices', 'draws geometry from');
    } else {
      wantsModule(spec.compute.module, 'runs a compute stage from');
    }
  }
  for (const pass of graph.passes) {
    wantsPipeline(pass.pipeline, 'runs');
    if (pass.timed !== undefined) wantsResource(pass.timed, 'buffer', 'times into');
    if (isRenderPass(pass)) {
      if (pass.visible !== undefined) wantsResource(pass.visible, 'buffer', 'counts samples into');
      if (pass.depth !== undefined) wantsResource(pass.depth.resource, 'texture', 'keeps depth in');
      for (const attachment of pass.colour ?? []) {
        wantsResource(attachment.resource, 'texture', 'writes colour into');
        if (attachment.resolve !== undefined) wantsResource(attachment.resolve, 'texture', 'resolves colour into');
      }
      for (const draw of pass.draws) {
        if (drawsIndirectly(draw)) wantsResource(draw.indirect, 'buffer', 'draws from');
      }
    } else if (groupsIndirectly(pass.groups)) {
      wantsResource(pass.groups.indirect, 'buffer', 'dispatches from');
    }
  }
  if (graph.present !== undefined) wantsResource(graph.present, 'texture', 'presents');
  for (const [one, other] of graph.swap ?? []) {
    for (const half of [one, other]) wantsResource(half, undefined, 'swaps');
  }

  // The depth and stencil state a pipeline compiles in has to agree with the
  // format of the attachment its pass keeps it in: the card takes the state when
  // the pipeline is made and the format when the pass is opened, and it reports a
  // disagreement between the two against whichever call arrived second, naming
  // neither the pipeline nor the attachment. So both halves are checked here,
  // against the pipeline's own declared format, before either reaches the card.
  for (const [index, spec] of graph.pipelines.entries()) {
    if (spec.kind !== 'render' || !spec.depth) continue;
    const tested = spec.depth;
    const keepsStencil = tested.format.includes('stencil');
    if (keepsStencil && tested.stencil === undefined) {
      throw new Error(
        `the pass on pipeline ${index} keeps a stencil in ${tested.format} and its pipeline says nothing about the mask`
      );
    }
    if (!keepsStencil && tested.stencil !== undefined) {
      throw new Error(`the pass on pipeline ${index} masks with a stencil and keeps its depth as ${tested.format}`);
    }
    const keepsDepth = tested.format.startsWith('depth');
    if (!keepsDepth && tested.compare !== undefined) {
      throw new Error(`the pass on pipeline ${index} tests depth and keeps it as ${tested.format}, which keeps none`);
    }
    if (keepsDepth && tested.compare === undefined) {
      throw new Error(`the pass on pipeline ${index} keeps depth as ${tested.format} and tests none of it`);
    }
  }

  // Every attachment of one pass keeps the same number of samples a pixel, and it
  // is the count the pipeline was built at. The card takes that count twice — once
  // on the pipeline and once on each attachment — and reports a disagreement
  // against whichever call arrived second, naming neither the pass nor the
  // description; a WebGL 2 driver reports it later still, as
  // `FRAMEBUFFER_INCOMPLETE_MULTISAMPLE` when the framebuffer is checked, which
  // names nothing at all. Three devices were read on 2026-09-14 and all three
  // refuse a four-sample colour beside a single-sample depth, which is what makes
  // this a rule about a description rather than a capability: there is no device
  // for a capability to be had on (item 21, and `docs/DEVICES.md` carries the
  // reading).
  //
  // **It was written in two places and neither was here** (item 21 step 1, which is
  // item 4's move made again). `submit/plan.ts` held it twice, once for the colour
  // attachments and once for the depth, and that file is reached from the WebGPU
  // backend alone; the WebGL 2 backend planned its own passes and stated the same
  // rule as a capability — "tests depth against the multisample target resource N,
  // which this backend does not" — so one description was refused in two wordings
  // on two paths, and a caller comparing the two would have read a device
  // difference where there is none. One wording refuses it for both now.
  //
  // The declaration tier above keeps a rule of its own and it is not this one:
  // `declare/declared.ts` compares a pass's attachments *against each other*,
  // because there the pipeline's count is derived from them and has nothing
  // independent to be compared against. Here the pipeline carries its own count, so
  // each attachment is held to that.
  for (const pass of graph.passes) {
    if (!isRenderPass(pass)) continue;
    const pipe = indexOf(pass.pipeline);
    const spec = graph.pipelines[pipe];
    if (!spec || spec.kind !== 'render') continue; // a pass naming neither is caught above
    const drawn = spec.samples ?? 1;
    const attached = [...(pass.colour ?? []).map((one) => one.resource), ...(pass.depth ? [pass.depth.resource] : [])];
    for (const handle of attached) {
      const resource = resourceOf(graph, handle);
      if (!resource || resource.kind !== 'texture') continue; // the handle safety net above named it
      if ((resource.samples ?? 1) !== drawn) {
        throw new Error(
          `the pass on pipeline ${pipe} draws ${drawn} samples a pixel and attaches resource ${indexOf(handle)}, which keeps ${resource.samples ?? 1}`
        );
      }
    }
  }

  // Which buffers a query resolves into, and how many bytes each resolve writes:
  // two answers for the pair of times a pass is opened and closed at, and one for
  // the samples a draw got through. A buffer named by two queries is refused,
  // because a resolve writes from the start of the buffer and the second would
  // land on top of the first.
  const resolves = new Map<number, number>();
  for (const pass of graph.passes) {
    const answers: [BufferHandle | undefined, number][] = [
      [pass.timed, TIMED_QUERY_BYTES],
      [isRenderPass(pass) ? pass.visible : undefined, VISIBLE_QUERY_BYTES],
    ];
    for (const [handle, bytes] of answers) {
      if (handle === undefined) continue;
      const index = indexOf(handle);
      if (resolves.has(index)) {
        throw new Error(`the frame for "${id}" resolves more than one query into buffer ${index}`);
      }
      resolves.set(index, bytes);
    }
  }

  for (const [index, resource] of graph.resources.entries()) {
    if (resource.kind !== 'buffer') continue;
    // A storage buffer is read four bytes at a time, so its size is a positive
    // whole number of those words. The card refuses any other over a binding size
    // that names neither the buffer nor the description, so both a build and a
    // backend refuse it first and in the same words.
    if (resource.bytes <= 0 || resource.bytes % 4 !== 0) {
      throw new Error(
        `the frame for "${id}" gives buffer ${index} ${resource.bytes} bytes, which is no whole number of four-byte words`
      );
    }
    // A buffer a query resolves into is refused where it is shorter than the
    // answer, because the card writes from the start of it and reports a resolve
    // running past the end with a message about a size that names neither the
    // query nor the pass that asked for it.
    const resolved = resolves.get(index);
    if (resolved !== undefined && resource.bytes < resolved) {
      throw new Error(
        `the frame for "${id}" resolves ${resolved} bytes of query into buffer ${index}, which holds ${resource.bytes}`
      );
    }
  }

  // Which draw form a pass may use, decided by whether its pipeline names geometry.
  //
  // `DrawSpec` reads as three interchangeable shapes and they are not: `{ vertices }`
  // is the backend's own corners, `{ instances }` is the geometry the pipeline names
  // drawn that many times over, and the count of vertices in that second case is the
  // resource's. So each form belongs to one kind of pipeline, and the pairing the
  // type allows but nothing meant is a frame that draws nothing or draws wrong.
  //
  // **Neither rule is new and that is the finding** (item 10). The first was refused
  // by WebGL 2 alone — "mixes its own corners into the geometry" — and WebGPU refused
  // it not at all, so a description that drew on one backend was thrown out of the
  // other and `resolve` and `cost` passed it either way. The second was refused
  // twice, by `submit/plan.ts` for WebGPU and by `gpu/webgl2.ts` for WebGL 2, in two
  // different sentences for one rule. Both are stated here once, in words that name
  // neither backend, and what is left in the two backends are unreachable backstops.
  //
  // **What did not move with them.** WebGL 2's second throw covers an indirect draw
  // on a geometry-less pipeline as well, and that half is a capability refusal rather
  // than a shape rule: `drawIndirect` reads its vertex count out of the buffer, so it
  // is a description WebGPU draws correctly and WebGL 2 has no call for. It stays in
  // that backend with the capability it names.
  for (const pass of graph.passes) {
    if (!isRenderPass(pass)) continue;
    const pipeline = indexOf(pass.pipeline);
    const spec = graph.pipelines[pipeline];
    if (!spec || spec.kind !== 'render') continue;
    const namesGeometry = spec.geometry !== undefined;
    for (const draw of pass.draws) {
      // A pipeline reading a vertex buffer, drawn by the one form that never binds
      // one. The card refuses this after the fact and names neither the draw nor the
      // pipeline — "Vertex buffer slot 0 required by [RenderPipeline (unlabeled)] was
      // not set" — and `cost` costs it as a draw that happens, so a caller holding
      // both pure readings has no way to know the frame cannot draw.
      if (namesGeometry && drawsCorners(draw)) {
        throw new Error(
          `the pass on pipeline ${pipeline} draws ${draw.vertices} corners of its own and its pipeline reads geometry from resource ${indexOf(spec.geometry!)}`
        );
      }
      // The other way round: a draw naming instances alone, on a pipeline with no
      // geometry to instance. There is no count of vertices anywhere — the form
      // leaves it to the resource and the pipeline names no resource — so the
      // executor reaches none of its three arms and the draw is silently skipped.
      //
      // **The wording is `submit/plan.ts`'s own**, kept rather than replaced. That
      // rule was already written twice — there for WebGPU and in `gpu/webgl2.ts` in
      // different words for WebGL 2 — so this is a move of the better-worded of the
      // two rather than a third sentence for one rule, and the test that held it
      // still holds it here.
      if (!namesGeometry && !drawsCorners(draw) && !drawsIndirectly(draw)) {
        throw new Error(`the pass on pipeline ${pipeline} draws its pipeline's geometry and that pipeline reads none`);
      }
      ranged(graph, pipeline, spec, draw);
    }
  }

  // A draw reaching one slice of a per-draw buffer names the byte offset of its
  // record, and the card takes that offset only at a fixed alignment. So every
  // per-draw offset is checked here — a build and a backend refuse it in the same
  // words — rather than reaching a `setBindGroup` or `bindBufferRange` that names
  // the byte count alone. Which binding a pass's draws slice, and how wide one
  // record is, is the pipeline's; the offset is the draw's.
  // A scissor rectangle has to be a rectangle, checked here for the half of the rule
  // this function can see.
  //
  // **The half it cannot see is whether the rectangle fits the attachment**, and that
  // is deliberate rather than missed: a frame's textures may be `{ scale: 1 }`, so a
  // graph in hand has no pixel size to hold a rectangle against and only gains one
  // when a frame is resolved at a width and a height. Both backends are given the
  // resolved size and clamp there. What is checkable without a size is that the
  // numbers describe a region at all, and every one of these is a rectangle the card
  // refuses with a message naming neither the pass nor the frame.
  for (const pass of graph.passes) {
    if (!isRenderPass(pass) || pass.scissor === undefined) continue;
    const { x, y, width, height } = pass.scissor;
    const pipeline = indexOf(pass.pipeline);
    for (const [name, value] of [
      ['x', x],
      ['y', y],
      ['width', width],
      ['height', height],
    ] as const) {
      if (!Number.isInteger(value)) {
        throw new Error(
          `the frame for "${id}" scissors the pass on pipeline ${pipeline} to a ${name} of ${value}, which is no whole number of pixels`
        );
      }
    }
    if (x < 0 || y < 0) {
      throw new Error(
        `the frame for "${id}" scissors the pass on pipeline ${pipeline} to a corner at ${x},${y}, which is outside its own attachment`
      );
    }
    // Zero is refused rather than treated as "draw nothing", because a pass that
    // writes no pixels is written by leaving the pass out, and an accidental zero —
    // a width worked out from a size that came back undefined — is otherwise a frame
    // that draws nothing and reports nothing.
    if (width <= 0 || height <= 0) {
      throw new Error(
        `the frame for "${id}" scissors the pass on pipeline ${pipeline} to ${width}x${height}, and a pass that may write nothing is a pass left out`
      );
    }
  }

  for (const pass of graph.passes) {
    if (!isRenderPass(pass)) continue;
    const pipeline = indexOf(pass.pipeline);
    const spec = graph.pipelines[pipeline];
    if (!spec) continue; // A pass naming no pipeline is caught where the plan is read.
    const slice = perDrawBinding(spec);
    for (const draw of pass.draws) {
      if (draw.perDraw === undefined) continue;
      // An offset with no per-draw binding to land in is a draw slicing a buffer
      // the pipeline binds whole, which draws every record the same and is wrong.
      if (!slice) {
        throw new Error(
          `the pass on pipeline ${pipeline} gives a draw a per-draw offset of ${draw.perDraw} and its pipeline binds no per-draw slice`
        );
      }
      if (draw.perDraw % PER_DRAW_ALIGNMENT !== 0) {
        throw new Error(
          `the pass on pipeline ${pipeline} reads a per-draw slice at offset ${draw.perDraw}, which is no whole number of ${PER_DRAW_ALIGNMENT} bytes`
        );
      }
      const resource = resourceOf(graph, slice.resource);
      if (!resource || resource.kind !== 'buffer') {
        throw new Error(
          `the pass on pipeline ${pipeline} reads a per-draw slice from resource ${indexOf(slice.resource)}, which is no buffer it declares`
        );
      }
      if (draw.perDraw + slice.perDraw!.size > resource.bytes) {
        throw new Error(
          `the pass on pipeline ${pipeline} reads ${slice.perDraw!.size} bytes of per-draw slice at offset ${draw.perDraw} from resource ${indexOf(slice.resource)}, which holds ${resource.bytes}`
        );
      }
    }
  }

  // What each texture is comes before what a pass does with it, so a texture that could
  // never be what it says is named for that and not for the pass that attaches it.
  shapes(graph);
  pairs(graph);
  repeats(graph);
  attachments(graph);
}

/**
 * A range a draw names is inside the geometry it is drawn from (item 33 step 3).
 *
 * Past the end, WebGPU refuses the frame naming neither the pass nor the geometry, and
 * WebGL 2 draws nothing and raises an error a caller has to go and ask for. A range on a form that has no geometry is
 * refused as well, since neither backend would look at it and the whole would be drawn.
 */
function ranged(graph: FrameGraph, pipeline: number, spec: RenderPipelineSpec, draw: DrawSpec): void {
  if (!('range' in draw) || draw.range === undefined) return;
  const { first, count } = draw.range;
  const said = `the pass on pipeline ${pipeline} draws ${count} from ${first}`;
  const geometry = spec.geometry === undefined ? undefined : resourceOf(graph, spec.geometry);
  if (drawsCorners(draw) || drawsIndirectly(draw) || geometry?.kind !== 'vertices') {
    throw new Error(`${said} of geometry, and that draw takes its count from somewhere else`);
  }
  if (!Number.isInteger(first) || first < 0 || !Number.isInteger(count) || count < 1) {
    throw new Error(`${said}, where a whole number from 1 is wanted, counted from 0`);
  }
  const ordered = geometry.indices === undefined ? undefined : resourceOf(graph, geometry.indices);
  const [holds, what] = ordered?.kind === 'indices' ? [ordered.count, 'indices'] : [geometry.count, 'vertices'];
  if (first + count > holds) throw new Error(`${said}, and its geometry holds ${holds} ${what}`);
}

/**
 * What a run of repeated passes may be (item 26 step 1).
 *
 * A fixed count of 0 is refused, since a run that never happens is passes left out. A
 * count read from the feed may be 0, which is how a pass runs on some frames and not on
 * others. `declaredFrame` asks this too, so a run is refused where it is written.
 */
export function repeats(graph: Pick<FrameGraph, 'id' | 'passes' | 'repeat'>): void {
  const held: PassRepeat[] = [];
  for (const run of graph.repeat ?? []) {
    const { from, to, count } = run;
    const said = `the frame for "${graph.id}" repeats passes ${from} to ${to}`;
    if (![from, to].every((index) => Number.isInteger(index) && index >= 0 && index < graph.passes.length)) {
      throw new Error(`${said}, and it has ${graph.passes.length} passes, counted from 0`);
    }
    if (to < from) throw new Error(`${said}, which ends before it starts`);
    const other = held.find((one) => from <= one.to && one.from <= to);
    if (other) throw new Error(`${said} and passes ${other.from} to ${other.to}, which overlap`);
    held.push(run);

    const whole = (what: string, value: number, least: number) => {
      if (!Number.isInteger(value) || value < least) {
        throw new Error(`${said} ${what} ${value} times, where a whole number from ${least} is wanted`);
      }
    };
    if (typeof count === 'number') {
      whole('exactly', count, 1);
      continue;
    }
    whole('at most', count.max, 1);
    whole('by default', count.default, 0);
    if (count.default > count.max) {
      throw new Error(`${said} ${count.default} times by default, which is over its max of ${count.max}`);
    }
  }
}

/**
 * What two resources that trade places may be (item 25 step 1).
 *
 * The WebGPU backend held the one rule there was, that the halves are one shape. The
 * rest reached a card: a texture paired with itself is read while it is written, and one
 * in two pairs trades with whichever was listed last.
 *
 * **Halves may declare different uses.** The item planned to refuse that, and item 30
 * had just made it draw: a half is made with the uses of both, so nothing a card refuses
 * is left, and a frame drawing today would have stopped. **To reverse**: compare `use`
 * beside the shape, and drop the union in each backend.
 */
function pairs(graph: FrameGraph): void {
  const id = graph.id;
  const traded = new Set<number>();
  for (const pair of graph.swap ?? []) {
    const [one, other] = pair.map(indexOf) as [number, number];
    if (one === other) throw new Error(`the frame for "${id}" swaps resource ${one} with itself`);
    for (const index of [one, other]) {
      if (traded.has(index)) throw new Error(`the frame for "${id}" swaps resource ${index} in two pairs`);
      traded.add(index);
    }
    const [first, second] = [graph.resources[one]!, graph.resources[other]!];
    if (first.kind === 'buffer' && second.kind === 'buffer') {
      tradedBuffers(graph, one, other);
      continue;
    }
    if (first.kind !== 'texture' || second.kind !== 'texture') {
      throw new Error(
        `the frame for "${id}" swaps resource ${one}, which is a ${first.kind}, and resource ${other}, which is a ${second.kind}, and a pair is two textures or two buffers`
      );
    }
    // Either half may be the one a pass writes or the picture is copied out of, so a
    // difference would show on every other frame and not on the first.
    const shape = (half: TextureResource) => `${sizeKey(half.size)} ${half.format} ${half.samples ?? 1}`;
    if (shape(first) !== shape(second)) {
      throw new Error(`the frame for "${id}" swaps resource ${one} and resource ${other}, which are not the same texture`);
    }
    // A pass names one texture to test against and neither backend turns it, so the
    // pair would stand still and say nothing.
    if (first.format.startsWith('depth') || first.format.startsWith('stencil')) {
      throw new Error(`the frame for "${id}" swaps resource ${one} and resource ${other}, which are ${first.format}, and depth does not swap`);
    }
  }
}

/**
 * What two buffers that trade places may be (item 25 step 3).
 *
 * Both are read and written, since a pair nothing writes never changes. Neither has first
 * contents: new contents are written to a buffer by its index, and after an odd number
 * of frames that index is the other half. **To reverse that one**: have `refill` ask
 * which turn it is. And neither is one the card reaches outside a binding. A query's
 * answers and an indirect count are named by the pass, which neither backend turns, and a
 * per-draw slice is records the page wrote.
 */
function tradedBuffers(graph: FrameGraph, one: number, other: number): void {
  const said = `the frame for "${graph.id}" swaps buffer ${one} and buffer ${other}`;
  const halves = [one, other].map((index) => ({ index, spec: graph.resources[index] as BufferResource }));
  if (halves[0]!.spec.bytes !== halves[1]!.spec.bytes) throw new Error(`${said}, which are not the same length`);
  for (const { index, spec } of halves) {
    if (spec.access !== 'read-write') throw new Error(`${said}, and declares buffer ${index} read-only, so nothing could change it`);
    if (spec.data || spec.source) throw new Error(`${said}, and gives buffer ${index} contents of its own`);
  }
  const names = (handle: ResourceHandle | undefined) => handle !== undefined && [one, other].includes(indexOf(handle));
  for (const pass of graph.passes) {
    if (names(pass.timed)) throw new Error(`${said}, and a pass writes its times into one of them`);
    if (isRenderPass(pass) && names(pass.visible)) throw new Error(`${said}, and a pass counts samples into one of them`);
    const counts = isRenderPass(pass)
      ? pass.draws.filter(drawsIndirectly).map((draw) => draw.indirect)
      : groupsIndirectly(pass.groups)
        ? [pass.groups.indirect]
        : [];
    if (counts.some(names)) throw new Error(`${said}, and a pass reads its counts from one of them`);
  }
  if (graph.pipelines.some((spec) => names(perDrawBinding(spec)?.resource))) {
    throw new Error(`${said}, and a pipeline reads one of them a slice a draw`);
  }
}

/**
 * What a pass attaches against what its pipeline says it writes and tests (item 31
 * step 2).
 *
 * These stood in `submit/plan.ts`, which only the WebGPU backend reaches. WebGL 2 held
 * four of them in wordings of its own and the rest not at all, so one description was
 * refused on one backend and drawn on the other. The passes are read in order, because
 * keeping an attachment is sound only where something earlier in the frame wrote it.
 *
 * **To reverse**, move the function back beside `planFramePasses`. **What would change
 * the answer** is a rule here that one backend could draw past, which would make it a
 * capability and `refusal`'s to name.
 */
function attachments(graph: FrameGraph): void {
  const id = graph.id;
  const textureOf = (handle: TextureHandle) => resourceOf(graph, handle) as TextureResource;
  // What an earlier pass of this frame has written, which is what separates a pass
  // keeping the picture so far from one keeping whatever the frame before it left.
  //
  // Each is held with the run that wrote it, where the feed may skip that run (item 26).
  // Such a run may write nothing this frame, so a pass outside it cannot count on it.
  const filled = new Map<number, PassRepeat | undefined>();
  const skippable = (graph.repeat ?? []).filter((run) => typeof run.count !== 'number');

  for (const [order, pass] of graph.passes.entries()) {
    const within = skippable.find((run) => run.from <= order && order <= run.to);
    const fill = (index: number) => {
      if (!filled.has(index) || filled.get(index) !== undefined) filled.set(index, within);
    };
    /** Why a pass may not keep what a resource holds, or undefined where it may. */
    const unwritten = (index: number): string | undefined => {
      if (!filled.has(index)) return 'which no earlier pass wrote';
      const run = filled.get(index);
      return run === undefined || run === within ? undefined : 'which only passes the feed may skip wrote';
    };
    const pipe = indexOf(pass.pipeline);
    const spec = graph.pipelines[pipe]!;
    // The kind of pass is the pipeline's. A draw count means nothing to a compute
    // pipeline and a dispatch means nothing to a render one.
    if (isRenderPass(pass) !== (spec.kind === 'render')) {
      throw new Error(`the pass on pipeline ${pipe} asks for the other kind of work than the pipeline does`);
    }
    if (!isRenderPass(pass) || spec.kind !== 'render') continue;

    const tested = spec.depth;
    if (!pass.depth && tested) {
      throw new Error(`the pass on pipeline ${pipe} tests depth and attaches nothing to keep it in`);
    }
    if (pass.depth) {
      const at = indexOf(pass.depth.resource);
      if (!tested) {
        throw new Error(`the pass on pipeline ${pipe} keeps depth in resource ${at} and its pipeline tests none`);
      }
      const resource = textureOf(pass.depth.resource);
      // The card takes the state when the pipeline is made and the format when the pass
      // is opened, and reports a disagreement against whichever arrived second.
      if (resource.format !== tested.format) {
        throw new Error(
          `the pass on pipeline ${pipe} tests depth as ${tested.format} and keeps it in resource ${at}, which is ${resource.format}`
        );
      }
      const keepsDepth = tested.format.startsWith('depth');
      const keepsStencil = tested.format.includes('stencil');
      // This one was WebGL 2's alone, and WebGPU left it to the card.
      if (!keepsDepth && !keepsStencil) {
        throw new Error(
          `the frame for "${id}" tests against resource ${at}, which is ${resource.format} and keeps no depth or stencil`
        );
      }
      // A texture that never asked to be an attachment has no flag for it, and the card
      // refuses the pass over a usage rather than over the texture.
      if (!resource.use.includes('attachment')) {
        throw new Error(`the frame for "${id}" keeps depth in resource ${at}, which is no attachment it declares`);
      }
      // An attachment with no clear value keeps what is in it, which is what a second
      // surface tested against the first needs. Keeping what no earlier pass wrote is a
      // frame reading its own last one, and a pair of textures exists for that.
      if (keepsDepth && pass.depth.clear === undefined && unwritten(at)) {
        throw new Error(`the pass on pipeline ${pipe} keeps the depth in resource ${at}, ${unwritten(at)}`);
      }
      if (keepsStencil && pass.depth.stencilClear === undefined && unwritten(at)) {
        throw new Error(`the pass on pipeline ${pipe} keeps the mask in resource ${at}, ${unwritten(at)}`);
      }
    }

    const written = spec.targets;
    if (!pass.colour) {
      if (written) throw new Error(`the pass on pipeline ${pipe} writes ${written.length} colours and attaches none`);
      // The frame the reader sees keeps one sample of each pixel, so there is nothing
      // for a pass drawing into it to average and no texture to average it into.
      if (spec.samples) {
        throw new Error(`the pass on pipeline ${pipe} draws ${spec.samples} samples a pixel into the frame`);
      }
    } else {
      if (!written) {
        throw new Error(
          `the pass on pipeline ${pipe} attaches ${pass.colour.length} textures and its pipeline writes the frame`
        );
      }
      if (written.length !== pass.colour.length) {
        throw new Error(
          `the pass on pipeline ${pipe} writes ${written.length} colours and attaches ${pass.colour.length} textures`
        );
      }
      for (const [index, attachment] of pass.colour.entries()) {
        const src = indexOf(attachment.resource);
        const resource = textureOf(attachment.resource);
        const format = written[index]!.format;
        if (resource.format !== format) {
          throw new Error(
            `the pass on pipeline ${pipe} writes colour ${index} as ${format} into resource ${src}, which is ${resource.format}`
          );
        }
        if (!resource.use.includes('attachment')) {
          throw new Error(`the frame for "${id}" writes colour into resource ${src}, which is no attachment it declares`);
        }
        if (attachment.clear === undefined && unwritten(src)) {
          throw new Error(`the pass on pipeline ${pipe} keeps the colour in resource ${src}, ${unwritten(src)}`);
        }
        averaged(graph, pipe, attachment, resource);
      }
    }

    if (pass.depth) fill(indexOf(pass.depth.resource));
    for (const attachment of pass.colour ?? []) {
      fill(indexOf(attachment.resource));
      // An average is a write. Leaving it out refused a pass drawing over a picture
      // the pass before it had averaged.
      if (attachment.resolve !== undefined) fill(indexOf(attachment.resolve));
    }
  }
}

/** Where the samples of one attachment are averaged, which is a texture of the same size
 * and format keeping one sample of each pixel. An attachment keeping several has to name
 * one, since nothing can read the attachment itself. */
function averaged(
  graph: FrameGraph,
  pipe: number,
  attachment: { resource: TextureHandle; resolve?: TextureHandle },
  from: TextureResource
): void {
  const src = indexOf(attachment.resource);
  if (attachment.resolve === undefined) {
    if (from.samples === undefined) return;
    throw new Error(`the pass on pipeline ${pipe} keeps several samples a pixel in resource ${src} and averages them nowhere`);
  }
  const dst = indexOf(attachment.resolve);
  if (from.samples === undefined) {
    throw new Error(
      `the pass on pipeline ${pipe} averages resource ${src} into resource ${dst} and it keeps one sample a pixel`
    );
  }
  const into = resourceOf(graph, attachment.resolve) as TextureResource;
  if (!into.use.includes('attachment')) {
    throw new Error(
      `the frame for "${graph.id}" averages resource ${src} into resource ${dst}, which is no attachment it declares`
    );
  }
  // Averaging reads the samples of the pixel underneath it, so the two are one shape and
  // one format, and what an average lands in keeps one sample.
  const shape = (texture: TextureResource) => `${sizeKey(texture.size)} ${texture.format}`;
  if (into.samples !== undefined || shape(into) !== shape(from)) {
    throw new Error(
      `the pass on pipeline ${pipe} averages resource ${src} into resource ${dst}, which is not the same picture keeping one sample`
    );
  }
}

/**
 * What a declared texture may and may not be, in one wording (item 4).
 *
 * **These six were written once in each backend and two of them had already
 * drifted.** Five appeared in both, in near enough the same sentence that the drift
 * was unreadable rather than obvious; the sixth — a ladder over a texture with no
 * contents to build it from — was in WebGL 2 alone, so a WebGPU frame asking for one
 * was built rather than refused. A seventh, that the shown resource is a texture the
 * frame declares, turned out to be here already and is discussed below. The two that had drifted both
 * turned on what *contents* means, settled at this item's step 1: `data` or
 * `source`, because a description is refused for what it says and not for how far
 * its fetch has got. `graph/types.ts` says the build writes `source`, the address
 * the first contents come from, and the runtime fills `data`, the bytes that came
 * back, so a description in hand before its fetch carries the first alone — and
 * reading `data` alone made the same description refused after its fetch and drawn
 * before it.
 *
 * **Where a predicate differed, the broader one is here**, because each of the two
 * was a narrowing of the same rule rather than a different rule. A ladder is refused
 * over a texture a pass writes, and WebGPU counted a storage texture among those
 * where WebGL 2 counted only an attachment: a storage texture is written every
 * frame, so a ladder over one is as stale as a ladder over an attachment, and WebGL
 * 2's narrower form was unreachable there rather than deliberate — that backend
 * refuses a storage texture outright for want of compute. A multisample texture is
 * refused to a shader, and the same pair applies for the same reason.
 *
 * **What did not move, and why each stayed.** WebGL 2's refusal of a *multisampled
 * depth* says "this backend keeps one" in its own words and means it: WebGPU draws a
 * multisampled depth attachment, so that is a capability answer belonging to the
 * backend that lacks it rather than a rule about a description. A texture declared
 * in a depth format being a renderbuffer rather than a colour texture is the same
 * shape of thing. Neither is a rule two backends could disagree about, which is what
 * this file is for.
 *
 * A rule here fires before either backend builds anything: the WebGL 2 path calls
 * `validate` directly and the WebGPU path reaches it through `submit/plan.ts`, so
 * one wording refuses one description on both cards.
 */
function shapes(graph: FrameGraph): void {
  const id = graph.id;
  const textures: { index: number; texture: TextureResource }[] = [];
  graph.resources.forEach((resource, index) => {
    if (resource.kind === 'texture') textures.push({ index, texture: resource });
  });

  // **That the shown resource is a texture the frame declares is not checked here**,
  // and finding out why changed what this item moved. Both backends refused it in
  // their own words — "shows a resource N it does not declare" in one and "shows
  // resource N it does not declare" in the other — and the handle safety net at the
  // top of `validate` had been refusing it all along as `presents resource N, which
  // it does not declare`, covering the undeclared index and the declared-but-not-a-
  // texture case in one sentence. So that rule had three homes and one of them was
  // already the right one: the two backend copies are deleted rather than moved, and
  // this item moves six rules and not seven.
  const shownIndex = graph.present === undefined ? undefined : indexOf(graph.present);

  for (const { index, texture } of textures) {
    // A ladder is generated off resident contents (item 50): the card averages every
    // level below the first through `generateMipmap` or its WebGPU equivalent. A
    // ladder over a texture a pass writes would be the levels of whatever was in it
    // when it was built, so every frame after the first would read a ladder of a
    // picture that is gone — right for one frame and wrong thereafter, which is
    // worse than refused.
    if (texture.mips && (texture.use.includes('storage') || texture.use.includes('attachment'))) {
      throw new Error(`the frame for "${id}" gives resource ${index} a ladder and writes it every frame`);
    }
    // And a ladder over a texture with no contents at all has nothing to average.
    // This was WebGL 2's alone until item 4 moved it, so WebGPU built the levels of
    // an empty texture and reported nothing.
    if (texture.mips && !texture.data && !texture.source) {
      throw new Error(`the frame for "${id}" gives resource ${index} a ladder and no contents to build it from`);
    }

    // A texture keeping several samples of a pixel is an attachment a pass writes —
    // a colour averaged into a resolve target (item 80), or the depth tested beside
    // it (item 21) — and the narrowest kind there is, so everything else is closed to
    // it: nothing writes bytes into one from outside, nothing copies out of one, and
    // a shader reads one only through a binding declared as multisampled, which no
    // source here has. Each of these is a call a card refuses over a usage flag or a
    // copy size rather than over the name the description gave it. **None of them is
    // about which half of the framebuffer it is**, which is why the depth joining the
    // multisample attachments needed no change here.
    if (texture.samples !== undefined) {
      if (texture.data || texture.source) {
        throw new Error(`the frame for "${id}" gives resource ${index} contents and several samples a pixel`);
      }
      if (texture.use.includes('sample') || texture.use.includes('storage')) {
        throw new Error(`the frame for "${id}" binds resource ${index}, which keeps several samples a pixel`);
      }
      if (index === shownIndex) {
        throw new Error(`the frame for "${id}" shows resource ${index}, which keeps several samples a pixel`);
      }
    }

    // The picture is copied onto the frame, and a copy neither scales nor converts. So
    // it is the frame's size and a format whose bytes mean the same (item 30). Without
    // this WebGPU refused the copy after the fact, or copied a corner of a larger
    // picture, and WebGL 2 stretched it.
    //
    // **A size in pixels is refused whatever it is**, though one equal to the canvas
    // would copy. A graph has no pixel size to compare it with, and such a frame stops
    // drawing at the first resize. A picture of a fixed size is drawn to the frame by a
    // pass that samples it. **To reverse**: let a fixed size through here and compare it
    // in each backend's draw. **What would change the answer**: a frame that carried its
    // own pixel size, which could then be compared here.
    if (index === shownIndex) {
      if (!('scale' in texture.size) || texture.size.scale !== 1) {
        throw new Error(
          `the frame for "${id}" shows resource ${index} at ${sizeKey(texture.size)}, and the picture is copied out so it has to be the frame's own size, { scale: 1 }`
        );
      }
      if (texture.format !== 'rgba8unorm' && texture.format !== 'rgba8unorm-srgb') {
        throw new Error(
          `the frame for "${id}" shows resource ${index}, which is ${texture.format}, and the picture is copied into a frame of rgba8unorm`
        );
      }
    }

    // Contents and the frame's own size are a contradiction: the contents are a
    // fixed-size image that arrives once, and a texture following the frame is thrown
    // away and remade on every resize. Left alone it uploads bytes of one size into a
    // texture of another, which a card reports as a copy out of range and no reader
    // would trace back to the description.
    if ((texture.data || texture.source) && followsFrame(texture.size)) {
      throw new Error(
        `the frame for "${id}" gives resource ${index} contents and the frame's own size, which is thrown away on a resize`
      );
    }
  }
}
