/**
 * Turns a WGSL source into the GLSL ES 3.00 a WebGL 2 frame draws, by running a
 * `naga` the caller has installed (item 34 step 3).
 *
 * **It runs a translator and is not one.** The package keeps no dependencies and no page
 * downloads this: it sits in `bin/`, no door reaches it, and it imports node's own
 * modules and nothing else. `gates/translate.mjs` bakes this repository's fixtures
 * through the same functions, so what a consumer gets is what the gates draw.
 *
 * It is plain JavaScript outside `dist` because the build compiles for a browser and
 * has no types for node. **To reverse**, take `bin` out of `package.json` before a
 * release carries it: after one, it is a command somebody's build runs.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** WebGL 2 authors GLSL ES 3.00, so that is the one profile asked for. */
export const WEBGL2_PROFILE = 'es300';
/** The version the names in `docs/GUIDE-backends.md` were read off. Another may name
 * things differently, so the version that ran is written into what it made. */
export const NAGA_VERSION = '30.0.1';
export const NO_NAGA = `there is no naga on PATH. Install it with: cargo install naga-cli --version ${NAGA_VERSION}`;

/** @typedef {'vertex' | 'fragment' | 'compute'} Stage */

/** naga picks its GLSL stage from the output's extension.
 * @type {Record<Stage, string>} */
export const EXT = { vertex: 'vert', fragment: 'frag', compute: 'comp' };

/** Every `@vertex`/`@fragment`/`@compute` entry point in a source, in file order. A
 * compute entry carries `@workgroup_size(...)` between its stage attribute and `fn`, so
 * the match reaches across attributes to the name. Comments go first, since a stage
 * somebody commented out is not one naga can find.
 * @param {string} source */
export const entryPoints = (source) =>
  [
    ...source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .matchAll(/@(vertex|fragment|compute)\b[\s\S]*?\bfn\s+([A-Za-z0-9_]+)/g),
  ].map((m) => ({ stage: /** @type {Stage} */ (m[1]), name: /** @type {string} */ (m[2]) }));

/** Runs naga. A missing naga throws, and a source it refuses is an answer.
 * @param {string[]} args
 * @returns {{ ok: true, said: string } | { ok: false, message: string }} */
export function naga(args) {
  try {
    return { ok: true, said: execFileSync('naga', args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim() };
  } catch (cause) {
    const error = /** @type {any} */ (cause);
    if (error.code === 'ENOENT') throw new Error(NO_NAGA, { cause });
    return { ok: false, message: (error.stderr?.toString() || error.message).trim() };
  }
}

/**
 * Translates one entry point.
 * @param {string} file @param {{ stage: Stage, name: string }} entry @param {string[]} [overrides] each `name=value`
 * @returns {{ ok: true, glsl: string } | { ok: false, message: string }}
 */
export function translateEntry(file, { stage, name }, overrides = []) {
  const into = mkdtempSync(join(tmpdir(), 'translate-'));
  try {
    const output = join(into, `${name}.${EXT[stage]}`);
    const set = overrides.flatMap((one) => ['--override', one]);
    const ran = naga(['--profile', WEBGL2_PROFILE, '--entry-point', name, ...set, file, output]);
    // One line, since the message is looked through for a feature's name and printed beside an entry's.
    return ran.ok
      ? { ok: true, glsl: readFileSync(output, 'utf8') }
      : { ok: false, message: ran.message.replace(/\s+/g, ' ') };
  } finally {
    rmSync(into, { recursive: true, force: true });
  }
}

/**
 * What is done with one entry point, given its stage and the result of translating it.
 * Pure, so the decision is testable without naga on PATH.
 *
 * - A **compute** stage has no place on WebGL 2, so it is a `compute` refusal read before
 *   naga is asked (`es300` is null here).
 * - A **success** bakes.
 * - A failure naming `BUFFER_STORAGE` is a `storage-buffer` refusal and one naming
 *   `IMAGE_LOAD_STORE` a `storage-texture` refusal: the two features GLSL ES 3.00 has no
 *   syntax for, in the names `refusal` uses.
 * - Anything else is a construct that will not translate and **fails the build**, carrying
 *   naga's message so the construct is named.
 *
 * @param {Stage} stage
 * @param {{ ok: boolean, message?: string } | null} es300
 * @returns {{ action: 'bake' } | { action: 'skip', capability: string } | { action: 'fail', construct: string }}
 */
export function classify(stage, es300) {
  if (stage === 'compute') return { action: 'skip', capability: 'compute' };
  const result = /** @type {{ ok: boolean, message?: string }} */ (es300);
  if (result.ok) return { action: 'bake' };
  const message = /** @type {string} */ (result.message);
  if (message.includes('BUFFER_STORAGE')) return { action: 'skip', capability: 'storage-buffer' };
  if (message.includes('IMAGE_LOAD_STORE')) return { action: 'skip', capability: 'storage-texture' };
  return { action: 'fail', construct: namedConstruct(message) };
}

/**
 * naga's refusals mapped to the construct each is about. Every row is recorded from a real
 * naga-cli 30.0.1 refusal, and `tests/untranslatable.test.ts` re-checks them against a live
 * naga where there is one, so a row that stops matching naga's wording is caught.
 * @type {ReadonlyArray<readonly [string, string]>}
 */
const NAMED_CONSTRUCTS = [
  ['Features(CUBE_TEXTURES_ARRAY)', 'cube-array texture'],
  ['GLSL has no 16-bit float type', '16-bit float (f16)'],
];

/**
 * Names the construct a refusal is about. A message no row recognises still names it: a
 * `Features(X)` message gives its flag `X`, and anything else is naga's own wording. So a
 * new construct is never swallowed, only less tidily named until it earns a row above.
 * @param {string} message a naga refusal, on one line
 * @returns {string}
 */
export function namedConstruct(message) {
  for (const [signature, construct] of NAMED_CONSTRUCTS) {
    if (message.includes(signature)) return construct;
  }
  const feature = message.match(/Features\(([A-Z0-9_ |]+)\)/);
  if (feature) return /** @type {string} */ (feature[1]).trim();
  return message;
}

/**
 * One source as the two fields a frame wants. `glsl` is each stage's text by its entry
 * point, for a pipeline's `source.glsl` to pick its two out of, because which fragment
 * runs with which vertex is the graph's to say and not the file's.
 *
 * A stage WebGL 2 has no place for is listed in `refused` under its capability, and then
 * `translated` is false: a frame running that stage cannot draw there, and whether a frame
 * runs it is not in the file either. A stage that should translate and does not throws.
 *
 * @param {string} file @param {string[]} [overrides] each `name=value`
 * @returns {{ translated: boolean, glsl: Record<string, string>, refused: Record<string, string>, translator: string }}
 */
export function translateFile(file, overrides = []) {
  const entries = entryPoints(readFileSync(file, 'utf8'));
  const version = naga(['--version']);
  // The whole file first, so a mistake in it is told once and as naga lays it out.
  const read = naga([file]);
  if (!read.ok) throw new Error(`naga does not accept ${file}:\n${read.message}`);
  if (!entries.length) throw new Error(`${file} declares no entry point`);

  /** @type {Record<string, string>} */
  const glsl = {};
  /** @type {Record<string, string>} */
  const refused = {};
  const failed = [];
  for (const entry of entries) {
    const es300 = entry.stage === 'compute' ? null : translateEntry(file, entry, overrides);
    const decision = classify(entry.stage, es300);
    if (decision.action === 'skip') refused[entry.name] = decision.capability;
    else if (decision.action === 'fail') failed.push(`the ${entry.stage} stage "${entry.name}" of ${file} will not translate: ${decision.construct}`);
    else if (es300?.ok) glsl[entry.name] = es300.glsl;
  }
  if (failed.length) throw new Error(failed.join('\n'));
  return {
    translated: Object.keys(refused).length === 0,
    glsl,
    refused,
    translator: `naga ${version.ok ? version.said : 'of an unknown version'}`,
  };
}
