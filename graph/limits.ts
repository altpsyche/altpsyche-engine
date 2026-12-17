/**
 * What a graph asks for past a device's ceilings, read before a driver is reached
 * (item 32 step 2).
 *
 * A capability says whether a device can do a thing at all and a limit says how much of it,
 * so a graph can have every capability and still be one storage buffer too many. The driver
 * refuses that one in its own words, after the fact on WebGPU and as a blank picture on
 * WebGL 2. Each rule here names what asks, how much it asks for, and the limit it passed by
 * the name the device's own API gives it, which is the name a caller looks up.
 *
 * **What it cannot read.** A texture sized as a share of the frame has no size until it is
 * drawn, and nothing here is handed one. How many bytes a pass writes a pixel across its
 * colours, how long a buffer may be, and how many of anything else a stage may bind are
 * limits too, and no rule here reads them.
 *
 * **To reverse one**, drop its rule, and the driver answers again. **What would change the
 * answer** for a WebGL 2 buffer is a shader that declares less of it than the graph holds:
 * the whole of it is compared, since a graph does not say how much the shader reads.
 */
import type { BackendName, BindingSpec, PassSpec, PipelineSpec, ResourceSpec } from './types.js';
import { isRenderPass } from './types.js';
import { indexOf } from './handles.js';

/** A device's ceilings by its own API's names: a `GPUDevice`'s `limits`, the `limits` of a
 * `DeviceReport`, or the few a caller asked a WebGL 2 context for. One that is not there is
 * not compared. */
export type DeviceCeilings = GPUSupportedLimits | Readonly<Record<string, number | undefined>>;

const STAGES: readonly BindingSpec['visibility'][number][] = ['vertex', 'fragment', 'compute'];

/** The names each backend gives the ceilings read here. Two for the colours on WebGL 2,
 * since drawing into N of them takes N of both. */
const NAMES: Record<BackendName, { texture: string; samples: string; colours: string[]; slice: string; buffer: string }> = {
  webgpu: {
    texture: 'maxTextureDimension2D',
    samples: 'maxTextureDimension2D',
    colours: ['maxColorAttachments'],
    slice: 'maxUniformBufferBindingSize',
    buffer: 'maxStorageBufferBindingSize',
  },
  webgl2: {
    texture: 'MAX_TEXTURE_SIZE',
    samples: 'MAX_RENDERBUFFER_SIZE',
    colours: ['MAX_DRAW_BUFFERS', 'MAX_COLOR_ATTACHMENTS'],
    slice: 'MAX_UNIFORM_BLOCK_SIZE',
    // A buffer a shader only reads is a uniform block there, which is the smaller ceiling.
    buffer: 'MAX_UNIFORM_BLOCK_SIZE',
  },
};

/** The names a WebGL 2 context has to be asked for, since it carries no list of its own. */
export const WEBGL2_CEILINGS_READ: readonly string[] = [...new Set(Object.values(NAMES.webgl2).flat())];

/** Every ceiling the graph goes past, each as a clause naming what asks and both numbers. */
export function pastLimits(
  backend: BackendName,
  ceilings: DeviceCeilings,
  resources: readonly ResourceSpec[],
  pipelines: readonly PipelineSpec[],
  passes: readonly PassSpec[]
): string[] {
  const has = ceilings as Readonly<Record<string, number | undefined>>;
  const named = NAMES[backend];
  const past: string[] = [];
  const hold = (asked: number, limit: string, says: string) => {
    const most = has[limit];
    if (most !== undefined && asked > most) past.push(`${says}, and ${limit} is ${most}`);
  };

  for (const [index, resource] of resources.entries()) {
    if (resource.kind !== 'texture' || 'scale' in resource.size) continue;
    const { width, height } = resource.size;
    const limit = resource.samples === undefined ? named.texture : named.samples;
    hold(Math.max(width, height), limit, `resource ${index} is a texture of ${width} by ${height}`);
  }

  for (const [index, spec] of pipelines.entries()) {
    const storage = spec.bindings.filter(
      (at) => at.perDraw === undefined && resources[indexOf(at.resource)]?.kind === 'buffer'
    );
    for (const at of spec.bindings) {
      const resource = resources[indexOf(at.resource)];
      if (resource?.kind !== 'buffer') continue;
      const which = `pipeline ${index} binds`;
      if (at.perDraw) hold(at.perDraw.size, named.slice, `${which} ${at.perDraw.size} bytes a draw of resource ${indexOf(at.resource)}`);
      else hold(resource.bytes, named.buffer, `${which} the ${resource.bytes} bytes of resource ${indexOf(at.resource)}`);
    }
    if (backend === 'webgpu') {
      for (const stage of STAGES) {
        const count = storage.filter((at) => at.visibility.includes(stage)).length;
        hold(count, 'maxStorageBuffersPerShaderStage', `pipeline ${index} binds ${count} storage buffers in its ${stage} stage`);
      }
    }
  }

  for (const [index, pass] of passes.entries()) {
    if (!isRenderPass(pass) || !pass.colour) continue;
    for (const limit of named.colours) hold(pass.colour.length, limit, `pass ${index} draws into ${pass.colour.length} colours`);
  }
  return past;
}
