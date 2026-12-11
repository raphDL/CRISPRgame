/*
 * Biological samples and the genotype logic behind the Act I/II puzzle.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DO NOT SURFACE THIS TABLE IN THE UI.
 *
 * The mission brief is explicit: students must RECONSTRUCT the genotypes from
 * the sequencing files and the evidence, not read them off a table. The engine
 * needs the genotypes to generate the FASTA/alignment files and to validate the
 * "which variant is pathogenic" answer, so they live here — but no panel ever
 * prints this object. What the player sees are the derived FASTA files
 * (engine/science.js → toFasta) and an alignment view that shows bases, not
 * conclusions. This is the same discipline as the base game sealing its answer
 * keys (AGENTS.md §4).
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * THE LOGIC (from the brief, kept internally consistent):
 *
 *   Three candidate coding SNPs. Reference = C,A,T. Alexei = T,G,C.
 *   X-linked: Alexei's single X came from his mother, not his father — which is
 *   why the Tsar's refusal is a red herring.
 *
 *     Alexei            T G C   (hemizygous: one X)
 *     Alexandra  X1     T G C   (the X she passed on)
 *     Alexandra  X2     C A T   (her healthy X)
 *     Maid (both X)     C A T   (unrelated healthy control)
 *     Healthy male
 *       maternal kin    T A C   (carries variants 1 and 3, NOT 2, and is well)
 *
 *   The healthy relative has variants 1 and 3 and is unaffected, so neither 1
 *   nor 3 can be the cause. Variant 2 (A→G) is the pathogenic candidate.
 *   Diagnosis: haemophilia B (F9 / factor IX deficiency).
 *
 * SCIENTIFIC ACCURACY (brief §8): the real Romanov mutation was an F9 splice
 * variant, c.278-3A>G. These three coding SNPs are a deliberate FICTIONAL
 * simplification to make the first puzzle tractable. The FASTA sequence is a
 * PLACEHOLDER, not validated human F9. Both facts are documented in the README.
 *
 * `genotype` is the ordered base at SNP 1, 2, 3. A relative's three forensic
 * markers (`forensic`) are independent of F9 and used only in Act VI.
 */

export const SAMPLES = {
  'sm-alexei': {
    label: "Alexei — whole blood",
    fastaId: 'TBP_ALEXEI_F9frag',
    act: 1,
    genotype: ['T', 'G', 'C'],
    forensic: ['12,14', '7,9', 'X'],   // illustrative STR-style markers
    note: 'The index case. Also the pre-treatment baseline you will need later.',
  },
  'sm-alexandra': {
    label: "Alexandra — whole blood",
    fastaId: 'TBP_ALEXANDRA_F9frag',
    act: 2,
    // Heterozygous: the alignment shows BOTH her X alleles at each site.
    genotype: ['C/T', 'A/G', 'T/C'],
    forensic: ['12,15', '7,8', 'X,X'],
    note: 'Her blood shows two alleles at each site — she is a carrier.',
  },
  'sm-maid': {
    label: "Darya (maid) — whole blood",
    fastaId: 'TBP_MAID_F9frag',
    act: 2,
    genotype: ['C', 'A', 'T'],
    forensic: ['10,13', '9,11', 'X,X'],
    note: 'Unrelated healthy control. Her forensic markers matter again in Act VI.',
  },
  'sm-relative': {
    label: 'Healthy maternal relative — DNA',
    fastaId: 'TBP_RELATIVE_F9frag',
    act: 2,
    genotype: ['T', 'A', 'C'],
    forensic: ['12,16', '8,9', 'X'],
    note: 'The key control: carries variants 1 and 3, is unaffected. Obtained by Route A, B or C.',
  },
  'sm-guard': {
    label: 'Sergei (guard) — whole blood',
    fastaId: 'TBP_GUARD_F9frag',
    act: 2,
    // Route C: the guard IS the healthy maternal half-relative, so his F9 frag
    // reads like sm-relative. His forensic profile is what convicts him later.
    genotype: ['T', 'A', 'C'],
    forensic: ['12,14', '8,9', 'Y'],
    note: 'If taken in Route C he doubles as the healthy relative. His forensic profile returns in Act VI.',
  },
  'sm-trace': {
    label: 'Unknown blood trace — graveyard',
    fastaId: 'TBP_TRACE_forensic',
    act: 6,
    genotype: ['T', 'A', 'C'],
    forensic: ['12,14', '8,9', 'Y'],   // matches sm-guard on independent markers
    note: 'The crime-scene sample. Compared on forensic markers, not F9.',
  },
  'sm-alexei-rna': {
    label: 'Alexei — blood for RNA-seq',
    fastaId: 'TBP_ALEXEI_RNA',
    act: 5,
    genotype: ['T', 'A', 'C'],   // post-correction at SNP2 (G→A); see puzzles.js
    forensic: ['12,14', '7,9', 'X'],
    note: 'Drawn during the crisis for transcriptomics. Datasets in data/rnaseq/.',
  },
};

/**
 * The shared template every F9 FASTA is cut from. PLACEHOLDER sequence — not
 * validated human F9. `sites` are the indices (0-based) in the sequence that
 * the three candidate SNPs occupy, so a sample's genotype is written into them.
 * Replace `sequence` with a verified F9 coding fragment when datasets are final;
 * nothing else changes.
 */
export const F9_TEMPLATE = {
  sequence:
    'ATGCAGCGCGTGAACATGATCATGGCAGAATCACCAGGCCTCATCACCATCTGCCTTTTAGGATATCTAC'
    + 'TCAGTGCTGAATGTACAGTTTTTCTTGATCATGAGGAACCCACAGGATCTACAAGGAATGCTACGTTATCT'
    + 'CTTGAAGGAAACATGTGGAATTCAGATATGATGAAGGATCTAGAAGAAGTGATTGTGGATGACATGGCTAG',
  // Three candidate SNP positions, spaced so an alignment shows them clearly.
  sites: [30, 95, 160],
};

export function sampleById(id) { return SAMPLES[id] ?? null; }
