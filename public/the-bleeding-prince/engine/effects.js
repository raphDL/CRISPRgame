/*
 * Apply a dialogue/hotspot `effects` object to state. One place, so dialogue,
 * hotspots and the dev panel all change the world the same way. The engine
 * understands this small vocabulary; content invents the flag strings.
 */

import { save } from './state.js';
import { bus } from './bus.js';

export function applyEffects(effects) {
  if (!effects) return;
  if (effects.flag) save.setFlag(effects.flag);
  if (effects.route) save.setRoute(effects.route);
  if (effects.note) save.note(effects.note);
  if (effects.ending) {
    save.record('ending', effects.ending);
    bus.emit('ending:chosen', effects.ending);
  }
  // After any change, let the engine recompute which act is unlocked.
  bus.emit('progress:check');
}
