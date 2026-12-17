/**
 * Which sampler a WGSL source reads each of its textures through.
 *
 * WGSL keeps a texture and a sampler apart and names the two together at the call that
 * reads. GLSL ES 3.00 has one variable for both, so a translated source says which
 * texture is read and no longer says how. The pair is read here, off the source that
 * still has it, and carried to WebGL 2 as data on the binding (item 31 step 4).
 *
 * It needs nothing, for the reason `wgsl-binding.ts` gives: `toy/frame.ts` imports it and
 * that file is in every bundle that draws.
 *
 * **What it cannot see** is a texture handed to a helper as a parameter, where the call
 * that reads names the parameter. Such a texture is left out, and the backend falls back
 * to the pipeline's first sampler.
 */

/** Where one variable is bound. */
export interface BoundAt {
  group: number;
  binding: number;
}

/** Each texture the source reads through a sampler, with the first sampler that reads
 * it. GLSL can hold one sampler to a texture, and the translator refuses an entry point that uses
 * two, so the first is the only one wherever a translation exists. */
export function samplersRead(source: string): { texture: BoundAt; sampler: BoundAt }[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const textures = new Map<string, BoundAt>();
  const samplers = new Map<string, BoundAt>();
  for (const [, attributes = '', name = '', type = ''] of text.matchAll(
    /((?:@\s*(?:group|binding)\s*\(\s*\d+\s*\)\s*){2})var\s+(\w+)\s*:\s*(texture_\w+|sampler)\b/g
  )) {
    const at = {
      group: Number(/group\s*\(\s*(\d+)/.exec(attributes)?.[1]),
      binding: Number(/binding\s*\(\s*(\d+)/.exec(attributes)?.[1]),
    };
    (type === 'sampler' ? samplers : textures).set(name, at);
  }
  const pairs = new Map<string, { texture: BoundAt; sampler: BoundAt }>();
  // `textureGather` may name a channel before the texture, so the pair is looked for one
  // argument along as well.
  for (const call of text.matchAll(/\btexture(?:Sample|Gather)\w*\s*\(\s*([^,()]+),\s*([^,()]+)(?:,\s*([^,()]+))?/g)) {
    const names = call.slice(1).map((name) => name?.trim() ?? '');
    for (const at of [0, 1]) {
      const texture = textures.get(names[at]!);
      const sampler = samplers.get(names[at + 1]!);
      if (texture && sampler && !pairs.has(names[at]!)) pairs.set(names[at]!, { texture, sampler });
    }
  }
  return [...pairs.values()];
}
