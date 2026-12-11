/*
 * Real external bioinformatics tools. The mission opens these in a new tab —
 * students use the genuine articles, not simulations (brief §1, §6). Replace or
 * add links freely; the engine only reads this map.
 */

export const TOOLS = {
  blast: {
    name: 'NCBI BLAST',
    url: 'https://blast.ncbi.nlm.nih.gov/Blast.cgi?PROGRAM=blastn&PAGE_TYPE=BlastSearch',
    hint: 'Paste a downloaded FASTA, run blastn against the human database, read the top hit.',
  },
  ensembl: {
    name: 'Ensembl',
    url: 'https://www.ensembl.org/Homo_sapiens/',
    hint: 'Look up the gene, its exons and transcript to orient yourself.',
  },
  benchling: {
    name: 'Benchling',
    url: 'https://www.benchling.com/',
    hint: 'Import the FASTA files, align them, inspect SNPs, and design a guide RNA.',
  },
  clinvar: {
    name: 'ClinVar',
    url: 'https://www.ncbi.nlm.nih.gov/clinvar/',
    hint: 'Check whether a variant is already described in the clinical literature.',
  },
};

export function toolById(id) { return id ? TOOLS[id] ?? null : null; }
