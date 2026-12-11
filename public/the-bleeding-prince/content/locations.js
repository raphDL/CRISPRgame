/*
 * The places the player can stand in, in both worlds.
 *
 * A location is DATA: a backdrop, a short atmosphere line, the characters
 * standing there, and hotspots (things to look at or pick up). `unlock(save)`
 * returns whether the location is reachable yet; `reveal(save)` lets a hotspot
 * appear only once the story has progressed, so revisiting a room can show
 * something new without any engine change.
 *
 * Nothing here renders itself. engine/render.js reads this and draws it, and
 * knows nothing about Romanovs, flowers or F9.
 *
 * Backdrops name placeholder images (assets/placeholders/<backdrop>.svg). They
 * are deliberately cheap; final art replaces the files, not this table.
 */

export const HISTORICAL = [
  {
    id: 'palace-entrance',
    name: 'Palace Entrance',
    backdrop: 'bg-entrance',
    atmosphere: 'Cold marble, a guard at the door, and somewhere upstairs a child who will not stop bleeding.',
    characters: ['guard'],
    hotspots: [
      { id: 'hs-entrance-portal', kind: 'travel', label: 'Return to the laboratory',
        to: { world: 'lab', location: 'lab-main' },
        note: 'A shimmer in the air where you arrived — the way back to your own time.' },
      { id: 'hs-notice', kind: 'look', label: 'A court notice', evidence: 'ev-notice',
        text: 'A printed notice forbids discussion of the Tsarevich’s health. Someone has underlined "forbids" twice.' },
    ],
  },
  {
    id: 'alexei-bedroom',
    name: "Alexei's Bedroom",
    backdrop: 'bg-bedroom',
    atmosphere: 'Toy soldiers on the sill, the curtains half-drawn against the light. The boy watches you from the bed.',
    characters: ['alexei'],
    unlock: (s) => s.flags['guard-let-me-in'],
    hotspots: [
      { id: 'hs-medical-report', kind: 'look', label: 'Medical report on the desk', evidence: 'ev-medical-report',
        text: 'Episodes of deep bruising and joint bleeding since infancy. "Cause unknown. Prognosis grave."' },
      { id: 'hs-alexei-blood', kind: 'sample', label: "Collect Alexei's blood sample", sample: 'sm-alexei',
        reveal: (s) => s.flags['alexei-consents'],
        note: 'Alexei rolls up his sleeve himself. "If it helps, take it. I am not afraid of needles anymore."' },
      { id: 'hs-alexei-rna', kind: 'sample', label: 'Draw blood for RNA sequencing', sample: 'sm-alexei-rna',
        reveal: (s) => s.act >= 5 && !s.samples['sm-alexei-rna'],
        note: 'He is barely conscious. You draw a little blood for the sequencer and hope the RNA tells you what the DNA would not.' },
      { id: 'hs-treat', kind: 'action', label: 'Administer the base-editing therapy', effects: { flag: 'alexei-treated' },
        reveal: (s) => s.flags['therapy-ready'] && !s.flags['alexei-treated'],
        note: 'The edited construct goes in. For a long moment nothing — then his breathing eases. Alexandra weeps. Sergei, by the door, asks quietly whether the correction will last forever.' },
      { id: 'hs-drug', kind: 'action', label: 'Administer Drug X', effects: { flag: 'administered-drug' },
        reveal: (s) => s.flags['rescue-ready'] && !s.flags['administered-drug'],
        note: 'You push the rescue drug. His eyes open. "I had the strangest dream," he says. He does not know how close it was.' },
    ],
  },
  {
    id: 'physician-office',
    name: "Physician's Office",
    backdrop: 'bg-office',
    atmosphere: 'Glass cabinets of instruments that have never once helped. Dr. Botkin does not look up.',
    characters: ['physician'],
    unlock: (s) => s.flags['guard-let-me-in'],
    hotspots: [
      { id: 'hs-case-history', kind: 'look', label: 'Bound case history', evidence: 'ev-case-history',
        text: 'Years of episodes, each worse than the last. A margin note: "The mother’s family. Always the boys."' },
    ],
  },
  {
    id: 'alexandra-bedroom',
    name: "Alexandra's Bedroom",
    backdrop: 'bg-alexandra',
    atmosphere: 'Icons in the corner, a writing desk heavy with letters. The Tsarina guards this room herself.',
    characters: ['alexandra'],
    unlock: (s) => s.flags['met-alexandra'],
    hotspots: [
      { id: 'hs-letters', kind: 'look', label: 'A bundle of letters', evidence: 'ev-letters',
        text: 'Letters from relatives across Europe. Two mention sons and brothers who "bled as our Alexei bleeds." Never a daughter.' },
      { id: 'hs-alexandra-blood', kind: 'sample', label: "Collect Alexandra's blood sample", sample: 'sm-alexandra',
        reveal: (s) => s.flags['alexandra-consents'],
        note: 'She offers her arm without a word. "Whatever my son carries, he had it from me. I know that much."' },
    ],
  },
  {
    id: 'royal-archives',
    name: 'Royal Archives',
    backdrop: 'bg-archives',
    atmosphere: 'A family tree painted the length of one wall, and shelves of registers nobody has opened in years.',
    unlock: (s) => s.act >= 2,
    hotspots: [
      { id: 'hs-family-tree', kind: 'look', label: 'The painted family tree', evidence: 'ev-family-tree',
        text: 'Carriers marked faintly in a later hand. The illness runs through mothers to sons and skips the daughters who carry it.' },
      { id: 'hs-relative-record', kind: 'look', label: 'Register of maternal cousins', evidence: 'ev-relative-record',
        reveal: (s) => s.act >= 2,
        text: 'One maternal cousin is recorded healthy and still living — a man who could be asked for a sample. (Route A)' },
    ],
  },
  {
    id: 'servants-quarters',
    name: "Servants' Quarters",
    backdrop: 'bg-servants',
    atmosphere: 'Low ceilings, the smell of tallow, and gossip that the family upstairs will never hear.',
    unlock: (s) => s.act >= 2,
    characters: ['maid'],
    hotspots: [
      { id: 'hs-gossip-letter', kind: 'look', label: 'A letter left in a coat', evidence: 'ev-gossip-letter',
        reveal: (s) => s.flags['heard-gossip'],
        text: 'Half a letter in the guard’s hand: "...the same mother as the Empress, though no one at court will say it..." (Route C)' },
    ],
  },
  {
    id: 'palace-gardens',
    name: 'Palace Gardens',
    backdrop: 'bg-gardens',
    atmosphere: 'Clipped hedges, a cold fountain, and the gardener raking the same gravel he has raked for forty years.',
    unlock: (s) => s.act >= 2,
    characters: ['gardener'],
    hotspots: [
      { id: 'hs-strange-flower', kind: 'look', label: 'An unusual pale flower', evidence: 'ev-flower-garden',
        text: 'A flower you do not recognise, growing where nothing was planted. You note it and think no more of it. (For now.)' },
    ],
  },
  {
    id: 'graveyard',
    name: 'Graveyard',
    backdrop: 'bg-graveyard',
    atmosphere: 'Leaning crosses, long grass, and the same pale flower here too — more of it than in the gardens.',
    unlock: (s) => s.act >= 2,
    hotspots: [
      { id: 'hs-tomb-record', kind: 'look', label: 'A maternal family tomb', evidence: 'ev-tomb-record',
        text: 'A maternal great-uncle, recorded as never ill. A sealed vault — a DNA sample could be recovered here. (Route B)' },
      { id: 'hs-tomb-sample', kind: 'sample', label: 'Recover a historical DNA sample', sample: 'sm-relative',
        reveal: (s) => s.route === 'B' || s.flags['route-B-open'],
        note: 'Bone is enough, with modern methods. You take a fragment and seal it carefully.' },
      { id: 'hs-blood-trace', kind: 'look', label: 'A small, fresh blood trace', evidence: 'ev-blood-trace',
        reveal: (s) => s.act >= 6,
        text: 'A smear of dried blood on the vault’s stone, far too recent to belong to anyone buried here.' },
      { id: 'hs-blood-trace-sample', kind: 'sample', label: 'Swab the blood trace', sample: 'sm-trace',
        reveal: (s) => s.act >= 6 && s.evidence['ev-blood-trace'],
        note: 'You swab the smear into a forensic tube. Someone living was here, and recently.' },
      { id: 'hs-flower-graveyard', kind: 'look', label: 'Gather the pale flower', evidence: 'ev-flower-sample',
        reveal: (s) => s.act >= 6,
        text: 'You take a cutting of the flower. In the lab it can be matched against the toxicology result.' },
    ],
  },
  {
    id: 'guard-quarters',
    name: "Guard's Quarters",
    backdrop: 'bg-guardroom',
    atmosphere: 'A narrow bunk, a locked chest, and a man who has always been kind to you.',
    unlock: (s) => s.act >= 2,
    characters: ['guard'],
    hotspots: [
      { id: 'hs-guard-ref', kind: 'sample', label: "Ask Sergei for a routine blood sample", sample: 'sm-guard',
        reveal: (s) => s.act >= 6 && !s.samples['sm-guard'],
        note: 'You tell him it is a formality for the household. He rolls up his sleeve, trusting as ever. You now have his reference profile.' },
      { id: 'hs-guard-letters', kind: 'look', label: 'Correspondence in the locked chest', evidence: 'ev-guard-letters',
        reveal: (s) => s.act >= 7,
        text: 'Years of letters to a family that never wrote back. "Royal blood, and I guard their door like a dog." The resentment is years deep.' },
    ],
  },
];

export const LAB = [
  {
    id: 'lab-main',
    name: 'Genome Engineering Laboratory',
    backdrop: 'bg-lab',
    atmosphere: 'Your own century: white light, quiet machines, and a mentor who trusts evidence and nothing else.',
    characters: ['mentor'],
    // The lab's working surfaces are panels, opened from here. See engine/lab.js.
    panels: ['computer', 'samples', 'sequencing', 'evidence-board', 'notebook', 'family-tree', 'rnaseq', 'forensics'],
    hotspots: [
      { id: 'hs-lab-portal', kind: 'travel', label: 'Travel back to the palace (1912)',
        to: { world: 'historical', location: 'palace-entrance' },
        note: 'The time-gate hums. On the other side, 1912 is waiting exactly where you left it.' },
    ],
  },
];

export function locationById(id) {
  return [...HISTORICAL, ...LAB].find((l) => l.id === id) ?? null;
}
