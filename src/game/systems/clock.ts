/*
 * The village clock.
 *
 * Atmosphere only. Nothing in the investigation is timed, nothing expires, and no
 * answer becomes unavailable because it got dark. A student who wants to spend an hour
 * in Ensembl should come back to the same game they left.
 */

/** Real milliseconds per in-world minute. A full day takes about twelve minutes. */
const MS_PER_MINUTE = 500;

export class Clock {
  /** Minutes since midnight. The investigation opens in the late afternoon. */
  minutes = 16 * 60;

  advance(deltaMs: number) {
    this.minutes = (this.minutes + deltaMs / MS_PER_MINUTE) % 1440;
  }

  /**
   * 0 at midday, 1 in the dead of night, ramping across dawn and dusk.
   *
   * A northern coastal village in autumn: the light goes early and comes back late,
   * which is both true and useful, because the lit windows are the best thing in the
   * tileset and this gets them on screen more often.
   */
  darkness() {
    const h = this.minutes / 60;
    if (h < 5 || h >= 21) return 1;
    if (h < 8) return (8 - h) / 3;
    if (h >= 17) return Math.min(1, (h - 17) / 4);
    return 0;
  }

  isNight() { return this.darkness() > 0.45; }

  toString() {
    const h = Math.floor(this.minutes / 60);
    const m = Math.floor(this.minutes % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
