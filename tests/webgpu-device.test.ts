import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestWebGPUDevice } from '@altpsyche/engine';

/** A browser whose adapter has these limits, kept on a prototype as a real one keeps
 * them. It answers with what it was asked for, and refuses more than it has. */
function browserWith(limits: Record<string, number>) {
  const asked: GPUDeviceDescriptor[] = [];
  const adapter = {
    features: new Set(['timestamp-query']),
    limits: Object.create(limits) as Record<string, number>,
    async requestDevice(descriptor: GPUDeviceDescriptor) {
      asked.push(descriptor);
      for (const [name, value] of Object.entries(descriptor.requiredLimits ?? {})) {
        const worse = name.startsWith('min') ? value! < limits[name]! : value! > limits[name]!;
        if (worse || limits[name] === undefined) throw new Error(`no ${name} of ${value}`);
      }
      return {};
    },
  };
  vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => adapter } });
  return asked;
}

const CARD = { maxStorageBuffersPerShaderStage: 10, maxTextureDimension2D: 16384, minUniformBufferOffsetAlignment: 64 };

afterEach(() => vi.unstubAllGlobals());

describe('asking for a device', () => {
  it('asks for every feature and no limit where the caller names none', async () => {
    const asked = browserWith(CARD);
    expect(await requestWebGPUDevice()).not.toBeNull();
    expect(asked).toEqual([{ requiredFeatures: ['timestamp-query'], requiredLimits: {} }]);
  });

  it('asks for a limit the adapter has as it was named, and no other', async () => {
    const asked = browserWith(CARD);
    await requestWebGPUDevice({ limits: { maxStorageBuffersPerShaderStage: 9, minUniformBufferOffsetAlignment: 128 } });
    expect(asked[0]!.requiredLimits).toEqual({ maxStorageBuffersPerShaderStage: 9, minUniformBufferOffsetAlignment: 128 });
  });

  it('holds one the adapter has not got to what it has, and still gives a device', async () => {
    const asked = browserWith(CARD);
    const device = await requestWebGPUDevice({
      limits: { maxStorageBuffersPerShaderStage: 64, minUniformBufferOffsetAlignment: 32 },
    });
    expect(device).not.toBeNull();
    expect(asked[0]!.requiredLimits).toEqual({ maxStorageBuffersPerShaderStage: 10, minUniformBufferOffsetAlignment: 64 });
  });

  it('leaves out a name this browser does not know', async () => {
    const asked = browserWith(CARD);
    expect(await requestWebGPUDevice({ limits: { maxColorAttachments: 8 } })).not.toBeNull();
    expect(asked[0]!.requiredLimits).toEqual({});
  });

  it.each([NaN, -1, 2.5, Infinity])('refuses a limit of %s, by name', async (value) => {
    browserWith(CARD);
    await expect(requestWebGPUDevice({ limits: { maxTextureDimension2D: value } })).rejects.toThrow(
      `asked for maxTextureDimension2D of ${value}, which is no whole number`
    );
  });

  it('refuses an alignment that is no power of two', async () => {
    browserWith(CARD);
    await expect(requestWebGPUDevice({ limits: { minUniformBufferOffsetAlignment: 100 } })).rejects.toThrow('no power of two');
  });
});
