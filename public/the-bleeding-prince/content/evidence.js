/*
 * Evidence items. Each has an initial meaning and, for most, a second meaning
 * that only becomes visible later — the "every clue pays off twice" table from
 * the mission brief §5. The engine shows `title`/`summary` on the evidence
 * board; it reveals `later` only once `secondAct` is reached, so the board
 * itself tells the story of the player's own growing understanding.
 *
 * No evidence text states a scientific answer. Letters and reports describe a
 * family's experience and a court's secrecy; the genetics is reconstructed in
 * the lab from the sequencing files, never handed over in prose.
 */

export const EVIDENCE = {
  'ev-notice': {
    title: 'Court notice',
    summary: 'Discussion of the Tsarevich’s health is forbidden at court.',
  },
  'ev-medical-report': {
    title: "Alexei's medical report",
    summary: 'Recurrent deep bruising and joint bleeding since infancy; cause unknown.',
    secondAct: 4,
    later: 'This same report is the pre-treatment baseline — proof of how he bled before you touched anything.',
  },
  'ev-case-history': {
    title: 'Bound case history',
    summary: 'Years of worsening bleeding episodes. A note: "the mother’s family. Always the boys."',
    secondAct: 2,
    later: 'Always the boys, never the girls — the pattern of an X-linked illness carried by mothers.',
  },
  'ev-letters': {
    title: "Alexandra's family letters",
    summary: 'European relatives describe sons and brothers who bled like Alexei. Never a daughter.',
    secondAct: 2,
    later: 'The bloodline itself — and the first hint that the answer is on the maternal side.',
  },
  'ev-family-tree': {
    title: 'The painted family tree',
    summary: 'The illness passes mother-to-son and skips the carrier daughters.',
    secondAct: 2,
    later: 'Trace it far enough and a name is missing from it — someone the family never admitted.',
  },
  'ev-relative-record': {
    title: 'Register of maternal cousins',
    summary: 'A living, healthy maternal cousin who could be asked for a sample. (Route A)',
  },
  'ev-gossip-letter': {
    title: "The guard's half-letter",
    summary: 'The guard shares the Empress’s mother — a secret half-brother. (Route C)',
    secondAct: 6,
    later: 'The man who gave you the key control is the same man the forensic markers will point to.',
  },
  'ev-tomb-record': {
    title: 'Maternal family tomb',
    summary: 'A maternal great-uncle recorded as never ill; DNA could be recovered. (Route B)',
    secondAct: 6,
    later: 'You will come back to this graveyard — but for a far fresher sample than the one in the vault.',
  },
  'ev-flower-garden': {
    title: 'An unusual flower (gardens)',
    summary: 'A pale flower growing where nothing was planted. Noted, then forgotten.',
    secondAct: 5,
    later: 'The same flower turns up in the toxicology result — this was never just scenery.',
  },
  'ev-flower-sample': {
    title: 'Flower cutting',
    summary: 'A cutting of the pale flower, taken for analysis.',
  },
  'ev-blood-trace': {
    title: 'Fresh blood trace (graveyard)',
    summary: 'Dried blood on the vault stone, far too recent to belong to the dead.',
  },
  'ev-guard-letters': {
    title: "The guard's correspondence",
    summary: 'Years of resentment at never being recognised as family, despite shared royal blood.',
  },
};

export function evidenceById(id) { return EVIDENCE[id] ?? null; }
