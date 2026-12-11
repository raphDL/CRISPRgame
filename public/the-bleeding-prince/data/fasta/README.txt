PLACEHOLDER FASTA DATA — The Bleeding Prince
============================================

The FASTA files the player downloads are generated at runtime by
engine/science.js from content/samples.js (F9_TEMPLATE + each sample's
genotype). The template sequence is a PLACEHOLDER and is NOT a validated human
F9 fragment. It exists only so the pipeline — download, BLAST, align — is real
and the three candidate SNPs are visible in an alignment.

TO FINALISE (brief section 8):
  - Replace F9_TEMPLATE.sequence in content/samples.js with a verified F9 coding
    fragment, and set F9_TEMPLATE.sites to the three chosen SNP positions.
  - Decide whether to keep the three fictional coding SNPs (current, teachable)
    or move to the real Romanov splice variant c.278-3A>G (harder in alignment).
  - Re-check that the accepted answer for pz-gene (currently the gene symbol)
    still matches what BLAST returns for the replacement sequence.

Nothing here is read directly; this folder documents the placeholder decision
and is where static reference FASTA files can live if you prefer to ship them.
