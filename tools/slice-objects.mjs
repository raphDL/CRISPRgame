/*
 * Cut the interior sheet and the laboratory atlas into individual sprites.
 *
 *   node tools/slice-objects.mjs --report     indexed overlays, change nothing
 *   node tools/slice-objects.mjs              write the sprites, print the manifest
 *
 * Same job as slice-pack.mjs, same pipeline (tools/sheet.mjs), two more sheets.
 * It draws nothing: it reads what the instructor supplied, repairs the matte,
 * and writes each object out as its own file.
 *
 * WHY THESE TWO SHEETS ARE AUTO-SLICED AND THE HARBOUR SHEET IS NOT
 *
 * The harbour sheet's objects touch in three places, so its rectangles are
 * written down by hand. These two are laid out on clean rows with real gaps
 * between the objects, and detection finds every one of them separately. So
 * the rectangles are FOUND, and the tables below carry only names — in reading
 * order, left to right then down.
 *
 * The safety property that makes that acceptable: each table declares how many
 * objects its sheet holds, and the script stops if detection disagrees. A
 * mis-slice is a crash, not a silently wrong barrel.
 *
 * SCALE. Both sheets are drawn to the same 64 px world as the harbour pack, so
 * nothing here is resampled. Where an object is plainly out of scale with the
 * rest the manifest gives it a `scale`, which is a downscale only; that
 * decision lives in src/content/assets.ts, not here.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Canvas, decodePng } from './png.mjs';
import {
  defringe, components, mergeBoxes, isolate, readingOrder,
} from './sheet.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const REPORT = process.argv.includes('--report');

/* ───────────────────────── the sheets ─────────────────────────
 *
 * `rowGap` is how far apart two boxes may be and still count as one object.
 * It is per sheet because the interior sheet's objects are far apart and the
 * laboratory atlas packs them tighter; one number for both merges two pipettes
 * into one pipette.
 */

const SHEETS = [
  {
    source: 'docs/references/Cozy Old-World Interior Asset Sheet.png',
    out: 'public/assets/third-party/old-world-interior',
    prefix: 'i-',
    gap: 2,
    minArea: 300,
    names: [
      // 13 — walls, posts, doors, windows, heat
      'wall-braced', 'wall-corner', 'post', 'post-plain', 'wall-double',
      'wall-single', 'door-green', 'door-plank', 'window', 'window-shutters',
      'window-curtain', 'fireplace', 'stove',
      // 9 — floor swatches and rugs
      'floor-boards-dark', 'floor-boards-pale', 'floor-boards-wide',
      'floor-brick', 'floor-flagstone',
      'rug-red', 'rug-striped', 'rug-green', 'rug-round',
      // 11 — beds and cases
      'bed-red', 'bed-blue', 'bed-green', 'nightstand', 'table-round',
      'wardrobe', 'dresser-mirror', 'bookcase', 'dresser-plates',
      'cabinet-glass', 'clock-long',
      // 11 — tables, seats, benches
      'table-laid', 'chair', 'chair-tall', 'stool', 'chair-child',
      'bench-long', 'table', 'table-drawer', 'bench-short',
      'worktable-fish', 'washstand',
      // 17 — stores and vessels
      'shelf-pots', 'fish-hanging', 'garlic-herbs', 'chillies',
      'crock-blue', 'jug', 'bottle-cream', 'bottle-small', 'bowl',
      'cauldron', 'bucket', 'tub', 'barrel',
      'crate-apples', 'crate-potatoes', 'sacks', 'crate-roots',
      // 13 — hung on walls, and plants
      'towel-rail', 'coat-rack', 'picture-ship', 'picture-cottage',
      'picture-flowers', 'crucifix', 'sconce', 'lantern-wall', 'oil-lamp',
      'plant-geranium', 'plant-white', 'plant-bench', 'chest',
    ],
  },
  {
    source: 'docs/references/Futuristic Pixel Lab Asset Atlas.png',
    out: 'public/assets/third-party/field-laboratory',
    prefix: 'l-',
    gap: 4,
    minArea: 260,
    names: [
      // 13 — structure
      'wall', 'wall-corner', 'pillar', 'pillar-plain', 'wall-pipes',
      'wall-plain', 'door', 'door-hazard', 'window-wide', 'window',
      'vent', 'monitor-wall', 'fan',
      // 11 — floor swatches and panels
      'floor-pale', 'floor-grey', 'floor-speckle', 'floor-blue', 'floor-hex',
      'floor-grate', 'hatch-hazard', 'panel-hazard', 'panel-lit', 'pad-round',
      'grille',
      // 11 — cabinets and cold storage
      'cabinet-glass-wide', 'cabinet-glass', 'lockers', 'drawers',
      'shelf-reagents', 'sink', 'bench-reagents', 'fume-hood', 'freezer',
      'fridge-glass', 'growth-tank',
      // 10 — benches and seats
      'desk', 'trolley-small', 'bench-ports', 'table-plain', 'bench-drawers',
      'cabinet-small', 'stool-wheeled', 'chair-wheeled', 'stool', 'trolley',
      // 10 — the big instruments
      'sequencer', 'thermocycler', 'thermocycler-small', 'centrifuge',
      'microscope', 'safety-cabinet', 'incubator', 'liquid-handler',
      'robot-arm', 'growth-chamber',
      // 9 — computers, readouts, light
      'workstation', 'screen-plinth', 'console', 'sampler', 'reader',
      'rack-vials', 'screens-wall', 'light-strip', 'lamp-arm',
      // 14 — bench-top small
      'pipettes', 'tip-box-blue', 'tip-box-yellow', 'tube-rack',
      'tubes-small', 'bottle-amber', 'bottles-white', 'bottles-blue',
      'flasks', 'beaker', 'dishes', 'tray-plates', 'tray-samples',
      'tray-vials',
      // 13 — cases, waste, services
      'case-grey', 'case-strapped', 'case-cold', 'case-small',
      'bin-hazard-yellow', 'bin-hazard-red', 'drum-hazard', 'cylinders',
      'battery-case', 'hose-blue', 'hose-red', 'hose-reel', 'service-box',
    ],
  },
];

/* ───────────────────────── run ───────────────────────── */

function overlay(clean, raw, found, path) {
  const c = new Canvas(raw.width, raw.height);
  c.data.set(clean.data);
  found.forEach((b, i) => {
    for (let x = b.x; x < b.x + b.w; x += 1) {
      c.px(x, b.y, '#FF00FF');
      c.px(x, b.y + b.h - 1, '#FF00FF');
    }
    for (let y = b.y; y < b.y + b.h; y += 1) {
      c.px(b.x, y, '#FF00FF');
      c.px(b.x + b.w - 1, y, '#FF00FF');
    }
    // index, as rows of ticks: readable without a font
    for (let k = 0; k <= i % 10; k += 1) c.rect(b.x + 2 + k * 4, b.y + 2, 3, 6, '#FFFF00');
    for (let k = 0; k < Math.floor(i / 10); k += 1) c.rect(b.x + 2 + k * 4, b.y + 10, 3, 6, '#00FFFF');
  });
  writeFileSync(path, c.toPng());
}

const TILE = 64;

for (const sheet of SHEETS) {
  const raw = decodePng(readFileSync(join(root, sheet.source)));
  const clean = defringe(raw);
  const found = readingOrder(mergeBoxes(components(clean, sheet.minArea), sheet.gap));
  const label = sheet.source.split('/').pop();

  if (REPORT) {
    const path = join(root, `docs/references/_slices-${sheet.prefix.replace('-', '')}.png`);
    overlay(clean, raw, found, path);
    console.log(`\n${label}: ${found.length} objects (names table has ${sheet.names.length})`);
    found.forEach((b, i) => console.log(
      `  ${String(i).padStart(3)}  x=${String(b.x).padStart(4)} y=${String(b.y).padStart(4)}`
      + `  ${String(b.w).padStart(4)} x ${String(b.h).padStart(3)}`
      + `  ${sheet.names[i] ?? '???'}`,
    ));
    console.log(`  overlay: ${path}`);
    continue;
  }

  if (found.length !== sheet.names.length) {
    throw new Error(`${label}: detection found ${found.length} objects but the name `
      + `table has ${sheet.names.length}. Run with --report and look at the overlay.`);
  }

  const dir = join(root, sheet.out);
  mkdirSync(dir, { recursive: true });
  const rows = [];
  found.forEach((box, i) => {
    const got = isolate(clean, box);
    if (!got) { console.log(`  !! ${sheet.names[i]}: nothing in that rectangle`); return; }
    const name = sheet.prefix + sheet.names[i];
    writeFileSync(join(dir, `${name}.png`), got.canvas.toPng());
    rows.push({ name, w: got.width, h: got.height });
  });

  console.log(`\n${label}\n  ${rows.length} sprite(s) -> ${sheet.out}\n`);
  console.log('  name                        size        cells at 64px');
  for (const r of rows) {
    console.log(`  ${r.name.padEnd(26)} ${String(r.w).padStart(4)} x ${String(r.h).padStart(3)}`
      + `   ${(r.w / TILE).toFixed(1)} x ${(r.h / TILE).toFixed(1)}`);
  }
}
