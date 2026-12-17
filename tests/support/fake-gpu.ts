/**
 * A stand-in for a graphics card, so the fast suite can hold the backend to its
 * calls.
 *
 * There is no WebGPU in node. What this supplies is the answers a device would
 * give, which is a module that reports what it was told to report, a buffer that
 * hands back the bytes a test put there, and a texture that knows its own size.
 * It writes nothing down itself: the recording is `wrapDevice` in
 * `lib/renderer/trace.ts`, and the browser gate wraps a real device in that same
 * function, which is what stops this file drifting into fiction.
 *
 * Nothing here draws, so a trace says the right calls were made in the right
 * order and only a real frame says a picture came out, which is why every
 * capability also has a preset a browser gate draws.
 */
import { Lifetimes, wrapDevice, type TraceEntry } from '@altpsyche/engine';

export type { TraceEntry };

/** The calls a test may have the device find invalid. */
export type RaisingCall =
  | 'createTexture'
  | 'createBindGroup'
  | 'createRenderPipeline'
  | 'createComputePipeline'
  | 'submit';

export interface FakeGPU {
  device: GPUDevice;
  canvas: HTMLCanvasElement;
  context: { configured: number; unconfigured: number };
  trace: TraceEntry[];
  /** Every call of one kind, in order, which is what most assertions want. */
  calls(name: string): TraceEntry[];
  /** The bytes handed to `writeBuffer`, read as floats, which is how a uniform
   * block arrives. */
  written(): Float32Array | undefined;
  /** What the next `mapAsync` hands back, padded to the row stride a real
   * device pads to, so the repack the backend does is exercised rather than
   * assumed. */
  mapped: Uint8Array;
  /** What `mapAsync` throws instead of resolving, or null where it resolves. It
   * stands for a browser that has spent its device: under a headless software
   * renderer the first canvas drawable does that, and every map after it is
   * refused with a message naming nothing a caller can act on. A test sets this
   * to hold the backend to what it says about that. */
  mapRefusal: Error | null;
  /** Makes every map wait until `release`, as a card that has not caught up does. */
  hold(): void;
  release(): void;
  /** Takes the device away: every map waiting or asked for later is refused, and
   * `device.lost` resolves after them, which is the order that is hard to tell apart
   * from a refusal of another kind. */
  lose(): void;
  /** What the next shader module reports about itself. Empty means it compiled. */
  compilation: GPUCompilationMessage[];
  /** The calls this device finds invalid, each with the message it would give. A
   * device takes such a call and reports it afterwards rather than throwing, so the
   * call still returns. `submit` is the queue's; the rest are the device's. */
  invalid: Map<RaisingCall, string>;
  /** What reached no error scope, which on a browser is a line in the console and an
   * `uncapturederror` event. */
  uncaptured: string[];
  /** The ceilings this device reports. A test varies them to stand for another
   * machine, since a report is the device's answer rather than this file's. */
  limits: Record<string, number>;
  /** The optional parts of the API this device has. Empty stands for a device
   * with nothing optional, which is a real device rather than a broken one. */
  features: Set<string>;
  /** The liveness of the resources the backend allocated through this device: a
   * use of one after its `destroy` ran is refused, and `leaked()` names any born
   * and never freed. Empty at a teardown means the frame gave everything back. */
  lifetimes: Lifetimes;
}

/**
 * The WebGPU enums, which are globals a browser supplies and node does not.
 *
 * The values are the specification's own bit flags. They matter to a test rather
 * than only to a device: a buffer created without `COPY_DST` cannot be written
 * to, and asserting the number is how a usage flag going missing is caught.
 */
export function installGPUConstants(): void {
  const globals = globalThis as Record<string, unknown>;
  globals.GPUBufferUsage ??= {
    MAP_READ: 1,
    MAP_WRITE: 2,
    COPY_SRC: 4,
    COPY_DST: 8,
    INDEX: 16,
    VERTEX: 32,
    UNIFORM: 64,
    STORAGE: 128,
    INDIRECT: 256,
    QUERY_RESOLVE: 512,
  };
  globals.GPUTextureUsage ??= {
    COPY_SRC: 1,
    COPY_DST: 2,
    TEXTURE_BINDING: 4,
    STORAGE_BINDING: 8,
    RENDER_ATTACHMENT: 16,
  };
  globals.GPUMapMode ??= { READ: 1, WRITE: 2 };
  // A binding's visibility is these flags combined, so a layout that named the
  // wrong stages is caught by the number rather than by a driver refusing it.
  globals.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
}

/** A canvas the backend can ask for a WebGPU context, which jsdom answers with
 * null for.
 *
 * The context records itself rather than going through `wrapDevice`, because a
 * canvas is not part of a device and the browser gate only reads pixels, so
 * none of these three calls happens on either side. */
function fakeCanvas(state: FakeGPU, over?: HTMLCanvasElement): HTMLCanvasElement {
  const getContext = (kind: string) => {
    state.trace.push({ call: 'getContext', kind });
    return kind === 'webgpu' ? context : null;
  };

  const canvas = { width: 800, height: 600, getContext };

  const context = {
    configure(config: GPUCanvasConfiguration) {
      state.context.configured += 1;
      state.trace.push({ call: 'context.configure', format: config.format, usage: config.usage });
    },
    unconfigure() {
      state.context.unconfigured += 1;
      state.trace.push({ call: 'context.unconfigure' });
    },
    getCurrentTexture() {
      state.trace.push({ call: 'context.getCurrentTexture' });
      return { label: 'canvas' };
    },
  };

  // A real element where the caller has one, because a surface adds listeners to
  // its canvas and a plain object has nowhere to put them. Only the context is
  // the double's: the element stays the document's, so its size and its events
  // behave the way a page's do.
  if (over) {
    Object.defineProperty(over, 'getContext', { value: getContext, configurable: true });
    return over;
  }

  return canvas as unknown as HTMLCanvasElement;
}

/**
 * A device, a canvas and the trace of everything the backend did to them. */
export function createFakeGPU({ over }: { over?: HTMLCanvasElement } = {}): FakeGPU {
  installGPUConstants();

  const trace: TraceEntry[] = [];
  const lifetimes = new Lifetimes();
  const state = {
    trace,
    lifetimes,
    context: { configured: 0, unconfigured: 0 },
    mapped: new Uint8Array(0),
    mapRefusal: null as Error | null,
    compilation: [] as GPUCompilationMessage[],
    invalid: new Map<RaisingCall, string>(),
    uncaptured: [] as string[],
    // The specification's floors rather than any machine's, so a test reading one
    // is reading the least a device may report.
    limits: {
      maxTextureDimension2D: 8192,
      maxBindGroups: 4,
      maxUniformBufferBindingSize: 65536,
      maxStorageBufferBindingSize: 134217728,
      maxComputeWorkgroupSizeX: 256,
      maxComputeInvocationsPerWorkgroup: 256,
      maxColorAttachments: 8,
    },
    features: new Set(['timestamp-query', 'depth-clip-control']),
  } as unknown as FakeGPU;

  // An error goes to the innermost scope, which keeps the first it is given and
  // answers with that one, and with none open it reaches the page.
  const scopes: { error: { message: string } | null }[] = [];
  const raise = (call: RaisingCall) => {
    const message = state.invalid.get(call);
    if (message === undefined) return;
    const scope = scopes.at(-1);
    if (scope) scope.error ??= { message };
    else state.uncaptured.push(message);
  };

  // The answers a device would give, and nothing else. Every one of these is
  // reached through the recorder, so a call that is not written down here is a
  // call the recorder does not know about either.
  let takenAway = false;
  let sayLost: (info: GPUDeviceLostInfo) => void = () => {};
  let holding = false;
  let waiting: { resolve: () => void; reject: (cause: Error) => void }[] = [];
  const aborted = () => new Error('the device was lost');
  state.hold = () => (holding = true);
  state.release = () => {
    holding = false;
    for (const one of waiting.splice(0)) one.resolve();
  };
  state.lose = () => {
    takenAway = true;
    for (const one of waiting.splice(0)) one.reject(aborted());
    setTimeout(() => sayLost({ reason: 'unknown', message: 'gone' } as GPUDeviceLostInfo), 5);
  };

  const bare = {
    // Resolved by `lose` alone. A caller reads this the moment it is
    // handed a device, so a stand-in without one is a stand-in a surface cannot
    // be built over at all.
    lost: new Promise<GPUDeviceLostInfo>((resolve) => (sayLost = resolve)),

    // A browser keeps its ceilings on the prototype of the object it hands back,
    // so an empty object over the state is what a report meets rather than the
    // state itself: a read of the object's own keys finds none of them here for
    // the same reason it finds none of them on a card. It is built per read so a
    // test standing for another machine is answered after the device was made.
    get limits() {
      return Object.create(state.limits) as Record<string, number>;
    },

    // A set rather than a list, the way a browser answers, so the sorting the
    // report does is exercised rather than assumed.
    get features() {
      return state.features;
    },

    pushErrorScope() {
      scopes.push({ error: null });
    },

    async popErrorScope() {
      const scope = scopes.pop();
      if (!scope) throw new Error('there is no error scope to pop');
      return scope.error;
    },

    createShaderModule() {
      return { getCompilationInfo: async () => ({ messages: state.compilation }) };
    },

    createBindGroupLayout() {
      return {};
    },

    createPipelineLayout() {
      return {};
    },

    createRenderPipeline() {
      raise('createRenderPipeline');
      return { getBindGroupLayout: (index: number) => ({ label: `layout${index}` }) };
    },

    createComputePipeline() {
      raise('createComputePipeline');
      return {};
    },

    createBuffer(descriptor: GPUBufferDescriptor) {
      // Every range handed out, so giving the mapping up can take them away the
      // way a device does. A device detaches the memory behind a mapping on
      // `unmap`, and a stand-in that left it readable would let a caller hand back
      // a view of it and pass, while the same code reads zeroes off a card.
      let handed: ArrayBuffer[] = [];
      return {
        size: descriptor.size,
        async mapAsync() {
          if (takenAway) throw aborted();
          if (state.mapRefusal) throw state.mapRefusal;
          if (holding) await new Promise<void>((resolve, reject) => waiting.push({ resolve, reject }));
        },
        // A range narrower than the mapping is a narrower answer, as a device gives.
        getMappedRange(offset = 0, size = state.mapped.byteLength - offset) {
          const from = state.mapped.byteOffset + offset;
          const until = state.mapped.byteOffset + Math.min(offset + size, state.mapped.byteLength);
          const range = (state.mapped.buffer as ArrayBuffer).slice(from, until);
          handed.push(range);
          return range;
        },
        unmap() {
          // Transferring a buffer to a clone nobody keeps is what detaches it,
          // since there is no other way to empty one from outside.
          for (const range of handed) structuredClone(range, { transfer: [range] });
          handed = [];
        },
        destroy() {},
      };
    },

    createBindGroup() {
      raise('createBindGroup');
      return {};
    },

    createTexture(descriptor: GPUTextureDescriptor) {
      raise('createTexture');
      const size = descriptor.size as number[];
      return {
        width: size[0],
        height: size[1],
        format: descriptor.format,
        createView: () => ({}),
        destroy() {},
      };
    },

    createSampler() {
      return {};
    },

    createQuerySet(descriptor: GPUQuerySetDescriptor) {
      return { type: descriptor.type, count: descriptor.count, destroy() {} };
    },

    createCommandEncoder() {
      return {
        beginRenderPass: () => ({
          setPipeline() {},
          setBindGroup() {},
          setVertexBuffer() {},
          setIndexBuffer() {},
          draw() {},
          drawIndexed() {},
          drawIndirect() {},
          drawIndexedIndirect() {},
          setStencilReference() {},
          setScissorRect() {},
          beginOcclusionQuery() {},
          endOcclusionQuery() {},
          executeBundles() {},
          end() {},
        }),
        beginComputePass: () => ({
          setPipeline() {},
          setBindGroup() {},
          dispatchWorkgroups() {},
          dispatchWorkgroupsIndirect() {},
          end() {},
        }),
        copyTextureToTexture() {},
        copyBufferToBuffer() {},
        resolveQuerySet() {},
        copyTextureToBuffer() {},
        finish: () => ({}),
      };
    },

    createRenderBundleEncoder() {
      return {
        setPipeline() {},
        setBindGroup() {},
        setVertexBuffer() {},
        setIndexBuffer() {},
        draw() {},
        drawIndexed() {},
        drawIndirect() {},
        drawIndexedIndirect() {},
        finish: () => ({}),
      };
    },

    queue: {
      writeBuffer() {},
      writeTexture() {},
      submit() {
        raise('submit');
      },
    },
  };

  state.device = wrapDevice(bare as unknown as GPUDevice, trace, lifetimes);
  state.canvas = fakeCanvas(state, over);
  state.calls = (name: string) => trace.filter((entry) => entry.call === name);
  state.written = () => {
    const writes = trace.filter((entry) => entry.call === 'writeBuffer');
    return writes.length ? (writes[writes.length - 1]!.data as Float32Array) : undefined;
  };

  return state;
}

/** A frame padded the way a real device pads it, which is rows rounded up to 256
 * bytes. Each pixel carries the row it came from, so a repack that keeps the
 * padding or drops the wrong bytes is visible in the result. */
export function paddedFrame(width: number, height: number): Uint8Array {
  const stride = Math.ceil((width * 4) / 256) * 256;
  const padded = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width * 4; x++) padded[y * stride + x] = y + 1;
    for (let x = width * 4; x < stride; x++) padded[y * stride + x] = 255;
  }
  return padded;
}
