/**
 * `refusal(graph, device)`: the third of the pure functions of
 * RoadToPureEngine.md §12, beside `validate` and
 * `cost`, per §10 and §17 decision 2 (item 24). It reads what a graph
 * needs, shown in its data or declared in `requires`, against what a device has, and names every capability the
 * device is missing — or returns null where the device has them all.
 *
 * It touches no device. The device arrives as a plain record — the backend it is
 * and the capabilities it has — gathered elsewhere and handed in as data, which
 * is the same seam `selectBackend`, `validate` and `cost` take, and for the same
 * reason: a rule a card has to be present to check is a rule no test can pin down.
 * That is the whole point of §10 — capability lives in the data, never as a method
 * one backend answers by throwing — so the question of whether a graph runs here
 * is a reading over two records rather than a call that fails on one backend.
 *
 * **Selection comes before refusal, per §10.** `selectBackend` asks which backend
 * should draw a graph, across everything on offer, and a GLSL-authored graph gets
 * a picture rather than a lecture. `refusal` is what a caller reads only once
 * selection has come back empty: it names the missing capability rather than
 * gating a graph that draws. The message names the capability rather than the
 * backend, because the capability is the fact a caller can act on — a missing
 * `compute` is answered by not asking for compute, where the backend's name is
 * answered by nothing.
 */
import type { BackendName, FrameGraph, PassSpec, PipelineSpec, ResourceSpec } from './types.js';
import { drawsIndirectly, groupsIndirectly, isRenderPass } from './types.js';
import type { Capability } from './capability.js';
import { indexOf } from './handles.js';
import { pastLimits } from './limits.js';
import type { DeviceCeilings } from './limits.js';
import { WEBGL2_DEPTHS, WEBGL2_TEXTURES, webgl2Attribute } from './webgl2-formats.js';

/** What a device is, for the one question this answers: which backend it is and
 * which capabilities it has. A plain record rather than a `Backend`, because a
 * capability is data (§10) and nothing here calls a card. `capabilities` is a set
 * so membership is one lookup and the order a device lists them in cannot matter. */
export interface DeviceCapabilities {
  backend: BackendName;
  capabilities: ReadonlySet<Capability>;
  /** Its ceilings by its own API's names, such as `device.limits`. Absent, none is
   * compared, and a graph past one is refused by the driver. */
  limits?: DeviceCeilings;
}

/** The colour formats whose blending is optional on both backends: WebGPU gates it
 * behind `float32-blendable` and WebGL 2 behind `EXT_float_blend`. A 16-bit float
 * blends everywhere it can be drawn into. */
const BLENDS_BY_FEATURE: ReadonlySet<GPUTextureFormat> = new Set(['r32float', 'rg32float', 'rgba32float']);

/** The colour formats a pass draws into only where WebGL 2 has `EXT_color_buffer_float`.
 * WebGPU draws into all of them but the last without asking. */
const FLOAT_TARGETS: ReadonlySet<GPUTextureFormat> = new Set([
  'r16float',
  'rg16float',
  'rgba16float',
  'r32float',
  'rg32float',
  'rgba32float',
  'rg11b10ufloat',
]);

/**
 * The capabilities a graph shows it needs, read from the data rather than from the
 * `requires` list a producer maintains by hand (items 97, 11 and 31). A producer who
 * has to remember to declare one forgets, and `declaredFrame` never sets the list at
 * all, so a graph that only computes used to be answered null for WebGL 2 and then
 * thrown on by the build.
 *
 * **Three names are left to `requires`**, and each for its own reason:
 *
 * - `depth-clamp`, because no field of a graph asks for it.
 * - `storage-buffer`, because every device of either backend has the read arm and
 *   declaring it is the producer's own choice (§10). Only the write arm can be missing.
 * - `timestamp`, because `timed` is not a need. A device without the feature draws the
 *   pass and leaves its buffer alone, as `graph/types.ts` promises, so refusing the
 *   graph would take away a picture that draws. A caller that cannot do without the
 *   times says so in `requires`.
 *
 * **To reverse one**, drop its line below and name it in `requires` again. **What would
 * change the answer** for the three above is a field that shows `depth-clamp`, a device
 * without the read arm, or a pass that says its times are the point of it.
 */
function impliedCapabilities(
  resources: readonly ResourceSpec[],
  pipelines: readonly PipelineSpec[],
  passes: readonly PassSpec[]
): Capability[] {
  const implied: Capability[] = [];
  for (const resource of resources) {
    // A buffer's `access` is the fact that says a stage fills it, whichever bindings
    // narrow it.
    if (resource.kind === 'buffer' && resource.access === 'read-write') implied.push('storage-buffer-readwrite');
    if (resource.kind !== 'texture') continue;
    if (resource.use.includes('storage')) {
      implied.push('storage-texture');
      if (resource.format === 'bgra8unorm') implied.push('bgra-storage');
    }
    if (resource.samples !== undefined) implied.push('msaa');
    if (resource.use.includes('attachment') && FLOAT_TARGETS.has(resource.format)) implied.push('float-target');
  }
  for (const pass of passes) {
    if (isRenderPass(pass)) {
      if (pass.draws.some(drawsIndirectly)) implied.push('indirect');
      if (pass.visible !== undefined) implied.push('occlusion');
    } else if (groupsIndirectly(pass.groups)) implied.push('indirect');
  }
  // The two blend capabilities, read the same way and for the same reason (item
  // 11). A pipeline naming a `src1` factor blends against a fragment stage's
  // second output, which WebGPU gates behind a feature and WebGL 2 has no form
  // for; a pipeline whose `targets` name *different* blends needs one blend state
  // per draw buffer, which WebGPU has and WebGL 2 has not. Both are facts about
  // the pipeline rather than declarations, so neither is left to `requires`: a
  // caller who forgot to declare one would get a wrong picture instead of a
  // refusal, which is the whole of what this file exists to prevent.
  for (const spec of pipelines) {
    if (spec.kind === 'compute') {
      implied.push('compute');
      continue;
    }
    if (spec.samples !== undefined) implied.push('msaa');
    if (!spec.targets) continue;
    if (spec.targets.some((target) => target.blend !== undefined && BLENDS_BY_FEATURE.has(target.format))) {
      implied.push('float-blend');
    }
    if (spec.targets.some((target) => target.blend !== undefined && namesDualSource(target.blend))) {
      implied.push('dual-source-blend');
    }
    // Every target is compared, **including the ones naming no blend**, because a
    // target written straight in is a different blend state from one mixed with
    // what was there — not the absence of a state. WebGL 2's one `enable(BLEND)`
    // covers every draw buffer at once, so a pass whose targets disagree cannot be
    // drawn there however few of them name a blend. Compared as canonical JSON
    // rather than by identity, because two targets carrying equal blends written as
    // two object literals are one state to a card and must not be refused as two.
    const states = spec.targets.map((target) => JSON.stringify(target.blend ?? null));
    if (new Set(states).size > 1) implied.push('per-target-blend');
  }
  return implied;
}

/** The blend factors that read a fragment stage's second output. Read off the
 * state's four factor fields rather than off a list of every field, because an
 * operation or a constant colour says nothing about dual-source. */
function namesDualSource(blend: GPUBlendState): boolean {
  const factors = [blend.color?.srcFactor, blend.color?.dstFactor, blend.alpha?.srcFactor, blend.alpha?.dstFactor];
  return factors.some((factor) => factor !== undefined && factor.startsWith('src1'));
}

/**
 * What a graph asks for that WebGL 2 has no place for, each as the words that finish
 * "the graph needs" (item 31 step 3).
 *
 * These are not capabilities, because no device of that backend has them and a caller
 * has no feature to look for. What a caller can change is the graph, so each names the
 * resource or the pipeline that asks. Most used to come back as a throw out of the
 * build, after `refusal` had answered null; a texture in a format the backend had no row
 * for was made as `RGBA8` and drawn wrong.
 *
 * **To reverse one**, build it in `gpu/webgl2-program.ts` and drop its line. The depth test on
 * the frame itself is the likeliest: the frame is drawn into a framebuffer of the
 * backend's own, which could carry a depth renderbuffer.
 */
function withheldByWebGL2(
  resources: readonly ResourceSpec[],
  pipelines: readonly PipelineSpec[],
  passes: readonly PassSpec[]
): string[] {
  const asks: string[] = [];
  for (const [index, resource] of resources.entries()) {
    if (resource.kind === 'vertices') {
      for (const { format } of resource.attributes) {
        if (!webgl2Attribute(format)) asks.push(`a vertex attribute in ${format} (resource ${index})`);
      }
    }
    if (resource.kind !== 'texture') continue;
    const named = `${resource.format} (resource ${index})`;
    if (!WEBGL2_TEXTURES[resource.format] && !WEBGL2_DEPTHS[resource.format]) asks.push(`a texture in ${named}`);
    if (resource.format.startsWith('bgra8') && (resource.data || resource.source)) {
      asks.push(`contents for a texture in ${named}`);
    }
  }
  for (const [index, spec] of pipelines.entries()) {
    for (const binding of spec.bindings) {
      const resource = resources[indexOf(binding.resource)];
      if (resource?.kind === 'texture' && WEBGL2_DEPTHS[resource.format]) {
        asks.push(`to read a depth texture (resource ${indexOf(binding.resource)} on pipeline ${index})`);
      }
    }
  }
  for (const pass of passes) {
    if (!isRenderPass(pass)) continue;
    const pipeline = indexOf(pass.pipeline);
    if (pass.depth && !pass.colour) asks.push(`a depth test on a pass that draws the frame itself (pipeline ${pipeline})`);
    const sampled = (pass.colour ?? []).some((one) => {
      const resource = resources[indexOf(one.resource)];
      return resource?.kind === 'texture' && resource.samples !== undefined;
    });
    if (sampled && pass.colour!.length > 1) asks.push(`several samples a pixel in several colours (pipeline ${pipeline})`);
  }
  return [...new Set(asks)];
}

/** Join capability names the way a sentence reads them: one alone, two with
 * `and`, three or more with commas and a final `and`. The names are the graph's
 * own vocabulary, so a reader searches the message for the one it declared. */
function andList(names: readonly string[]): string {
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** How a backend is said to lack the missing set, agreeing in number with it:
 * `does not have it` for one, `has neither` for two, `has none of them` for more.
 * The backend is named here and only here, after the capabilities, so the message
 * leads with the fact a caller can act on. */
function lacks(backend: BackendName, count: number): string {
  if (count === 1) return `${backend} does not have it`;
  if (count === 2) return `${backend} has neither`;
  return `${backend} has none of them`;
}

/**
 * Refuse a graph a device cannot draw, by naming every capability it needs and
 * the device lacks; return null where the device has them all. Pure and
 * device-free — it reads the graph and the device's `capabilities` and nothing
 * else.
 *
 * A graph that needs nothing optional is refused for nothing, whatever the device. A
 * graph whose every requirement the device has is
 * likewise null: the device can draw it, and refusal is silence.
 *
 * The requirements read are the ones the graph `requires` **and** the ones its
 * resources, pipelines and passes show (`impliedCapabilities`), so a graph is refused
 * here rather than at a backend throw whether or not `requires` names the need. A
 * capability named both ways is missing once, not twice. A list left out of the graph
 * is read as empty.
 *
 * A graph that needs no capability the device lacks may still ask WebGL 2 for something
 * no such device has, such as a format it has no place for. That is named the same way.
 *
 * Where the device's `limits` are handed over too, a graph with everything else it needs
 * is refused for each one it goes past, with both numbers (item 32).
 */
export function refusal(
  graph: Pick<FrameGraph, 'id' | 'requires'> & {
    resources?: readonly ResourceSpec[];
    pipelines?: readonly PipelineSpec[];
    passes?: readonly PassSpec[];
  },
  device: DeviceCapabilities
): string | null {
  const declared = graph.requires ?? [];
  const { resources = [], pipelines = [], passes = [] } = graph;
  const implied = impliedCapabilities(resources, pipelines, passes);
  const required = [...new Set<Capability>([...declared, ...implied])];
  const missing: string[] = required.filter((capability) => !device.capabilities.has(capability));
  // A texture this backend reads as storage is already named by the capability, so what
  // it withholds is asked only of a graph that has everything else.
  if (missing.length === 0 && device.backend === 'webgl2') missing.push(...withheldByWebGL2(resources, pipelines, passes));
  if (missing.length === 0) {
    const past = device.limits ? pastLimits(device.backend, device.limits, resources, pipelines, passes) : [];
    return past.length === 0 ? null : `the graph "${graph.id}" goes past what ${device.backend} has here: ${past.join('; ')}`;
  }
  return `the graph "${graph.id}" needs ${andList(missing)}; ${lacks(device.backend, missing.length)}`;
}
