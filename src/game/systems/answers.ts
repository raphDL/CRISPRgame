/*
 * Answer checking.
 *
 * Two rules, both from the course's own design and both non-negotiable:
 *
 *  1. Only structured facts are checked — a codon, an exon number, an accession.
 *     Never free prose. The game must never tell a student their reasoning is
 *     correct, because judging reasoning is the instructor's job and a wrong
 *     "well done" is worse than no feedback at all.
 *
 *  2. A wrong answer is rejected and NOT corrected. The whole exercise is the
 *     looking-up; a game that fills in the answer after two tries has removed the
 *     thing it was built to teach.
 *
 * Expected values are stored hashed so they are not readable by opening devtools.
 * This is a speed bump, not security — everything served to a browser can be read,
 * and this is a formative exercise rather than an exam.
 */

export type Normaliser = 'codon' | 'exon' | 'accession' | 'plain';

/**
 * Put an answer into the one form that gets hashed.
 *
 * The tolerated forms matter more than they look. A student who has just read a
 * sequence off Benchling types `5'-ATG-3'`; one reading Ensembl types `exon 1 of 27`;
 * one copying from ClinVar types `VCV000053622`. All three are the right answer and
 * a game that rejects them is testing typing.
 */
export function normalise(raw: string, kind: Normaliser): string {
  const s = (raw ?? '').trim();
  switch (kind) {
    case 'codon':
      // strip 5'/3' marks, whitespace, and any trailing gloss like "(Met)"
      return s
        .replace(/\(.*?\)/g, '')
        .replace(/5\s*'?\s*-?/i, '')
        .replace(/-?\s*3\s*'?/i, '')
        .replace(/[\s\-]/g, '')
        .toUpperCase();

    case 'exon': {
      // "exon 1", "1", "Exon1", "exon 1 of 27" → "1"
      const m = s.match(/(\d+)/);
      return m ? m[1] : s.toLowerCase();
    }

    case 'accession':
      // "VCV000053622", "ClinVar 53622", "53622" → "53622"
      return s.replace(/^.*?(?:vcv0*)?(\d+)\s*$/i, '$1');

    case 'plain':
    default:
      return s.replace(/\s+/g, ' ').toLowerCase();
  }
}

/** sha-256, hex. Uses the platform's own crypto; nothing is sent anywhere. */
export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function isCorrect(raw: string, kind: Normaliser, hash: string): Promise<boolean> {
  const value = normalise(raw, kind);
  if (!value) return false;
  return (await sha256(value)) === hash;
}
