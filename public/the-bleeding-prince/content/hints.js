/*
 * Progressive hints, delivered by the mentor on request only (brief §6).
 *
 * The player is never shown a checklist. If they ask the mentor for help, they
 * get the NEXT hint for their current act — graded from a nudge toward the right
 * method, to a firmer pointer, to a near-explicit step — but never the answer
 * itself to a checked puzzle. Hints escalate per act and are capped.
 *
 * `when(save)` lets a hint apply only in a given situation; the engine serves
 * the first applicable, unused hint for the current act.
 */

export const HINTS = {
  1: [
    'The guard likes to talk. Win him over and he’ll open the door.',
    'Alexei will give blood himself if he trusts you. Sit with him first.',
    'In the lab, download the FASTA from his sample and BLAST it. The top hit names the gene.',
    'Once you know the gene, align the family sequences — three positions differ. That’s your three candidate SNPs.',
  ],
  2: [
    'X-linked, mother to son. The Tsar’s refusal is a distraction — Alexei’s X did not come from his father.',
    'You need a HEALTHY male on the mother’s side. Pick any route: archives (A), graveyard (B), or servants’ gossip (C).',
    'His sequence shares some of Alexei’s variants but not all. The one he does NOT carry is your pathogenic candidate.',
    'A clotting-factor gene, a factor-IX defect — the disease has a name of its own.',
  ],
  3: [
    'Don’t knock the gene out — these patients need MORE functional factor IX, not less.',
    'You are reverting one base. Base editing fits; nucleases that cut and disrupt do not.',
    'Write both strands at the mutant site. A deaminase edits one base on one strand — which editor, which strand?',
    'Place the target base inside the editor’s activity window, confirm a PAM, and submit 20 nt.',
  ],
  4: [
    'Go through the results one by one before you blame the edit.',
    'On-target: corrected. Off-target: nothing that fits. Bystander: present — but is it actually harmful?',
    'A synonymous change alters no amino acid. Factor IX activity is rising, not falling. The edit is not your culprit.',
  ],
  5: [
    'If the DNA is fine, ask the RNA. Sequence all three time points.',
    'Several genes spike during the crisis and sit in one pathway. Read their functions.',
    'The research database names a rescue for that pathway — Drug X. And a toxicology test is worth running.',
  ],
  6: [
    'The toxin tracks a flower. Where did you see that flower growing thickest?',
    'The graveyard again — but now for a fresh blood trace, not old bone.',
    'Match the trace on the independent forensic markers. F9 alone cannot separate relatives.',
  ],
  7: [
    'Motive is in his quarters. Find it before you accuse him.',
    'Lay out the forensic match and the motive together, then confront him. How it ends is yours to decide.',
  ],
};

export function hintsForAct(n) { return HINTS[n] ?? []; }
