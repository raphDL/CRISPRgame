/*
 * The cast. Metadata only — who they are and where they stand. What they SAY
 * is in content/dialogue/*.js, kept separate so the script can be rewritten
 * without touching anyone's identity or the engine.
 *
 * STATUS: FICTION. This is a historical mystery, not a biography. Characters
 * share names with real Romanovs but every line, motive and plot event is
 * invented for the exercise. The real history is set straight in the Act VII
 * debrief (content/endings.js) and in the README §8.
 *
 * The portrait fields name placeholder art (assets/placeholders/*). They are
 * swapped for final art later; nothing in the engine assumes they exist.
 */

export const CHARACTERS = {
  alexei: {
    name: 'Alexei',
    role: 'The Tsarevich, aged 8',
    portrait: 'char-alexei',
    // Sympathetic from the first line; the emotional anchor of the mission.
    tint: '#b9c7d6',
  },
  alexandra: {
    name: 'Alexandra',
    role: 'The Tsarina, his mother',
    portrait: 'char-alexandra',
    tint: '#c7b2c9',
  },
  nicholas: {
    name: 'Nicholas II',
    role: 'The Tsar, his father',
    portrait: 'char-nicholas',
    tint: '#9aa0a6',
  },
  physician: {
    name: 'Dr. Botkin',
    role: 'Royal physician',
    portrait: 'char-physician',
    tint: '#a8b0a0',
  },
  maid: {
    name: 'Darya',
    role: 'Chambermaid',
    portrait: 'char-maid',
    tint: '#cbb89a',
  },
  guard: {
    name: 'Sergei',
    role: 'Palace guard',
    // Likeable, helpful, trustworthy — on purpose. His true role is withheld
    // until the evidence forces it (Act VI/VII). Do not foreshadow in art.
    portrait: 'char-guard',
    tint: '#9ab0a6',
  },
  mentor: {
    name: 'Dr. Vane',
    role: 'Genome engineer — your mentor (modern lab)',
    portrait: 'char-mentor',
    tint: '#8fb3c9',
  },
  gardener: {
    name: 'Old Foma',
    role: 'Palace gardener',
    portrait: 'char-gardener',
    tint: '#a9b58c',
  },
};
