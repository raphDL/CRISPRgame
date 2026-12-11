/*
 * The dialogue runner. Given a character, it finds the right conversation
 * (content decides which via `if`), walks the node graph, applies effects, and
 * renders each line into the dialogue overlay. It knows the SHAPE of a
 * conversation and nothing about the script.
 */

import { save } from './state.js';
import { applyEffects } from './effects.js';
import { conversationFor } from '../content/dialogue/index.js';
import { CHARACTERS } from '../content/characters.js';
import { el, clear } from './dom.js';

const overlay = () => document.getElementById('dialogue');

export function talkTo(characterId) {
  const convo = conversationFor(characterId, save.get());
  if (!convo) return false;
  runNode(convo, convo.start);
  return true;
}

function runNode(convo, nodeId) {
  const node = convo.nodes[nodeId];
  const box = overlay();
  if (!node) { close(); return; }

  save.markSeen(`${convo.id}:${nodeId}`);
  applyEffects(node.effects);

  const speaker = node.speaker === 'you'
    ? { name: 'You', tint: '#d8d2c4', portrait: 'char-you' }
    : CHARACTERS[node.speaker] ?? { name: node.speaker, tint: '#888' };

  clear(box);
  box.hidden = false;
  box.append(
    el('div', { class: 'dlg-card' }, [
      el('div', { class: 'dlg-portrait', style: `--tint:${speaker.tint}` },
        [el('span', {}, [speaker.name[0] ?? '?'])]),
      el('div', { class: 'dlg-body' }, [
        el('div', { class: 'dlg-name' }, [speaker.name]),
        el('p', { class: 'dlg-text' }, [node.text]),
        el('div', { class: 'dlg-choices' }, choiceButtons(convo, node)),
      ]),
    ]),
  );
}

function choiceButtons(convo, node) {
  if (node.choices?.length) {
    return node.choices
      .filter((c) => (c.if ? safe(c.if) : true))
      .map((c) => el('button', { class: 'choice', onclick: () => runNode(convo, c.to) }, [c.text]));
  }
  if (node.next) {
    return [el('button', { class: 'choice continue', onclick: () => runNode(convo, node.next) }, ['Continue →'])];
  }
  return [el('button', { class: 'choice continue', onclick: close }, ['End conversation'])];
}

function safe(fn) { try { return fn(save.get()); } catch { return false; } }

export function close() {
  const box = overlay();
  if (box) { box.hidden = true; clear(box); }
}
