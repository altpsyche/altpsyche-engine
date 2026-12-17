/**
 * Item 41's build-time translation path. Item 75 answered the viability question
 * — can WGSL→GLSL carry the corpus at all — and this is what §9.1 asks for on the
 * back of that answer: **every corpus preset (and every shipped material, of which
 * this library has none yet) translated once by a build step, the result baked and
 * carried so a running page needs no translator.**
 *
 * The translator (`naga`) is a **dev-time tool**, never a runtime dependency
 * (§17 decision 5 keeps this package's `dependencies` at `{}`; §9.1 puts the
 * translator in the build or a lazily-imported chunk). So this step shells out to
 * a `naga` on PATH, bakes its output into a committed artifact, and the artifact —
 * not the translator — is what ships. A scene-tier consumer on WebGL 2 downloads
 * the baked GLSL and no translator. Install naga with
 * `cargo install naga-cli --version 30.0.1`.
 *
 * WebGL 2 authors **GLSL ES 3.00**, so that is the profile the build targets. Nine
 * of the corpus's thirty-four entry points do not translate to es300 — four compute
 * stages, three vertex stages reading a storage buffer, two fragment stages reading
 * a storage texture. **These are not naga failing to translate:** they are the
 * WebGL 2 target lacking the `compute` / `storage-buffer` / `storage-texture`
 * capabilities §10 names, so such a frame is refused by `refusal()` before
 * translation is ever reached (§17 decision 6: GLSL ES 3.00 has no compute stage).
 * The build records them as refusals with the capability named and bakes no GLSL
 * for them. Anything else that will not translate is a genuine untranslatable
 * construct and **fails the build**, naming what naga refused — which is the right
 * place to find out, per §9.1's second consequence.
 *
 * Exit codes: 0 every WebGL 2-authorable entry point translated and the artifact
 * was written; 1 a shader that WebGL 2 could author would not translate (the build
 * fails, naming the construct), or an argument was wrong; 2 no `naga` on PATH.
 *
 * Run it with `npm run translate`. It is not in `gates/all.mjs` for the same
 * reason `gate:card` is not run unattended: it needs a dev tool a clean CI machine
 * has not got, and its output is committed so the tests and the runtime read the
 * bake rather than repeating it.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { EXT, NAGA_VERSION, NO_NAGA, WEBGL2_PROFILE, classify, entryPoints, translateEntry } from '../bin/translate.mjs';
import { loadFromRoot } from './lib.mjs';

// What turns one stage into GLSL is the published command's (item 34 step 3), so the
// fixtures are baked by what a consumer runs. These two are read here by the tests.
export { classify, namedConstruct } from '../bin/translate.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(here, '..', 'fixtures', 'source');
const BAKED = join(SOURCE, 'glsl');
const ARTIFACT = join(BAKED, 'corpus.generated.json');
/** Where a hand-authored GLSL bake lives for a stage naga cannot translate but
 * WebGL 2 can still draw by a raster path this package chose (item 105). naga's
 * es300 target refuses `BUFFER_STORAGE`, so a WGSL scene's read-only storage buffer
 * has no naga bake; item 92 landed the raster path for it — a std140 uniform block
 * indexed by `gl_InstanceID` — and these files are that path hand-authored per
 * preset, overlaid below where naga records a `storage-buffer` skip. Anything naga
 * *can* translate is never hand-authored: this directory is only the gap es300's
 * missing storage-buffer syntax leaves. */
const HANDWRITTEN = join(BAKED, 'handwritten');

/** The naga version this bake was produced with, carried in the artifact so a
 * reader knows what to reinstall to regenerate it. */
export const TRANSLATOR = `naga-cli ${NAGA_VERSION}`;

/**
 * The hand-authored GLSL for one entry point, or null where none exists (item 105).
 * A preset stage naga cannot translate to es300 for want of storage-buffer syntax,
 * but which item 92's raster path *can* draw, carries its GLSL here keyed
 * `<id>.<entry>.<ext>`. The overlay in `translateCorpus` reads this and bakes it in
 * place of the `storage-buffer` skip, so the committed artifact carries the same
 * bake a rebake with naga on PATH would produce — the file is the source, not the
 * hand-edited JSON. Returns null for any stage with no file, so compute and
 * storage-texture skips (and any storage-buffer stage no one hand-authored) stay
 * skips exactly as before.
 * @param {string} id @param {string} entry @param {'vertex' | 'fragment' | 'compute'} stage
 * @returns {string | null}
 */
export function handAuthored(id, entry, stage) {
  const file = join(HANDWRITTEN, `${id}.${entry}.${EXT[stage]}`);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

/**
 * Item 43. Runs one entry point through the same es300 translation the corpus
 * build uses and returns the build's decision for it, so the untranslatable
 * fixtures' gate can prove — against live naga — that a source using a construct
 * WebGL 2 cannot carry is refused with the construct named. Needs `naga` on PATH.
 * @param {string} file — absolute path to a `.wgsl` source
 * @param {string} entry — entry-point name
 * @param {'vertex' | 'fragment' | 'compute'} stage
 */
export function decideEntry(file, entry, stage) {
  return classify(stage, stage === 'compute' ? null : translateEntry(file, { stage, name: entry }));
}

/** Runs the whole build. Kept as a function so a test on a machine with naga can
 * drive it and read the artifact back; the CLI below is the `npm run translate`
 * entry. */
export async function translateCorpus() {
  const files = readdirSync(SOURCE)
    .filter((f) => f.endsWith('.wgsl'))
    .sort();

  // **What the registry says this corpus is**, read rather than written down. This
  // guard was the literal `16` in two places and it expired the moment a
  // seventeenth preset arrived — the same shape as the `11 of 11` that
  // `tests/consumer-check.ts` printed while running thirteen checks, and the shape
  // `docs/ROADMAP.md` names as the one most likely to go stale here. Bumping the
  // number would have moved the expiry rather than removed it, so the check now
  // compares the files on disk against the sources `CAPABILITY_FIXTURES` names.
  // That makes it a stronger guard than it was as well as a durable one: it catches
  // a source file that went missing *and* one that nothing in the registry draws.
  const { CAPABILITY_FIXTURES } = await loadFromRoot('fixtures/capability-fixtures.ts');
  const declared = CAPABILITY_FIXTURES.filter((/** @type {any} */ one) => one.language === 'wgsl')
    .map((/** @type {any} */ one) => one.source)
    .sort();
  const missing = declared.filter((/** @type {string} */ name) => !files.includes(name));
  const unclaimed = files.filter((/** @type {string} */ name) => !declared.includes(name));
  if (missing.length || unclaimed.length) {
    if (missing.length) console.error(`the registry names WGSL sources that are not here: ${missing.join(', ')}`);
    if (unclaimed.length) console.error(`these WGSL sources are here and no fixture names them: ${unclaimed.join(', ')}`);
    process.exit(1);
  }

  /** @type {Record<string, { entries: Record<string, { stage: string, glsl: string }> }>} */
  const presets = {};
  /** @type {Record<string, { entry: string, stage: string, capability: string }[]>} */
  const refused = {};
  /** @type {{ id: string, entry: string, stage: string, construct: string }[]} */
  const failures = [];
  let baked = 0;
  let entryCount = 0;

  for (const file of files) {
    const id = file.replace(/\.wgsl$/, '');
    const src = readFileSync(join(SOURCE, file), 'utf8');
    const eps = entryPoints(src);
    console.log(`\n${file}  (${eps.length} entry points)`);
    for (const ep of eps) {
      entryCount++;
      // Compute is not asked of es300 — WebGL 2 has no compute stage.
      const es300 = ep.stage === 'compute' ? null : translateEntry(join(SOURCE, file), ep);
      const decision = classify(ep.stage, es300);
      if (es300?.ok) {
        /**
         * naga's GLSL backend emits one line that adjusts WGSL's clip space to GLSL's, and
         * it adjusts **two** axes at once:
         *
         *   gl_Position.yz = vec2(-gl_Position.y, gl_Position.z * 2.0 - gl_Position.w);
         *
         * **Both halves are baked as naga emits them** (item 20, step 2d, 2026-09-12).
         * The Z remap is needed because WebGPU's depth range is [0, 1] and GL's is
         * [-1, 1], so without it a depth test compares the wrong numbers. The Y negation
         * is needed because it is the first half of the only way WebGL 2 has of giving
         * WGSL its own framebuffer origin. **A `withoutClipSpaceYFlip` used to stand here
         * and strip the Y half**, and this paragraph is what is left of it: the record of
         * why it existed and of what it cost to find out it was wrong.
         *
         * **Why the strip existed (item 107), and why it was wrong (item 20).** WGSL's
         * `@builtin(position)` has its origin at the top left with y increasing downward;
         * GLSL ES 3.00's `gl_FragCoord` has its origin at the bottom left. The declarative
         * fixes do not exist here — `layout(origin_upper_left)` is desktop GLSL only,
         * `glClipControl` is explicitly not in OpenGL ES, and a negative viewport height
         * is Vulkan's. **What is left is what the WebGPU specification's own
         * coordinate-system discussion names for OpenGL: "flip Y in vertex shader and
         * invert winding direction."** Item 107 kept the negation *and* the readback flip,
         * which turns the picture twice, and measured the mirror that produced —
         * `core-scene` differing on 344,146 of 1,440,000 channels, worst 244, with the
         * hard-jump counts matching on both sides, which is the signature of a mirror since
         * mirroring preserves adjacency. It concluded the negation was wrong. **The
         * negation was right and the pairing was wrong**: the frame it produces is already
         * stored top-first, so the readback must not turn it over, the winding must be
         * inverted with it, and the picture must be turned over on its way to the screen.
         *
         * **Item 8 recorded the measurement that proves it and did not act on it.**
         * Removing the readback flip while keeping the negation "converged to a literal 0
         * of 1,440,000", and it was rejected because the readback flip is correct for
         * hand-authored GLSL. Both halves of that are true. The answer is that the flip is
         * correct *for a hand-authored frame* and wrong for a translated one, so it is
         * conditioned on the frame rather than removed — `GlslFrameGraph.framebufferOrigin`
         * carries which, and `gpu/webgl2-program.ts` reads it.
         *
         * **Why this package has a condition where wgpu and ANGLE have none.** Each of
         * those accepts one source language — wgpu takes WGSL and SPIR-V, ANGLE takes GL
         * ES — so neither has to reconcile two framebuffer conventions through one
         * backend. This package accepts both, `glslFrame` being a published door, so the
         * condition is the cost of that choice rather than a wart in this fix.
         *
         * **What the residual 11, 36 and 18 were.** This paragraph used to read them as
         * "two hardware compilers folding the same arithmetic apart, which is what this
         * gate's tolerance exists for", and that was a guess. Restoring the negation takes
         * them to zero; correcting `gl_FragCoord` in the fragment instead fixed the
         * coordinate for those same presets and left all three exactly where they were. So
         * the residual is not the coordinate and something about this rasterisation removes
         * it — plausibly pixel-centre alignment, unmeasured. Whether they go to zero under
         * this step is a reading and is recorded in `docs/DEVICES.md`.
         *
         */
        const { glsl } = es300;
        (presets[id] ??= { entries: {} }).entries[ep.name] = { stage: ep.stage, glsl };
        baked++;
        console.log(`  BAKE ${ep.stage}:${ep.name}  ${glsl.length} bytes of GLSL ES 3.00`);
      } else if (decision.action === 'skip') {
        // A stage naga refused for a capability WebGL 2 withholds, but which item
        // 92's raster path can still draw, carries a hand-authored bake (item 105).
        // Overlaying it here rather than in a consumer keeps the committed artifact
        // the single thing every reader loads, and keeps that artifact reproducible:
        // a rebake with naga on PATH bakes the same file. Only `storage-buffer` skips
        // are overlaid, since that is the one capability item 92 gave a raster path;
        // compute and storage-texture stay skips (no file, so `hand` is null).
        const hand = decision.capability === 'storage-buffer' ? handAuthored(id, ep.name, ep.stage) : null;
        if (hand !== null) {
          (presets[id] ??= { entries: {} }).entries[ep.name] = { stage: ep.stage, glsl: hand };
          baked++;
          console.log(
            `  BAKE ${ep.stage}:${ep.name}  ${hand.length} bytes of hand-authored GLSL ES 3.00 (naga refused: needs ${decision.capability})`,
          );
        } else {
          (refused[id] ??= []).push({ entry: ep.name, stage: ep.stage, capability: decision.capability });
          console.log(`  SKIP ${ep.stage}:${ep.name}  refused before translation: needs ${decision.capability}`);
        }
      } else if (decision.action === 'fail') {
        failures.push({ id, entry: ep.name, stage: ep.stage, construct: decision.construct });
        console.log(`  FAIL ${ep.stage}:${ep.name}  will not translate -> ${decision.construct}`);
      }
    }
  }

  if (failures.length) {
    console.error(
      `\n${failures.length} WebGL 2-authorable entry point${failures.length === 1 ? '' : 's'} would not translate; ` +
        `the build fails rather than the page:`,
    );
    for (const f of failures) console.error(`  ${f.id} ${f.stage}:${f.entry} -> ${f.construct}`);
    process.exit(1);
  }

  mkdirSync(BAKED, { recursive: true });
  const artifact = {
    // A header a reader can act on: what wrote this, with which tool, at which
    // profile. No date — this file is generated, and Date.now() would churn it
    // on every rebake for no reader's benefit.
    generatedBy: 'gates/translate.mjs',
    translator: TRANSLATOR,
    profile: WEBGL2_PROFILE,
    presets,
    refused,
  };
  writeFileSync(ARTIFACT, JSON.stringify(artifact, null, 2) + '\n');

  console.log(
    `\n${files.length} presets, ${entryCount} entry points: ${baked} baked to GLSL ES 3.00, ` +
      `${entryCount - baked} refused before translation (compute / storage-buffer / storage-texture).`,
  );
  console.log(`artifact written to fixtures/source/glsl/corpus.generated.json`);
  return artifact;
}

/** Where the sources `gates/agree.mjs` draws live, and where their bake goes. */
const AGREEMENT = join(SOURCE, 'agreement');
const AGREEMENT_ARTIFACT = join(BAKED, 'agreement.generated.json');

/** Bakes the small frames the two backends are held to one answer over (item 31 step
 * 4), keyed by file and then by entry. Every stage of them is one WebGL 2 can run, so a
 * stage that will not translate is a broken source and stops the build. */
export function translateAgreement() {
  /** @type {Record<string, Record<string, string>>} */
  const sources = {};
  for (const file of readdirSync(AGREEMENT).filter((f) => f.endsWith('.wgsl')).sort()) {
    /** @type {Record<string, string>} */
    const entries = {};
    for (const { stage, name } of entryPoints(readFileSync(join(AGREEMENT, file), 'utf8'))) {
      const result = translateEntry(join(AGREEMENT, file), { stage, name });
      if (!result.ok) throw new Error(`agreement/${file} ${stage}:${name} will not translate: ${result.message}`);
      entries[name] = result.glsl;
    }
    sources[file.replace(/\.wgsl$/, '')] = entries;
  }
  const artifact = { generatedBy: 'gates/translate.mjs', translator: TRANSLATOR, profile: WEBGL2_PROFILE, sources };
  writeFileSync(AGREEMENT_ARTIFACT, JSON.stringify(artifact, null, 2) + '\n');
  console.log(`${Object.keys(sources).length} agreement sources written to fixtures/source/glsl/agreement.generated.json`);
}

// Run when invoked directly, not when imported by a test for its pure helpers.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await translateCorpus();
    translateAgreement();
  } catch (e) {
    if (/** @type {Error} */ (e).message === NO_NAGA) {
      console.error(`\n${NO_NAGA}`);
      process.exit(2);
    }
    throw e;
  }
}
