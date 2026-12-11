/*
 * The Act VII moral choice and the historical debrief.
 *
 * The choice records a flag; none is "correct". The debrief is the one place the
 * mission steps out of character to separate history from fiction (brief §4,
 * §8). It carries no assessed scientific content — it is context, plainly
 * labelled, and easy to rewrite.
 */

export const ENDINGS = {
  expose: {
    label: 'Expose him to the court',
    body: 'You hand the evidence to the physician. Sergei is taken away. Alexandra never learns that the brother she never knew tried to kill her son — or saved him first. The court closes over the secret like water.',
  },
  mercy: {
    label: 'Let him disappear',
    body: 'You give him until morning. He leaves a letter for Alexandra he will never send, and is gone before the guard changes. Whether that was mercy or cowardice, you will carry either way.',
  },
  truth: {
    label: 'Tell Alexandra the whole truth',
    body: 'You tell her everything — the bloodline, the brother, the flower, the cure. She is silent a long time. "Then I have my son, and a brother, and must choose what to do with both." She thanks you. The choosing is hers now.',
  },
};

export const DEBRIEF = {
  title: 'Historical debrief — what was real, what was not',
  sections: [
    ['The disease',
      'Alexei Romanov really did have haemophilia, almost certainly haemophilia B. Modern analysis of Romanov remains pointed to an F9 splice-site mutation, c.278-3A>G. The three coding SNPs in this mission are FICTIONAL, chosen to make the puzzle teachable; the real variant is a splice defect, which is harder to read in an alignment.'],
    ['The inheritance',
      'The X-linked pattern, carried by Alexandra from Queen Victoria’s line, is historical. The "secret half-brother guard" is invented.'],
    ['The cure',
      'There was no cure in 1912; haemophilia B is today treated with factor replacement and, increasingly, gene therapy. The base-editing storyline here is a teaching scenario, not a validated protocol.'],
    ['The crisis, the toxin, the flower',
      'Entirely fictional placeholders. The toxin, its flower, the transcriptomic signature and "Drug X" are invented for the mystery and are explicitly NOT a real poisoning or treatment. They are marked as placeholders throughout the data files.'],
    ['The betrayal',
      'Invented. The real tragedy of the Romanovs needs no embellishment; this mission borrows their setting to teach genetics, and says so.'],
  ],
};
