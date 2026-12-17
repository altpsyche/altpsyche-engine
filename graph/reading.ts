/**
 * What may be read back out of a buffer a graph names (item 27).
 *
 * Every rule here is about the description and none about a device, so both backends
 * are handed bytes that are already known to be there and neither states a rule.
 */
import { buffer as bufferAt, indexOf } from './handles.js';
import type { BufferHandle } from './handles.js';
import { perDrawBinding, resourceOf } from './types.js';
import type { FrameGraph } from './types.js';

/** The bytes a buffer held, and which frame left them there. */
export interface BufferReading {
  /** Laid out the way the shader writes them, so a typed array over this is the read. */
  bytes: ArrayBuffer;
  /** The last frame that drew this graph before the read, counted from 1 over every
   * frame its renderer has drawn. A surface whose card came back has a new renderer and
   * counts from 1 again. */
  frame: number;
}

/**
 * The bytes a read asks for, held to the buffer the graph declares.
 *
 * Whole fours because a card copies nothing smaller. A per-draw slice is refused because
 * its records came from the page, which still has them, and because the card keeps it as
 * a uniform that nothing copies out of. **To reverse that one**: give the buffer
 * `COPY_SRC` in `gpu/webgpu.ts` and drop the line here.
 */
export function bytesToRead(
  frame: FrameGraph,
  buffer: BufferHandle,
  range: { offset?: number; length?: number } = {}
): { offset: number; length: number } {
  const index = indexOf(buffer);
  const spec = resourceOf(frame, buffer);
  if (spec?.kind !== 'buffer') {
    throw new Error(`the graph "${frame.id}" was asked for the bytes of resource ${index}, which is no buffer it declares`);
  }
  if (frame.pipelines.some((pipeline) => perDrawBinding(pipeline)?.resource === buffer)) {
    throw new Error(
      `the graph "${frame.id}" was asked for the bytes of buffer ${index}, which its draws read a slice at a time and nothing on the card writes`
    );
  }
  const offset = range.offset ?? 0;
  const length = range.length ?? spec.bytes - offset;
  const whole = (n: number) => Number.isInteger(n) && n >= 0 && n % 4 === 0;
  if (!whole(offset) || !whole(length) || offset + length > spec.bytes) {
    throw new RangeError(
      `the graph "${frame.id}" was asked for ${length} bytes at ${offset} of buffer ${index}, which holds ${spec.bytes} and is read in whole fours`
    );
  }
  return { offset, length };
}

/**
 * The handle of the buffer a declaration called `name`.
 *
 * `declaredFrame` takes names and hands back a graph of handles, and a caller reading a
 * buffer needs one. Only its own name answers, not an alias. A graph built by hand has
 * the handle already and may name its buffers too.
 */
export function bufferNamed(frame: FrameGraph, name: string): BufferHandle {
  const index = frame.resources.findIndex((one) => one.kind === 'buffer' && one.name === name);
  if (index < 0) {
    const held = frame.resources.flatMap((one) => (one.kind === 'buffer' && one.name !== undefined ? [`"${one.name}"`] : []));
    throw new Error(`the graph "${frame.id}" names no buffer "${name}"; it names ${held.join(', ') || 'none'}`);
  }
  return bufferAt(index);
}
