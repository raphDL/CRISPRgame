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
 * sequence off Benchling types `5'-GCA-3'`; one reading Ensembl types `exon 4 of 14`;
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
      // "exon 4", "4", "Exon4", "exon 4 of 14" → "4"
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

/*
 * Sealed text.
 *
 * What a finding says once it is right, and the case's conclusion, both STATE
 * the answer, in words. Stored in plain
 * text beside the hashes, they undid the hashing: searching the published
 * JavaScript for them found every answer. So they are stored encrypted with a
 * key that only the right answer produces, and the browser opens each one when
 * — and only when — the student has typed it.
 *
 * AES-GCM, key = SHA-256 of a fixed label and the NORMALISED answer, so every
 * form `normalise` accepts opens it. Several answers (the conclusion) are joined
 * with NUL, in the order the findings are listed. This is a speed bump like the
 * hashes, not security: there are 64 codons. What it removes is the answer in
 * plain sight.
 *
 * `tools/seal.mjs` writes the sealed strings; nothing else should.
 */

const SEAL_LABEL = 'saltwater/seal/v1';

/** Several normalised answers as one key, in the investigation's order. */
export function keyOf(answers: string[]): string {
  return answers.join('\u0000');
}

async function sealKey(answer: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(`${SEAL_LABEL}\u0000${answer}`),
  );
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Encrypt `text` under a normalised answer: base64 of a 12-byte IV and the ciphertext. */
export async function seal(text: string, answer: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, await sealKey(answer), new TextEncoder().encode(text),
  ));
  const all = new Uint8Array(iv.length + ct.length);
  all.set(iv);
  all.set(ct, iv.length);
  let bin = '';
  for (const b of all) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** The text, if `answer` is the one it was sealed under; otherwise null. */
export async function unseal(sealed: string, answer: string): Promise<string | null> {
  try {
    const all = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: all.slice(0, 12) }, await sealKey(answer), all.slice(12),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
