import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Capability } from '@altpsyche/engine';

/**
 * The capability table in `docs/GUIDE-backends.md` names every `Capability` and no other.
 *
 * The table is what a reader checks a design against before writing it, so a capability
 * missing from it is one a reader cannot find, and a row for a name the type does not have
 * is one they will ask for and be refused. `docs/ARCHITECTURE.md` once said eleven while
 * the type held thirteen, which is the failure this exists to stop.
 *
 * The rows are prose, since the "why" column is reasoning no code holds, so the table is
 * held to the type rather than generated from it. The type is reached through the record
 * below: a `Record` over a union must name every member and only members, so adding a
 * capability fails `type-check` here until it is listed, and the test then fails until the
 * table has a row for it. It holds a published type and not the shape of the tree, so a
 * refactor that moves no capability cannot turn it red.
 */
const EVERY: Record<Capability, true> = {
  compute: true,
  'storage-buffer': true,
  'storage-buffer-readwrite': true,
  'storage-texture': true,
  indirect: true,
  timestamp: true,
  occlusion: true,
  msaa: true,
  'float-blend': true,
  'float-target': true,
  'depth-clamp': true,
  'bgra-storage': true,
  'dual-source-blend': true,
  'per-target-blend': true,
};

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
  'nineteen', 'twenty',
];

const guide = readFileSync(path.join(import.meta.dirname, '..', 'docs', 'GUIDE-backends.md'), 'utf-8');

/** The first cell of every row under the table's header, with its backticks removed. */
function tableRows(text: string): string[] {
  const lines = text.split('\n');
  const header = lines.findIndex((line) => /^\|\s*capability\s*\|/.test(line));
  if (header < 0) throw new Error('docs/GUIDE-backends.md has no table headed "capability"');
  const rows: string[] = [];
  for (const line of lines.slice(header + 2)) {
    if (!line.startsWith('|')) break;
    rows.push(line.split('|')[1].trim().replace(/`/g, ''));
  }
  return rows;
}

describe('the capability table in docs/GUIDE-backends.md', () => {
  const declared = Object.keys(EVERY).sort();
  const rows = tableRows(guide);

  it('has a row for every capability the type declares', () => {
    expect(declared.filter((name) => !rows.includes(name))).toEqual([]);
  });

  it('has no row for a name the type does not declare', () => {
    expect(rows.filter((name) => !declared.includes(name))).toEqual([]);
  });

  it('has one row per capability', () => {
    expect(rows.length).toBe(new Set(rows).size);
  });

  it('counts them, in its heading, as the type does', () => {
    const heading = /^The (\w+) capabilities:$/m.exec(guide);
    expect(heading, 'the line above the table states the count').not.toBeNull();
    expect(heading![1]).toBe(NUMBER_WORDS[declared.length]);
  });
});
