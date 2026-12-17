// Exercise the live surface: does it run, pause, resize and survive the card
// being taken away.
//
//   node gates/surface.mjs
//
// Every one of these is a thing a page depends on and none of them shows up in
// a screenshot. A paused canvas and a running one look the same in a still, and
// a lost context looks like a black rectangle, which is exactly what the
// recovery path exists to prevent.
import http from 'node:http';
import { readFileSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { CHROME, bundleForPage, loadCorpus, loadFromRoot } from './lib.mjs';

const PORT = Number(process.env.PORT ?? 3161);

// The descriptions are built by the library's own builders, so a probe of the live
// surface cannot pass against a shape only it makes.
const { glslFrame, glslFrameOf, wgslFrame } = await loadFromRoot('toy/frame.ts');
const { COUNTER, COUNTED, FIRST, NINE, ROUND, TRADED, WAS, NOW, TALLY, LIST, TALLIED } = /** @type {typeof import('../fixtures/counter.js')} */ (await loadFromRoot('fixtures/counter.ts'));
const { BY_PAIR, BY_TURNS, FIELD, stepping } = /** @type {typeof import('../fixtures/steps.js')} */ (await loadFromRoot('fixtures/steps.ts'));
const { AGREEMENTS } = /** @type {typeof import('../fixtures/agreement.js')} */ (await loadFromRoot('fixtures/agreement.ts'));
/** A drawn run that goes round as often as it is fed, in each backend's language. */
const ADDING = /** @type {import('../graph/types.js').WgslFrameGraph} */ (AGREEMENTS.find((one) => one.frame.id === 'agree-repeat-fed')?.frame);
const corpus = await loadCorpus();
/** @param {string} id */
const fixture = (id) => {
  const found = corpus.find((one) => one.id === id);
  if (!found) throw new Error(`no ${id} fixture in the corpus`);
  return found;
};

const VERTEX = 'attribute vec3 position;void main(){gl_Position=vec4(position.xy,0.0,1.0);}';

const GRAPH = glslFrame(
  'surface-probe',
  VERTEX,
  'precision highp float;uniform float u_time;uniform vec2 u_resolution;' +
    'void main(){vec2 uv=gl_FragCoord.xy/u_resolution;gl_FragColor=vec4(uv,abs(sin(u_time)),1.0);}',
);

// A swap is what a reader does by moving a control or pressing compile, and
// every one of them arrives as a new source over a canvas that stays put.
const SECOND = glslFrame(
  'surface-probe-second',
  VERTEX,
  'precision highp float;void main(){gl_FragColor=vec4(1.0,0.0,0.0,1.0);}',
);

// The same shader, the same length, a different colour. A reader editing a
// constant produces exactly this, and a program cache that cannot tell the two
// apart hands back the one being replaced.
const SAME_LENGTH = glslFrame(
  'surface-probe-second',
  VERTEX,
  'precision highp float;void main(){gl_FragColor=vec4(0.0,0.0,1.0,1.0);}',
);

const BROKEN = glslFrame(
  'surface-probe-broken',
  VERTEX,
  'precision highp float;void main(){gl_FragColor=notAFunction(1.0);}',
);

// The other backend, and the reason it is a second phase rather than four more
// checks in the first: a canvas hands out one kind of graphics context for as
// long as it exists, and `navigator.gpu` is missing altogether on a document
// written in with `setContent`, because that origin is not secure. So this half
// needs its own canvas and a page served over HTTP.
//
// Its canvas is also left out of the document, and that is not tidiness. On the
// software renderer this runs against, a canvas configured for WebGPU takes the
// device down with it: measured at 3 frames in a second and then
// `device.lost` resolving with the reason `destroyed`, against 54 frames a
// second on a canvas nobody composites. On the real card an on-screen canvas
// draws for as long as the page is open.
const WGSL_BLOCK = [
  { name: 'u_time', offset: 0, size: 4 },
  { name: 'u_resolution', offset: 8, size: 8 },
];

const WGSL_CODE = `struct Frame { u_time : f32, u_resolution : vec2<f32> };
@binding(0) @group(0) var<uniform> frame : Frame;

@fragment
fn fragMain(@builtin(position) at : vec4f) -> @location(0) vec4f {
  let uv = at.xy / frame.u_resolution;
  return vec4f(uv, abs(sin(frame.u_time)), 1.0);
}`;

const WGSL = wgslFrame('surface-probe-wgsl', WGSL_CODE, WGSL_BLOCK);

/** A name WGSL does not have, so the module fails to compile and the card says
 * where. WebGPU answers that after the fact rather than at the call that made
 * the program, which is why this is worth a check of its own. */
const WGSL_BROKEN = wgslFrame(
  'surface-probe-wgsl-broken',
  WGSL_CODE.replace('abs(sin(frame.u_time))', 'notAFunction(frame.u_time)'),
  WGSL_BLOCK
);

/** The same module under a layout naming a binding the shader never declares, so the
 * module compiles and the pipeline is what the card refuses. A frame is data, so the
 * mistake is made on the data the way a hand-written graph makes it.
 * @param {string} id */
const misbound = (id) => {
  const frame = wgslFrame(id, WGSL_CODE, WGSL_BLOCK);
  return {
    ...frame,
    pipelines: frame.pipelines.map((spec) => ({
      ...spec,
      bindings: spec.bindings.map((at) => ({ ...at, binding: at.binding + 3 })),
    })),
  };
};

const WGSL_RED = wgslFrame(
  'surface-probe-wgsl-red',
  WGSL_CODE.replace('vec4f(uv, abs(sin(frame.u_time)), 1.0)', 'vec4f(1.0, uv.x * 0.0, 0.0, 1.0)'),
  WGSL_BLOCK
);

// A GLSL frame drawn out of a buffer it is handed, so a read of that buffer on WebGL 2
// has a picture beside it saying the shader read the same bytes.
const HANDED_PLAIN = glslFrame(
  'surface-probe-handed',
  '#version 300 es\nin vec3 position;void main(){gl_Position=vec4(position,1.0);}',
  '#version 300 es\nprecision highp float;out vec4 colour;layout(std140) uniform Handed { vec4 _group_0_binding_0[2]; };' +
    'void main(){colour=_group_0_binding_0[1];}'
);
const HANDED = {
  ...HANDED_PLAIN,
  resources: [{ kind: 'buffer', bytes: 32, access: 'read' }],
  pipelines: HANDED_PLAIN.pipelines.map((spec) => ({
    ...spec,
    bindings: [{ group: 0, binding: 0, resource: 0, visibility: ['fragment'] }],
  })),
};

// The one fixture whose picture is made out of its own last frame, derived rather
// than written here. Pausing it is the only way to ask whether state survives a
// surface stopping, and a description written in this file would be a probe
// measuring its own idea of a pair.
const STATE = fixture('core-state').frame;

// The per-draw fixture, derived the same way, because rewriting a buffer while the
// surface runs is what one of these checks is and this fixture already carries a
// buffer with contents. Its document and its generated bytes are rebuilt into a
// frame inside the page, since a Uint8Array does not survive the trip through
// `page.evaluate`.
const perdraw = fixture('core-perdraw');
const perdrawDescription = perdraw.description;
const { bufferNamed } = /** @type {typeof import('../graph/reading.js')} */ (await loadFromRoot('graph/reading.ts'));
const COPIES = bufferNamed(perdrawDescription, 'copies');
const perdrawTexts = { wgsl: perdraw.code };
// Keyed by the resource's index rather than its source name, the way `lib.mjs` has
// keyed generated bytes since item 87; the page reads them back by the same index.
const perdrawBytes = Object.fromEntries([...perdraw.bytes].map(([index, made]) => [index, [...made]]));

const { bundle, staging } = bundleForPage({
  'host/surface': ['createSurface'],
  'gpu/webgpu-device': ['requestWebGPUDevice'],
  'gpu/select': ['webgpuCapabilities'],
  'graph/refusal': ['refusal'],
  'host/open': ['openRenderer'],
  // What the worker check below draws with, since a surface wants an element.
  'gpu/renderer': ['createFrameRenderer'],
  'toy/frame': ['frameOf'],
  // The same counting the thumbnail capture is refused by, so a frame with a
  // band of it missing is one reading here rather than two definitions of
  // painted that can drift apart.
  'trace/frame-coverage': ['readFrameCoverage'],
});
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
await page.setContent('<body><canvas id="c" style="width:200px;height:100px"></canvas></body>');
await page.addScriptTag({ path: bundle });

const results = await page.evaluate(
  async ({ graph, second, sameLength, broken }) => {
    /** @param {number} ms */
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('c'));
    const checks = [];
    let frames = 0;
    let lostFired = 0;
    let restoredFired = 0;

    // The colour has to be read inside the same frame as the draw. Nothing here
    // asks the browser to keep finished frames, so a canvas read afterwards comes
    // back empty however it is asked.
    let centre = null;
    // The whole buffer costs a read of every pixel, so it is taken on the one
    // frame that is asked for rather than on all of them.
    let sampleWhole = false;
    /** @type {ReturnType<typeof import('../trace/frame-coverage.js').readFrameCoverage> | null} */
    let whole = null;
    const originalDraw = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (
      /** @type {number} */ mode,
      /** @type {number} */ first,
      /** @type {number} */ count
    ) {
      originalDraw.call(this, mode, first, count);
      const px = new Uint8Array(4);
      this.readPixels(
        Math.floor(this.drawingBufferWidth / 2),
        Math.floor(this.drawingBufferHeight / 2),
        1,
        1,
        this.RGBA,
        this.UNSIGNED_BYTE,
        px
      );
      centre = `${px[0]},${px[1]},${px[2]}`;
      if (sampleWhole) {
        sampleWhole = false;
        const w = this.drawingBufferWidth;
        const h = this.drawingBufferHeight;
        const raw = new Uint8Array(w * h * 4);
        this.readPixels(0, 0, w, h, this.RGBA, this.UNSIGNED_BYTE, raw);
        whole = window.readFrameCoverage(raw, { width: w, height: h, channels: 4 });
      }
    };

    const surface = await window.createSurface(canvas, graph, {
      uniforms: (elapsed) => {
        frames++;
        return { u_time: elapsed, u_resolution: [canvas.width, canvas.height] };
      },
      dpr: [1, 2],
      onContextLost: () => lostFired++,
      onContextRestored: () => restoredFired++,
    });
    if (!surface) return [{ name: 'a surface exists', ok: false, detail: 'no context' }];

    surface.resize(200, 100);
    const density = Math.min(Math.max(window.devicePixelRatio, 1), 2);
    checks.push({
      name: 'the drawing buffer is the size times the density',
      ok: canvas.width === Math.round(200 * density) && canvas.height === Math.round(100 * density),
      detail: `${canvas.width}x${canvas.height} at density ${density}`,
    });

    surface.start();
    await sleep(300);
    const whileRunning = frames;
    checks.push({
      name: 'frames advance while it runs',
      ok: whileRunning > 3,
      detail: `${whileRunning} frames in 300ms`,
    });

    surface.stop();
    const atStop = frames;
    await sleep(200);
    checks.push({
      name: 'frames stop when it stops',
      ok: frames === atStop,
      detail: `${frames - atStop} frames after stopping`,
    });

    surface.start();
    await sleep(150);
    const restarted = frames;
    surface.stop();

    checks.push({
      name: 'it starts again after stopping',
      ok: restarted > atStop,
      detail: `${restarted - atStop} frames in the second run`,
    });

    surface.start();
    await sleep(150);
    const refusedSwap = surface.setGraph(second);
    await sleep(200);
    const afterSwap = frames;
    await sleep(200);
    checks.push({
      name: 'the shader swaps and the canvas keeps drawing',
      ok: !refusedSwap && frames > afterSwap && centre === '255,0,0',
      detail: `centre ${centre}, ${frames - afterSwap} frames after the swap${refusedSwap ? `, refused: ${refusedSwap}` : ''}`,
    });

    surface.setGraph(sameLength);
    await sleep(200);
    checks.push({
      name: 'an edit that leaves the source the same length still reaches the card',
      ok: centre === '0,0,255',
      detail: `centre ${centre}, both sources ${/** @type {any} */ (second.modules.find((m) => m.name === 'fragment'))?.glsl.length} characters`,
    });

    const refusedBroken = surface.setGraph(broken);
    await sleep(250);
    const afterBroken = frames;
    await sleep(200);
    checks.push({
      name: 'a source that will not compile is refused and the last one keeps drawing',
      ok: !!refusedBroken && frames > afterBroken && centre === '0,0,255',
      detail: `centre ${centre}, ${frames - afterBroken} frames after, said: ${(refusedBroken || 'nothing').split('\n')[0].slice(0, 60)}`,
    });
    surface.stop();

    // A resize to a size the canvas never had, which is the shape a capture
    // takes: a container pinned to the viewport after the surface was built
    // changes the box, and the buffer, the viewport and whatever the backend
    // keeps have to move together or part of the frame is never drawn into.
    // Every other resize here is to the size the canvas already had, which asks
    // none of that.
    surface.setGraph(graph);
    surface.resize(320, 180);
    sampleWhole = true;
    surface.start();
    await sleep(200);
    surface.stop();
    checks.push({
      name: 'a resized surface has a drawing buffer of the new size',
      ok: canvas.width === Math.round(320 * density) && canvas.height === Math.round(180 * density),
      detail: `${canvas.width}x${canvas.height} at density ${density}`,
    });
    // `whole` is written only inside the drawArrays override above, so along this
    // straight-line path the checker still sees its initial `null`; the cast reads
    // it back at its declared type so the truthiness guard narrows rather than
    // collapsing to `never`.
    const sampled = /** @type {ReturnType<typeof import('../trace/frame-coverage.js').readFrameCoverage> | null} */ (whole);
    checks.push({
      name: 'a resized surface paints every row and column of its buffer',
      ok: !!sampled && sampled.paintedRows === sampled.height && sampled.paintedColumns === sampled.width,
      detail: sampled
        ? `${sampled.paintedRows} of ${sampled.height} rows and ${sampled.paintedColumns} of ${sampled.width} columns painted, ` +
          `ground ${sampled.ground.join(',')} over ${(sampled.groundShare * 100).toFixed(1)}%`
        : 'no frame was sampled',
    });

    // A stopped surface moved along its clock, which is a reader scrubbing a
    // paused picture. The probe's blue is abs(sin(u_time)), so a seek to pi/2
    // must paint the centre full blue and a seek to 0 none, each in one frame.
    surface.stop();
    const beforeSeek = frames;
    surface.seek(Math.PI / 2);
    const atQuarter = centre;
    surface.seek(0);
    const atZero = centre;
    const blueAt = (/** @type {string | null} */ at) => Number((at ?? '').split(',')[2]);
    checks.push({
      name: 'a stopped surface seeked to a time draws that time, one frame per seek',
      ok:
        frames - beforeSeek === 2 &&
        blueAt(atQuarter) >= 250 &&
        blueAt(atZero) <= 5 &&
        surface.elapsed === 0 &&
        !surface.running,
      detail: `${frames - beforeSeek} frames for 2 seeks, blue ${blueAt(atQuarter)} at pi/2 and ${blueAt(atZero)} at 0`,
    });

    // The card taken back, simulated. A real one comes from sleep or a driver
    // update, and neither can be arranged in a test.
    const gl = canvas.getContext('webgl2');
    const lose = gl && gl.getExtension('WEBGL_lose_context');
    if (lose) {
      surface.start();
      await sleep(100);
      lose.loseContext();
      await sleep(200);
      checks.push({ name: 'a lost card is noticed', ok: lostFired === 1, detail: `${lostFired} lost` });
      lose.restoreContext();
      await sleep(400);
      checks.push({
        name: 'a returned card is picked up',
        ok: restoredFired === 1,
        detail: `${restoredFired} restored`,
      });
      const afterRestore = frames;
      await sleep(200);
      checks.push({
        name: 'it draws again after the card returns',
        ok: frames > afterRestore,
        detail: `${frames - afterRestore} frames after`,
      });
    } else {
      checks.push({ name: 'a lost card is noticed', ok: false, detail: 'WEBGL_lose_context missing' });
    }

    surface.dispose();
    return checks;
  },
  { graph: GRAPH, second: SECOND, sameLength: SAME_LENGTH, broken: BROKEN }
);

await browser.close();

// The WebGPU half, on a browser of its own so the WebGL numbers above stay on
// the browser that recorded them, and on a page served over HTTP so the origin
// is secure enough to report a graphics API at all.
const server = http.createServer((_request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html' });
  response.end('<!doctype html><html><body style="margin:0"><canvas id="c" style="width:200px;height:100px"></canvas></body></html>');
});
await new Promise((ready) => server.listen(PORT, '127.0.0.1', () => ready(undefined)));

const card = await chromium.launch({
  executablePath: CHROME,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--enable-unsafe-webgpu',
  ],
});
const gpuPage = await card.newPage({ viewport: { width: 400, height: 300 } });
await gpuPage.goto(`http://127.0.0.1:${PORT}/`);
await gpuPage.addScriptTag({ path: bundle });

const gpuResults = await gpuPage.evaluate(
  async ({ graph, broken, misbound, misboundAgain, red, state, perdraw, counter, counted, round, adding, traded, stepped, nine, handed, held, tally, list, tallied }) => {
    /** @param {number} ms */
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const canvas = document.createElement('canvas');
    const checks = [];
    let frames = 0;
    /** @type {string[]} */
    const said = [];

    const device = await window.requestWebGPUDevice();
    if (!device) {
      return [{ name: 'a WGSL module draws', ok: false, detail: 'no WebGPU adapter, the browser needs a flag' }];
    }

    // What a device is held to when nothing is asked for, and when two limits are by name:
    // one within what the adapter has and, in a call of its own, one far past it (item 32).
    const most = (await navigator.gpu.requestAdapter())?.limits;
    const roomy = await window.requestWebGPUDevice({ limits: { maxStorageBuffersPerShaderStage: 9 } });
    const tooMuch = await window.requestWebGPUDevice({ limits: { maxTextureDimension2D: 2 ** 30 } }).then(() => 'a device', (cause) => String(cause));
    const ceilings = [device, roomy].map((one) => [one?.limits.maxStorageBuffersPerShaderStage, one?.limits.maxTextureDimension2D]);
    checks.push({
      name: 'a device is given the limit asked for by name, and one past the card is refused by name',
      ok: `${ceilings[0]}` === '8,8192' && `${ceilings[1]}` === '9,8192' && tooMuch.includes(`of 1073741824, where the card has ${most?.maxTextureDimension2D}`),
      detail: `storage buffers a stage and texture side ${ceilings.join(' then ')}, the adapter has ${most?.maxStorageBuffersPerShaderStage}; ${tooMuch}`,
    });

    // A graph one storage buffer past the first device and within the second. What
    // `refusal` says of each has to be what the card does with it.
    const judged = [];
    for (const one of [device, roomy]) {
      if (!one) continue;
      /** @type {string[]} */
      const refused = [];
      const drawer = await window.createFrameRenderer(document.createElement('canvas'), {
        backend: 'webgpu',
        device: one,
        pixelsOnly: true,
        onRefused: (message) => refused.push(message),
      });
      drawer?.resize(16, 16);
      const answered = window.refusal(nine.frame, { backend: 'webgpu', capabilities: window.webgpuCapabilities(one.features), limits: one.limits });
      drawer?.draw(nine.frame, {});
      await one.queue.onSubmittedWorkDone();
      await sleep(100);
      const read = refused.length ? null : await drawer?.readBuffer(nine.frame, nine.first);
      judged.push({ answered, refused: refused.length, count: read ? new Uint32Array(read.bytes)[0] : null });
      drawer?.dispose();
    }
    checks.push({
      name: 'a graph past a limit is refused by name where the card refuses it, and draws on a device given more',
      ok:
        judged.length === 2 &&
        !!judged[0]?.answered?.includes('binds 9 storage buffers in its compute stage, and maxStorageBuffersPerShaderStage is 8') &&
        judged[0].refused === 1 &&
        judged[1]?.answered === null &&
        judged[1].refused === 0 &&
        judged[1].count === 1,
      detail: judged.map((one) => `${one.answered ?? 'not refused'}, the card said no ${one.refused} times, count ${one.count}`).join(' / '),
    });

    // The same question asked by the call that opens a renderer, of a frame each backend
    // can draw and of one it cannot, against what this browser says it has.
    const opening = [];
    for (const [backend, one, frame] of /** @type {const} */ ([
      ['webgpu', device, nine.frame],
      ['webgpu', roomy, nine.frame],
      ['webgpu', device, adding.webgpu],
      ['webgl2', null, adding.webgpu],
      ['webgl2', null, nine.wide],
    ])) {
      const opened = await window.openRenderer(document.createElement('canvas'), frame, { backend, pixelsOnly: true, ...(one ? { device: one } : {}) });
      if ('refusal' in opened) {
        opening.push(opened.refusal);
        continue;
      }
      opened.renderer.resize(16, 16);
      opening.push(`red ${(await opened.renderer.frame(opened.frame, {}))[0]}`);
      opened.renderer.dispose();
    }
    checks.push({
      name: 'a renderer is opened for a frame the machine can draw and refused by name for one it cannot',
      ok:
        opening[0]?.includes('maxStorageBuffersPerShaderStage is 8') === true &&
        opening[1] === 'red 230' &&
        opening[2] === 'red 50' &&
        opening[3] === 'red 50' &&
        /a texture of 1048576 by 1, and MAX_TEXTURE_SIZE is \d+/.test(opening[4] ?? ''),
      detail: opening.join(' / '),
    });
    // A surface handed one it cannot draw first, and then one it can (item 39). The sentence
    // has to be the one `openRenderer` answered above.
    for (const [backend, frame, then, named] of /** @type {const} */ ([
      ['webgpu', nine.frame, adding.webgpu, opening[0]],
      ['webgl2', nine.wide, adding.webgl2, opening[4]],
    ])) {
      /** @type {string[]} */
      const told = [];
      const held = await window.createSurface(document.createElement('canvas'), frame, {
        backend,
        pixelsOnly: true,
        ...(backend === 'webgpu' ? { device } : {}),
        uniforms: () => ({}),
        onRefused: (message) => told.push(message),
      });
      held?.resize(16, 16);
      await sleep(100);
      const before = await held?.read().catch((cause) => String(cause.message ?? cause));
      const taken = held?.setGraph(then);
      const pixels = await held?.read();
      const again = held?.setGraph(frame);
      const kept = await held?.read();
      await sleep(100);
      held?.dispose();
      checks.push({
        name: `a surface says by name that the machine cannot draw its graph, and draws the next, on ${backend}`,
        ok: told.length === 1 && told[0] === named && before === named && taken === null && pixels?.[0] === 50 && again === named && kept?.[0] === 50,
        detail: `told ${told.length} times: ${told[0]} / then red ${pixels?.[0]}, refused again by setGraph, and red ${kept?.[0]}`,
      });
    }
    roomy?.destroy();

    // A WebGPU frame calls nothing this file can patch the way it patches
    // `drawArrays`, and the canvas cannot be read back either: it is left
    // alone on purpose, since a canvas drawn to here spends the device. What the backend draws into is a texture of its
    // own carrying `COPY_SRC`, so remembering the last one made is what gives a
    // frame to read.
    /** @type {GPUTexture | null} */
    let target = null;
    const originalCreateTexture = device.createTexture.bind(device);
    device.createTexture = (spec) => {
      const texture = originalCreateTexture(spec);
      if (spec.usage & GPUTextureUsage.COPY_SRC) target = texture;
      return texture;
    };

    // A texture copies out a row at a time on a 256 byte stride, so the rows
    // come back padded and the padding has to come off before anything counts
    // pixels.
    /** @param {GPUTexture} texture */
    const readTexture = async (texture) => {
      const stride = Math.ceil((texture.width * 4) / 256) * 256;
      const buffer = device.createBuffer({
        size: stride * texture.height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: stride }, [texture.width, texture.height]);
      device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const padded = new Uint8Array(buffer.getMappedRange());
      const rows = new Uint8Array(texture.width * texture.height * 4);
      for (let y = 0; y < texture.height; y++) {
        rows.set(padded.subarray(y * stride, y * stride + texture.width * 4), y * texture.width * 4);
      }
      buffer.unmap();
      buffer.destroy();
      return rows;
    };

    const surface = await window.createSurface(canvas, graph, {
      backend: 'webgpu',
      device,
      // Every check here reads pixels back, which this browser refuses once a canvas
      // has been drawn to.
      pixelsOnly: true,
      uniforms: (elapsed) => {
        frames++;
        return { u_time: elapsed, u_resolution: [canvas.width, canvas.height] };
      },
      dpr: [1, 2],
      onError: (message) => said.push(message),
    });
    if (!surface) return [{ name: 'a WGSL module draws', ok: false, detail: 'no webgpu context' }];

    surface.resize(200, 100);
    surface.start();
    await sleep(500);
    checks.push({
      name: 'a hand-typed WGSL module draws',
      ok: frames > 5 && surface.backend === 'webgpu' && said.length === 0,
      detail: `${frames} frames in 500ms on ${surface.backend}${said.length ? `, said: ${said[0]}` : ''}`,
    });

    surface.setGraph(broken);
    await sleep(500);
    const afterBroken = frames;
    await sleep(300);
    checks.push({
      name: 'a WGSL module that will not compile is refused in the compiler’s own words',
      ok: said.length > 0 && said[0].includes('notAFunction') && frames > afterBroken,
      detail: `${frames - afterBroken} frames after, said: ${(said[0] ?? 'nothing').split('\n')[0].slice(0, 80)}`,
    });

    // A layout that disagrees with its shader. The module compiles, so nothing but the
    // device's own validation says so, and before item 29 that was a console line over a
    // blank canvas. Frames being asked for is not the picture coming back, since a
    // refused frame leaves the last picture in the backend's texture: what says it came
    // back is that the picture moves again, and only the good graph reads the clock.
    said.length = 0;
    surface.setGraph(graph);
    await sleep(200);
    surface.setGraph(misbound);
    await sleep(500);
    const still = target ? await readTexture(target) : null;
    await sleep(200);
    const later = target ? await readTexture(target) : null;
    const movedOn = !!still && !!later && later.some((v, i) => v !== still[i]);
    checks.push({
      name: 'a layout that disagrees with its shader is refused in a sentence and the last graph comes back',
      ok: said.length === 1 && said[0].includes('"surface-probe-misbound"') && movedOn,
      detail: `${said.length} said, ${movedOn ? 'the picture moves again' : 'the picture is frozen'}: ${(said[0] ?? 'nothing').replace(/\s+/g, ' ')}`,
    });

    // The same broken graph handed in twice more, as an equal copy and as the object
    // already refused. The sentence has to be the first one again: a pipeline kept from
    // the first refusal is refused at the draw instead, which names no binding.
    const first = said[0];
    for (const again of [structuredClone(misbound), misbound]) {
      surface.setGraph(again);
      await sleep(500);
    }
    checks.push({
      name: 'a refused graph handed in again is refused again by its cause, a copy or the same object',
      ok: said.length === 3 && said.every((one) => one === first),
      detail: `${said.length} said, ${new Set(said).size} of them different`,
    });

    // The refusal arriving after the caller has moved on, which is an editor typing
    // faster than the card answers.
    said.length = 0;
    surface.setGraph(misboundAgain);
    surface.setGraph(red);
    await sleep(500);
    const kept = target ? await readTexture(target) : null;
    const centreAt = (Math.floor(canvas.height / 2) * canvas.width + Math.floor(canvas.width / 2)) * 4;
    const shows = kept ? [...kept.slice(centreAt, centreAt + 3)].join(',') : 'nothing';
    checks.push({
      name: 'a refusal that arrives after another swap leaves the newer graph showing',
      ok: said.length === 1 && said[0].includes('"surface-probe-misbound-again"') && shows === '255,0,0',
      detail: `centre ${shows}, ${said.length} said`,
    });

    // The same resize the other backend is held to, and the one this backend has
    // more ways to get wrong: it keeps a texture of its own, and the copy that
    // reaches a canvas names the size it last recorded, so three sizes have to
    // move together where the other backend has one.
    surface.setGraph(graph);
    surface.resize(320, 180);
    surface.start();
    await sleep(300);
    surface.stop();
    const density = Math.min(Math.max(window.devicePixelRatio, 1), 2);
    checks.push({
      name: 'a resized WebGPU surface has a drawing buffer of the new size',
      ok: canvas.width === Math.round(320 * density) && canvas.height === Math.round(180 * density),
      detail: `${canvas.width}x${canvas.height} at density ${density}`,
    });
    // As with `whole` above: `target` is written only inside the createTexture
    // override, so the cast reads it back at its declared type for the guard.
    const framed = /** @type {GPUTexture | null} */ (target);
    checks.push({
      name: 'the WebGPU backend draws at the size the surface was resized to',
      ok: !!framed && framed.width === canvas.width && framed.height === canvas.height,
      detail: framed ? `${framed.width}x${framed.height} against a canvas of ${canvas.width}x${canvas.height}` : 'no frame texture',
    });
    const coverage = framed
      ? window.readFrameCoverage(await readTexture(framed), {
          width: framed.width,
          height: framed.height,
          channels: 4,
        })
      : null;
    checks.push({
      name: 'a resized WebGPU surface paints every row and column of its frame',
      ok: !!coverage && coverage.paintedRows === coverage.height && coverage.paintedColumns === coverage.width,
      detail: coverage
        ? `${coverage.paintedRows} of ${coverage.height} rows and ${coverage.paintedColumns} of ${coverage.width} columns painted, ` +
          `ground ${coverage.ground.join(',')} over ${(coverage.groundShare * 100).toFixed(1)}%`
        : 'no frame was read',
    });

    // A field made out of its own last frame is the one case where stopping the
    // loop could lose something. The textures belong to the program and the
    // program outlives a stop, so what is asked here is whether that holds: a
    // paused surface reads the same twice, and a resumed one carries on rather
    // than starting from an empty grid.
    surface.setGraph(state);
    surface.resize(200, 100);
    surface.start();
    await sleep(700);
    surface.stop();
    await sleep(120);
    const paused = target ? await readTexture(target) : null;
    /** @param {Uint8Array | null} rows */
    const levelsOf = (rows) => {
      const seen = new Set();
      for (let i = 0; rows && i < rows.length; i += 4) seen.add(rows[i]);
      return seen.size;
    };
    await sleep(400);
    const stillPaused = target ? await readTexture(target) : null;
    const same =
      !!paused && !!stillPaused && paused.length === stillPaused.length && paused.every((v, i) => v === stillPaused[i]);
    checks.push({
      name: 'a paused surface holds the field it had rather than clearing it',
      ok: same && levelsOf(paused) > 1,
      detail: paused
        ? `${levelsOf(paused)} levels, ${same ? 'byte-identical' : 'different'} after 400ms stopped`
        : 'no frame was read',
    });

    surface.start();
    await sleep(700);
    surface.stop();
    await sleep(120);
    const resumed = target ? await readTexture(target) : null;
    const moved = !!paused && !!resumed && resumed.some((v, i) => v !== paused[i]);
    checks.push({
      name: 'a resumed surface carries the field on rather than starting it again',
      // A field that had been thrown away would come back at the one level an
      // empty grid paints, which is what the same shader reads with its pair not
      // swapping at all.
      ok: moved && !!resumed && levelsOf(resumed) >= levelsOf(paused),
      detail: resumed
        ? `${levelsOf(paused)} levels before the pause and ${levelsOf(resumed)} after it, ${moved ? 'the picture moved' : 'the picture is unchanged'}`
        : 'no frame was read',
    });

    surface.dispose();

    // A buffer the card fills, read back through the surface (item 27). The frame counts
    // its own draws, so each reading has one right answer: the number of the frame it
    // says it was read after. The canvas is off the page, since a canvas that has been
    // drawn to here refuses every map after it. `gate:card` takes the other half.
    const readCanvas = document.createElement('canvas');
    const counting = await window.createSurface(readCanvas, counter, { backend: 'webgpu', device, pixelsOnly: true, uniforms: (u_time) => ({ u_time }) });
    if (!counting) {
      checks.push({ name: 'a buffer the card fills is read back', ok: false, detail: 'no webgpu context' });
    } else {
      counting.resize(64, 32);
      for (let at = 1; at <= 4; at++) counting.seek(at);
      const still = await counting.readBuffer(counted);
      const words = [...new Uint32Array(still?.bytes ?? new ArrayBuffer(0))];
      const part = [...new Uint32Array((await counting.readBuffer(counted, { offset: 8, length: 4 }))?.bytes ?? new ArrayBuffer(0))];
      checks.push({
        name: 'a buffer the card fills is read back equal to the frames drawn',
        ok: still?.frame === 5 && words[0] === 5 && words[1] === ~5 >>> 0 && words[2] === 4 && part.length === 1 && part[0] === 4,
        detail: `frame ${still?.frame}, words ${words}, and ${part} alone at 8`,
      });

      // Read while it runs, several at once, each held to the frame it names.
      counting.start();
      const taken = [];
      for (let at = 0; at < 10; at++) {
        await new Promise((done) => requestAnimationFrame(done));
        taken.push(counting.readBuffer(counted), counting.readBuffer(counted, { length: 4 }));
      }
      const readings = await Promise.all(taken);
      const right = readings.filter((one) => one && new Uint32Array(one.bytes)[0] === one.frame).length;
      const spread = new Set(readings.map((one) => one?.frame)).size;
      checks.push({
        name: 'a read taken while it runs holds the count of the frame it names',
        ok: right === readings.length && spread > 1 && counting.running,
        detail: `${right} of ${readings.length} over ${spread} different frames`,
      });

      const waited = counting.readBuffer(counted);
      counting.dispose();
      const after = await counting.readBuffer(counted);
      const held = await waited;
      checks.push({
        name: 'a read waiting when the surface is disposed still answers, and one after is null',
        ok: !!held && new Uint32Array(held.bytes)[0] === held.frame && after === null,
        detail: `waiting ${held && `frame ${held.frame}`}, after ${after}`,
      });
    }

    // A device taken away with a read waiting, on a device of its own.
    const doomed = await window.requestWebGPUDevice();
    const losing = doomed && (await window.createFrameRenderer(document.createElement('canvas'), { backend: 'webgpu', device: doomed, pixelsOnly: true }));
    if (doomed && losing) {
      losing.resize(64, 32);
      losing.draw(counter, { u_time: 0 });
      const waited = losing.readBuffer(counter, counted).then(
        (one) => (one === null ? 'null' : `frame ${one.frame}`),
        (cause) => String(cause.message ?? cause)
      );
      doomed.destroy();
      const during = await waited;
      const after = await losing.readBuffer(counter, counted).catch((cause) => String(cause.message ?? cause));
      checks.push({
        name: 'a read on a card that has gone is null and not an error',
        ok: during === 'null' && after === null,
        detail: `waiting ${during}, after ${after}`,
      });
    } else {
      checks.push({ name: 'a read on a card that has gone is null and not an error', ok: false, detail: 'no second device' });
    }

    // The other backend reads the buffers it holds. Nothing there writes one, so what
    // comes back is what was uploaded, and the picture is drawn out of the same bytes.
    const uploaded = new Float32Array([0.125, 0.25, 0.5, 1, 0.2, 0.4, 0.6, 1]);
    handed.resources[0].data = new Uint8Array(uploaded.buffer);
    const glReader = await window.createFrameRenderer(document.createElement('canvas'), { backend: 'webgl2', pixelsOnly: true });
    if (glReader) {
      glReader.resize(16, 16);
      const px = await glReader.frame(handed, {});
      const whole = [...new Float32Array((await glReader.readBuffer(handed, held))?.bytes ?? new ArrayBuffer(0))];
      const part = [...new Float32Array((await glReader.readBuffer(handed, held, { offset: 20, length: 8 }))?.bytes ?? new ArrayBuffer(0))];
      // The read unbinds nothing a draw needs, so the frame after it is the same one.
      const again = await glReader.frame(handed, {});
      checks.push({
        name: 'a buffer WebGL 2 was handed is read back as it was uploaded',
        ok:
          whole.length === 8 &&
          whole.every((value, at) => value === uploaded[at]) &&
          part.length === 2 &&
          part.every((value, at) => value === uploaded[at + 5]) &&
          `${px.slice(0, 3)}` === '51,102,153' &&
          `${again.slice(0, 3)}` === '51,102,153',
        detail: `${whole.length} numbers, ${part.length} from the middle, drawn as ${px.slice(0, 3)} and ${again.slice(0, 3)} after`,
      });
      glReader.dispose();
    } else {
      checks.push({ name: 'a buffer WebGL 2 was handed is read back as it was uploaded', ok: false, detail: 'no WebGL 2 context' });
    }

    // Two buffers that trade places, each frame writing one more than the last one left
    // (item 25 step 4). Read after every draw, so a pair that stood still shows as 1.
    const trading = await window.createFrameRenderer(document.createElement('canvas'), { backend: 'webgpu', device, pixelsOnly: true });
    if (!trading) {
      checks.push({ name: 'a pair of buffers counts the frames drawn', ok: false, detail: 'no webgpu context' });
    } else {
      trading.resize(64, 32);
      const counts = [];
      for (let at = 1; at <= 4; at++) {
        const pixels = await trading.frame(traded.frame, {});
        const [now, was] = await Promise.all(
          [traded.now, traded.was].map(async (half) => new Uint32Array((await trading.readBuffer(traded.frame, half))?.bytes ?? new ArrayBuffer(8)))
        );
        counts.push({ red: pixels[0], green: pixels[1], now: now?.[0], was: was?.[0], right: now?.[0] === at && now[1] === ~at >>> 0 && was?.[0] === at - 1 });
      }
      checks.push({
        name: 'a pair of buffers counts the frames drawn, and each name reads its own half',
        ok: counts.every((one) => one.right),
        detail: `now/was ${counts.map((one) => `${one.now}/${one.was}`).join(', ')}`,
      });
      checks.push({
        name: 'a later pass reads the half just written through its second name',
        ok: counts.every((one, frame) => one.red === (frame + 1) * 10 && one.green === (frame + 1) * 10),
        detail: `buffer in a vertex stage/texture ${counts.map((one) => `${one.red}/${one.green}`).join(', ')}`,
      });
      // Another count of corners a frame is the same program, so the pair counts on. An
      // edit to a shader is another, and starts it at one (item 35 step 6).
      /** @type {(change: (graph: any) => void) => any} */
      const changed = (change) => {
        const graph = structuredClone(traded.frame);
        change(graph);
        return graph;
      };
      const carried = [];
      for (const graph of [
        ...[6, 9].map((vertices) => changed((one) => (one.passes[1].draws[0].vertices = vertices))),
        changed((one) => one.pipelines.forEach((/** @type {any} */ spec) => {
          for (const stage of Object.keys(spec.source?.wgsl ?? {})) spec.source.wgsl[stage] += '\n// edited';
        })),
      ]) {
        trading.draw(graph, {});
        carried.push(new Uint32Array((await trading.readBuffer(graph, traded.now))?.bytes ?? new ArrayBuffer(4))[0]);
      }
      checks.push({
        name: 'a pair counts on through another count of corners, and starts again at an edited shader',
        ok: `${carried}` === '5,6,1',
        detail: `${carried} after four frames`,
      });
      trading.dispose();
    }

    // A list of another length each frame, drawn by one program (item 35 step 5). The first
    // word counts the frames that program has drawn, the second is what the shader says the
    // length is, and the third adds the list up.
    const listing = await window.createFrameRenderer(document.createElement('canvas'), { backend: 'webgpu', device, pixelsOnly: true });
    if (!listing) {
      checks.push({ name: 'a buffer handed at another length is read at that length', ok: false, detail: 'no webgpu context' });
    } else {
      listing.resize(16, 16);
      const read = [];
      const lists = [[1, 2, 3, 4], [5, 6, 7, 8, 9, 10, 11], [12], [13, 14]];
      for (const words of lists) {
        const data = new Uint8Array(new Uint32Array(words).buffer);
        const frame = { ...tally, resources: tally.resources.map((one, at) => (at === Number(list) ? { ...one, bytes: data.byteLength, data } : one)) };
        listing.draw(frame, {});
        read.push([...new Uint32Array((await listing.readBuffer(frame, tallied))?.bytes ?? new ArrayBuffer(0))].slice(0, 3));
      }
      checks.push({
        name: 'a buffer handed at another length is read at that length, by the program it had',
        ok: `${read}` === `${lists.map((words, at) => [at + 1, words.length, words.reduce((sum, one) => sum + one)])}`,
        detail: `frames/length/sum ${read.map((one) => one.join('/')).join(', ')}`,
      });
      listing.dispose();
    }

    // A dispatch that goes round as often as it is fed, each time adding one to what the
    // time before left in the buffer (item 26). Drawn through a renderer and through a
    // surface, over what the two are fed, and neither may compile after the first frame.
    let compiled = 0;
    const makeModule = device.createShaderModule.bind(device);
    device.createShaderModule = (spec) => {
      compiled++;
      return makeModule(spec);
    };
    const steps = [2, 0, 7.9, undefined];
    const summed = '2,2,9,14';
    const fedAt = (/** @type {number} */ at) => ({ u_time: at, ...(steps[at] === undefined ? {} : { u_steps: steps[at] }) });
    const sumIn = async (/** @type {Promise<{ bytes: ArrayBuffer } | null>} */ read) => new Uint32Array((await read)?.bytes ?? new ArrayBuffer(4))[0];
    const roundName = 'a repeated dispatch runs as often as each frame is fed';

    const rounding = await window.createFrameRenderer(document.createElement('canvas'), { backend: 'webgpu', device, pixelsOnly: true });
    if (!rounding) {
      checks.push({ name: `${roundName}, through a renderer`, ok: false, detail: 'no webgpu context' });
    } else {
      rounding.resize(64, 32);
      const sums = [];
      /** @type {number[]} */
      const builds = [];
      for (let at = 0; at < steps.length; at++) {
        rounding.draw(round, fedAt(at));
        sums.push(await sumIn(rounding.readBuffer(round, counted)));
        builds.push(compiled);
      }
      checks.push({
        name: `${roundName}, through a renderer`,
        ok: `${sums}` === summed && builds[0] > 0 && builds.every((count) => count === builds[0]),
        detail: `${sums} after ${steps.map((one) => one ?? 'none')}, modules compiled ${builds}`,
      });
      rounding.dispose();
    }

    const roundCanvas = document.createElement('canvas');
    const turning = await window.createSurface(roundCanvas, round, { backend: 'webgpu', device, pixelsOnly: true, uniforms: fedAt });
    if (!turning) {
      checks.push({ name: `${roundName}, through a surface`, ok: false, detail: 'no webgpu context' });
    } else {
      const sums = [];
      for (let at = 0; at < steps.length; at++) {
        turning.seek(at);
        sums.push(await sumIn(turning.readBuffer(counted)));
      }
      checks.push({
        name: `${roundName}, through a surface`,
        ok: `${sums}` === summed,
        detail: `${sums} after ${steps.map((one) => one ?? 'none')}`,
      });
      turning.dispose();
    }
    device.createShaderModule = makeModule;

    // The same of a drawn run, ten of 255 a time round over a start of ten, on each backend
    // and through each way of drawing.
    for (const backend of /** @type {const} */ (['webgpu', 'webgl2'])) {
      const options = { backend, ...(backend === 'webgpu' ? { device } : {}), pixelsOnly: true };
      /** @type {Record<string, number>[]} */
      const feeds = [{ u_steps: 1 }, { u_steps: 0 }, { u_steps: 5 }, {}];
      const drawing = await window.createFrameRenderer(document.createElement('canvas'), options);
      const showing = await window.createSurface(document.createElement('canvas'), adding[backend], { ...options, uniforms: (at) => feeds[at] ?? {} });
      const reds = { renderer: /** @type {(number | undefined)[]} */ ([]), surface: /** @type {(number | undefined)[]} */ ([]) };
      drawing?.resize(16, 16);
      showing?.resize(16, 16);
      for (let at = 0; at < feeds.length; at++) {
        reds.renderer.push((await drawing?.frame(adding[backend], feeds[at] ?? {}))?.[0]);
        showing?.seek(at);
        reds.surface.push((await showing?.read())?.[0]);
      }
      drawing?.dispose();
      showing?.dispose();
      checks.push({
        name: `a repeated draw runs as often as each frame is fed on ${backend}, through a renderer and a surface`,
        ok: `${reds.renderer}` === '20,10,60,50' && `${reds.surface}` === '20,10,60,50',
        detail: `red ${reds.renderer} and ${reds.surface}`,
      });
    }

    // A simulation taking several steps a frame, with two passes that write for each other,
    // against the same one as a pair taking one step a frame (item 37). Each pixel is the
    // field's own 32 bits, so the two agree exactly or they do not agree.
    const stepper = await window.createFrameRenderer(document.createElement('canvas'), { backend: 'webgpu', device, pixelsOnly: true });
    if (!stepper) {
      checks.push({ name: 'several steps in one frame end where as many frames of one do', ok: false, detail: 'no webgpu context' });
    } else {
      stepper.resize(stepped.side, stepped.side);
      const unlike = [];
      const moved = [];
      let before = '';
      for (const { steps, fed } of stepped.frames) {
        const turns = await stepper.frame(stepped.byTurns, fed);
        // A frame of no steps has no pair frame to read, so it is held to the one before.
        const now = `${turns}`;
        moved.push(now !== before);
        before = now;
        if (steps === 0) continue;
        for (let step = 1; step < steps; step++) stepper.draw(stepped.byPair, {});
        const pair = await stepper.frame(stepped.byPair, {});
        unlike.push(turns.reduce((count, byte, at) => count + (byte === pair[at] ? 0 : 1), 0));
      }
      const expected = stepped.frames.map(({ steps }) => steps > 0);
      checks.push({
        name: 'several steps in one frame end where as many frames of one do',
        ok: unlike.every((bytes) => bytes === 0) && `${moved}` === `${expected}`,
        detail: `${stepped.frames.map(({ steps }) => steps)} steps a frame, bytes unlike ${unlike}, moved ${moved}`,
      });
      stepper.dispose();
    }

    // A buffer's contents replaced while the page runs, which is a runtime write
    // the way feeding the uniform block is, done here on a renderer of its own so
    // the surface checks above keep the numbers they recorded. The per-draw preset
    // carries four copies' colours the declaration generated; the page writes four new ones
    // over the top of them between one draw and the next and reads them back off
    // the card, and the picture is read either side to prove the write reached it.
    const rewriteCanvas = document.createElement('canvas');
    rewriteCanvas.width = 200;
    rewriteCanvas.height = 100;
    const rewriting = await window.createFrameRenderer(rewriteCanvas, { backend: 'webgpu', device, pixelsOnly: true });
    if (!rewriting) {
      checks.push({ name: 'a buffer is rewritten while the surface runs', ok: false, detail: 'no webgpu context' });
    } else {
      rewriting.resize(200, 100);
      // The bytes arrive keyed by the address a description sends a reader to; a
      // frame wants them keyed by the resource's index (its handle), which is how
      // `frameOf` reads them now (item 87). Remap through the description's resource
      // order the way `gates/lib.mjs` does.
      const generated = new Map();
      perdraw.description.resources.forEach((resource, index) => {
        const source = 'source' in resource ? resource.source : undefined;
        if (source && perdraw.bytes[index]) generated.set(index, new Uint8Array(perdraw.bytes[index]));
      });
      // No `uniforms` argument since item 69: `frameOf` reads a frame's uniforms
      // off its source through `reflect` now, so passing them here shifted every
      // argument after it and the generated bytes landed in the constants slot.
      const frame = window.frameOf('core-perdraw', perdraw.description, perdraw.texts, perdraw.block, undefined, generated);
      const fed = { u_time: 1, u_resolution: [200, 100] };
      const readCopies = async (/** @type {import('../graph/types.js').FrameGraph} */ of) =>
        [...new Uint32Array((await rewriting.readBuffer(of, perdraw.copies))?.bytes ?? new ArrayBuffer(0))];
      const pxBefore = await rewriting.frame(frame, fed);
      const before = await readCopies(frame);

      // Four fresh copies, a colour and a height each, laid out the way std430 lays
      // a vec3 followed by an f32: four floats a copy, sixteen bytes, which is the
      // sixty-four the buffer holds. Deliberately unlike the generated palette so the
      // words that read back and the picture that repaints both move.
      const fresh = new Float32Array(16);
      for (let copy = 0; copy < 4; copy++) {
        fresh[copy * 4] = 0.15 * (copy + 1);
        fresh[copy * 4 + 1] = 0.85;
        fresh[copy * 4 + 2] = 0.2;
        fresh[copy * 4 + 3] = 0.35;
      }
      // The buffer's contents change by re-submitting the graph with new bytes, not
      // by mutating a held program: item 98 dissolved `writeBuffer` into re-submit.
      // The fresh words go in under the copies buffer's index and `frameOf` lands
      // them on that resource's `data`. The two frames are one program, so the renderer
      // writes them into the buffer the first one drew from.
      const generatedNext = new Map(generated);
      generatedNext.set(perdraw.copies, new Uint8Array(fresh.buffer));
      const frameNext = window.frameOf(
        'core-perdraw',
        perdraw.description,
        perdraw.texts,
        perdraw.block,
        undefined,
        generatedNext
      );
      const pxAfter = await rewriting.frame(frameNext, fed);
      const after = await readCopies(frameNext);

      const wrote = [...new Uint32Array(fresh.buffer)];
      const readBack = after.length === wrote.length && after.every((word, i) => word === wrote[i]);
      const changed = before.length === after.length && before.some((word, i) => word !== after[i]);
      let moved = 0;
      for (let i = 0; i < pxBefore.length; i++) if (pxBefore[i] !== pxAfter[i]) moved++;

      checks.push({
        name: 'a re-submitted graph gives the per-draw buffer new words and the card reads them back',
        ok: readBack && changed,
        detail: `${before.length} words, ${changed ? 'changed after the re-submit' : 'unchanged'}, the new words ${readBack ? 'read back' : 'did not read back'}`,
      });
      checks.push({
        name: 're-submitting the per-draw buffer repaints the picture',
        ok: moved > 0,
        detail: `${moved} of ${pxBefore.length} bytes moved`,
      });
      rewriting.dispose();
    }

    return checks;
  },
  {
    graph: WGSL,
    broken: WGSL_BROKEN,
    misbound: misbound('surface-probe-misbound'),
    misboundAgain: misbound('surface-probe-misbound-again'),
    red: WGSL_RED,
    state: STATE,
    counter: COUNTER,
    counted: COUNTED,
    round: ROUND,
    tally: TALLY,
    list: LIST,
    tallied: TALLIED,
    adding: { webgpu: ADDING, webgl2: /** @type {import('../graph/types.js').FrameGraph} */ (glslFrameOf(ADDING)) },
    traded: { frame: TRADED, was: WAS, now: NOW },
    stepped: { byPair: BY_PAIR, byTurns: BY_TURNS, side: FIELD, frames: [1, 2, 0, 5, 16, 3].map((steps) => ({ steps, fed: stepping(steps) })) },
    nine: {
      frame: NINE,
      first: FIRST,
      wide: /** @type {import('../graph/types.js').FrameGraph} */ ({
        ...GRAPH,
        resources: [...GRAPH.resources, { kind: 'texture', size: { width: 2 ** 20, height: 1 }, format: 'rgba8unorm', use: ['sample'] }],
      }),
    },
    handed: /** @type {any} */ (HANDED),
    held: /** @type {import('../graph/handles.js').BufferHandle} */ (0),
    perdraw: { description: perdrawDescription, texts: perdrawTexts, block: perdraw.block, uniforms: perdraw.entry.uniforms, bytes: perdrawBytes, copies: COPIES },
  }
);

/**
 * An `OffscreenCanvas` drawn in a worker and read off the canvas itself (item 30).
 *
 * It belongs to no document, so a backend that asked the document whether to present
 * drew every one of these blank and said nothing. The canvas is read through the bitmap
 * it gives up, which is what a page shows, and not through `frame`, which reads the
 * backend's own texture and was right all along. The second half is a caller that says
 * it only reads: its pixels come back and its canvas is left blank, in that order,
 * since under this software renderer a canvas that has been drawn to can be read no more.
 *
 * Each half has a worker and so a device of its own.
 *
 * **The browser is launched on software Vulkan and not as the one above is.** That one
 * gives back 0,0,0,0 for any WebGPU canvas, read with no library in the path through a
 * bitmap, a 2D draw and a blob, so it cannot tell a canvas drawn red from one drawn
 * blank. This one gives back the colour through all three.
 */
const vulkan = await chromium.launch({
  executablePath: CHROME,
  args: [
    '--enable-features=Vulkan',
    '--use-vulkan=swiftshader',
    '--use-angle=vulkan',
    '--use-webgpu-adapter=swiftshader',
    '--enable-unsafe-swiftshader',
    '--enable-unsafe-webgpu',
  ],
});
const workerPage = await vulkan.newPage();
await workerPage.goto(`http://127.0.0.1:${PORT}/`);
const workerResults = await workerPage.evaluate(
  async ({ source, red }) => {
    /** @param {boolean} pixelsOnly */
    const drawn = async (pixelsOnly) => {
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      const worker = new Worker(url);
      try {
        return await new Promise((resolve) => {
          setTimeout(() => resolve({ error: 'the worker said nothing in 20s' }), 20000);
          worker.onerror = (event) => resolve({ error: event.message });
          worker.onmessage = (event) => resolve(event.data);
          worker.postMessage({ frame: red, pixelsOnly });
        });
      } finally {
        worker.terminate();
        URL.revokeObjectURL(url);
      }
    };
    /** @param {any} answer */
    const said = (answer) => answer.error ?? `canvas ${answer.canvas}, pixels ${answer.pixels}`;
    const shown = await drawn(false);
    const read = await drawn(true);
    return [
      {
        name: 'an OffscreenCanvas in a worker shows the frame drawn on it',
        ok: shown.canvas === '255,0,0,255',
        detail: said(shown),
      },
      {
        name: 'a caller that only reads pixels gets them and its canvas is left alone',
        ok: read.pixels === '255,0,0,255' && read.canvas === '0,0,0,255',
        detail: said(read),
      },
    ];
  },
  {
    red: WGSL_RED,
    source: `self.window = self;
${readFileSync(bundle, 'utf8')}
self.onmessage = async ({ data }) => {
  try {
    const device = await window.requestWebGPUDevice();
    if (!device) throw new Error('no WebGPU adapter in the worker');
    const canvas = new OffscreenCanvas(64, 48);
    const renderer = await window.createFrameRenderer(canvas, { backend: 'webgpu', device, pixelsOnly: data.pixelsOnly });
    const uniforms = { u_time: 0, u_resolution: [64, 48] };
    const centre = (24 * 64 + 32) * 4;
    let pixels = 'not read';
    if (data.pixelsOnly) pixels = [...(await renderer.frame(data.frame, uniforms)).slice(centre, centre + 4)].join(',');
    else renderer.draw(data.frame, uniforms);
    const bitmap = canvas.transferToImageBitmap();
    const flat = new OffscreenCanvas(64, 48).getContext('2d');
    flat.drawImage(bitmap, 0, 0);
    self.postMessage({ pixels, canvas: [...flat.getImageData(32, 24, 1, 1).data].join(',') });
  } catch (e) {
    self.postMessage({ error: String(e.message || e).slice(0, 300) });
  }
};`,
  }
);

await vulkan.close();
await card.close();
server.close();
rmSync(staging, { recursive: true, force: true });

let failed = 0;
for (const check of [...results, ...gpuResults, ...workerResults]) {
  console.log(`${check.ok ? 'PASS' : 'FAIL'} ${check.name}  ${check.detail}`);
  if (!check.ok) failed++;
}
const total = results.length + gpuResults.length + workerResults.length;
console.log(`\n${total - failed} of ${total} checks pass`);
process.exit(failed ? 1 : 0);
