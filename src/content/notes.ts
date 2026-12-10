/*
 * APPROVED NOTES: the only things a placed object is allowed to say.
 *
 * `Interaction.kind === 'examine'` names an id in here. It cannot carry prose,
 * and the editor has no field to type any — the same arrangement as a villager,
 * who borrows approved lines from npcs.ts and is otherwise silent.
 *
 * Why an object needs a permission list at all
 * --------------------------------------------
 * AGENTS.md §4: case 001 deliberately does not state the editor's activity
 * window, does not say the editor acts on more than one base, never uses the
 * word "bystander", and does not give CFTR's length. A villager who mentions
 * one of those in passing hands the student a finding they were supposed to
 * work out — and so does a crate, a noticeboard or a brass plaque. "Atmosphere
 * must not become a leak channel" is about what the world says, not about who
 * says it.
 *
 * Where these came from
 * ---------------------
 * NOTHING HERE IS NEW. Every entry is an existing approved string, copied
 * verbatim from content already in this repository, with a stable id put on it:
 *
 *   brief-N        INVESTIGATION.brief[N]          — investigation.ts
 *   sample-<id>    that sample's `provenance`      — investigation.ts
 *   archive-<name> that tool's `why`               — investigation.ts
 *
 * They are built by reading the investigation rather than retyping it, so they
 * cannot drift from it and so no hand can quietly edit one.
 *
 * WHAT IS DELIBERATELY NOT HERE
 * -----------------------------
 *   · `conclusion` — it states the finding. An examinable barrel that reads out
 *     the finding is the answer key nailed to a wall. (It is sealed, too, so
 *     there is no plain text to place.)
 *   · `findings[].sealed` — written to be shown only AFTER a correct answer.
 *     Out of that order it is a hint, and the game never hints.
 *   · `findings[].prompt` and `expects` — questions belong in the notebook,
 *     where an answer can be checked. On a signpost they are decoration.
 *
 * Adding a note is the instructor's job and it is a change to this file, with
 * the case's INSTRUCTOR_NOTES.md open beside it. It is not a thing the editor
 * can do.
 *
 * This is DATA. It imports one content file and nothing from src/game/.
 */

import { INVESTIGATION } from './investigation.ts';

export interface Note {
  /** Stable id. A world file stores this, so renaming one breaks maps. */
  id: string;
  /** Where the editor files it in its dropdown. */
  group: string;
  /** A few words, so the dropdown is readable. Not shown in the game. */
  summary: string;
  /** The approved text itself, verbatim from its source. */
  text: string;
}

function summarise(s: string, n = 56): string {
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

export const NOTES: Note[] = [
  ...INVESTIGATION.brief.map((text, i) => ({
    id: `brief-${i}`,
    group: 'The case, as the investigator has it',
    summary: summarise(text),
    text,
  })),
  ...INVESTIGATION.samples.map((s) => ({
    id: `sample-${s.id}`,
    group: 'Where a sample came from',
    summary: summarise(s.provenance),
    text: s.provenance,
  })),
  ...INVESTIGATION.tools.map((t) => ({
    id: `archive-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
    group: 'What an archive is for',
    summary: summarise(`${t.name}: ${t.why}`),
    text: t.why,
  })),
];

export function noteById(id: string | undefined): Note | null {
  if (!id) return null;
  return NOTES.find((n) => n.id === id) ?? null;
}
