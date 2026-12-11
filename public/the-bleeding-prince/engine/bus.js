/*
 * A one-file event bus. The whole mission talks through it so that the
 * renderer, the lab, the dialogue runner and the dev panel never import one
 * another — they emit and listen. Same idea as the base game's src/game/bus.ts,
 * rewritten in plain ES modules so this folder needs no build step.
 */

const listeners = new Map();

export const bus = {
  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event)?.delete(fn);
  },
  emit(event, detail) {
    for (const fn of listeners.get(event) ?? []) fn(detail);
    for (const fn of listeners.get('*') ?? []) fn({ event, detail });
  },
};
