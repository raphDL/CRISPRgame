/*
 * Dialogue trees, as data — the whole script lives here and the engine knows
 * none of it (brief §7: "store dialogue and story content separately from
 * rendering logic").
 *
 * Shape:
 *   DIALOGUE[characterId] = [ conversation, ... ]
 *   conversation = {
 *     id, if(save)->bool,     // the first matching conversation (top-down) runs
 *     start,                  // node id to begin at
 *     nodes: { id: node }
 *   }
 *   node = {
 *     speaker,                // character id, or 'you'
 *     text,                   // ONE short line (brief §5: short, atmospheric)
 *     effects,               // optional: { flag, route, note, advance }
 *     choices: [ { text, to, if } ],  // branch to node `to`
 *     next,                   // or a single continue -> node id
 *   }
 * A node with neither `choices` nor `next` ends the conversation.
 *
 * WITHHOLDING: no character states a scientific answer. They give motive,
 * access, atmosphere and misdirection. The genetics is reconstructed in the lab.
 *
 * `effects.advance` is a hint to re-check act progression; real unlocks come
 * from flags/samples/puzzles, never from a line of dialogue alone.
 */

export const DIALOGUE = {
  guard: [
    {
      id: 'guard-first',
      if: (s) => !s.flags['guard-let-me-in'],
      start: 'a',
      nodes: {
        a: { speaker: 'guard', text: 'You’re not on any list I was given. And yet you don’t look like trouble.', next: 'b' },
        b: { speaker: 'you', text: 'I’m a physician of a sort. I heard the boy is unwell.', next: 'c' },
        c: { speaker: 'guard', text: 'Unwell. That’s the court word for it.', choices: [
          { text: 'I only want to help him.', to: 'help' },
          { text: 'What’s wrong with him?', to: 'wrong' },
        ] },
        help: { speaker: 'guard', text: 'Everyone wants to help. Few of them wash the sheets after. ...Go on up. I didn’t see you.',
          effects: { flag: 'guard-let-me-in', note: { id: 'nb-inside', title: 'Inside the palace', body: 'Sergei the guard let me past. Decent man. He didn’t have to.' } }, next: 'end' },
        wrong: { speaker: 'guard', text: 'He bleeds. Small knocks, big consequences. They pray over him. Praying hasn’t worked.',
          effects: { flag: 'guard-let-me-in' }, next: 'end' },
        end: { speaker: 'guard', text: 'The mother’s rooms are down the hall. Mind how you speak to her.' },
      },
    },
    {
      id: 'guard-route-c',
      if: (s) => s.act >= 2 && s.flags['heard-gossip'] && !s.samples['sm-guard'],
      start: 'a',
      nodes: {
        a: { speaker: 'you', text: 'Sergei — the servants say you and the Empress share more than a roof.', next: 'b' },
        b: { speaker: 'guard', text: '...Keep your voice down. Who told you that?', choices: [
          { text: 'It doesn’t leave this room. I just need your blood.', to: 'deal' },
          { text: 'The whole court, soon, unless you help me.', to: 'threat' },
        ] },
        deal: { speaker: 'guard', text: 'Same mother. Different fathers. She was born to a palace; I was born to a laundry. If my blood helps the boy and you keep my name out of it — take it.',
          effects: { flag: 'guard-offered-blood', route: 'C', note: { id: 'nb-uncle', title: 'The secret uncle', body: 'Sergei is Alexandra’s maternal half-brother. He’ll give blood if I keep it secret.' } }, next: 'end' },
        threat: { speaker: 'guard', text: 'You learn fast whose throat to hold. Fine. Take the blood. But remember you did it this way.',
          effects: { flag: 'guard-offered-blood', route: 'C', note: { id: 'nb-uncle', title: 'The secret uncle', body: 'Sergei is Alexandra’s maternal half-brother. Coerced the sample out of him.' } }, next: 'end' },
        end: { speaker: 'guard', text: 'There’s a vial in my room. Use the clean needle. I’m not an animal.' },
      },
    },
    {
      id: 'guard-confront',
      if: (s) => s.act >= 7 && s.flags['knows-culprit'] && s.evidence['ev-guard-letters'] && !s.choices['ending'],
      start: 'a',
      nodes: {
        a: { speaker: 'you', text: 'Your blood was on the vault. The flower that poisoned Alexei grows there. And these letters.', next: 'b' },
        b: { speaker: 'guard', text: 'So the clever one from the future worked it out. You needed my blood to save him. I let you have it.', next: 'c' },
        c: { speaker: 'guard', text: 'Royal blood in my veins, and a rifle at their door for thirty years. I helped you find the cure. Then I made sure it wasn’t enough.', next: 'd' },
        d: { speaker: 'guard', text: 'I never meant the boy, not really. I meant THEM. He was just the way in. ...What will you do with me?', next: 'choose' },
        choose: { speaker: 'you', text: '(Decide how this ends.)', choices: [
          { text: 'Expose him to the court.', to: 'end-expose' },
          { text: 'Let him disappear by morning.', to: 'end-mercy' },
          { text: 'Tell Alexandra the whole truth.', to: 'end-truth' },
        ] },
        'end-expose': { speaker: 'you', text: 'The court will hear all of it.', effects: { ending: 'expose' } },
        'end-mercy': { speaker: 'you', text: 'Be gone before the guard changes.', effects: { ending: 'mercy' } },
        'end-truth': { speaker: 'you', text: 'She deserves to know what you are to her.', effects: { ending: 'truth' } },
      },
    },
    {
      id: 'guard-idle',
      if: () => true,
      start: 'a',
      nodes: { a: { speaker: 'guard', text: 'Cold today. The boy had a good night, they say. Small mercies.' } },
    },
  ],

  alexei: [
    {
      id: 'alexei-first',
      if: (s) => !s.flags['alexei-consents'],
      start: 'a',
      nodes: {
        a: { speaker: 'alexei', text: 'Are you a new doctor? The last one made me drink chalk.', next: 'b' },
        b: { speaker: 'you', text: 'No chalk. I promise. I just want to understand why you bruise so easily.', next: 'c' },
        c: { speaker: 'alexei', text: 'Mama says it’s a secret. But I’ll tell you one thing — I’m not allowed to run. Not ever. Do you know how that feels?', choices: [
          { text: 'I can’t imagine. I’m sorry.', to: 'kind' },
          { text: 'One day you will run. Let me help.', to: 'hope' },
        ] },
        kind: { speaker: 'alexei', text: 'Everyone’s sorry. You’re the first one who looked at me when you said it.', next: 'consent' },
        hope: { speaker: 'alexei', text: 'You say that like you mean it. Nobody says it like they mean it.', next: 'consent' },
        consent: { speaker: 'alexei', text: 'If you need my blood to fix it... here. I’m braver than I look.',
          effects: { flag: 'alexei-consents', note: { id: 'nb-alexei', title: 'Alexei', body: 'Eight years old and forbidden to run. He trusts me. I will not waste that.' } } },
      },
    },
    {
      id: 'alexei-treated',
      if: (s) => s.flags['alexei-treated'] && s.act >= 3,
      start: 'a',
      nodes: { a: { speaker: 'alexei', text: 'I feel... lighter. Is that strange? Can I run now? Just a little?' } },
    },
    {
      id: 'alexei-idle',
      if: () => true,
      start: 'a',
      nodes: { a: { speaker: 'alexei', text: 'Tell me about the future. Are there still horses? Is anyone like me there?' } },
    },
  ],

  alexandra: [
    {
      id: 'alexandra-first',
      if: (s) => !s.flags['met-alexandra'],
      start: 'a',
      nodes: {
        a: { speaker: 'alexandra', text: 'The guard let you up. He shouldn’t have. Say what you are quickly.', next: 'b' },
        b: { speaker: 'you', text: 'Someone who might end your son’s bleeding — if you let me study it.', next: 'c' },
        c: { speaker: 'alexandra', text: 'Study it. Men have "studied" my boy into agony. Why are you different?', choices: [
          { text: 'Because I’ll bring proof, not prayers.', to: 'proof' },
          { text: 'Because it came to him through you, and you know it.', to: 'blood' },
        ] },
        proof: { speaker: 'alexandra', text: 'Proof. I had forgotten the word. ...Very well. You may see him.',
          effects: { flag: 'met-alexandra' }, next: 'end' },
        blood: { speaker: 'alexandra', text: 'You dare— ...no. You are right, and I have carried that knife a long time.',
          effects: { flag: 'met-alexandra', note: { id: 'nb-maternal', title: 'The mother knows', body: 'Alexandra already believes the illness came through her. She is afraid, not ignorant.' } }, next: 'end' },
        end: { speaker: 'alexandra', text: 'He is in the room with the toy soldiers. Be gentle. He likes you already, I can tell.' },
      },
    },
    {
      id: 'alexandra-consent',
      if: (s) => s.act >= 2 && s.flags['met-alexandra'] && !s.flags['alexandra-consents'],
      start: 'a',
      nodes: {
        a: { speaker: 'you', text: 'To be sure which mutation harms him, I need your blood too.', next: 'b' },
        b: { speaker: 'alexandra', text: 'Mine. Of course mine. Take it.', choices: [
          { text: 'And the Tsar’s?', to: 'tsar' },
          { text: 'Thank you.', to: 'thanks' },
        ] },
        tsar: { speaker: 'alexandra', text: 'My husband will give you nothing. He thinks a sample is a confession. Let him. The boy is mine to answer for.',
          effects: { flag: 'alexandra-consents', note: { id: 'nb-tsar', title: 'The Tsar refuses', body: 'Nicholas won’t give blood. Alexandra all but says it doesn’t matter — the illness is hers.' } } },
        thanks: { speaker: 'alexandra', text: 'Don’t thank me. Just be right.', effects: { flag: 'alexandra-consents' } },
      },
    },
    {
      id: 'alexandra-grateful',
      if: (s) => s.flags['alexei-treated'],
      start: 'a',
      nodes: { a: { speaker: 'alexandra', text: 'He slept without crying. Do you understand what you’ve done? ...The guard asked me if your work would last forever. Odd thing to ask.' } },
    },
    { id: 'alexandra-idle', if: () => true, start: 'a',
      nodes: { a: { speaker: 'alexandra', text: 'Every mother in my family learned to watch for bruises. I will not pass that on. Not if you can help it.' } } },
  ],

  physician: [
    {
      id: 'phys-first',
      if: (s) => s.act < 4,
      start: 'a',
      nodes: {
        a: { speaker: 'physician', text: 'Another miracle-worker. I have bled him, splinted him, prayed over him. Do your worst — it can hardly be worse than mine.', next: 'b' },
        b: { speaker: 'you', text: 'I’d rather read your notes than repeat your mistakes.', next: 'c' },
        c: { speaker: 'physician', text: 'At least you’re honest. The case history is yours. Make something of it I couldn’t.',
          effects: { flag: 'met-physician' } },
      },
    },
    {
      id: 'phys-crisis',
      if: (s) => s.act >= 4 && !s.flags['cleared-the-edit'],
      start: 'a',
      nodes: {
        a: { speaker: 'physician', text: 'Two days after your witchcraft, the boy collapses. You did this. Your "correction" broke something in him.', next: 'b' },
        b: { speaker: 'you', text: 'Then let me prove whether it did.', next: 'c' },
        c: { speaker: 'physician', text: 'Prove it, then. I’ll be at his bedside where a doctor belongs.' },
      },
    },
    { id: 'phys-idle', if: () => true, start: 'a',
      nodes: { a: { speaker: 'physician', text: 'I trained thirty years for a disease I cannot touch. Tell me the future does better.' } } },
  ],

  maid: [
    {
      id: 'maid-gossip',
      if: (s) => s.act >= 2 && !s.flags['heard-gossip'],
      start: 'a',
      nodes: {
        a: { speaker: 'maid', text: 'You’re the one poking at the family’s secrets. Careful. This house eats the curious.', next: 'b' },
        b: { speaker: 'you', text: 'Then help me poke in the right places.', next: 'c' },
        c: { speaker: 'maid', text: 'All right. Here’s one they’d flog me for: our Sergei at the door? He’s got the same mother as the Empress. Laundry-born, but same blood.', choices: [
          { text: 'You’re certain?', to: 'certain' },
          { text: 'Why tell me?', to: 'why' },
        ] },
        certain: { speaker: 'maid', text: 'His letters say so. One’s still in the coat he never collected. Go look.',
          effects: { flag: 'heard-gossip', note: { id: 'nb-gossip', title: 'Servants’ gossip', body: 'The maid says Sergei shares Alexandra’s mother. A letter proves it, in the servants’ quarters.' } } },
        why: { speaker: 'maid', text: 'Because you’ll find it anyway, and I’d rather be the one who helped. Look in the coat he left.',
          effects: { flag: 'heard-gossip', note: { id: 'nb-gossip', title: 'Servants’ gossip', body: 'The maid says Sergei shares Alexandra’s mother. A letter proves it, in the servants’ quarters.' } } },
      },
    },
    {
      id: 'maid-control',
      if: (s) => s.act >= 2 && !s.flags['maid-consents'],
      start: 'a',
      nodes: {
        a: { speaker: 'you', text: 'I need blood from someone unrelated to the family — a healthy comparison.', next: 'b' },
        b: { speaker: 'maid', text: 'Unrelated, healthy, and nosy. That’s me. Here. If it helps the little one, I don’t mind a needle.',
          effects: { flag: 'maid-consents', note: { id: 'nb-maid', title: 'Darya, the control', body: 'The maid gave blood as a healthy unrelated control. (Her forensic markers may matter later.)' } } },
      },
    },
    { id: 'maid-idle', if: () => true, start: 'a',
      nodes: { a: { speaker: 'maid', text: 'Walls here have ears, and I’m most of them. Ask me anything. Quietly.' } } },
  ],

  gardener: [
    {
      id: 'gardener-flower',
      if: (s) => s.act >= 5,
      start: 'a',
      nodes: {
        a: { speaker: 'gardener', text: 'That pale flower you keep eyeing? Not mine. Blew in from the graveyard, I’d wager. Grows thick over the old vaults.', next: 'b' },
        b: { speaker: 'you', text: 'The graveyard. Of course.', effects: { flag: 'flower-traced-to-graveyard', note: { id: 'nb-flower', title: 'The flower', body: 'The gardener says the pale flower grows thickest in the graveyard, over the vaults.' } } },
      },
    },
    { id: 'gardener-idle', if: () => true, start: 'a',
      nodes: { a: { speaker: 'gardener', text: 'Forty years I’ve raked this gravel. You see everything, raking. Everything and everyone.' } } },
  ],

  mentor: [
    {
      id: 'mentor-intro',
      if: (s) => !s.flags['met-mentor'],
      start: 'a',
      nodes: {
        a: { speaker: 'mentor', text: 'Back already. You smell of woodsmoke and another century. What did you bring me?', next: 'b' },
        b: { speaker: 'you', text: 'A bleeding child, and his blood.', next: 'c' },
        c: { speaker: 'mentor', text: 'Then stop talking to me and talk to the sequencer. Bring me a gene and three facts, not a sad story.',
          effects: { flag: 'met-mentor', note: { id: 'nb-mentor', title: 'Dr. Vane', body: 'My mentor. Won’t authorise anything without evidence. Challenges every step. Good.' } } },
      },
    },
    {
      id: 'mentor-act3',
      if: (s) => s.act >= 3 && s.flags['knows-variant'] && !s.flags['mentor-authorised'],
      start: 'a',
      nodes: {
        a: { speaker: 'mentor', text: 'You want to edit a child’s genome in 1912. Convince me. Why is this gene the target?', choices: [
          { text: 'It encodes the clotting factor he lacks.', to: 'q2' },
          { text: 'Because BLAST said so.', to: 'bad1' },
        ] },
        bad1: { speaker: 'mentor', text: '"BLAST said so" is not an argument. Come back when you can say what the gene DOES.' },
        q2: { speaker: 'mentor', text: 'Fine. Why correct only one mutation, when the alignment showed three?', choices: [
          { text: 'The healthy relative carries the other two and is well.', to: 'q3' },
          { text: 'To be safe, correct all three.', to: 'bad2' },
        ] },
        bad2: { speaker: 'mentor', text: 'Edit healthy bases and you invite harm for nothing. Think again.' },
        q3: { speaker: 'mentor', text: 'Good. Why not just knock the gene out and be done?', choices: [
          { text: 'He needs MORE functional factor, not less.', to: 'q4' },
          { text: 'A knockout is simpler.', to: 'bad3' },
        ] },
        bad3: { speaker: 'mentor', text: 'Simpler and useless. A knockout gives him no factor at all. No.' },
        q4: { speaker: 'mentor', text: 'So — a precise single-base correction. Nuclease, or base editor?', choices: [
          { text: 'Base editor. No double-strand break needed.', to: 'done' },
          { text: 'Nuclease with a repair template.', to: 'bad4' },
        ] },
        bad4: { speaker: 'mentor', text: 'A double-strand break in a haemophiliac? You’d cause the bleed you’re trying to cure. Base editing.' },
        done: { speaker: 'mentor', text: 'Then we agree. Choose the editor class and design a guide. I’ll authorise the experiment when I see both.',
          effects: { flag: 'mentor-authorised', note: { id: 'nb-auth', title: 'Mentor authorises design', body: 'Dr. Vane agrees: F9 target, one base, base editing. Now design the editor + guide.' } } },
      },
    },
    {
      id: 'mentor-act4',
      if: (s) => s.act >= 4 && !s.flags['cleared-the-edit'],
      start: 'a',
      nodes: {
        a: { speaker: 'mentor', text: 'The boy is crashing and the physician is blaming us. Don’t defend the edit — interrogate it. Open the results.', next: 'b' },
        b: { speaker: 'you', text: 'And if the edit is clean?', next: 'c' },
        c: { speaker: 'mentor', text: 'Then the DNA is innocent and you’ve been asking the wrong molecule. We’ll see.' },
      },
    },
    {
      id: 'mentor-act5',
      if: (s) => s.act >= 5 && s.flags['cleared-the-edit'] && !s.flags['administered-drug'],
      start: 'a',
      nodes: { a: { speaker: 'mentor', text: 'DNA’s clean, boy’s still dying. Ask the transcriptome. Three timepoints. Find the pathway that’s screaming.' } },
    },
    { id: 'mentor-idle', if: () => true, start: 'a',
      nodes: { a: { speaker: 'mentor', text: 'Evidence first. Feelings after. That’s the whole job.' } } },
  ],
};

/** The first conversation whose `if` holds for this character, top to bottom. */
export function conversationFor(characterId, save) {
  const list = DIALOGUE[characterId] ?? [];
  return list.find((c) => { try { return c.if(save); } catch { return false; } }) ?? null;
}
