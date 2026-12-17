// Draw one small frame on both backends and hold each to the colour it has to be.
//
//   node gates/agree.mjs          the software renderer, one of the browser gates
//   node gates/agree.mjs --card   the graphics card, in a window, the second half of gate:card
//
// `refusal` answering null means both backends draw the frame, and that is worth
// something only where they draw the same one. Each frame in `fixtures/agreement.ts` is
// one the two once drew differently. The middle pixel is compared with a written value
// rather than with the other backend, so two that are wrong together still fail.
//
// What it cannot see: one pixel of a flat picture says nothing about its edges, and the
// software renderer accepts things a real driver refuses, which is what `--card` is for.
import http from 'node:http';
import { rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { CARD_ARGS, CHROME, bundleForPage, loadFromRoot } from './lib.mjs';

const PORT = Number(process.env.PORT ?? 3167);

/** How far a byte may sit from the value written. Halves round either way. */
const TOLERANCE = 1;

const { AGREEMENTS, SIDE } = await loadFromRoot('fixtures/agreement.ts');

const { bundle, staging } = bundleForPage({
  'gpu/webgpu': ['createWebGPUBackend'],
  'gpu/webgl2': ['createWebGL2Backend'],
  'gpu/webgpu-device': ['requestWebGPUDevice'],
  'toy/frame': ['glslFrameOf'],
});

const onCard = process.argv.includes('--card');
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: !onCard,
  args: onCard ? CARD_ARGS : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu'],
});
// Served rather than written in, since a written page is not a secure origin and gets no
// adapter.
const host = http.createServer((_request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html' });
  response.end('<!doctype html><html><body></body></html>');
});
await new Promise((ready) => host.listen(PORT, '127.0.0.1', () => ready(undefined)));
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${PORT}/`);
await page.addScriptTag({ path: bundle });

let failures = 0;
if (onCard) {
  const named = await page.evaluate(async () => {
    const info = (await navigator.gpu?.requestAdapter())?.info;
    const gl = document.createElement('canvas').getContext('webgl2');
    const says = gl?.getExtension('WEBGL_debug_renderer_info');
    return { webgpu: `${info?.vendor} / ${info?.architecture}`, webgl2: says ? String(gl?.getParameter(says.UNMASKED_RENDERER_WEBGL)) : 'not reported' };
  });
  const soft = /swiftshader|undefined|not reported/i.test(`${named.webgpu} ${named.webgl2}`);
  if (soft) failures++;
  console.log(`${soft ? 'FAIL' : 'PASS'} both backends are on the card  ${named.webgpu}, ${named.webgl2}`);
}
let wrong = 0;
for (const { name, before, frame, later = [], feeds, expect } of AGREEMENTS) {
  // Bytes do not cross into a page, so each resource's contents go as an array.
  const frames = [frame, ...later];
  const contents = frames.map((one) => one.resources.map((resource) => ('data' in resource && resource.data ? [...resource.data] : null)));
  const read = await page.evaluate(
    async ({ before, frames, contents, feeds, side }) => {
      frames.forEach((/** @type {any} */ one, /** @type {number} */ which) =>
        one.resources.forEach((/** @type {any} */ resource, /** @type {number} */ index) => {
          const bytes = contents[which]?.[index];
          if (bytes) resource.data = new Uint8Array(bytes);
        })
      );
      const canvasOf = () => Object.assign(document.createElement('canvas'), { width: side, height: side });
      const middle = async (/** @type {any} */ backend, /** @type {any[]} */ graphs, /** @type {any} */ first) => {
        backend.resize(side, side);
        if (first) backend.program(first).draw();
        const program = backend.program(graphs[0]);
        const at = (side * (side / 2) + side / 2) * 4;
        const read = [];
        for (const [turn, feed] of feeds.entries()) {
          if (turn > 0 && graphs[turn]) program.refill(graphs[turn]);
          program.setUniforms(feed);
          program.draw();
          const px = await backend.readPixels();
          read.push([px[at], px[at + 1], px[at + 2]]);
        }
        return read;
      };

      const device = await window.requestWebGPUDevice();
      if (!device) return { webgpu: { error: 'no WebGPU adapter' }, webgl2: { error: 'not asked' } };
      /** @type {string[]} */
      const refused = [];
      device.addEventListener('uncapturederror', (event) => refused.push(String(/** @type {any} */ (event).error.message)));
      const told = (/** @type {unknown} */ cause) => ({ error: String(/** @type {any} */ (cause).message ?? cause).slice(0, 240) });

      /** @type {any} */
      let webgpu;
      try {
        const options = { pixelsOnly: true, onRefused: (/** @type {string} */ said) => refused.push(said) };
        webgpu = { pixels: await middle(window.createWebGPUBackend(canvasOf(), device, options), frames, before) };
      } catch (cause) {
        webgpu = told(cause);
      }
      if (refused.length) webgpu = { error: refused[0]?.slice(0, 240) };

      /** @type {any} */
      let webgl2;
      try {
        const canvas = canvasOf();
        const first = before && window.glslFrameOf(before);
        const pixels = await middle(window.createWebGL2Backend(canvas, { pixelsOnly: true }), frames.map((/** @type {any} */ one) => window.glslFrameOf(one)), first);
        const raised = canvas.getContext('webgl2')?.getError();
        webgl2 = raised ? { error: `the context raised 0x${raised.toString(16)} over pixels of ${pixels.join(' ')}` } : { pixels };
      } catch (cause) {
        webgl2 = told(cause);
      }
      return { webgpu, webgl2 };
    },
    { before: /** @type {any} */ (before), frames: /** @type {any} */ (frames), contents, feeds, side: SIDE }
  );

  for (const [backend, got] of Object.entries(read)) {
    // One pixel expected is the last draw's, and a list is every draw's.
    const each = Array.isArray(expect[0]);
    const wanted = /** @type {number[][]} */ (each ? expect : [expect]);
    const pixels = each ? got.pixels : got.pixels?.slice(-1);
    const right = pixels?.every((/** @type {number[]} */ pixel, /** @type {number} */ turn) =>
      pixel.every((byte, i) => Math.abs(byte - (wanted[turn]?.[i] ?? NaN)) <= TOLERANCE)
    );
    if (!right) wrong++;
    console.log(`${right ? 'PASS' : 'FAIL'} ${name} ${backend}  ${got.error ?? `${pixels.join(' ')} for ${wanted.join(' ')}`}`);
  }
}

await browser.close();
host.close();
rmSync(staging, { recursive: true, force: true });
console.log(`\n${AGREEMENTS.length * 2 - wrong} of ${AGREEMENTS.length * 2} readings right over ${AGREEMENTS.length} frames`);
process.exitCode = failures + wrong === 0 ? 0 : 1;
