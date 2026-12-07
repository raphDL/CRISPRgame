/*
 * The investigation, as data.
 *
 * Nothing in this file is logic. The engine (src/game/systems/investigation.ts) reads
 * it and knows nothing about CFTR, villages or the nineteenth century. A second
 * investigation is a second file of this shape and no engine change — if one ever needs
 * an engine change, the format is wrong and that is worth saying out loud.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * SCIENTIFIC PROVENANCE
 *
 * Every scientific string below is copied from the student-facing page of
 * `22240-CRISPR-main/exercises/safety/index.html`, Case 001: Alveon-CF. Nothing is
 * invented and nothing is added.
 *
 *   variant       NC_000007.14:g.117480096T>C (p.Met1Thr)      — as published
 *   clinvar       VCV000053622                                  — as published
 *   locus         chr7:117,480,060-117,480,130 (hg38)           — as published
 *
 * The expected answers are the course's own Step 1 fields (`c001_step1_codon_from`,
 * `..._codon_to`, `..._exon`) and are stored HASHED, not in plain text, so the
 * answers are not readable by opening devtools. That is a speed bump and not
 * security: a static site cannot hide its own logic, and this is a formative
 * exercise, not an exam.
 *
 * WHAT THIS INVESTIGATION DELIBERATELY DOES NOT CONTAIN, per
 * `_keys/safety/case-001/INSTRUCTOR_NOTES.md`:
 *   · the editor's activity window
 *   · any statement that an editor acts on more than one base
 *   · the word "bystander"
 *   · the length of CFTR
 *   · the second cytosine, its coordinate, or ClinVar 53980
 *
 * This slice is Step 1 only — identify the variant. The trial, the adverse event and
 * the reconstruction are a later investigation, and they are where those withheld
 * things stay withheld.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface Finding {
  id: string;
  /** The question, in the investigator's own words. */
  prompt: string;
  /** What kind of thing is expected, shown as a hint under the field. */
  expects: string;
  /** sha-256 of the normalised answer. See systems/answers.ts. */
  hash: string;
  /** Which normaliser to run before hashing. */
  normalise: 'codon' | 'exon' | 'accession' | 'plain';
  /** Shown only after it is right. Never corrects a wrong answer. */
  onCorrect: string;
}

export interface Sample {
  id: string;
  label: string;
  /** Who it came from, in the fiction. */
  provenance: string;
  /** Rows the instrument displays. Real selectable text, never drawn pixels. */
  readout: Array<{ field: string; value: string }>;
}

export interface Investigation {
  id: string;
  title: string;
  /** Shown when the case opens. */
  brief: string[];
  samples: Sample[];
  findings: Finding[];
  /** External tools the terminal offers. The game never calls these itself. */
  tools: Array<{ name: string; url: string; why: string }>;
  /** Shown when every finding is in. */
  conclusion: string[];
}

export const INVESTIGATION: Investigation = {
  id: 'salt-001',
  title: 'The salt in the kiss',

  brief: [
    'Mother Bruun can tell you which children will die. She cannot tell you why, and neither can anyone else here.',
    'She can tell you something else, though, and she has told it to you twice: it runs in houses, not in streets.',
    'That is an inheritance. You have the only instrument within four hundred years that can read one.',
    'Take a sample. Find out what is broken.',
  ],

  samples: [
    {
      id: 'grete-brother',
      label: 'Buccal swab — the smith\'s daughter',
      provenance: 'Halvard\'s girl, seven years old. Thin as a rake and eats like a horse.',
      readout: [
        { field: 'Locus', value: 'chr7:117,480,060-117,480,130' },
        { field: 'Assembly', value: 'GRCh38 / hg38' },
        { field: 'Gene', value: 'CFTR' },
        { field: 'Variant', value: 'NC_000007.14:g.117480096T>C' },
        { field: 'Protein', value: 'p.Met1Thr' },
        { field: 'ClinVar', value: 'VCV000053622' },
        { field: 'Zygosity', value: 'homozygous' },
      ],
    },
  ],

  findings: [
    {
      id: 'codon-from',
      prompt: 'The variant sits in the first codon. What is that codon in the reference sequence?',
      expects: 'three bases, e.g. GCA',
      normalise: 'codon',
      // sha-256("ATG")
      hash: '69126cc1893fdd258858b03dbea64ebf1ee3d395f73527c7acdc3e4d5e407091',
      onCorrect: 'The reference reads ATG. That is not merely a methionine — it is where translation starts.',
    },
    {
      id: 'codon-to',
      prompt: 'And what does that codon read in this child?',
      expects: 'three bases',
      normalise: 'codon',
      // sha-256("ACG")
      hash: '77ef74518ccd6437d9f93ad907bf0bd990f86c2611175f3472aab7852bb1d0e4',
      onCorrect: 'ACG. The protein name calls this a methionine swapped for a threonine, which sounds survivable. It is not what has happened.',
    },
    {
      id: 'exon',
      prompt: 'Which exon of CFTR is it in, and of how many?',
      // NOT "e.g. exon 4 of 27". The prompt asks which exon AND of how many, and
      // an example carrying the real total answered half of its own question. A
      // format hint must never contain a value the student is being asked for.
      expects: 'the exon, and the total — e.g. "exon 9 of 14"',
      normalise: 'exon',
      // sha-256("1")
      hash: '6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b',
      onCorrect: 'Exon 1 of 27. The very front of the gene.',
    },
  ],

  tools: [
    {
      name: 'ClinVar',
      url: 'https://www.ncbi.nlm.nih.gov/clinvar/variation/53622/',
      why: 'The archive\'s record for this variant: its classification and what is known of it.',
    },
    {
      name: 'Ensembl — CFTR',
      url: 'https://www.ensembl.org/Homo_sapiens/Gene/Summary?g=ENSG00000001626',
      why: 'The gene\'s structure. Exons, transcripts, coordinates.',
    },
    {
      name: 'UCSC Genome Browser',
      url: 'https://genome.ucsc.edu/cgi-bin/hgTracks?db=hg38&position=chr7%3A117480060-117480130',
      why: 'The locus itself, at the coordinates on the sample.',
    },
    {
      name: 'Benchling',
      url: 'https://benchling.com/',
      why: 'Import the region, make the substitution yourself, and read the translation.',
    },
  ],

  conclusion: [
    'ATG to ACG, in exon 1 of 27.',
    'The village has been calling it the salt in the kiss for three hundred years. It is one base, at the front of one gene, and it takes away the place where the protein is supposed to begin.',
    'Mother Bruun was right. It runs in houses because it is carried in them.',
    'You cannot treat it here. You were not sent to treat it here.',
  ],
};
