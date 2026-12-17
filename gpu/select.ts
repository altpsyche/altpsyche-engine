/**
 * Which backend draws a given frame, answered inside the library rather than by
 * the caller naming one.
 *
 * The choice is a pure reading over two facts and nothing else: what the frame is
 * authored in, and what this device actually offers. It touches no device — the
 * offering is gathered elsewhere, by whoever asked the browser for a card, and
 * handed here as data — so the whole of the decision is testable on any machine,
 * including the ones that never return a real WebGPU adapter. That is the same
 * shape `validate`, `refusal` and `cost` take, and for the same reason: a rule a
 * device has to be present to check is a rule no test can pin down.
 *
 * Selection comes before refusal, per §10. A frame is refused only once selection
 * has come back empty — when nothing this device offers can draw what the frame
 * is written in — and the refusal then names what was missing rather than lecturing
 * a caller who arrived with a perfectly drawable shader. A consumer handing in a
 * GLSL paste on a WebGPU machine gets a picture, because GLSL selects WebGL 2 even
 * where WebGPU exists (§17 decision 6): the language it is written in is the
 * capability it forfeits, and every one it forfeits is one GLSL ES 3.0 has no
 * syntax for.
 *
 * **Decided on 2026-09-11: the library answers the questions and the caller owns
 * the things.** Which backend draws a frame is a reading over data, so it is this
 * library's to answer, the same way `cost`, `refusal` and `validate` are. A
 * `GPUDevice` is a resource with a lifetime, so it is the caller's to own, the
 * same way the canvas, the frame and the loop already are. The two halves read as
 * one tangled question only because the sole door onto a renderer is
 * `createFrameRenderer`, which is a primitive that takes a named backend rather
 * than working one out — so a caller wanting the answer this module computes had
 * to take four steps of its own: gather the offering, call `selectBackend`, call
 * `requestWebGPUDevice`, and translate the frame where the chosen backend needs
 * it. **The fourth is the one that shows the shape of the defect**: it goes
 * through `glslFrameOf`, nothing at the door says it exists, and it can come back
 * null.
 *
 * **What that decides, and what it does not.** It does not make this module
 * impure. The selection still touches no device and the offering still arrives as
 * data, which is the property the whole file is built on. What it decides is that
 * the door gathering that offering from a browser belongs in `host/`, the layer
 * allowed a DOM, and that it takes a `GPUDevice` as an optional parameter rather
 * than holding one — so a page with more than one canvas asks for a device once
 * and hands the same one to each, and no module here holds a device or an
 * adapter. `readingOf` in [host/probe.ts](../host/probe.ts) already does the
 * gathering half for the device report, building a `DeviceOffer` from facts and
 * calling `selectBackend` on it, **which is what says the missing door is assembly
 * rather than new judgement**.
 *
 * **How to reverse it.** Delete that door; the four steps become the caller's
 * again and nothing in this file changes, because the pure selection is what both
 * answers are built out of. **What would change the answer** is a caller that must
 * choose a backend for a reason this module cannot read — a measurement comparing
 * the two, or a fault switched off in one commit — which is why
 * `RendererOptions.backend` exists and stays whichever way this went. What the
 * decision fixes is the default a caller gets when they name nothing, which today
 * is WebGL 2, silently, on a machine whose adapter would have come back.
 */
import type { BackendName, DeviceReport, FrameGraph, PassSpec, PipelineSpec, ResourceSpec, ShaderTarget } from '../graph/types.js';
import type { Capability } from '../graph/capability.js';
import { refusal, type DeviceCapabilities } from '../graph/refusal.js';
import type { DeviceCeilings } from '../graph/limits.js';

/**
 * What this device offers, gathered once before any backend is chosen.
 *
 * `webgpu` is true only when asking for an adapter actually returned one, not when
 * the browser merely reported `navigator.gpu`: a browser was measured reporting
 * the API and then handing back nothing when asked for a card, so a selection that
 * trusted the API's presence would route a frame to a backend that cannot be
 * built. `webgl2` is true when a WebGL 2 context can be had. Both are facts about
 * this browser and this card at this moment, which is why they are read rather
 * than assumed.
 */
export interface DeviceOffer {
  webgpu: boolean;
  webgl2: boolean;
}

/**
 * The outcome of a selection: the backend that will draw the frame, or a refusal
 * naming what was missing. The two arms are discriminated so a caller cannot read
 * a backend off a refusal, and the refusal carries a message a page can print
 * rather than a code it has to translate.
 */
export type BackendSelection = { backend: BackendName } | { refusal: string };

/** The backends that can draw a frame of a given authoring language, richest first
 * — the one whose own language it is, then any that reach it by translation.
 * Selection walks this list and takes the first backend the device offers that can
 * build the frame, so preference is the order here and the mechanism is a walk
 * rather than a lookup (the shape the old one-to-one map foretold once translation
 * landed). A GLSL frame has only WebGL 2, because GLSL-to-WGSL translation is
 * deferred and not planned (§17 decision 6). A WGSL frame has WebGPU natively and
 * WebGL 2 by translation where one exists (§17 decision 2) — so a WGSL scene reaches
 * WebGL 2 by being translated, not by being refused. */
const CANDIDATES: Record<ShaderTarget, readonly BackendName[]> = {
  glsl: ['webgl2'],
  wgsl: ['webgpu', 'webgl2'],
};

/** Which authoring language a backend takes without a translation. A backend
 * drawing a frame of another language needs that frame to carry a translation into
 * this one; a frame already in it needs none. This is the fact that turns a
 * candidate into a usable one, read against the frame's `translated`. */
const NATIVE: Record<BackendName, ShaderTarget> = { webgl2: 'glsl', webgpu: 'wgsl' };

/** What a missing backend is called in a refusal, in the browser's own words so a
 * reader can search for it. A WebGPU refusal names the adapter rather than the API,
 * because the API being present is not the thing that failed. */
const MISSING: Record<BackendName, string> = {
  webgl2: 'WebGL 2 is not available on this device',
  webgpu: 'WebGPU returned no adapter on this device',
};

/** What a missing translation is called, named by the language a candidate backend
 * would have drawn the frame in. It is the actionable gap where a device offers a
 * backend that could draw the frame if only a translation into its language existed
 * — so the refusal names the translation rather than the backend, which is present.
 * Only a WGSL frame reaches this today, WebGL 2 being the one backend a frame is
 * carried to by translation; the GLSL arm is here for totality and stays unreached
 * while GLSL-to-WGSL is deferred (§17 decision 6). */
const MISSING_TRANSLATION: Record<ShaderTarget, string> = {
  wgsl: 'no GLSL translation is available to draw this WGSL frame on WebGL 2',
  glsl: 'no WGSL translation is available to draw this GLSL frame on WebGPU',
};

/**
 * Choose the backend for a frame across what this device offers, or refuse.
 *
 * The frame is read for the two things that decide which backends could draw it —
 * the language it is authored in, and whether it carries a translation into another
 * — and the offering is read for which of those backends the device can actually
 * build. A GLSL frame selects WebGL 2 wherever WebGL 2 is offered, whatever else
 * the device has; a WGSL frame selects WebGPU wherever an adapter was returned, and
 * falls to WebGL 2 where no adapter came back but a GLSL translation exists (§17
 * decisions 2 and 6). The candidates are walked richest first, so a device with
 * both offered draws a WGSL frame on WebGPU and reaches for WebGL 2 only when it
 * must.
 *
 * A refusal appears only when no offered backend is left that can build the frame,
 * and it names the actionable gap: the missing translation where a device offers a
 * backend that would have drawn the frame had one existed, and the missing backend
 * otherwise. Naming the translation ahead of the backend is deliberate — on a
 * WebGPU-less device with WebGL 2, providing a translation is the path a caller can
 * take, where "no WebGPU adapter" names a thing the caller cannot conjure.
 */
export function selectBackend(
  frame: Pick<FrameGraph, 'authored' | 'translated'>,
  offer: DeviceOffer
): BackendSelection {
  // An offered backend blocked only for want of a translation, and a candidate the
  // device does not offer at all: the two shapes a refusal chooses between below.
  let untranslated: BackendName | null = null;
  let absent: BackendName | null = null;
  for (const backend of CANDIDATES[frame.authored]) {
    const offered = backend === 'webgpu' ? offer.webgpu : offer.webgl2;
    if (!offered) {
      absent ??= backend;
      continue;
    }
    // Offered: it can build the frame if the frame is in its own language, or it
    // carries a translation into that language.
    if (NATIVE[backend] === frame.authored || frame.translated) return { backend };
    untranslated ??= backend;
  }
  if (untranslated) return { refusal: `no backend can draw a ${frame.authored} frame: ${MISSING_TRANSLATION[frame.authored]}` };
  const missing = absent ?? CANDIDATES[frame.authored][0];
  return { refusal: `no backend can draw a ${frame.authored} frame: ${MISSING[missing]}` };
}

/**
 * What each backend can do, as the capability set §10 reads a graph's `requires`
 * against — `null` where the backend is not on offer, a set where it is. This is
 * `DeviceOffer` with the reason a backend might still not draw a graph it could
 * build: the language routes the graph to a backend (selection), and the
 * capabilities say whether that backend has what the graph declared it needs
 * (refusal). Both facts come from the live browser and are gathered once, the way
 * `DeviceOffer` is, so `resolve` below is a pure reading testable on any machine.
 */
export interface DeviceProfile {
  /** WebGPU's capabilities where an adapter returned one, `null` where none did. */
  webgpu: ReadonlySet<Capability> | null;
  /** WebGL 2's capabilities where a context could be had, `null` where none could. */
  webgl2: ReadonlySet<Capability> | null;
  /** Each backend's ceilings by its own API's names, such as `device.limits`. A backend
   * left out has none compared. */
  limits?: { webgpu?: DeviceCeilings; webgl2?: DeviceCeilings };
}

/** The capabilities every WebGPU device has, whatever optional features it adds:
 * compute, storage buffers read and read-write, storage textures, indirect draw
 * and dispatch, occlusion queries and 4× multisampling are core to the API, so a
 * graph needing only these is never refused by a WebGPU device. It carries both
 * arms of the storage buffer, `storage-buffer` and `storage-buffer-readwrite`,
 * because a compute stage fills a read-write buffer natively (item 97). */
const WEBGPU_CORE: readonly Capability[] = [
  'compute',
  'storage-buffer',
  'storage-buffer-readwrite',
  'storage-texture',
  'indirect',
  'occlusion',
  'msaa',
  'float-target',
  // One `GPUBlendState` per entry of `targets`, which the core specification
  // carries and every WebGPU device therefore has (item 11). WebGL 2 has one blend
  // state for every draw buffer at once — `blendFunci` is a GL 4.0 call ES 3.0 does
  // not have — so a pass whose targets name *different* blends is refused there by
  // this name. A pass whose targets agree needs none of it and draws on both.
  'per-target-blend',
];

/** The optional WebGPU capabilities and the `GPUFeatureName` that grants each, so
 * the mapping from a device's reported features to §10's names lives in one place
 * rather than being read off a feature string at a call site. */
const WEBGPU_OPTIONAL: readonly [Capability, string][] = [
  ['timestamp', 'timestamp-query'],
  ['float-blend', 'float32-blendable'],
  ['depth-clamp', 'depth-clip-control'],
  ['bgra-storage', 'bgra8unorm-storage'],
  // The `src1` family of blend factors, which blend against a fragment stage's
  // second output. WebGPU gates them behind this feature and WebGL 2 has no form
  // for them at all (item 11), so a device without it refuses such a pipeline by
  // name rather than drawing it with the wrong factor.
  ['dual-source-blend', 'dual-source-blending'],
];

/**
 * The §10 capabilities a WebGPU device has, read from the features it reports.
 * Pure: it takes the feature names — `device.features`, an iterable of strings —
 * and returns the capability set, so the mapping is testable without a device.
 */
export function webgpuCapabilities(features: Iterable<string>): ReadonlySet<Capability> {
  const has = new Set(features);
  const capabilities = new Set<Capability>(WEBGPU_CORE);
  for (const [capability, feature] of WEBGPU_OPTIONAL) if (has.has(feature)) capabilities.add(capability);
  return capabilities;
}

/** The capabilities a WebGL 2 context always has, whatever extensions it lists.
 * `msaa` is guaranteed — WebGL 2 has multisampled renderbuffers — and
 * `storage-buffer` is the "reduced scene tier" of §17 decision 1 made real
 * (item 92): a scene's per-instance object data, authored as a read-only storage
 * buffer, gets a raster path on this backend (a uniform block indexed by
 * `gl_InstanceID`, GLSL ES 3.00's answer to a read-only `array<T>`), so a graph
 * requiring `storage-buffer` for that reduced use is drawn rather than refused.
 * The compute-tier expression of the same name — a *read-write* storage buffer a
 * compute or fragment stage fills — is the separate write arm `storage-buffer-readwrite`,
 * which has no ES 3.00 syntax and is **not** on this list, so a graph carrying a
 * read-write buffer is refused by `refusal()` before any backend build (item 97).
 * That refusal used to live as a throw in the backend ([gpu/webgl2.ts](./webgl2.ts)):
 * splitting the name moves it back into the data, which is where §10 and §17
 * decision 2 say a capability belongs, and leaves the throw an unreachable
 * backstop rather than the load-bearing refusal. */
const WEBGL2_CORE: readonly Capability[] = ['msaa', 'storage-buffer'];

/** The optional WebGL 2 capabilities and the extension name that grants each. The
 * list is short because WebGL 2 has none of §10's other headline capabilities: no
 * compute, storage texture, indirect, timestamp or occlusion. */
const WEBGL2_OPTIONAL: readonly [Capability, string][] = [
  ['float-blend', 'EXT_float_blend'],
  ['float-target', 'EXT_color_buffer_float'],
];

/**
 * The §10 capabilities a WebGL 2 context has, read from the extensions it lists.
 * `msaa` and `storage-buffer` are always present (`WEBGL2_CORE`); the rest of
 * §10's list is the WebGPU-only set the honest answer of §10 names, so a graph
 * requiring `compute` (or storage texture, indirect, timestamp, occlusion) is
 * refused here by that name. Pure: it takes the extension names, not the context.
 */
export function webgl2Capabilities(extensions: Iterable<string>): ReadonlySet<Capability> {
  const has = new Set(extensions);
  const capabilities = new Set<Capability>(WEBGL2_CORE);
  for (const [capability, extension] of WEBGL2_OPTIONAL) if (has.has(extension)) capabilities.add(capability);
  return capabilities;
}

/** What `refusal` asks of a device, off the report of a renderer already built on it (item 39). */
export function reportedCapabilities(backend: BackendName, { features, limits }: DeviceReport): DeviceCapabilities {
  return { backend, capabilities: (backend === 'webgpu' ? webgpuCapabilities : webgl2Capabilities)(features), limits };
}

/**
 * Selection first, refusal second (§10), as one reading over a graph and a device.
 *
 * The graph's language routes it to a backend across what the device offers
 * (`selectBackend`); the graph's `requires` are then read against that backend's
 * capabilities (`refusal`). A graph a backend both speaks and has the capabilities
 * for returns that backend; a graph whose backend lacks a capability it needs
 * returns the refusal naming the capability rather than the backend it could have
 * drawn on.
 *
 * Where selection comes back empty — no offered backend speaks the graph's
 * language — the answer is still a capability refusal wherever the graph declares
 * a requirement an offered backend lacks, because the capability is the fact a
 * caller can act on (§10): a WGSL compute graph on a WebGL 2 machine is told it
 * needs `compute`, not merely that no WebGPU adapter came back. Only where no
 * offered backend is missing a required capability does the bare language refusal
 * stand. **No backend method is consulted and none throws:** capability lives in
 * the graph's `requires` and the device's reported features as data, so this is a
 * reading over two records, which is the whole of §17 decision 2.
 */
export function resolve(
  frame: Pick<FrameGraph, 'id' | 'authored' | 'requires' | 'translated'> & {
    resources?: readonly ResourceSpec[];
    pipelines?: readonly PipelineSpec[];
    passes?: readonly PassSpec[];
  },
  device: DeviceProfile
): BackendSelection {
  const offer: DeviceOffer = { webgpu: device.webgpu !== null, webgl2: device.webgl2 !== null };
  const selection = selectBackend(frame, offer);
  if ('backend' in selection) {
    // The selected backend is on offer, so its entry is a set rather than null.
    const capabilities = selection.backend === 'webgpu' ? device.webgpu! : device.webgl2!;
    const limits = device.limits?.[selection.backend];
    const named = refusal(frame, { backend: selection.backend, capabilities, ...(limits ? { limits } : {}) });
    return named ? { refusal: named } : selection;
  }
  // Selection empty. Name the missing capability of an offered backend where the
  // graph requires one it lacks, preferring the richer backend so the message
  // names what the graph needs rather than which adapter did not come back. No limit is
  // compared, since a smaller graph would still have no backend that speaks its language.
  for (const backend of ['webgpu', 'webgl2'] as const) {
    const capabilities = device[backend];
    if (!capabilities) continue;
    const named = refusal(frame, { backend, capabilities });
    if (named) return { refusal: named };
  }
  return selection;
}
