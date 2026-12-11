/*
 * The seven acts, as progression DATA.
 *
 * Each act has:
 *   title / brief  — what the player is told (atmospheric, not a checklist).
 *   objectiveHint  — one quiet line the mentor/notebook can surface. NEVER a
 *                    step-by-step list (brief §6).
 *   complete(save) — the condition that unlocks the NEXT act. Pure function of
 *                    state, so progression is testable and cannot deadlock: the
 *                    smoke test (tests/smoke.cjs) drives each route and asserts
 *                    every act's complete() becomes reachable.
 *   onEnter(save)  — flags/notebook seeded when the act opens (optional).
 *
 * Act II is the branching one. Its completion needs the healthy-relative sample,
 * which ANY of the three routes provides (sm-relative from A or B, sm-guard from
 * C). No route is required; no route blocks another. That is the whole anti-
 * deadlock design and it lives in this one function.
 */

export const ACTS = [
  {
    n: 1,
    title: 'Act I — The Mysterious Disease',
    brief: 'A child in the palace bleeds without stopping, and no one here can say why. Find out who he is, and take what you need back to your own century.',
    objectiveHint: 'Get inside, learn the boy’s story, and bring a blood sample to the lab. BLAST will tell you the gene.',
    complete: (s) => s.flags['knows-gene'] && s.flags['saw-three-snps'],
    onEnter: (s) => {
      s.note?.({ id: 'nb-arrival', title: 'Arrival', body: '1912. A bleeding prince, a silent court. I am a geneticist with a time-gate and no instructions.' });
    },
  },
  {
    n: 2,
    title: 'Act II — Secrets of the Royal Bloodline',
    brief: 'Three mutations, and no way yet to know which one is the killer. The answer is somewhere in the mother’s bloodline — if the family will let you near it.',
    objectiveHint: 'You need a healthy male maternal relative who shares some of Alexei’s variants. Three ways to find one: the archives, the graveyard, or the servants’ gossip.',
    // Any route delivers the control sample; then the variant and diagnosis.
    complete: (s) => s.flags['knows-variant'] && s.flags['knows-diagnosis'],
  },
  {
    n: 3,
    title: 'Act III — Engineering a Cure',
    brief: 'You know the mutation. Now convince a mentor who trusts nothing but evidence, design the edit, and go back to treat the boy.',
    objectiveHint: 'Argue the strategy with Dr. Vane, choose the right base editor, and submit a guide RNA.',
    complete: (s) => s.flags['guide-submitted'] && s.flags['alexei-treated'],
  },
  {
    n: 4,
    title: 'Act IV — Everything Goes Wrong',
    brief: 'Two days later Alexei collapses. The physician blames your therapy. You have to find out whether he is right.',
    objectiveHint: 'Re-examine the editing results: on-target, off-target, bystander, Factor IX activity. Does the edit actually explain the crisis?',
    complete: (s) => s.flags['cleared-the-edit'],
  },
  {
    n: 5,
    title: 'Act V — The Transcriptomic Investigation',
    brief: 'The edit worked. The boy is still dying. If it is not the DNA, it is something the cells are shouting about.',
    objectiveHint: 'Run RNA-seq across the three time points. A pathway is screaming during the crisis. Find the rescue, and the cause.',
    complete: (s) => s.flags['administered-drug'] && s.flags['found-toxin'],
  },
  {
    n: 6,
    title: 'Act VI — The Forensic Investigation',
    brief: 'A fictional toxin, a fictional flower — and a very real question: who put it there?',
    objectiveHint: 'The flower grows in the graveyard. So does a fresh blood trace. Match it on forensic markers.',
    complete: (s) => s.flags['knows-culprit'],
  },
  {
    n: 7,
    title: 'Act VII — Blood and Betrayal',
    brief: 'The man who helped you find the disease is the man who caused the crisis. Prove it, confront him, and decide what he deserves.',
    objectiveHint: 'Search the guard’s quarters for motive, then confront him. The ending is your choice.',
    complete: (s) => !!s.choices['ending'],
  },
];

export function actByNumber(n) { return ACTS.find((a) => a.n === n) ?? null; }

/** The highest act whose complete() is satisfied, +1, capped at 7. Drives unlocks. */
export function computeAct(save) {
  let act = 1;
  for (const a of ACTS) {
    if (a.complete(save)) act = Math.min(7, a.n + 1); else break;
  }
  return act;
}
