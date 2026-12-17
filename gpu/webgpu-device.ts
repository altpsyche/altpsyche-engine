/**
 * Asking the browser for a WebGPU graphics card, kept apart from the backend.
 *
 * This is separate from `webgpu.ts` on purpose. The backend is the heavy half,
 * over a thousand lines, and a page loads it only after it has decided WebGPU is
 * the backend to use. Deciding that means asking for a card, which is this
 * function, so it runs on every page before any backend is chosen. Were it to
 * live beside the backend, importing it would pull the whole backend in eagerly
 * and a card-less browser would download WebGPU code it can never run. On its
 * own it is a few lines the backend never has to bring with it.
 */

/** The ceilings a caller may ask a device for, by WebGPU's own names. */
export type DeviceLimits = { [Name in Exclude<keyof GPUSupportedLimits, '__brand'>]?: number };

/**
 * Refuses limits this adapter has not got, each by name with both numbers.
 *
 * A caller names a limit because a graph needs it, so a device with less is the wrong
 * device. The browser would refuse it too, and the answer here would be a `null`, which a
 * page reads as a browser without WebGPU. It throws before the adapter is spent, and says
 * every shortfall at once so a caller with a smaller graph asks again only once.
 *
 * A name this browser does not know is refused for the same reason: whether it is
 * misspelled or newer than the browser, nothing here can promise it.
 *
 * An alignment is better the smaller it is, so one of those falls short from above.
 *
 * **To reverse**: ask for the nearer of the two numbers, which hands back a lesser device
 * and says nothing. **What would change the answer**: a caller that wants as much as there
 * is and not a number, which is another field and not this one.
 */
function refuseShortfall(adapter: GPUAdapter, asked: DeviceLimits): void {
  const has = adapter.limits as unknown as Record<string, number | undefined>;
  const short = Object.entries(asked).flatMap(([name, value]) => {
    const most = has[name];
    if (value === undefined) return [];
    if (most === undefined) return [`${name}, which this browser does not know`];
    const enough = isAlignment(name) ? value >= most : value <= most;
    return enough ? [] : [`${name} of ${value}, where the card has ${most}`];
  });
  if (short.length > 0) throw new RangeError(`a device was asked for ${short.join(', and for ')}`);
}

const isAlignment = (name: string) => name.endsWith('Alignment');

/** Refuses a number no device could be asked for. The browser would refuse it too, and
 * the answer here would be a `null` that says nothing about why. */
function checkLimits(asked: DeviceLimits): void {
  for (const [name, value] of Object.entries(asked)) {
    if (value === undefined) continue;
    const whole = Number.isSafeInteger(value) && value >= 0;
    if (whole && (!isAlignment(name) || Number.isInteger(Math.log2(value)))) continue;
    throw new RangeError(
      `a device was asked for ${name} of ${value}, which is no ${isAlignment(name) ? 'power of two' : 'whole number from 0'}`
    );
  }
}

/**
 * Whether this browser will give a graphics card for WebGPU, and the device if
 * it does.
 *
 * Asking for the adapter is the check rather than asking whether the API is
 * there: a browser with no flag set reports `navigator.gpu` and then hands back
 * nothing when asked for a card, so a page that trusted the API's presence would
 * show a blank canvas. An adapter is spent by the device it makes, so this asks
 * for a fresh one every time rather than holding one.
 *
 * Every feature the adapter has is asked for and no limit is. A device is then held to
 * the specification's own limits whatever the card could do, so a graph that runs on one
 * machine is not quietly one that fails on another. `limits` asks for more by name, and one
 * the adapter has not got is a `RangeError` and not a lesser device. `null` still means
 * there is no card to ask.
 */
export async function requestWebGPUDevice(options: { limits?: DeviceLimits } = {}): Promise<GPUDevice | null> {
  const { limits = {} } = options;
  checkLimits(limits);
  if (typeof navigator === 'undefined' || !navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) return null;
  refuseShortfall(adapter, limits);
  try {
    // Everything optional the adapter says it has is asked for, because a device
    // is given only what was asked for however much the card can do, and a frame
    // that wants timing on a card that offers it would otherwise be told the
    // device cannot time anything. Nothing here can be refused: a feature comes
    // off the adapter's own list rather than a list written down.
    return await adapter.requestDevice({
      requiredFeatures: [...adapter.features] as GPUFeatureName[],
      requiredLimits: Object.fromEntries(Object.entries(limits).filter(([, value]) => value !== undefined)),
    });
  } catch {
    return null;
  }
}
