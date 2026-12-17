/**
 * What a device says about itself, read the same way by everyone who asks (item 36 step 1).
 *
 * Each backend's `report()` answers with it, and so do the two that ask before a backend
 * exists: `probe`, which tries a device out, and `openRenderer`, which may refuse it. So it
 * takes the context or the device and not a backend. It reaches neither backend, because
 * `gpu/webgpu.ts` is loaded on demand and an import of it from here would put it in every
 * page's first download.
 */
import type { DeviceReport } from '../graph/types.js';

/** The ceilings a WebGL 2 report reads, by the names the specification gives them.
 * WebGL has nothing to enumerate the way WebGPU does: every ceiling is a name a
 * caller has to ask for, so the list is the question and what the gate prints
 * beside it is the answer. */
const WEBGL2_CEILINGS: readonly string[] = [
  'MAX_TEXTURE_SIZE',
  'MAX_3D_TEXTURE_SIZE',
  'MAX_ARRAY_TEXTURE_LAYERS',
  'MAX_CUBE_MAP_TEXTURE_SIZE',
  'MAX_RENDERBUFFER_SIZE',
  'MAX_COLOR_ATTACHMENTS',
  'MAX_DRAW_BUFFERS',
  'MAX_SAMPLES',
  'MAX_VERTEX_ATTRIBS',
  'MAX_TEXTURE_IMAGE_UNITS',
  'MAX_VERTEX_TEXTURE_IMAGE_UNITS',
  'MAX_UNIFORM_BUFFER_BINDINGS',
  'MAX_UNIFORM_BLOCK_SIZE',
  'MAX_VERTEX_UNIFORM_COMPONENTS',
  'MAX_FRAGMENT_UNIFORM_COMPONENTS',
  'MAX_VARYING_COMPONENTS',
  'MAX_ELEMENTS_INDICES',
  'MAX_ELEMENTS_VERTICES',
  'UNIFORM_BUFFER_OFFSET_ALIGNMENT',
];

/** The named ceilings of a context. One it does not carry is left out rather than reported
 * as a zero, which would read as a device that can do nothing.
 *
 * They are read through the context by name rather than by number, so nothing here depends
 * on a hexadecimal value being transcribed correctly. */
export function webgl2Ceilings(gl: WebGL2RenderingContext, names: readonly string[]): Record<string, number> {
  const named = gl as unknown as Record<string, unknown>;
  const limits: Record<string, number> = {};
  for (const name of names) {
    const pname = named[name];
    if (typeof pname !== 'number') continue;
    const value: unknown = gl.getParameter(pname);
    if (typeof value === 'number') limits[name] = value;
  }
  return limits;
}

export function webgl2Report(gl: WebGL2RenderingContext): DeviceReport {
  // An extension is what WebGL calls an optional part of its API, so the
  // extension list is what stands where WebGPU's features are. A context
  // that supports none answers with nothing rather than throwing.
  return { limits: webgl2Ceilings(gl, WEBGL2_CEILINGS), features: [...(gl.getSupportedExtensions() ?? [])].sort() };
}

export function webgpuReport(device: GPUDevice): DeviceReport {
  const limits: Record<string, number> = {};
  // The ceilings sit on the prototype of what the device hands back, as
  // getters rather than as values on the object, so a walk of the object's
  // own keys finds none of them and only a walk of the chain reads them.
  const reported = device.limits as unknown as Record<string, unknown>;
  for (const name in reported) {
    const value = reported[name];
    if (typeof value === 'number') limits[name] = value;
  }
  // The features are a set rather than a list, so they come out in whatever
  // order the browser holds them and are sorted here.
  return { limits, features: [...device.features].sort() };
}
