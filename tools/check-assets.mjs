/*
 * Validate the asset manifest against what is actually on disk.
 *
 *   npm run assets:check
 *
 * This is the gate third-party artwork has to pass before it can be used, and it
 * exists because every failure it checks for is one that otherwise shows up as a
 * silent visual bug a long way from its cause:
 *
 *   - a sheet whose frame size does not divide its image gives you tiles that are
 *     a few pixels of their neighbour, on every tile, and it looks like bad art
 *     rather than bad arithmetic;
 *   - a pack exported with a 1 px gutter, loaded without `spacing`, does the same;
 *   - a prop region that runs off the edge of its sheet renders as nothing at all;
 *   - and art with no licence beside it is a problem that surfaces years later,
 *     when the person who knew where it came from has graduated.
 *
 * It reads src/content/assets.ts directly, by importing it: Node strips the types
 * on the way in, which works because tsconfig sets `erasableSyntaxOnly` and so the
 * content files contain no TypeScript that has to be compiled rather than deleted.
 * So there is no second copy of the manifest to drift out of step, and no new
 * dependency — the TypeScript package here is version 7, which is the Go compiler
 * and has no JavaScript transpile API to call.
 *
 * Exit code 1 on any error. Warnings (an unapproved pack, a scene's shopping list
 * not yet filled) do not fail the build: the repository is expected to sit in that
 * state until the instructor supplies the artwork.
 */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const pub = join(root, 'public');

const importTs = (relPath) => import(pathToFileURL(join(root, relPath)).href);

/** Width and height from a PNG's IHDR. Enough: we never need the pixels. */
function pngSize(path) {
  const b = readFileSync(path);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

const errors = [];
const warnings = [];
const notes = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const { ALL_ASSETS, PACKS, packOf } = await importTs('src/content/assets.ts');

/* ── packs ── */

for (const p of PACKS) {
  const lic = resolve(root, p.licenceFile);
  if (!existsSync(lic)) {
    err(`pack "${p.id}": licenceFile "${p.licenceFile}" does not exist. `
      + 'A licence that lives only on a web page is a dead link waiting to happen.');
  } else if (statSync(lic).size < 40) {
    err(`pack "${p.id}": licenceFile "${p.licenceFile}" is empty or a stub.`);
  }
  if (!p.licence) err(`pack "${p.id}": no licence named.`);
  if (!p.approved) {
    warn(`pack "${p.id}" is not approved, so its ${
      ALL_ASSETS.filter((a) => a.pack === p.id).length} asset(s) will not load. `
      + 'Approval is the instructor\'s decision; set `approved: true` in PACKS.');
  }
}

/* ── assets ── */

let checked = 0;
let skipped = 0;

for (const a of ALL_ASSETS) {
  if (a.source === 'third-party') {
    const p = packOf(a.pack);
    if (!p) {
      err(`asset "${a.key}" is third-party but names no pack in PACKS `
        + `(pack: ${JSON.stringify(a.pack)}).`);
      continue;
    }
    if (!p.approved) { skipped += 1; continue; }
  }

  const file = join(pub, a.file);
  if (!existsSync(file)) {
    const msg = `asset "${a.key}": file "${a.file}" is missing.`;
    if (a.source === 'third-party') warn(`${msg} Supply it or unapprove the pack.`);
    else err(msg);
    continue;
  }
  const size = pngSize(file);
  if (!size) { err(`asset "${a.key}": "${a.file}" is not a PNG.`); continue; }
  checked += 1;

  if (a.kind === 'sheet') {
    const m = a.margin ?? 0;
    const sp = a.spacing ?? 0;
    const need = m * 2 + a.columns * a.frame.width + (a.columns - 1) * sp;
    if (need !== size.width) {
      err(`asset "${a.key}": ${a.columns} columns of ${a.frame.width}px`
        + `${sp ? ` with ${sp}px spacing` : ''}${m ? ` and ${m}px margin` : ''}`
        + ` needs a width of ${need}, but "${a.file}" is ${size.width} wide. `
        + (sp === 0 && (size.width - need) % (a.columns - 1 || 1) === 0
          ? 'If the pack was exported with a gutter, set `spacing`.' : ''));
    }
    const rowStep = a.frame.height + sp;
    const rows = (size.height - m * 2 + sp) / rowStep;
    if (!Number.isInteger(rows)) {
      err(`asset "${a.key}": "${a.file}" is ${size.height}px tall, which is not a `
        + `whole number of ${a.frame.height}px rows. Partial rows render as `
        + 'slices of the row above.');
    }
    continue;
  }

  // a prop
  if (a.region) {
    const w = (a.animation?.frameWidth ?? a.size.width) * (a.animation?.frames ?? 1);
    if (a.region.x + w > size.width || a.region.y + a.size.height > size.height) {
      err(`asset "${a.key}": region ${a.region.x},${a.region.y} + ${w}x${a.size.height} `
        + `runs off "${a.file}" (${size.width}x${size.height}). It would draw nothing.`);
    }
  } else {
    const w = (a.animation?.frameWidth ?? a.size.width) * (a.animation?.frames ?? 1);
    if (w !== size.width || a.size.height !== size.height) {
      err(`asset "${a.key}": manifest says ${w}x${a.size.height}, `
        + `"${a.file}" is ${size.width}x${size.height}.`);
    }
  }
  if (a.origin.y !== 1 && !a.ground) {
    notes.push(`asset "${a.key}": origin.y is ${a.origin.y}. Props are normally `
      + 'anchored at the bottom of where they touch the ground.');
  }
}

/* ── the scene's shopping list ── */

try {
  const { REQUIRED, QUAY_PLAN } = await importTs('src/content/quay.ts');
  if (REQUIRED) {
    const have = new Set(ALL_ASSETS.map((a) => a.key));
    /* A requirement is met when artwork has been declared AGAINST it — the keys
     * in `supplied` — not when something happens to share its name. A pack names
     * its own sprites, so the two never match by accident. */
    const missing = REQUIRED.filter((r) => !r.supplied?.length);
    const broken = REQUIRED.flatMap((r) => (r.supplied ?? [])
      .filter((k) => !have.has(k)).map((k) => `${r.key} -> ${k}`));
    for (const b of broken) {
      err(`the quay's shopping list points at an asset that is not in the `
        + `manifest: ${b}.`);
    }
    if (missing.length) {
      warn(`the planned quay scene (${QUAY_PLAN?.name ?? 'quay'}) still needs `
        + `${missing.length} of ${REQUIRED.length} pieces:`);
      for (const r of missing) {
        warnings.push(`    ${r.key.padEnd(20)} ${r.what}`);
      }
    }
  }
} catch {
  // quay.ts is optional; the prototype does not need it.
}

/* ── report ── */

console.log(`\nchecked ${checked} file(s)${skipped ? `, skipped ${skipped} unapproved` : ''}`);
for (const n of notes) console.log(`  note    ${n}`);
for (const w of warnings) console.log(`  warn    ${w}`);
for (const e of errors) console.log(`  ERROR   ${e}`);

if (errors.length) {
  console.log(`\n${errors.length} error(s). The manifest and the files on disk disagree.\n`);
  process.exit(1);
}
console.log(`\nmanifest and files agree${warnings.length ? `, with ${warnings.length} warning(s)` : ''}.\n`);
