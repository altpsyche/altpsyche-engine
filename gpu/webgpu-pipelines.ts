/**
 * What a WebGPU frame is drawn with: its pipelines, the shader modules they are made of, and the bind groups
 * that hand each pipeline its resources (item 36 step 2).
 *
 * Modules and pipelines depend on nothing a program allocated, so a pipeline is kept in the
 * backend's cache and shared. A bind group holds the resources themselves and is the
 * program's own.
 */
import type {
  BindingSpec,
  FrameGraph,
  RenderStage,
  WgslRenderSource,
} from '../graph/types.js';
import { STENCIL_STATES, moduleOf, resourceOf } from '../graph/types.js';
import type { ModuleHandle, VertexHandle } from '../graph/handles.js';
import { indexOf } from '../graph/handles.js';
import { readsOf } from '../graph/refs.js';
import type { Turns } from '../graph/turns.js';
import type { DrawnGeometry } from '../submit/plan.js';
import { PipelineCache, pipelineStructureOf } from '../pipeline/cache.js';

/** What the pipeline cache holds for one structure: the compiled pipeline and the
 * group-0 layouts its bindings ask for, plus the bands those layouts were built
 * from. All three are the static lifetime — they depend on the pipeline's
 * structure and nothing a program allocates — so they are cached together and a
 * program builds its own bind groups against the layouts. */
export type CachedPipeline = {
  pipeline: GPURenderPipeline | GPUComputePipeline;
  layouts: GPUBindGroupLayout[];
  bands: BindingSpec[][];
  /** What the compiler said against each document it was made from, by its text, and null
   * for one that compiled. */
  said: Map<string, Promise<string | null>>;
};

/** Asked for rather than taking the browser's preferred format, so a frame read
 * back off this backend has its channels in the order WebGL hands them over and
 * the two can be compared byte for byte. The preferred format is the other order
 * on most machines. */
export const FORMAT: GPUTextureFormat = 'rgba8unorm';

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

/** One document the frame's pipelines run, and the name it goes by in this frame. */
interface FrameDocument {
  name: string;
  text: string;
}

/** Every document the frame's pipelines name, each text once.
 *
 * A pipeline finds a stage by the text it carries (item 99): a render pipeline has its two
 * stages' text on its own source and a compute pipeline names a `ModuleHandle`. The same
 * file feeding a frame's vertex and fragment stages is one text and so one module. */
function documentsOf(frame: FrameGraph): FrameDocument[] {
  const documents = new Map<string, FrameDocument>();
  const take = (name: string, text: string): void => {
    if (!documents.has(text)) documents.set(text, { name, text });
  };
  for (const spec of frame.pipelines) {
    if (spec.kind === 'compute') {
      const module = moduleOf(frame, spec.compute.module);
      if (module) take(module.name, (module as { wgsl: string }).wgsl);
      continue;
    }
    // The two stage texts ride the source pair; the fetch keys ride the pipeline
    // (item 103). A fullscreen pipeline names no vertex stage.
    const pair = (spec.source as WgslRenderSource).wgsl;
    if (spec.vertex) take(spec.vertex.document, pair.vertex);
    take(spec.fragment.document, pair.fragment);
  }
  return [...documents.values()];
}

/** Tells the caller what the compiler said of the documents a program runs, for one frame
 * it draws, and answers whether each was refused. */
export type CompilerSaid = (frame: FrameGraph, onRefused?: (message: string, frame: FrameGraph) => void) => Promise<boolean>[];

/** Tells the caller what the compiler said of each document, and answers whether it
 * refused each.
 *
 * Each module is asked about itself rather than the pipeline being asked: a pipeline made
 * from a module that did not compile is invalid, and every later call on it reports the
 * invalidity instead of the reason for it. With more than one document the message has to
 * say which, so the refusal is prefixed by the document's name.
 *
 * **What the compiler said is kept with the pipeline** (item 35 step 3), because a frame
 * whose pipeline is already held compiles nothing and still has to be told. Two frames
 * built before the first is refused share one broken pipeline, and the second would
 * otherwise hear of its draw and not of the line that is wrong. */
function reportDocuments(
  frame: FrameGraph,
  documents: FrameDocument[],
  held: CachedPipeline[],
  onRefused?: (message: string, frame: FrameGraph) => void
): Promise<boolean>[] {
  return documents.map(async ({ name, text }) => {
    const said = await held.find((one) => one.said.has(text))?.said.get(text);
    if (said) onRefused?.(documents.length > 1 ? `${name}: ${said}` : said, frame);
    return Boolean(said);
  });
}

/** The formats whose only sample type is `unfilterable-float` on a device without
 * `float32-filterable`, which are the three 32 bit float colour formats the
 * WebGPU specification lists under that feature. */
const UNFILTERABLE_UNLESS_FEATURE: ReadonlySet<GPUTextureFormat> = new Set<GPUTextureFormat>([
  'r32float',
  'rg32float',
  'rgba32float',
]);

/** One pipeline of the frame and what its bind groups are made against. */
export interface WiredPipeline {
  index: number;
  pipeline: GPURenderPipeline | GPUComputePipeline;
  layouts: GPUBindGroupLayout[];
  bands: BindingSpec[][];
}

/** The pipelines the frame names, each with the group-0 layout its own bindings
 * ask for. The layout is built from what the description says rather than
 * inferred, so two pipelines can share a resource without each inferring a layout
 * of its own, and the wired layouts are handed back so the bind groups can be
 * made against them. */
export function buildPipelines(
  device: GPUDevice,
  frame: FrameGraph,
  geometryOf: (handle: VertexHandle) => DrawnGeometry,
  fullscreen: GPUShaderModule,
  cache: PipelineCache<CachedPipeline>
): { pipelines: WiredPipeline[]; compiled: CompilerSaid } {
  const documents = documentsOf(frame);
  // The modules this build has compiled, by their text, so that two pipelines of one
  // frame sharing a document compile it once. **A module is made where a pipeline is**
  // (item 35 step 3): every document used to be compiled before the cache was asked, so a
  // pipeline already held still paid for its text. A module nothing names is not made.
  const modules = new Map<string, { module: GPUShaderModule; said: Promise<string | null> }>();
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
    let built = modules.get(text);
    if (!built) {
      // The label is the document's own name, kept for the trace and for a driver's message.
      const document = documents.find((one) => one.text === text);
      if (!document) throw new Error(`the frame for "${frame.id}" names a document ${named} it does not carry`);
      const module = device.createShaderModule({ label: document.name, code: text });
      built = { module, said: module.getCompilationInfo().then(refusal) };
      modules.set(text, built);
    }
    return { module: built.module, entryPoint: entry };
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

  /** What the compiler said of the documents one pipeline runs, once they are compiled. */
  const saidOf = (...texts: string[]) => new Map(texts.flatMap((text) => (modules.has(text) ? [[text, modules.get(text)!.said] as const] : [])));

  const held: CachedPipeline[] = [];
  const wired = [...frame.pipelines.entries()].map(([index, spec]) => {
    // A pipeline is compiled from its structure and nothing else, so the whole
    // build below runs once per distinct structure through the cache and a repeat
    // request — another frame drawing the same shader — returns the pipeline and
    // layouts already made rather than compiling a second. The index a frame gives
    // the pipeline is a per-frame fact and stays out here; the pipeline, its
    // layouts and the bands they were built from are the static lifetime the cache
    // owns. This is where item 15 moves compilation off `createProgram` and onto
    // the module that owns pipeline structure.
    const cached = cache.resolve(cache.request(pipelineStructureOf(frame, spec), () => {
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
        const module = moduleOf(frame, spec.compute.module);
        const constants = module?.constants;
        const pipeline = device.createComputePipeline({
          layout: pipelineLayout,
          compute: { ...computeStage(spec.compute), ...(constants ? { constants } : {}) },
        });
        return { pipeline, layouts, bands, said: saidOf((module as { wgsl: string }).wgsl) };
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
          primitive: {
            topology: drawn ? drawn.vertices.topology : 'triangle-list',
            ...(spec.cullMode ? { cullMode: spec.cullMode } : {}),
            ...(spec.frontFace ? { frontFace: spec.frontFace } : {}),
          },
          // The count is spent here as well as on the attachment, because the
          // card takes it twice and reports a disagreement against whichever
          // call arrived second. Which count it is comes off the attachments
          // the pass writes, and the two are compared where the pass is read.
          ...(spec.samples ? { multisample: { count: spec.samples } } : {}),
        }),
        layouts,
        bands,
        // Last, since making the pipeline is what compiles them.
        said: saidOf(pair.vertex, pair.fragment),
      };
    }));
    held.push(cached);
    return { index, pipeline: cached.pipeline, layouts: cached.layouts, bands: cached.bands };
  });
  return { pipelines: wired, compiled: (shown, onRefused) => reportDocuments(shown, documents, held, onRefused) };
}

/** What a binding may point at, each by its resource's index. */
export interface Bindable {
  samplers: Map<number, GPUSampler>;
  textures: Map<number, GPUTexture>;
  buffers: Map<number, GPUBuffer>;
  /** What a binding naming none of those is, which is the uniform block. */
  uniforms: GPUBuffer;
}

/** The bind groups of every pipeline by its index, one set for each turn. `wire` makes them
 * all again, for the textures a resize remade, or only those naming one of the resources it
 * is handed, for buffers that changed length (item 35 step 5). */
export interface BindGroups {
  byTurn: Map<number, GPUBindGroup[]>[];
  wire(remade?: ReadonlySet<number>): void;
}

/** One set of bind groups per turn rather than one rebuilt every frame. A
 * bind group holds a view of the texture it was made with, so swapping by
 * rebuilding would make a group per pipeline per frame for as long as the
 * shader runs. A frame with nothing to swap has one turn, so it makes the
 * groups it made before any of this existed and no more. */
export function bindGroups(device: GPUDevice, pipelines: WiredPipeline[], turns: Turns, bindable: Bindable): BindGroups {
  const { samplers, textures, buffers, uniforms } = bindable;
  const byTurn: BindGroups['byTurn'] = Array.from({ length: turns.count }, () => new Map());

  /** What one binding is handed on a turn. */
  const entryOf = (at: BindingSpec, turn: number): GPUBindGroupEntry => {
    const index = turns.at(indexOf(at.resource), turn);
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
    return { binding: at.binding, resource: bound ?? { buffer: stored ?? uniforms } };
  };

  const wire = (remade?: ReadonlySet<number>) => {
    for (const [turn, made] of byTurn.entries()) {
      for (const { index, layouts, bands } of pipelines) {
        const before = made.get(index);
        const stands = (entries: BindingSpec[]) => remade && !entries.some((at) => remade.has(turns.at(indexOf(at.resource), turn)));
        made.set(
          index,
          bands.map((entries, band) =>
            (stands(entries) && before?.[band]) ||
            device.createBindGroup({
              // Named for the pipeline and the turn, which is what lets a
              // trace say which way round a swapping pair was bound rather
              // than reporting that a group of some kind was set. The band is
              // added where a pipeline binds more than one group, so the two
              // are told apart, and left off where there is one so a shader
              // with a single group makes the calls it made before.
              label: bands.length > 1 ? `pipeline${index}-group-${turn}-${band}` : `pipeline${index}-group-${turn}`,
              layout: layouts[band] as GPUBindGroupLayout,
              entries: entries.map((at) => entryOf(at, turn)),
            })
          )
        );
      }
    }
  };
  return { byTurn, wire };
}
