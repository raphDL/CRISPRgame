#!/usr/bin/env node
/*
 * Seal the text that states an answer, so it is not in the published game.
 *
 *   node tools/seal.mjs <plaintext.json>           print the sealed strings
 *   node tools/seal.mjs <plaintext.json> --check   do the ones in investigation.ts open?
 *
 * <plaintext.json> is the instructor's and is NEVER committed — keep it beside
 * the course material, not in this repository:
 *
 *   {
 *     "findings": {
 *       "codon-from": { "answer": "…", "text": "What the notebook says once it is right." },
 *       "codon-to":   { "answer": "…", "text": "…" },
 *       "exon":       { "answer": "…", "text": "…" }
 *     },
 *     "conclusion": ["first paragraph", "second paragraph", "…"]
 *   }
 *
 * Every finding in src/content/investigation.ts needs an entry. Each answer is
 * normalised exactly as the game does and checked against that finding's hash
 * before anything is sealed, so a typo cannot produce text nobody can open.
 * The conclusion is sealed under all the answers together, in the order the
 * findings are listed. Paste the output into investigation.ts.
 *
 * See src/game/systems/answers.ts for what this protects and what it does not.
 */
import { readFileSync } from 'node:fs';
import { INVESTIGATION } from '../src/content/investigation.ts';
import { normalise, sha256, seal, unseal, keyOf } from '../src/game/systems/answers.ts';

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error('usage: node tools/seal.mjs <plaintext.json> [--check]');
  process.exit(2);
}
const plain = JSON.parse(readFileSync(file, 'utf8'));
const fail = (msg) => { console.error(`seal: ${msg}`); process.exit(1); };

const keys = [];
for (const f of INVESTIGATION.findings) {
  const entry = plain.findings?.[f.id];
  if (!entry?.answer || !entry?.text) fail(`no answer and text for finding "${f.id}"`);
  const key = normalise(entry.answer, f.normalise);
  if ((await sha256(key)) !== f.hash) fail(`the answer given for "${f.id}" does not match its hash`);
  keys.push(key);
}
const conclusion = (plain.conclusion ?? []).join('\n\n');
if (!conclusion) fail('no conclusion');

if (flag === '--check') {
  let bad = 0;
  for (const [i, f] of INVESTIGATION.findings.entries()) {
    const ok = (await unseal(f.sealed, keys[i])) === plain.findings[f.id].text;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${f.id}`);
    if (!ok) bad += 1;
  }
  const ok = (await unseal(INVESTIGATION.conclusion, keyOf(keys))) === conclusion;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  conclusion`);
  process.exit(bad || !ok ? 1 : 0);
}

for (const [i, f] of INVESTIGATION.findings.entries()) {
  console.log(`${f.id}:\n  sealed: '${await seal(plain.findings[f.id].text, keys[i])}',`);
}
console.log(`conclusion:\n  conclusion: '${await seal(conclusion, keyOf(keys))}',`);
