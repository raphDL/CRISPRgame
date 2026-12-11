/*
 * Headless smoke test for The Bleeding Prince.
 *
 * It drives the real page in headless Chromium against the dev server and
 * asserts the two things that matter most for a branching investigation:
 *
 *   1. No route deadlocks. For each of the three Act II routes (A/B/C), seed the
 *      state the route produces and check that pz-variant becomes solvable and
 *      every later act's complete() can still be reached.
 *   2. A full playthrough via the dev-mode act seeds reaches an ending with the
 *      debrief, touching every panel without a thrown error.
 *
 * Run:  node tests/smoke.cjs            (expects the vite dev server on :5173)
 * The game lives at /the-bleeding-prince/ under the base game's dev server.
 */

const { chromium } = require('playwright');

const BASE = process.env.TBP_URL || 'http://localhost:5173/the-bleeding-prince/index.html';
let ok = 0; let fail = 0;
const check = (label, cond, extra) => {
  if (cond) { ok += 1; console.log(`pass  ${label}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra ? '  ->  ' + JSON.stringify(extra) : ''}`); }
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE);
  await page.waitForFunction(() => window.__tbp !== undefined, { timeout: 8000 });

  // ── 1. route independence / no deadlock ──
  // Each route delivers the healthy-relative control; the variant puzzle must
  // then be solvable and all downstream acts reachable.
  const routes = {
    A: { flags: ['knows-gene', 'saw-three-snps'], samples: ['sm-alexei', 'sm-alexandra', 'sm-maid', 'sm-relative'] },
    B: { flags: ['knows-gene', 'saw-three-snps'], samples: ['sm-alexei', 'sm-alexandra', 'sm-maid', 'sm-relative'], route: 'B' },
    C: { flags: ['knows-gene', 'saw-three-snps', 'heard-gossip'], samples: ['sm-alexei', 'sm-alexandra', 'sm-maid', 'sm-guard'], route: 'C' },
  };
  for (const [name, seed] of Object.entries(routes)) {
    const r = await page.evaluate((s) => window.__tbp.routeCheck(s), seed);
    check(`route ${name}: variant puzzle solvable`, r.variantSolvable, r);
    check(`route ${name}: diagnosis + all later acts reachable`, r.reachableToEnd, r);
  }

  // ── 2. a full playthrough through every act seed, touching every panel ──
  const panels = ['computer', 'samples', 'sequencing', 'evidence-board', 'notebook', 'family-tree', 'rnaseq', 'forensics'];
  for (let act = 1; act <= 7; act += 1) {
    await page.evaluate((n) => window.__tbp.jumpTo(n), act);
    for (const p of panels) {
      await page.evaluate((id) => window.__tbp.openPanel(id), p);
      await page.evaluate(() => { const o = document.getElementById('panel'); if (o) o.hidden = true; });
    }
  }
  check('every panel opened at every act without a thrown error', errors.length === 0, errors.slice(0, 4));

  // Reach the ending and confirm the debrief renders.
  await page.evaluate(() => window.__tbp.jumpTo(7));
  await page.evaluate(() => window.__tbp.chooseEnding('truth'));
  const debrief = await page.evaluate(() => document.getElementById('modal').textContent || '');
  check('ending chosen shows the historical debrief', /debrief/i.test(debrief), debrief.slice(0, 40));

  // Act completion matrix: computeAct reaches 7 once seeded to 7.
  const finalAct = await page.evaluate(() => window.__tbp.computeAct());
  check('computeAct reaches 7 at the end', finalAct === 7, finalAct);

  check('no uncaught errors during the run', errors.length === 0, errors.slice(0, 6));

  console.log(`\n${ok} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
