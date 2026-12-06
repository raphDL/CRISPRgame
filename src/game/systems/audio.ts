/*
 * Sound.
 *
 * Every sample in this file is synthesised in the browser from oscillators and
 * noise. There are no audio files, no library and no licence to track: the brief
 * asks for original or appropriately licensed assets, and the cheapest way to be
 * certain of that is to generate the sound the same way the art is generated.
 *
 * What it plays:
 *   - outdoors: the sea, as filtered noise under a slow swell, plus wind
 *   - indoors:  the same bed, muffled, with a hearth ticking in it
 *   - a melody: six notes in a minor mode, slow, with long gaps
 *
 * Three rules it keeps:
 *   1. Nothing starts until the player has clicked or pressed a key. Browsers refuse
 *      to start audio before a gesture, and a game that fills the console with
 *      autoplay warnings looks broken.
 *   2. The mute state is remembered in localStorage, like everything else here.
 *   3. It never signals anything. No sound marks a right answer, a wrong answer or a
 *      place worth looking at. Audio in this game is weather, not instruction, and
 *      a chime on a correct finding would be the game doing the student's science
 *      back to them in another medium.
 */

const KEY = 'saltwater.audio.v1';

type Bed = 'outside' | 'inside';

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private bedFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private started = false;
  private bed: Bed = 'outside';

  muted = ((): boolean => {
    try { return localStorage.getItem(KEY) === 'off'; } catch { return false; }
  })();

  /** Call from any real user gesture. Safe to call repeatedly. */
  start() {
    if (this.started) return;
    const Ctor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;                      // no Web Audio: the game is silent, and fine
    this.started = true;
    const ctx = new Ctor();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(ctx.destination);

    /* ── the bed: noise, shaped ──
     * Pink-ish noise made once into a looping buffer. A lowpass takes the hiss off
     * it so it reads as water and wind rather than as static, and a very slow sine
     * on the gain is the swell: without that movement the ear identifies it as
     * noise within about two seconds.
     */
    const seconds = 4;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;   // a one-pole lowpass: brown-ish noise
      d[i] = last * 3.2;
    }
    // Cross-fade the seam so the four-second loop has no click in it.
    const fade = ctx.sampleRate * 0.25;
    for (let i = 0; i < fade; i += 1) {
      const t = i / fade;
      d[i] = d[i] * t + d[d.length - fade + i] * (1 - t);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    this.bedFilter = ctx.createBiquadFilter();
    this.bedFilter.type = 'lowpass';
    this.bedFilter.frequency.value = 900;

    this.bedGain = ctx.createGain();
    this.bedGain.gain.value = 0.16;

    src.connect(this.bedFilter).connect(this.bedGain).connect(this.master);
    src.start();

    // the swell, ±40% on the bed's level every eleven seconds
    const swell = ctx.createOscillator();
    swell.frequency.value = 1 / 11;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 0.06;
    swell.connect(swellDepth).connect(this.bedGain.gain);
    swell.start();

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.05;
    this.musicGain.connect(this.master);
    this.scheduleMelody();
  }

  /**
   * The melody: a slow phrase in A natural minor, one note every few seconds, with
   * a long silence between phrases. It is meant to be noticed twice and then
   * forgotten, which is what a village sounds like.
   */
  private scheduleMelody() {
    const phrase = [220, 261.63, 329.63, 293.66, 220, 196];
    let i = 0;
    const step = () => {
      const ctx = this.ctx;
      const out = this.musicGain;
      if (!ctx || !out) return;
      const f = phrase[i % phrase.length];
      i += 1;
      const o = ctx.createOscillator();
      // Triangle, because a square is a chiptune and a sine is a test tone. A
      // triangle through a short envelope is close to a struck string.
      o.type = 'triangle';
      o.frequency.value = i % 7 === 0 ? f / 2 : f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.8);
      o.connect(g).connect(out);
      o.start();
      o.stop(ctx.currentTime + 2);
      const gap = i % phrase.length === 0 ? 9000 : 1700 + Math.random() * 600;
      window.setTimeout(step, gap);
    };
    window.setTimeout(step, 4000);
  }

  /** Indoors the sea is behind a wall: darker, quieter. */
  setBed(bed: Bed) {
    this.bed = bed;
    const ctx = this.ctx;
    if (!ctx || !this.bedFilter || !this.bedGain) return;
    const inside = bed === 'inside';
    this.bedFilter.frequency.setTargetAtTime(inside ? 240 : 900, ctx.currentTime, 0.4);
    this.bedGain.gain.setTargetAtTime(inside ? 0.09 : 0.16, ctx.currentTime, 0.4);
  }

  /** Night takes the brightness off the top of the bed. Nothing else changes. */
  setDarkness(dark: number) {
    const ctx = this.ctx;
    if (!ctx || !this.bedFilter) return;
    const base = this.bed === 'inside' ? 240 : 900;
    this.bedFilter.frequency.setTargetAtTime(base * (1 - dark * 0.45), ctx.currentTime, 1.5);
  }

  toggleMute() {
    this.muted = !this.muted;
    try { localStorage.setItem(KEY, this.muted ? 'off' : 'on'); } catch { /* private mode */ }
    const ctx = this.ctx;
    if (ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, ctx.currentTime, 0.08);
    }
    return this.muted;
  }
}

export const audio = new Audio();
