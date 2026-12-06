/*
 * The villagers.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * STATUS: PROPOSAL — awaiting instructor approval.
 *
 * Every line below is invented fiction and is marked as such. It contains no
 * scientific content: no gene, no sequence, no coordinate, no mechanism, no
 * clinical value. The villagers describe a nineteenth-century village's
 * experience of an unnamed inherited illness in the language a nineteenth-century
 * village would have. They do not diagnose it, they cannot name it, and nothing
 * any of them says is a finding the student is being assessed on.
 *
 * The one historical anchor is the folk saying the midwife quotes. A proverb of
 * this kind is recorded in Northern European sources well before the disease was
 * described, and it is the reason this setting can carry this course at all. It
 * is NOT in `22240-CRISPR-main/`, so it is a proposal and the instructor should
 * strike it if he does not want it.
 *
 * THE WITHHOLDING DISCIPLINE APPLIES HERE IN FULL. See AGENTS.md. No villager may
 * ever mention: an editing window, that an editor acts on more than one base, the
 * word "bystander", or the length of any protein. A villager who hints at the
 * finding destroys the case. These lines were written against that rule and must
 * be re-checked against it whenever they change.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface Npc {
  id: string;
  name: string;
  /** A costume key from tools/make-actors.mjs, which is also the portrait key. */
  sprite: string;
  /** Where they stand, in tiles. */
  x: number;
  y: number;
  /** Tiles they wander within. 0 means they stay put. */
  roam: number;
  /** Which interior they are in, or undefined for outdoors. */
  interior?: string;
  lines: string[];
}

/*
 * Positions are tiles on the village map and are checked against it: each one is a
 * walkable tile where that person plausibly stands — the fisher on the harbour apron,
 * the smith outside his own door, the pastor on the church path, the midwife at her
 * cottage, Grete loose in the square, Ingeborg in the fields. `roam` is a box around
 * that tile, so a villager drifts and comes back rather than walking out of the story.
 */
export const NPCS: Npc[] = [
  {
    id: 'midwife',
    name: 'Mother Bruun',
    sprite: 'midwife',
    x: 26, y: 23, roam: 2,
    lines: [
      'You are the one with the lantern that does not burn. I have seen stranger things, but not many.',
      'I have brought ninety children into this village. I can tell you which of them will not see ten, and I can tell you the day I knew.',
      'It is in the kiss. You lift the child to your mouth and the brow tastes of salt — of the sea, when the child has never been near it. Those are the ones.',
      'My mother said it, and hers. "Woe to the child who tastes salty when kissed on the brow." We have said it for longer than the church has stood.',
      'It runs in houses, not in streets. Two brothers, and then nothing for a generation, and then a cousin\'s girl.',
      'I do not know what it is. I know only who it will take. If your instruments can do better than that, use them.',
    ],
  },
  {
    id: 'fisher',
    name: 'Old Anders',
    sprite: 'fisher',
    x: 9, y: 7, roam: 3,
    lines: [
      'Tide is out. Nothing comes in on a tide like this but weather.',
      'My brother went at eight. Coughed like a man of eighty and weighed like a sack of meal.',
      'They told us it was the damp off the water. Every house here is damp. Not every house buries children.',
      'You ask a great many questions for a man who is not a doctor.',
      'If you mean to help, help. If you mean to write in that little book of yours and leave, we have had those before.',
    ],
  },
  {
    id: 'priest',
    name: 'Pastor Lind',
    sprite: 'priest',
    x: 16, y: 24, roam: 1,
    lines: [
      'The register is in the church. Births on the left, burials on the right. It is not a cheerful book.',
      'I have kept it forty years. My predecessor kept it sixty before me.',
      'You will find the same family names on both pages more often than a man would like.',
      'I do not say it is a judgement. I have stopped saying that. It falls on the kind and the unkind alike, and it falls on the children.',
      'Read it if it serves you. I would rather it served someone.',
    ],
  },
  {
    id: 'smith',
    name: 'Halvard',
    sprite: 'smith',
    x: 28, y: 12, roam: 1,
    lines: [
      'Mind the sparks.',
      'You carry a deal of metal for a man with no trade. None of it I could make.',
      'My daughter is seven. She eats like a horse and she is thin as a rake. The midwife will not look me in the eye.',
      'Tell me straight if you learn anything. I would rather a hard answer than a soft silence.',
    ],
  },
  {
    id: 'child',
    name: 'Grete',
    sprite: 'child',
    x: 18, y: 18, roam: 4,
    lines: [
      'Are you from the city? You walk like you are from the city.',
      'My brother had to stay inside again. He is always inside.',
      'Mother thumps his back every morning. He says it helps. He says it loudly so she will stop.',
      'Can I see the green light? Please? I will not touch it.',
    ],
  },
  {
    id: 'farmer',
    name: 'Ingeborg',
    sprite: 'farmer',
    x: 9, y: 29, roam: 3,
    lines: [
      'Ground is wet and the barley knows it.',
      'Three houses on this row. Two have lost a child, and one has not. Same water, same bread, same weather.',
      'That has always troubled me more than the dying did. Why that house and not this one.',
    ],
  },
];
