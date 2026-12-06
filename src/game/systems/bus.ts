/*
 * The one channel between the canvas and the DOM.
 *
 * The world is Phaser. The interface — dialogue, the portable laboratory, the
 * notebook — is ordinary HTML sitting on top of it, and that is deliberate rather
 * than lazy: a DNA sequence or a genomic coordinate has to be real selectable text
 * that a student can drag over and copy into BLAST. Text drawn into a canvas cannot
 * be selected, cannot be read by a screen reader, and cannot be pasted, and this
 * whole game is built around the student taking data somewhere else.
 *
 * So: pixels for the village, DOM for anything with a sequence in it, and this bus
 * so neither side has to import the other.
 */

type Handler = (payload?: unknown) => void;

class Bus {
  private handlers = new Map<string, Set<Handler>>();

  on(event: string, fn: Handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(fn);
    return () => this.off(event, fn);
  }

  off(event: string, fn: Handler) {
    this.handlers.get(event)?.delete(fn);
  }

  emit(event: string, payload?: unknown) {
    for (const fn of this.handlers.get(event) ?? []) fn(payload);
  }
}

export const bus = new Bus();
