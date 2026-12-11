/*
 * Scientific puzzles: the structured questions whose answers unlock progression.
 *
 * Each puzzle checks a SINGLE structured fact against hashed accepted answers
 * (engine/science.js → matches). Reasoning is argued in dialogue with the
 * mentor and is never machine-graded (see science.js and AGENTS.md §4).
 *
 * The hashes below are SHA-256 of the normalised accepted strings. The plaintext
 * answers are NOT in this repo. Regenerate with tools/hash-answers (documented in
 * the README) if you change what counts as correct.
 *
 * SCIENTIFIC STATUS: these answers are PLACEHOLDERS for an educational exercise
 * and should be confirmed by the instructor before use with students. In
 * particular the base-editor puzzle encodes the mission's simplified A→G / G→A
 * logic, not a validated therapeutic design. README §8.
 *
 * `prompt` is the question. `tool` names the external, REAL tool the player is
 * meant to use (links in content/tools.js). `gate` is the flag set on success,
 * which acts.js reads for progression. `wrongHint` is shown on an incorrect
 * answer — it never reveals the answer, only nudges the method.
 */

export const PUZZLES = {
  'pz-gene': {
    act: 1,
    prompt: 'BLAST the sequenced fragment. Which human gene does it come from?',
    tool: 'blast',
    placeholder: 'gene symbol',
    gate: 'knows-gene',
    hashes: [
      '07de662a1e9300c2b8b668539090815c3ee074d27a53c5317acbdbbb3dcb4959',
      'cfdc5c54e9cb48c579a9d3fef7fbe6acf3a565ba6bf261b90575630167d3f481',
      '3870d9fd8975da2ce9c873f9d3e6d0386d423986c1aa74f251de539f050ae97b',
    ],
    note: 'Opens the three-SNP alignment once solved.',
    wrongHint: 'Paste the FASTA into BLASTn and read the top hit’s gene symbol, not its accession.',
  },
  'pz-variant': {
    act: 2,
    prompt: 'Align the family’s sequences. Which of the three candidate SNPs is the pathogenic one? (give its number: 1, 2 or 3)',
    tool: 'benchling',
    placeholder: 'SNP number',
    gate: 'knows-variant',
    needs: (s) => s.samples['sm-relative'] || s.samples['sm-guard'],
    hashes: [
      'd4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35',
      'd2d02d1709a08d445a6f5dee179235b199e6b6d66972e4d68817310cb4c97f55',
      '2117ef93e56c54b0d8515f0780777ded7fb150d3b995201d720bf1095f69f551',
      '5f2886c78cd41a984297755bb4543e7593ce5c1f365c894612d3a5d15d8fbb3f',
      'fb04dcb6970e4c3d1873de51fd5a50d7bb46b3383113602665c350ec40b5f990',
      '16367aacb67a4a017c8da8ab95682ccb390863780f7114dda0a0e0c55644c7c4',
    ],
    wrongHint: 'Find the SNP the healthy maternal relative does NOT share with Alexei. He carries the harmless ones.',
  },
  'pz-diagnosis': {
    act: 2,
    prompt: 'Name the disease.',
    tool: null,
    placeholder: 'disease name',
    gate: 'knows-diagnosis',
    needs: (s) => s.flags['knows-variant'],
    hashes: [
      'ee0965e464d84258c8c190bab5505dd36204e10bc5f22eeb99e75a36736d5869',
      'cfef6371ca4fc50a125d0b33348eed89785e73b5aea0f68d8cc532284ba10d87',
      'c8e3c98e632769226d3de45f75c3205e4804b9b63ba821fddbb69fe2d786de76',
      '5d655aa7a6bae28c7044cf9404c4bc098b225fa1b4501a3c779e04fb5743264c',
      'f87b62e883a62e66fb16c1cc6fca6c34f5ea54e1931f98762471617be6d8fdfd',
      '7350c5f41a80261a685f20506db4cc5b039e3589887c150069ecb60f8f510359',
    ],
    wrongHint: 'A defect in this clotting factor has its own name. Which factor did BLAST point to?',
  },
  'pz-editor': {
    act: 3,
    prompt: 'The pathogenic allele must be reverted. Which base-editor class does the correction require?',
    tool: 'benchling',
    placeholder: 'base editor',
    gate: 'knows-editor',
    needs: (s) => s.flags['knows-variant'],
    hashes: [
      'f8d43a76c69243e8af12e7635e1211e6a8603e249ad3786a998652b67f67d320',
      'bf9eaafe1f2613bd4085cbc0bbb8ac53ef099ba4c19a4022f7326eddab719cd4',
      'f939a586af06fdf1658d1c6829644c8f300a4b8e130337151fea7f7869763b92',
      'eed4028e69ab349df54186b99e61175b867acdf35b9db09f69601cf2d6f01b90',
    ],
    wrongHint: 'Write out both strands at the mutant site. A base editor only deaminates one base — which strand carries it?',
  },
  'pz-guide': {
    act: 3,
    prompt: 'Submit a guide RNA (20 nt) that places the target base in the editing window with an available PAM.',
    tool: 'benchling',
    placeholder: "5'-...-3' (20 nt)",
    gate: 'guide-submitted',
    kind: 'guide',   // validated structurally, not by hash — see engine/lab.js
    needs: (s) => s.flags['knows-editor'],
    wrongHint: 'A guide is 20 nt of DNA letters. Position the target base in the editor’s activity window and check the PAM.',
  },
  'pz-forensic': {
    act: 6,
    prompt: 'Compare the graveyard blood trace against your samples on the forensic markers. Who does it match?',
    tool: null,
    placeholder: 'name',
    gate: 'knows-culprit',
    kind: 'forensic',   // answered by the forensics panel, not free text
    needs: (s) => s.samples['sm-trace'],
    wrongHint: 'Match on the independent STR markers, not F9 — F9 cannot tell relatives apart.',
  },
};

export function puzzleById(id) { return PUZZLES[id] ?? null; }
