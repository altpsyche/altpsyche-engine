/**
 * What a page downloads before it draws: a bundle of the door, read for which backend is
 * in it.
 *
 * The door is asynchronous so that a browser fetches the backend it draws with and never
 * the other, and only a bundler can say whether that holds. So this step runs one, with
 * code splitting on, and reads esbuild's metafile. It prints each output's size and a JSON
 * line the test ([tests/download-chunks.test.ts](../tests/download-chunks.test.ts)) reads
 * back, then exits 0 on a clean split and 1 on a backend that leaked into the first chunk.
 *
 * esbuild is a dev tool (a devDependency), never shipped, so this is a gate the way
 * `translate.mjs` is: run by the fast suite through a subprocess, not by a consumer.
 * TypeScript source uses `.js` specifiers that resolve to `.ts` on disk (NodeNext's
 * shape), which esbuild's resolver does not do on its own, so a tiny plugin maps
 * a relative `./x.js` to `./x.ts` where the `.ts` exists.
 */
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');

/** Resolve `./x.js` to `./x.ts` where the source is TypeScript, so esbuild bundles
 * the tree as written. Relative specifiers only — bare imports are left alone. */
/** @type {import('esbuild').Plugin} */
const tsFromJs = {
  name: 'ts-from-js',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^\.\.?\// }, (args) => {
      if (!args.importer) return null; // the entry stdin resolves against resolveDir
      const asTs = resolve(args.resolveDir, args.path.replace(/\.js$/, '.ts'));
      if (args.path.endsWith('.js') && existsSync(asTs)) return { path: asTs };
      return null;
    });
  },
};

/**
 * What a page actually downloads.
 *
 * The claim the door's asynchrony exists for is that a browser fetches one backend and
 * never the other, and a line count is no evidence of it — this bundles the door the way
 * a consumer app does, with splitting and minification on, and reports each output's
 * bytes over the wire. The gzip is taken here rather than guessed because a reader
 * comparing this against another library is comparing transfer sizes.
 *
 * What it asserts is the split; what it prints is the size. A byte count is not gated: a
 * gate that failed on a kilobyte would be a gate nobody could keep green, and the honest
 * shape of the claim is "each backend is a chunk of its own, absent from the first
 * download", which is a fact about the graph rather than about a number.
 */
export async function analyseDownload() {
  const result = await build({
    // What a page's own module looks like: the door, and the calls a first page makes.
    stdin: {
      contents: `import { createSurface, wgslFrame, uniformBlockOf } from './index.js';
                 globalThis.__page = [createSurface, wgslFrame, uniformBlockOf];`,
      resolveDir: ROOT,
      sourcefile: 'page.js',
      loader: 'js',
    },
    bundle: true,
    splitting: true,
    minify: true,
    format: 'esm',
    outdir: 'out',
    write: false,
    metafile: true,
    logLevel: 'silent',
    plugins: [tsFromJs],
  });

  const outputs = result.metafile.outputs;
  /** @param {string} suffix */
  const chunkCarrying = (suffix) =>
    Object.keys(outputs).find((file) =>
      Object.keys(outputs[file].inputs).some((input) => input.replace(/\\/g, '/').endsWith(suffix)),
    );

  const [entryFile, entryOut] = Object.entries(outputs).find(([, o]) => o.entryPoint === 'page.js') ?? [];
  if (!entryFile || !entryOut) throw new Error('no entry chunk in the bundle');

  const gzipped = new Map(
    result.outputFiles.map((file) => [file.path.replace(/\\/g, '/').replace(/^.*\/out\//, 'out/'), gzipSync(file.contents).byteLength]),
  );

  /** @param {string} file */
  const sizeOf = (file) => ({ file, bytes: outputs[file].bytes, gzip: gzipped.get(file) ?? null });

  const webgpu = chunkCarrying('gpu/webgpu.ts');
  const webgl2 = chunkCarrying('gpu/webgl2.ts');
  /** @param {string | undefined} file */
  const separate = (file) => Boolean(file) && file !== entryFile;

  /**
   * Every output a browser fetches with one, which is it and all it imports statically.
   * @param {string | undefined} file
   * @returns {string[]}
   */
  const fetchedWith = (file, seen = new Set()) => {
    if (!file || seen.has(file)) return [];
    seen.add(file);
    const beside = outputs[file].imports.filter((imp) => imp.kind === 'import-statement');
    return [file, ...beside.flatMap((imp) => fetchedWith(imp.path, seen))];
  };
  /** What a set of outputs comes to over the wire. @param {string[]} files */
  const totalOf = (files) => {
    const sizes = [...new Set(files)].map(sizeOf);
    return { files: sizes.length, bytes: sizes.reduce((sum, one) => sum + one.bytes, 0), gzip: sizes.reduce((sum, one) => sum + (one.gzip ?? 0), 0) };
  };
  const first = fetchedWith(entryFile);

  return {
    /** What a page pays: before it draws, and once it draws on each backend. */
    pays: {
      first: totalOf(first),
      webgl2: totalOf([...first, ...fetchedWith(webgl2)]),
      webgpu: totalOf([...first, ...fetchedWith(webgpu)]),
    },
    entry: sizeOf(entryFile),
    webgpu: webgpu ? sizeOf(webgpu) : null,
    webgl2: webgl2 ? sizeOf(webgl2) : null,
    others: Object.keys(outputs)
      .filter((file) => file !== entryFile && file !== webgpu && file !== webgl2)
      .map(sizeOf),
    // The facts, as opposed to the figures.
    backendsAreOwnChunks: separate(webgpu) && separate(webgl2) && webgpu !== webgl2,
    // Asked of every file a backend is split into and of every output that comes with the
    // entry, since a shared chunk the entry imports is downloaded as surely as the entry.
    // `gpu/webgpu-device.ts` is not one of them: a caller asks for a card before there is
    // a backend to load.
    backendsAbsentFromEntry: !first.some((file) =>
      Object.keys(outputs[file].inputs).some((input) => /gpu\/(webgpu(?!-device)|webgl2)/.test(input.replace(/\\/g, '/'))),
    ),
    reachedByDynamicImport: [webgpu, webgl2].every((file) =>
      entryOut.imports.some((imp) => imp.path === file && imp.kind === 'dynamic-import'),
    ),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const download = await analyseDownload();
  /** @param {{ file: string, bytes: number, gzip: number | null }} one */
  const row = (one) => `  ${one.file.padEnd(34)} ${String(one.bytes).padStart(7)} B  ${String(one.gzip ?? '?').padStart(6)} B gzipped`;
  console.log('what a page downloads, minified, splitting on:');
  console.log(row(download.entry) + '   <- the entry');
  if (download.webgl2) console.log(row(download.webgl2) + '   <- WebGL 2, fetched only where it draws');
  if (download.webgpu) console.log(row(download.webgpu) + '   <- WebGPU, likewise');
  for (const one of download.others) console.log(row(one));
  /** @param {string} what @param {{ files: number, bytes: number, gzip: number }} sum */
  const pays = (what, sum) => console.log(`  ${what.padEnd(34)} ${String(sum.bytes).padStart(7)} B  ${String(sum.gzip).padStart(6)} B gzipped   in ${sum.files} files`);
  pays('before it draws', download.pays.first);
  pays('drawing on WebGL 2', download.pays.webgl2);
  pays('drawing on WebGPU', download.pays.webgpu);
  console.log(`  each backend its own chunk: ${download.backendsAreOwnChunks}`);
  console.log(`  absent from the first download: ${download.backendsAbsentFromEntry}`);
  console.log(`  reached by await import(): ${download.reachedByDynamicImport}`);
  console.log(`\nDOWNLOAD ${JSON.stringify(download)}`);
  if (!download.backendsAreOwnChunks || !download.backendsAbsentFromEntry || !download.reachedByDynamicImport) {
    console.error('\na backend is in the first download; the whole point of the async door is gone');
    process.exit(1);
  }
}
