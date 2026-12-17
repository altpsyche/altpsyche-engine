import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * The published `translate` command (item 34 step 3), run as a process of its own.
 *
 * A clean machine has no naga, so what it does without one is always checked and what it
 * makes with one is checked where there is one. `gates/pack.sh` runs the same command out
 * of the packed tarball, which is the copy a consumer gets.
 */
const root = path.join(import.meta.dirname, '..');
const BIN = path.join(root, 'bin');
const COMMAND = path.join(BIN, 'altpsyche-engine.mjs');
const SOURCES = path.join(root, 'fixtures', 'source');

const run = (args: string[], env?: NodeJS.ProcessEnv) => {
  const ran = spawnSync(process.execPath, [COMMAND, ...args], { encoding: 'utf8', ...(env ? { env } : {}) });
  return { code: ran.status, out: ran.stdout, said: ran.stderr };
};

const haveNaga = (() => {
  try {
    execFileSync('naga', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const written = (source: string) => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'translate-command-')), 'given.wgsl');
  writeFileSync(file, source);
  return file;
};

describe('the translate command without a naga', () => {
  it('says how to get one, and answers 2', () => {
    const { code, out, said } = run(['translate', path.join(SOURCES, 'core-scene.wgsl')], { PATH: '' });
    expect(said).toBe('there is no naga on PATH. Install it with: cargo install naga-cli --version 30.0.1\n');
    expect(out).toBe('');
    expect(code).toBe(2);
  });

  it('answers 1 and shows its usage for arguments it does not know', () => {
    for (const args of [[], ['translate'], ['draw', 'a.wgsl'], ['translate', 'a.wgsl', 'b.wgsl'], ['translate', 'a.wgsl', '--nope']]) {
      const { code, said } = run(args);
      expect(code, args.join(' ')).toBe(1);
      expect(said, args.join(' ')).toContain('usage: altpsyche-engine translate');
    }
  });

  it('imports node and itself alone, so it brings no dependency', () => {
    for (const file of readdirSync(BIN)) {
      const from = [...readFileSync(path.join(BIN, file), 'utf8').matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1] as string);
      expect(from.length, file).toBeGreaterThan(0);
      expect(from.filter((one) => !one.startsWith('node:') && one !== './translate.mjs'), file).toEqual([]);
    }
  });
});

describe.skipIf(!haveNaga)('the translate command with a naga', () => {
  it('writes what the corpus was baked to', () => {
    const baked = JSON.parse(readFileSync(path.join(SOURCES, 'glsl', 'corpus.generated.json'), 'utf8'));
    const { code, out } = run(['translate', path.join(SOURCES, 'core-scene.wgsl')]);
    const made = JSON.parse(out);
    expect(code).toBe(0);
    expect(made.translated).toBe(true);
    expect(made.refused).toEqual({});
    const entries = Object.entries(baked.presets['core-scene'].entries as Record<string, { glsl: string }>);
    expect(made.glsl).toEqual(Object.fromEntries(entries.map(([name, { glsl }]) => [name, glsl])));
  });

  it('lists a stage WebGL 2 has no place for, and calls the source untranslated', () => {
    const { code, out, said } = run([
      'translate',
      written(`// @fragment fn gone() {}
        @group(0) @binding(0) var<storage, read> rows: array<vec4f>;
        @vertex fn place(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return rows[i]; }
        @fragment fn shade() -> @location(0) vec4f { return vec4f(1.0); }
        @compute @workgroup_size(8) fn step() {}`),
    ]);
    const made = JSON.parse(out);
    expect(code).toBe(0);
    expect(made.translated).toBe(false);
    expect(Object.keys(made.glsl)).toEqual(['shade']);
    expect(made.refused).toEqual({ place: 'storage-buffer', step: 'compute' });
    expect(said).toContain('"place" has no translation');
  });

  it('answers 1 and writes nothing where a stage will not translate', () => {
    const cases = {
      'no definition in scope': '@fragment fn shade() -> @location(0) vec4f { return vec4f(q); }',
      '16-bit float (f16)': 'enable f16; @fragment fn shade() -> @location(0) vec4f { let h: f16 = 1.5h; return vec4f(f32(h)); }',
      'declares no entry point': 'fn nothing() {}',
    };
    for (const [names, source] of Object.entries(cases)) {
      const { code, out, said } = run(['translate', written(source)]);
      expect(code, names).toBe(1);
      expect(out, names).toBe('');
      expect(said).toContain(names);
    }
  });

  it('spends an override, which a source may declare with no value', () => {
    const file = written('override K: f32; @fragment fn shade() -> @location(0) vec4f { return vec4f(K); }');
    expect(run(['translate', file]).said).toContain("'K'");
    expect(JSON.parse(run(['translate', file, '--override', 'K=0.5']).out).glsl.shade).toContain('vec4(0.5)');
  });
});
