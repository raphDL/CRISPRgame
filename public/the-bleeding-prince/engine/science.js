/*
 * Answer checking and the small amount of real science plumbing.
 *
 * Two rules carried over from the base game's src/game/systems/answers.ts and
 * kept non-negotiable here:
 *
 *   1. Only STRUCTURED facts are ever checked — a gene symbol, a variant index,
 *      a base-editor class. Never free prose, never reasoning. The mentor may
 *      challenge reasoning in dialogue, but the game never tells a student their
 *      argument is "correct": that is the instructor's job.
 *   2. A wrong answer is rejected and NOT corrected. The looking-up is the
 *      exercise; auto-filling the answer removes the thing being taught.
 *
 * Expected answers are stored HASHED (SHA-256 of the normalised string), so they
 * are not readable by opening devtools. That is a speed bump, not security — a
 * static site cannot hide its own logic — and this is a formative exercise.
 *
 * None of the biology is decided here. The hashes live in content/puzzles.js and
 * are easy to replace (see data/README once datasets are finalised).
 */

/** Lowercase, turn every run of non-alphanumerics into one space, trim. */
export function normalise(raw) {
  return (raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Is `raw` one of the accepted answers for a puzzle?
 * `hashes` is the array of acceptable SHA-256 hex strings from content.
 */
export async function matches(raw, hashes) {
  const h = await sha256(normalise(raw));
  return hashes.includes(h);
}

/**
 * Turn a sample's stored genotype into a FASTA blob the player can download and
 * drop into BLAST / Benchling. The SEQUENCE itself is a clearly-marked
 * PLACEHOLDER (see data/fasta/README.txt and §8 of the mission README): it is
 * NOT a validated human F9 fragment, and must be replaced before this is used
 * with real students. What is real is the shape — a FASTA file per sample, with
 * the three candidate positions differing between samples so that an alignment
 * reveals them.
 */
export function toFasta(sample, template) {
  const seq = applyGenotype(template.sequence, template.sites, sample.genotype);
  const header = `>${sample.fastaId} ${sample.label} [PLACEHOLDER — not a validated sequence]`;
  const wrapped = seq.match(/.{1,70}/g)?.join('\n') ?? seq;
  return `${header}\n${wrapped}\n`;
}

/**
 * Write each genotype base into its site position in a copy of the template.
 * A heterozygous call like "C/T" is written as its first allele in the linear
 * FASTA (a FASTA cannot hold two bases at one position); the alignment view in
 * the lab shows both alleles from the raw genotype instead.
 */
function applyGenotype(sequence, sites, genotype) {
  const chars = sequence.split('');
  sites.forEach((pos, i) => {
    const base = genotype?.[i]?.split('/')[0];
    if (base && pos < chars.length) chars[pos] = base;
  });
  return chars.join('');
}

export function download(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
