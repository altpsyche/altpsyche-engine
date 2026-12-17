#!/usr/bin/env bash
# Installs this library somewhere outside its own repository and asks the installed
# copy two questions. What is installed is either the working tree, packed here, or
# a version off the registry, named as the second argument.
#
# Installing rather than importing the sources is the whole point. It reads `dist`
# and the `exports` field the way a consumer's tooling will, so a file missing from
# `files` or an entry pointing at nothing fails here and nowhere else. It runs
# outside the repository so nothing resolves through it by accident.
#
# The first question is what a consumer can build with it, which is the check beside
# the tests, run through tsx. The second question exists because the first one cannot
# fail the way that matters: tsx resolves a relative import with no extension, so a
# `dist` only a bundler could load passed this check for every version published.
#
# The third question is what a consumer's BUNDLER makes of it, and it is here because
# the first two both passed over a defect that shipped. `export *` on the door left
# esbuild a lazy namespace it then never initialised, so an installed consumer that
# bundled — which is most of them, Vite included — read `undefined` out of every
# re-exported constant and got a description naming a document with no name. Plain
# node was fine, tsx was fine, 661 tests were fine. Nothing that did not bundle could
# see it.
# Plain node is stricter, and asking it to import the package by name is what
# catches a directory import node will not follow.
#
# A published version is worth running through the same pair as a packed one,
# because the two can differ: what a workflow built is not what is on this disk, and
# the thing a consumer installs is the registry's copy rather than either.
#
# Packing compiles first, through the `prepack` script rather than a line here, so
# every path that produces a tarball carries a library built from the tree it was
# packed from. The output directory is not committed, so without that a run on a
# fresh clone packs the licence, the readme and the manifest and nothing else: this
# gate said `it carries: LICENSE README.md package.json` on a runner and passed
# locally in the same commit, because a local checkout had a stale build lying about.
#
#   gates/pack.sh                              # the working tree
#   gates/pack.sh '' @altpsyche/engine@0.2.0   # what is published
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="${1:-}"
work="${work:-$(mktemp -d)}"
spec="${2:-}"

if [ -z "$spec" ]; then
  cd "$repo"
  tarball="$(npm pack --silent | tail -1)"
  trap 'rm -f "$repo/$tarball"' EXIT
fi

rm -rf "$work" && mkdir -p "$work"
[ -z "$spec" ] && cp "$repo/$tarball" "$work/"
cp "$repo/tests/support/fake-gpu.ts" "$work/fake-gpu.ts"
sed "s#'./support/fake-gpu'#'./fake-gpu'#" "$repo/tests/consumer-check.ts" > "$work/draw.ts"

cd "$work"
cat > package.json <<'JSON'
{
  "name": "engine-consumer-check",
  "private": true,
  "type": "module",
  "devDependencies": { "tsx": "^4.20.3", "@webgpu/types": "^0.1.71", "typescript": "^5.9.3" }
}
JSON
npm install --no-audit --no-fund --silent "${spec:-./$tarball}" >/dev/null
npm install --no-audit --no-fund --silent >/dev/null

installed="$(node -e "const p=require('./node_modules/@altpsyche/engine/package.json');console.log(p.name+'@'+p.version)")"
echo "installed $installed from ${spec:-the working tree}"
echo "it carries: $(ls node_modules/@altpsyche/engine | tr '\n' ' ')"

# Node's own resolution against the installed copy, before anything that resolves
# more loosely gets a turn. A refusal names the specifier node would not follow,
# which is the whole reading: the package is either loadable by anything or loadable
# by a bundler alone, and nothing else here can tell those two apart.
node --input-type=module -e "
  import('@altpsyche/engine')
    .then((m) => console.log('plain node imports it: ' + Object.keys(m).length + ' names on the door'))
    .catch((error) => {
      console.error('plain node refuses it: ' + String(error.message).split('\n')[0]);
      process.exit(1);
    });
"

# The second declared door, asked the same question and one more. It exists so a
# consumer wanting the arithmetic loads the arithmetic: with a bundler the first door
# tree-shakes to the same bytes, and without one it is 27 files against this one. So
# what this reads is the closure, counted by node itself rather than inferred, plus
# the two facts that make a second door safe — that every name behind it is still on
# the first door, and that both specifiers land on one module rather than two copies.
# A declared entry `exports` resolves but nothing exercises would be an entry with no
# gate over it, which is the one thing the refusal it was added under does not allow.
node --input-type=module -e "
  import { registerHooks } from 'node:module';
  const loaded = new Set();
  registerHooks({
    load(url, context, next) {
      if (url.startsWith('file:') && url.includes('@altpsyche/engine')) loaded.add(url);
      return next(url, context);
    },
  });
  const maths = await import('@altpsyche/engine/maths');
  const behind = loaded.size;
  if (behind !== 1) {
    console.error('the maths door loaded ' + behind + ' files of the package, and it must load one');
    process.exit(1);
  }
  // The run-time names only. `Vec3`, `Mat3` and `Mat4` are types, so they are on
  // neither door at run time and are read by the tsx consumer check below, which
  // compiles against the installed declarations.
  const door = await import('@altpsyche/engine');
  for (const name of ['vec3', 'mat3', 'mat4']) {
    if (!(name in maths)) {
      console.error('the maths door does not carry ' + name);
      process.exit(1);
    }
    if (!(name in door)) {
      console.error('the first door stopped carrying ' + name + ', and a second door removes nothing from it');
      process.exit(1);
    }
    if (maths[name] !== door[name]) {
      console.error('the two doors give different objects for ' + name + ', so a consumer using both holds two copies');
      process.exit(1);
    }
  }
  console.log('the maths door imports it: ' + Object.keys(maths).length + ' names, 1 file loaded, same objects as the first door');
"

# Every path the manifest declares, asserted to be a file the install actually
# carries.
#
# This is the blunt half and it exists because the compiler forgives what a reader
# would not. A `types` condition pointing at a file that is not there still resolves,
# because TypeScript falls back to the `default` condition and picks up the `.d.ts`
# sitting beside the `.js` — and `tsc` emits one beside every file, so the fallback
# always succeeds here and a typo in the manifest is invisible to the probe below.
# Verified by breaking it: the probe passes with `types` pointing at
# `does-not-exist.d.ts`, and fails only once the sibling declaration is deleted too.
#
# So the typo is caught by looking, not by compiling. `tests/import-graph.test.ts`
# holds every declared door to a file the *build emits*; this holds it to a file the
# *install carries*, which is the other half — a target the build emits and `files`
# does not ship would pass there and fail here.
node -e "
  const manifest = require('./node_modules/@altpsyche/engine/package.json');
  const fs = require('node:fs');
  const missing = [];
  for (const [subpath, conditions] of Object.entries(manifest.exports)) {
    for (const [condition, target] of Object.entries(conditions)) {
      const at = './node_modules/@altpsyche/engine/' + String(target).replace(/^\.\//, '');
      if (!fs.existsSync(at)) missing.push(subpath + ' ' + condition + ' -> ' + target);
    }
  }
  if (missing.length) {
    console.error('the manifest declares targets the install does not carry:');
    for (const one of missing) console.error('  ' + one);
    process.exit(1);
  }
  const count = Object.values(manifest.exports).reduce((n, c) => n + Object.keys(c).length, 0);
  console.log('every declared target is a file the install carries: ' + count + ' across ' + Object.keys(manifest.exports).length + ' door(s)');
"

# The `types` half of every declared entry, compiled under node's own resolution.
#
# Everything above reads run time or reads paths. `tsx` below reads types but
# resolves more loosely than a consumer's compiler does, which is the same looseness
# the plain-node question exists to cover. What this catches is declarations that are
# absent or do not compile: with the maths door's `.d.ts` deleted it fails TS7016,
# naming the module whose types it could not find.
#
# The probe is generated from the installed manifest rather than written down, so a
# door added to `exports` is type-checked here without a line being added. `nodenext`
# is the strict reading of `exports`; a bundler's resolution would forgive a missing
# condition that node's does not.
node -e "
  const manifest = require('./node_modules/@altpsyche/engine/package.json');
  const fs = require('node:fs');
  const doors = Object.keys(manifest.exports).map((subpath) =>
    subpath === '.' ? manifest.name : manifest.name + '/' + subpath.replace(/^\.\//, '')
  );
  fs.writeFileSync(
    'types-probe.ts',
    doors.map((door, i) => 'import * as door' + i + \" from '\" + door + \"';\").join('\n') +
      '\n' +
      doors.map((_, i) => 'void door' + i + ';').join('\n') +
      '\n'
  );
  fs.writeFileSync(
    'tsconfig.types-probe.json',
    JSON.stringify({
      compilerOptions: {
        module: 'nodenext',
        moduleResolution: 'nodenext',
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        types: ['@webgpu/types'],
      },
      files: ['types-probe.ts'],
    })
  );
  console.log('type probe over ' + doors.length + ' declared door(s): ' + doors.join(', '));
"
./node_modules/typescript/bin/tsc -p tsconfig.types-probe.json
echo "every declared door's types resolve under moduleResolution: nodenext"

npx --yes tsx draw.ts

# The command, run out of the install through the link npm made for it, and the two
# fields it wrote read back by the door beside it (item 34 step 3). A runner has no naga,
# so what it can read there is the refusal, and the line below says which of the two ran.
# A published version from before the command is asked nothing.
if [ -z "$spec" ] || [ -e node_modules/.bin/altpsyche-engine ]; then
  cat > tinted.wgsl <<'WGSL'
struct Fed { u_tint: vec4f };
@group(0) @binding(0) var<uniform> fed: Fed;
@vertex fn cover(@builtin(vertex_index) which: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(which & 1u) * 4 - 1), f32(i32(which >> 1u) * 4 - 1), 0.0, 1.0);
}
@fragment fn shade() -> @location(0) vec4f { return fed.u_tint; }
WGSL
  if command -v naga >/dev/null; then
    npx --no-install @altpsyche/engine translate tinted.wgsl --out tinted.json
    cat > translated.mjs <<'JS'
import { readFileSync } from 'node:fs';
import { WGSL_DOCUMENT, declaredFrame, frameOf, glslFrameOf, selectBackend, uniformBlockOf } from '@altpsyche/engine';
const code = readFileSync('tinted.wgsl', 'utf8');
const { translated, glsl, translator } = JSON.parse(readFileSync('tinted.json', 'utf8'));
const described = declaredFrame('tinted', code, { passes: [{ pipeline: 'shade', vertex: 'cover', vertices: 3 }] });
const pipelines = described.pipelines.map((one) => ({ ...one, source: { ...one.source, glsl: { vertex: glsl.cover, fragment: glsl.shade } } }));
const frame = frameOf('tinted', { ...described, translated, pipelines }, { [WGSL_DOCUMENT]: code }, uniformBlockOf(code));
const chosen = selectBackend(frame, { webgpu: false, webgl2: true });
const source = glslFrameOf(frame)?.pipelines[0].source.glsl;
const right = chosen.backend === 'webgl2' && source?.vertex.includes('gl_Position.yz') && source.fragment.includes('_group_0_binding_0_fs');
if (!right) {
  console.error('a translated source did not reach WebGL 2: ' + JSON.stringify({ chosen, source }));
  process.exit(1);
}
console.log('the translate command wrote what a WebGL 2 frame is made of: ' + translator + ', ' + Object.keys(glsl).length + ' stages');
JS
    node translated.mjs
  else
    said="$(npx --no-install @altpsyche/engine translate tinted.wgsl 2>&1)" && code=0 || code=$?
    if [ "$code" != 2 ] || [[ "$said" != *'cargo install naga-cli'* ]]; then
      echo "the translate command answered $code without a naga: $said" >&2
      exit 1
    fi
    echo "NOT READ: no naga here, so no source was translated. The command says: $said"
  fi
fi

# The third question: bundled, the way a consumer's toolchain actually ships it.
# A binding that survives node's own resolution can still be dropped by a bundler,
# and this is the only check here that would notice.
cat > bundled.mjs <<'JS'
import { wgslDescription, WGSL_DOCUMENT } from '@altpsyche/engine';
// A render pipeline carries its own source now (item 99): the WGSL document
// `WGSL_DOCUMENT` names rides the pipeline's `fragment.document` stage descriptor
// (item 103 relocated it off the source), not a shared `modules` entry. A bundler
// that drops the re-exported constant reads `undefined` here and names a document
// with no name — which is what this catches.
const document = wgslDescription('x').pipelines[0]?.fragment.document;
if (WGSL_DOCUMENT !== 'wgsl' || document !== 'wgsl') {
  console.error(
    'a bundler lost the door\'s re-exports: WGSL_DOCUMENT=' + JSON.stringify(WGSL_DOCUMENT) +
    ' document=' + JSON.stringify(document)
  );
  process.exit(1);
}
console.log('bundled by esbuild, the door keeps its re-exports: ' + JSON.stringify(document));
JS

npx --yes esbuild bundled.mjs --bundle --format=esm --outfile=bundled.out.mjs >/dev/null
node bundled.out.mjs
