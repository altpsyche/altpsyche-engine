#!/usr/bin/env node
// The package's one command. `translate.mjs` beside it does the work and is what the tests
// and the gates import, since a command run through a link in `node_modules/.bin` cannot
// tell that it is the file being run.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { NO_NAGA, translateFile } from './translate.mjs';

const USAGE = `usage: altpsyche-engine translate <file.wgsl> [--out <file.json>] [--override <name=value>]...

Translates every stage of a WGSL source to GLSL ES 3.00, so a frame can draw on WebGL 2.
Needs naga on PATH. Writes JSON to --out, or to standard output without it.

exit codes: 0 written; 1 the source or the arguments are wrong, and nothing is written; 2 no naga`;

/** @param {string} said @param {number} code @returns {never} */
const stop = (said, code) => {
  console.error(said);
  process.exit(code);
};

/** @returns {{ values: { out?: string, override?: string[], help?: boolean }, positionals: string[] }} */
const read = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { out: { type: 'string' }, override: { type: 'string', multiple: true }, help: { type: 'boolean' } },
    });
  } catch (cause) {
    return stop(`${/** @type {Error} */ (cause).message}\n\n${USAGE}`, 1);
  }
};

const { values, positionals } = read();
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
const [command, file, ...rest] = positionals;
if (command !== 'translate' || file === undefined || rest.length) stop(USAGE, 1);

try {
  const made = translateFile(file, values.override);
  const text = `${JSON.stringify(made, null, 2)}\n`;
  if (values.out === undefined) process.stdout.write(text);
  else writeFileSync(values.out, text);
  for (const [name, capability] of Object.entries(made.refused)) {
    console.error(`"${name}" has no translation: GLSL ES 3.00 has no ${capability}`);
  }
} catch (cause) {
  const said = /** @type {Error} */ (cause).message;
  stop(said, said === NO_NAGA ? 2 : 1);
}
