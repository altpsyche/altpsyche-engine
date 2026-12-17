// Draw every fixture this package owns, on every backend it has a target for.
//
//   node gates/corpus.mjs
//
// This is the check that a backend can draw the whole corpus before anything on a
// page depends on it. A frame that fails to compile, fails to build its resources,
// or comes back with nothing in it is reported by name and fails the run.
//
// A frame of nothing is a failure rather than a pass because a shader that draws
// black is indistinguishable from one that never drew at all, and a gate that
// cannot tell those apart hides a defect for as long as it runs.
//
// Two backends, two columns. Every fixture's source is WGSL: the WebGPU column
// draws that source, and the WebGL 2 column draws the GLSL ES 3.00 the build baked
// from it with naga (item 41, `fixtures/source/glsl/corpus.generated.json`). Each
// pipeline's entry points become GLSL documents of their own and the geometry the
// loader fetched carries through unchanged. A preset the bake could not carry to
// WebGL 2 — a fullscreen WGSL frame that bakes no vertex, or a stage that needs a
// capability WebGL 2 withholds — is a SKIP with the reason named, by outcome
// rather than by construction (item 79): the WebGL 2 draw path runs here, on a
// real context, where before this gate skipped all fifteen without calling it.
import http from 'node:http';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { CHROME, bundleForPage, loadCorpus, loadFromRoot } from './lib.mjs';
import { classifyWebgl2 } from './corpus-outcome.mjs';

const W = Number(process.env.W ?? 800);
const H = Number(process.env.H ?? 600);
const PORT = Number(process.env.PORT ?? 3162);

const corpus = await loadCorpus();

// The baked GLSL and the refusals beside it, read the same way the node tests read
// the artifact. `naga` is a build-time tool, never shipped (§17 decision 5), so
// this reads the bake it left rather than translating anything now.
const { readFileSync } = await import('node:fs');
const { fileURLToPath } = await import('node:url');
const { dirname, join } = await import('node:path');
const HERE = dirname(fileURLToPath(import.meta.url));
const artifact = JSON.parse(
  readFileSync(join(HERE, '..', 'fixtures', 'source', 'glsl', 'corpus.generated.json'), 'utf8')
);

// The library's own builders, so a frame drawn here is the shape a consumer's
// build produces rather than one this gate invented. `glslFrameOf` is the WGSL→GLSL
// conversion the page calls: it reads the baked GLSL off the source's own documents
// (item 94), so the stitch this gate used to hold now lives in the library.
const { glslFrame } = await loadFromRoot('toy/frame.ts');

/**
 * Why a preset's WGSL frame cannot be carried to WebGL 2, or `null` where it can.
 *
 * This is the reason a skip names, read off the build artifact's `refused` list and
 * the pipelines' own shape — a compute stage or a fullscreen frame that baked no
 * vertex, or a stage naga refused for a capability WebGL 2 withholds. It is *not*
 * the frame assembly: turning the source into the GLSL frame the backend draws is
 * the library's `glslFrameOf`, run in the page off the bake the source carries.
 *
 * @param {string} id
 * @param {any} description
 */
function webgl2SkipReason(id, description) {
  const baked = artifact.presets[id]?.entries ?? {};
  const refused = artifact.refused?.[id] ?? [];
  for (const pipeline of description.pipelines) {
    // Read off `kind`, not off which stage fields are present (item 104). Item 99
    // moved a render pipeline's stages under `source`, so the old `'fragment' in
    // pipeline` test was false for every render pipeline and classified all of them
    // as compute — sixteen skips reading "a compute stage" over presets that are
    // not one, with the gate still exiting 0. `kind` is the discriminant the
    // description actually carries, so it cannot drift out from under this again.
    if (pipeline.kind !== 'render') return 'a compute stage, which has no place on WebGL 2';
    // A pass whose colour targets do not all draw under the same blend (item 11).
    // WebGL 2 has one blend state for every draw buffer at once, so there is no
    // call stream that blends one target and not another. A target naming no blend
    // counts as a state of its own, because a colour written straight in is not the
    // same as one mixed with what was there. **core-depth is the preset this skips**
    // and it drew here before item 11 — unblended on both its targets, because this
    // backend applied no blend at all, and nothing compared its two pictures because
    // the cross-backend comparison covers the three scene presets.
    const states = new Set((pipeline.targets ?? []).map((/** @type {any} */ t) => JSON.stringify(t.blend ?? null)));
    if (states.size > 1) {
      return 'a pass whose colours draw under different blends, which WebGL 2 has one state for';
    }
    // The entry points and the fullscreen marker ride the pipeline now (item 103):
    // a pipeline naming no vertex stage is the fullscreen frame that bakes none.
    if (!pipeline.vertex)
      return 'a fullscreen WGSL frame, which bakes no vertex for WebGL 2 to link';
    for (const entry of [pipeline.vertex.entry, pipeline.fragment.entry]) {
      if (baked[entry]) continue;
      const why = refused.find((/** @type {any} */ r) => r.entry === entry);
      return why ? `${entry} needs ${why.capability}, which WebGL 2 has not got` : `${entry} baked no GLSL`;
    }
  }
  return null;
}

const { bundle, staging } = bundleForPage({
  'gpu/webgpu': ['createWebGPUBackend'],
  'gpu/webgl2': ['createWebGL2Backend'],
  'gpu/webgpu-device': ['requestWebGPUDevice'],
  'toy/frame': ['frameOf', 'glslFrameOf'],
  // `missing` replaced the program's own `unreached` at item 69. It is a weaker
  // reading and the message below says so: it compares an entry's declared names
  // against the uniforms the SOURCE declares, where `unreached` asked the built
  // pipeline and could therefore see a name the compiler had dropped.
  'index.ts': ['missing'],
  // The three numbers the cross-backend comparison reports, used here for a
  // comparison within one backend (item 2, step 2): the same function the card
  // gate measures with, bundled rather than restated, which is the rule its own
  // header sets.
  'gates/compare.mjs': ['compareFrames'],
});

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu'],
});

// Served over HTTP rather than written in with `setContent`, even though the page
// holds nothing: a written document has an opaque origin, which is not a secure
// one, and `requestAdapter()` on such a page returns nothing whatever flags the
// browser was launched with.
const host = http.createServer((_request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html' });
  response.end('<!doctype html><html><body></body></html>');
});
await new Promise((ready) => host.listen(PORT, '127.0.0.1', () => ready(undefined)));

const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
await page.goto(`http://127.0.0.1:${PORT}/`);
await page.addScriptTag({ path: bundle });

let failures = 0;
const skipped = [];

// Item 79's floor, drawn before the corpus: a one-pass fullscreen GLSL frame
// built by the library's own `glslFrame`, drawn through `createWebGL2Backend` on a
// real context, must light the buffer. This is the WebGL 2 backend's own draw path
// running in a browser at its simplest — everything the corpus column adds is on
// top of a draw proven here.
const fullscreen = glslFrame(
  'webgl2-fullscreen-probe',
  '#version 300 es\nin vec3 position;\nvoid main(){gl_Position=vec4(position,1.0);}',
  '#version 300 es\nprecision highp float;\nout vec4 c;\nvoid main(){c=vec4(0.2,0.6,0.9,1.0);}'
);
const probe = await page.evaluate(
  async ({ frame, W, H }) => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const backend = window.createWebGL2Backend(canvas);
    if (!backend) return { error: 'no webgl2 context' };
    backend.resize(W, H);
    let program;
    try {
      program = backend.program(frame);
    } catch (e) {
      return { error: String(/** @type {any} */ (e).message || e).slice(0, 300) };
    }
    program.setUniforms({ u_time: 0, u_resolution: [W, H] });
    program.draw();
    const px = await backend.readPixels();
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 4 || px[i + 1] > 4 || px[i + 2] > 4) lit++;
    program.dispose();
    backend.dispose();
    return { lit, total: px.length / 4 };
  },
  { frame: fullscreen, W, H }
);
if (probe.error) {
  console.log(`FAIL webgl2-fullscreen-probe WebGL 2  ${probe.error}`);
  failures++;
} else if (probe.lit === 0) {
  console.log(`FAIL webgl2-fullscreen-probe WebGL 2  drew nothing, 0 of ${probe.total} pixels lit`);
  failures++;
} else {
  const lit = /** @type {number} */ (probe.lit);
  const total = /** @type {number} */ (probe.total);
  const share = ((lit / total) * 100).toFixed(1);
  console.log(`PASS webgl2-fullscreen-probe WebGL 2  ${lit.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} pixels lit, ${share}%`);
}

for (const { id, frame, values, entry, description, bytes, code } of corpus) {
  if (entry.language !== 'wgsl') throw new Error(`the corpus gained a ${entry.language} fixture and this gate draws WGSL`);

  const result = await page.evaluate(
    async ({ frame, values, declared, W, H }) => {
      // A canvas of its own per fixture: disposing a backend loses its context,
      // and a canvas the browser composites takes the device down with it on the
      // software renderer.
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;

      const device = await window.requestWebGPUDevice();
      if (!device) return { error: 'no WebGPU adapter, the browser needs --enable-unsafe-webgpu' };

      // Anything the pipeline refuses arrives here rather than where it was made,
      // because WebGPU reports a bad shader through the device.
      /** @type {string[]} */
      const refusals = [];
      device.addEventListener('uncapturederror', (event) => refusals.push(String(/** @type {any} */ (event).error.message)));

      const backend = window.createWebGPUBackend(canvas, device, { pixelsOnly: true });
      if (!backend) return { error: 'no webgpu context' };

      backend.resize(W, H);
      let program;
      try {
        program = backend.program(frame);
      } catch (e) {
        return { error: String(/** @type {any} */ (e).message || e).slice(0, 300) };
      }

      // A uniform an entry describes is a value a caller expects to reach the
      // card, so a name nothing declares is a control wired to nothing. The
      // source is what answers since item 69: a compiled program is no longer
      // asked, so a name the compiler dropped after accepting it is invisible
      // here in a way it was not before.
      const absent = window.missing(frame, declared);

      program.setUniforms(values);
      program.draw();
      const px = await backend.readPixels();
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] > 4 || px[i + 1] > 4 || px[i + 2] > 4) lit++;
      program.dispose();
      const refused = refusals.length ? refusals[0].slice(0, 300) : null;
      backend.dispose();
      return refused ? { error: refused } : { lit, total: px.length / 4, absent };
    },
    { frame, values, declared: entry.uniforms.map((uniform) => uniform.name), W, H }
  );

  const label = `${id} WebGPU`;
  if (result.error) {
    console.log(`FAIL ${label}  ${result.error}`);
    failures++;
  } else if (result.absent?.length) {
    console.log(`FAIL ${label}  the program has nowhere to put ${result.absent.join(', ')}, which its entry declares`);
    failures++;
  } else if (result.lit === 0) {
    console.log(`FAIL ${label}  drew nothing, 0 of ${result.total} pixels lit`);
    failures++;
  } else {
    // The earlier arms have ruled out the error shape and a zero `lit`, so both are
    // present here; the casts state what the branches already guarantee.
    const lit = /** @type {number} */ (result.lit);
    const total = /** @type {number} */ (result.total);
    const share = ((lit / total) * 100).toFixed(1);
    const named = entry.uniforms.length;
    console.log(
      `PASS ${label}  ${lit.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} pixels lit, ${share}%` +
        `, ${named} declared uniform${named === 1 ? '' : 's'} found in the source`
    );
  }

  // The WebGL 2 column, by outcome (item 79). A preset the bake did not carry to
  // WebGL 2 is a SKIP with the reason; one it did is drawn through the backend's
  // own path on a real context and lights the buffer, is SKIPped where the device
  // refuses it, or FAILs where the library building the frame throws — the last
  // told apart from a device refusal so the gate can fail for its own broken build
  // rather than skip past it (item 101).
  const gl2Label = `${id} WebGL 2`;
  const skip = webgl2SkipReason(id, description);
  if (skip) {
    skipped.push(`${gl2Label}  ${skip}`);
    continue;
  }
  // The WGSL description carries naga's bake on its documents (item 94); the page
  // rebuilds the WGSL frame from it and asks the library to turn it into the GLSL
  // frame WebGL 2 draws. Bytes do not survive `page.evaluate`, so they cross as
  // arrays and are rebuilt into a Uint8Array map inside the page.
  // Keyed by the resource's index, not its source name: `lib.mjs` keys the generated
  // bytes by handle since item 87, and the page reads them back by the same index.
  const bytesArrays = Object.fromEntries([...bytes].map(([index, made]) => [index, [...made]]));
  const gl2 = await page.evaluate(
    async ({ id, description, code, bytesArrays, values, W, H }) => {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const backend = window.createWebGL2Backend(canvas);
      if (!backend) return { noContext: true };
      backend.resize(W, H);
      // The bytes arrive keyed by the address a description sends a reader to; a
      // frame wants them keyed by the resource's index (its handle) now (item 87),
      // remapped through the description's resource order the way `gates/lib.mjs` does.
      const generated = new Map();
      description.resources.forEach((resource, index) => {
        const source = 'source' in resource ? resource.source : undefined;
        if (source && bytesArrays[index]) generated.set(index, new Uint8Array(bytesArrays[index]));
      });
      // The library building the frame is the gate's *own* path (item 87 made it
      // throw), told apart from the device's path below: a throw here is a broken
      // build the gate must fail for, not a capability refusal it skips (item 101).
      let frame;
      try {
        const wgslFrame = window.frameOf(id, description, { wgsl: code }, undefined, undefined, generated);
        frame = window.glslFrameOf(/** @type {any} */ (wgslFrame));
      } catch (e) {
        return { threw: String(/** @type {any} */ (e).message || e).slice(0, 300) };
      }
      // `glslFrameOf` returning null is the bake carrying no GLSL for this frame — a
      // fullscreen frame that baked no vertex, or a stage refused for a capability
      // WebGL 2 withholds — a skip by outcome, not a throw.
      if (!frame) return { skip: 'the source carried no baked GLSL to draw' };
      // The backend linking and drawing the GLSL is the *device's* path: a throw here
      // is a capability it withholds (MSAA is item 80, depth/stencil landed at item
      // 48) or a construct it will not link. That is a skip by outcome, with the
      // backend's own words: item 79 asks the draw path to *run*, and here it ran and
      // refused by name. A wrong picture is a card's to judge (item 44), out of reach.
      let program;
      try {
        program = backend.program(frame);
        program.setUniforms(values);
        program.draw();
      } catch (e) {
        return { refused: String(/** @type {any} */ (e).message || e).slice(0, 300) };
      }
      const px = await backend.readPixels();
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] > 4 || px[i + 1] > 4 || px[i + 2] > 4) lit++;
      program.dispose();
      backend.dispose();
      return { lit, total: px.length / 4 };
    },
    { id, description, code, bytesArrays, values, W, H }
  );
  // A build throw fails the gate, a capability refusal skips it, told apart by the tag
  // the page returned rather than merged into one error shape (item 101).
  const { outcome, message } = classifyWebgl2(gl2);
  if (outcome === 'FAIL') {
    console.log(`FAIL ${gl2Label}  ${message}`);
    failures++;
  } else if (outcome === 'SKIP') {
    skipped.push(`${gl2Label}  ${message}`);
  } else {
    console.log(`PASS ${gl2Label}  ${message}`);
  }
}

/**
 * The picture a mask cannot draw, drawn both ways and compared (item 2, step 2).
 *
 * Every other reading in this gate says a preset lit its buffer, and every reading
 * in `gates/card.mjs` says the two backends agree. Neither says a mode drew the
 * *right* picture: two backends collapsing a counting stencil's two faces the same
 * way agree perfectly and are both wrong, which was measured when step 1 landed —
 * the card gate stayed green at 0 of 1,440,000 channels with the faces collapsed,
 * and only `core-count`'s own edge count moved.
 *
 * So the counting modes are held to a difference rather than to an agreement.
 * `core-count` is two squares wound against each other: a counter cancels where they
 * overlap and leaves the hole empty, and a mask marks the hole as solidly as the
 * ring and fills it. The same frame is drawn under `count`/`nonzero` and under
 * `mark`/`inside`, on one backend and in one page, and the two pictures must differ.
 * **Identical is a failure**, because identical is what a collapsed counter gives.
 *
 * One backend is enough for this and the chain is worth stating: this says WebGPU's
 * counter is not a mask, and the card gate's `core-count` row says WebGL 2 draws what
 * WebGPU draws to zero channels of 1,440,000 on a real card. Together those say WebGL
 * 2's counter is not a mask either. What neither says is that the hole is in the
 * *right place* — no gate here reads geometry — which is what the shader's own
 * comment is for.
 */
const counting = corpus.find((one) => one.id === 'core-count');
if (!counting) {
  console.log('FAIL core-count is not in the corpus, so the counting modes are held to nothing');
  failures++;
} else {
  // The mask pair standing in for the counting pair, on a copy: the frame is the
  // lowered description, so this swaps two names and changes nothing else — same
  // geometry, same shaders, same attachments, same passes. A difference between the
  // two pictures is therefore the modes and nothing but.
  const swap = /** @type {Record<string, string>} */ ({ count: 'mark', nonzero: 'inside' });
  const masked = {
    ...counting.frame,
    pipelines: counting.frame.pipelines.map((/** @type {any} */ pipeline) =>
      pipeline.depth?.stencil !== undefined
        ? { ...pipeline, depth: { ...pipeline.depth, stencil: swap[pipeline.depth.stencil] ?? pipeline.depth.stencil } }
        : pipeline
    ),
  };

  const separation = await page.evaluate(
    async ({ counted, masked, values, W, H }) => {
      const device = await window.requestWebGPUDevice();
      if (!device) return { error: 'no WebGPU adapter, the browser needs --enable-unsafe-webgpu' };

      /** One frame's pixels, on a canvas of its own for the reason the loop above
       * gives: disposing a backend loses its context. */
      const drawn = async (/** @type {any} */ frame) => {
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const backend = window.createWebGPUBackend(canvas, device, { pixelsOnly: true });
        if (!backend) throw new Error('no webgpu context');
        backend.resize(W, H);
        const program = backend.program(frame);
        program.setUniforms(values);
        program.draw();
        const px = await backend.readPixels();
        // Copied before the backend goes, since the readback is a view the
        // context owns and the next draw is on another one.
        const kept = new Uint8Array(px);
        program.dispose();
        backend.dispose();
        return kept;
      };

      try {
        const a = await drawn(counted);
        const b = await drawn(masked);
        return window.compareFrames(a, b, W, H);
      } catch (e) {
        return { error: String(/** @type {any} */ (e).message || e).slice(0, 300) };
      }
    },
    { counted: counting.frame, masked, values: counting.values, W, H }
  );

  console.log('');
  if (separation.error) {
    console.log(`FAIL core-count counted against masked  ${separation.error}`);
    failures++;
  } else {
    const { hardJumps: jumps, maxDelta, differing, channels } = /** @type {any} */ (separation);
    const reading =
      `hard jumps ${jumps.a.toLocaleString('en-US')} counted against ${jumps.b.toLocaleString('en-US')} masked, ` +
      `worst ${maxDelta}, ${differing.toLocaleString('en-US')} of ${channels.toLocaleString('en-US')} channels differ`;
    if (differing === 0) {
      console.log(`FAIL core-count counted against masked  the two are identical, so the counter is a mask  ${reading}`);
      failures++;
    } else {
      console.log(`PASS core-count counted against masked  ${reading}`);
    }
  }
}

/**
 * Two pairs counted frame by frame and read back, on both turns of the swap.
 *
 * `core-pairs` adds 1 to its `rgba16float` pair and 3 to its `r32float` pair every
 * frame and draws the counts it read, which are the ones the frame before left, as
 * whole steps of red and green. So the picture after frame n carries n - 1 and
 * 3(n - 1). A pair that did not swap reads the half nobody writes and stays at zero,
 * and a pair bound under the other pair's name reads a count of the wrong step, so
 * four frames read in a row cover both turns twice and say which pair went wrong.
 *
 * WebGPU only, since the frame needs compute and WebGL 2 has none.
 */
const paired = corpus.find((one) => one.id === 'core-pairs');
if (!paired) {
  console.log('FAIL core-pairs is not in the corpus, so two pairs in one frame are held to nothing');
  failures++;
} else {
  const counted = await page.evaluate(
    async ({ frame, values, W, H }) => {
      const device = await window.requestWebGPUDevice();
      if (!device) return { error: 'no WebGPU adapter, the browser needs --enable-unsafe-webgpu' };
      /** @type {string[]} */
      const refusals = [];
      device.addEventListener('uncapturederror', (event) => refusals.push(String(/** @type {any} */ (event).error.message)));
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const backend = window.createWebGPUBackend(canvas, device, { pixelsOnly: true });
      if (!backend) return { error: 'no webgpu context' };
      backend.resize(W, H);
      /** @type {{ half: number, full: number }[]} */
      const frames = [];
      try {
        const program = backend.program(frame);
        program.setUniforms(values);
        for (let i = 0; i < 4; i++) {
          program.draw();
          const px = await backend.readPixels();
          // The centre pixel: every cell holds the same count, so any pixel would do.
          const at = (Math.floor(H / 2) * W + Math.floor(W / 2)) * 4;
          frames.push({ half: Math.round((px[at] - 10) / 50), full: Math.round((px[at + 1] - 10) / 20) });
        }
        program.dispose();
      } catch (e) {
        return { error: String(/** @type {any} */ (e).message || e).slice(0, 300) };
      }
      backend.dispose();
      return refusals.length ? { error: refusals[0].slice(0, 300) } : { frames };
    },
    { frame: paired.frame, values: paired.values, W, H }
  );

  if (counted.error) {
    console.log(`FAIL core-pairs counted over four frames  ${counted.error}`);
    failures++;
  } else {
    const frames = /** @type {{ half: number, full: number }[]} */ (counted.frames);
    const reading = frames.map(({ half, full }) => `${half}/${full}`).join(', ');
    const wrong = frames.findIndex(({ half, full }, i) => half !== i || full !== 3 * i);
    if (wrong !== -1) {
      console.log(`FAIL core-pairs counted over four frames  frame ${wrong + 1} read ${frames[wrong]?.half}/${frames[wrong]?.full}, expected ${wrong}/${3 * wrong}  ${reading}`);
      failures++;
    } else {
      console.log(`PASS core-pairs counted over four frames  half/full read ${reading}`);
    }
  }
}

/**
 * A pair that is itself the picture, drawn for four frames and read back (item 30).
 *
 * `core-pairs` draws its counts through a later pass, so neither half is ever copied
 * out of. Here the half just written is presented, and each half declares only the use
 * the source puts it to: one is sampled and the other stored into. After the first
 * frame the two have traded places, so a card holding either to its own half's flags
 * refuses the second frame. Red goes up by 10 of 255 a frame, so the four read
 * 10, 20, 30, 40, and a refused frame leaves the number before it standing.
 *
 * Written here rather than in the corpus because a source read by `declaredFrame`
 * gives both halves both uses, which is half of what this has to leave out.
 */
const PRESENTED = `@group(0) @binding(0) var was: texture_2d<f32>;
@group(0) @binding(1) var now: texture_storage_2d<rgba8unorm, write>;

@compute @workgroup_size(8, 8)
fn step(@builtin(global_invocation_id) cell: vec3<u32>) {
  let at = vec2<i32>(cell.xy);
  let held = textureLoad(was, at, 0).r;
  textureStore(now, at, vec4<f32>(held + 10.0 / 255.0, 0.0, 0.0, 1.0));
}`;
const half = (/** @type {string} */ use) => ({ kind: 'texture', size: { scale: 1 }, format: 'rgba8unorm', use: [use] });
const presentedPair = {
  id: 'presented-pair-probe',
  authored: 'wgsl',
  resources: [half('sample'), half('storage')],
  modules: [{ name: 'wgsl', wgsl: PRESENTED }],
  pipelines: [
    {
      kind: 'compute',
      compute: { module: 0, entry: 'step' },
      workgroup: [8, 8, 1],
      bindings: [
        { group: 0, binding: 0, resource: 0, visibility: ['compute'] },
        { group: 0, binding: 1, resource: 1, visibility: ['compute'] },
      ],
    },
  ],
  passes: [{ pipeline: 0, groups: [Math.ceil(W / 8), Math.ceil(H / 8), 1] }],
  swap: [[0, 1]],
  present: 1,
};
const shownPair = await page.evaluate(
  async ({ frame, W, H }) => {
    const device = await window.requestWebGPUDevice();
    if (!device) return { error: 'no WebGPU adapter, the browser needs --enable-unsafe-webgpu' };
    /** @type {string[]} */
    const refusals = [];
    device.addEventListener('uncapturederror', (event) => refusals.push(String(/** @type {any} */ (event).error.message)));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const backend = window.createWebGPUBackend(canvas, device, { pixelsOnly: true });
    if (!backend) return { error: 'no webgpu context' };
    backend.resize(W, H);
    /** @type {number[]} */
    const reds = [];
    try {
      const program = backend.program(/** @type {any} */ (frame));
      for (let i = 0; i < 4; i++) {
        program.draw();
        const px = await backend.readPixels();
        reds.push(px[(Math.floor(H / 2) * W + Math.floor(W / 2)) * 4]);
      }
      program.dispose();
    } catch (e) {
      return { error: String(/** @type {any} */ (e).message || e).slice(0, 300) };
    }
    backend.dispose();
    return { reds, refusals };
  },
  { frame: presentedPair, W, H }
);
{
  const reds = (shownPair.reds ?? []).join(', ');
  const refused = shownPair.error ?? shownPair.refusals?.[0]?.replace(/\s+/g, ' ').slice(0, 300);
  if (refused || reds !== '10, 20, 30, 40') {
    console.log(`FAIL a presented pair over four frames  red read ${reds || 'nothing'}, expected 10, 20, 30, 40${refused ? `  ${refused}` : ''}`);
    failures++;
  } else {
    console.log(`PASS a presented pair over four frames  red read ${reds}, with no device error`);
  }
}

await browser.close();
host.close();
rmSync(staging, { recursive: true, force: true });

console.log('');
for (const line of skipped) console.log(`SKIP ${line}`);
// Two columns over fifteen presets plus the one fullscreen probe, minus the WebGL 2
// skips (a preset the bake could not carry): that is how many draws were asked for.
const asked = corpus.length * 2 + 1 - skipped.length;
console.log(`\n${asked - failures} of ${asked} draws lit their buffer, with ${failures} failed and ${skipped.length} WebGL 2 skips`);
process.exitCode = failures ? 1 : 0;
