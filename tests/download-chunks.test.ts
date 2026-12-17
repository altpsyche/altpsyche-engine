import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

/**
 * The claim the door's asynchrony exists to buy: a browser with no WebGPU does not
 * download the WebGPU backend.
 *
 * Only a bundler can say what lands in a page's first download, so `gates/chunk.mjs` runs
 * one (esbuild, a dev tool) and reads its metafile. This drives that gate through a
 * subprocess, the same shape `translate-build.test.ts` drives `translate.mjs`. The gate
 * prints each chunk's size beside those facts, and the README quotes those figures, so
 * the assertion here is what keeps the README's central claim from becoming a story. The
 * sizes themselves are reported and not gated: a gate that failed over a kilobyte is one
 * nobody could keep green.
 */
const root = path.join(import.meta.dirname, '..');
const gate = path.join(root, 'gates', 'chunk.mjs');

describe('a page downloads the backend it draws with and no other', () => {
  it('splits each backend into its own chunk, so a card-less browser downloads neither', () => {
    const out = execFileSync('node', [gate], { encoding: 'utf8' });
    const line = out.split('\n').find((l) => l.startsWith('DOWNLOAD '));
    expect(line, 'the gate printed no download summary').toBeTruthy();
    const download = JSON.parse(line!.slice('DOWNLOAD '.length));

    expect(download.webgpu, 'the WebGPU backend did not become its own chunk').toBeTruthy();
    expect(download.webgl2, 'the WebGL 2 backend did not become its own chunk').toBeTruthy();
    expect(download.backendsAreOwnChunks).toBe(true);
    expect(download.backendsAbsentFromEntry).toBe(true);
    expect(download.reachedByDynamicImport).toBe(true);
    // Each is a real download rather than an empty file, so a size the README quotes
    // cannot quietly become nothing.
    expect(download.webgpu.gzip).toBeGreaterThan(1000);
    expect(download.webgl2.gzip).toBeGreaterThan(1000);
    // A page that draws pays for the first download and one backend, never both.
    const { first, webgl2, webgpu } = download.pays;
    expect(webgl2.gzip - first.gzip).toBeGreaterThanOrEqual(download.webgl2.gzip);
    expect(webgpu.gzip - first.gzip).toBeGreaterThanOrEqual(download.webgpu.gzip);
    expect(webgl2.gzip - first.gzip).toBeLessThan(download.webgl2.gzip + download.webgpu.gzip);
  });
});
