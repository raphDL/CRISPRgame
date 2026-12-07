/*
 * A minimal PNG writer.
 *
 * The asset generator needs to emit real .png files so that the art lives in
 * public/assets/ as ordinary images — openable in Aseprite, replaceable by a hand-drawn
 * sheet of the same dimensions, and loaded by Phaser the normal way. An npm image
 * library would do it, but a 60-line encoder over Node's own zlib has no supply chain
 * and no version to keep current, and PNG's truecolour-with-alpha form is simple.
 *
 * Only what is needed: 8-bit RGBA, no interlacing, filter type 0 on every row.
 */

import { deflateSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  const body = out.subarray(4, 8 + data.length);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

/**
 * @param {number} w
 * @param {number} h
 * @param {Uint8Array} rgba w*h*4 bytes
 * @returns {Buffer} a complete PNG file
 */
export function encodePng(w, h, rgba) {
  const stride = w * 4;
  // One extra byte per row for the filter type, which is always 0 (None). Filtering
  // would shrink these further, and at this size nobody cares.
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride)
      .copy(raw, y * (stride + 1) + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;      // bit depth
  ihdr[9] = 6;      // colour type 6 = truecolour with alpha
  ihdr[10] = 0;     // deflate
  ihdr[11] = 0;     // adaptive filtering
  ihdr[12] = 0;     // no interlace

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ───────────────────────── a tiny drawing surface ─────────────────────────
 *
 * Pixel art is drawn by setting pixels. There is no anti-aliasing anywhere in this
 * file and there must never be: every edge in this game is a hard edge.
 */

export class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }

  /** @param {string} hex #rgb, #rrggbb or #rrggbbaa */
  px(x, y, hex) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const [r, g, b, a] = parse(hex);
    if (a === 0) return;
    const i = (y * this.w + x) * 4;
    if (a === 255) {
      this.data[i] = r; this.data[i + 1] = g; this.data[i + 2] = b; this.data[i + 3] = 255;
      return;
    }
    // source-over, so a translucent pass reads as shading rather than replacing
    const sa = a / 255;
    const da = this.data[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    this.data[i] = Math.round((r * sa + this.data[i] * da * (1 - sa)) / oa);
    this.data[i + 1] = Math.round((g * sa + this.data[i + 1] * da * (1 - sa)) / oa);
    this.data[i + 2] = Math.round((b * sa + this.data[i + 2] * da * (1 - sa)) / oa);
    this.data[i + 3] = Math.round(oa * 255);
  }

  /** Erase back to transparent. px() cannot do this: alpha 0 is a no-op there. */
  clear(x, y) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = 0; this.data[i + 1] = 0; this.data[i + 2] = 0; this.data[i + 3] = 0;
  }

  rect(x, y, w, h, hex) {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.px(x + i, y + j, hex);
  }

  hline(x, y, w, hex) { this.rect(x, y, w, 1, hex); }
  vline(x, y, h, hex) { this.rect(x, y, 1, h, hex); }

  frame(x, y, w, h, hex) {
    this.hline(x, y, w, hex);
    this.hline(x, y + h - 1, w, hex);
    this.vline(x, y, h, hex);
    this.vline(x + w - 1, y, h, hex);
  }

  /** A filled circle, drawn on the grid so it stays blocky. */
  disc(cx, cy, r, hex) {
    for (let y = -r; y <= r; y += 1) {
      for (let x = -r; x <= r; x += 1) {
        if (x * x + y * y <= r * r) this.px(cx + x, cy + y, hex);
      }
    }
  }

  /** Copy another canvas in, skipping fully transparent pixels. */
  blit(src, dx, dy) {
    for (let y = 0; y < src.h; y += 1) {
      for (let x = 0; x < src.w; x += 1) {
        const i = (y * src.w + x) * 4;
        if (src.data[i + 3] === 0) continue;
        const o = ((dy + y) * this.w + (dx + x)) * 4;
        if (dx + x < 0 || dy + y < 0 || dx + x >= this.w || dy + y >= this.h) continue;
        this.data[o] = src.data[i];
        this.data[o + 1] = src.data[i + 1];
        this.data[o + 2] = src.data[i + 2];
        this.data[o + 3] = src.data[i + 3];
      }
    }
  }

  toPng() { return encodePng(this.w, this.h, this.data); }
}

export function parse(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 6) h += 'ff';
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    parseInt(h.slice(6, 8), 16),
  ];
}

/** Mix two hex colours; returns #rrggbb. */
export function mix(a, b, t) {
  const pa = parse(a);
  const pb = parse(b);
  const k = Math.max(0, Math.min(1, t));
  const ch = (i) => Math.round(pa[i] + (pb[i] - pa[i]) * k).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

/**
 * A fixed pseudo-random sequence. Assets must be byte-identical on every run, or the
 * repository churns and nobody can tell a real art change from noise.
 */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ───────────────────────── reading ─────────────────────────
 *
 * The generators only ever needed to WRITE images. Importing supplied artwork
 * needs to read them: to find where each object sits on a sheet, to clean the
 * matte, and to cut them out.
 *
 * Only what the supplied sheets actually are: 8-bit RGBA, non-interlaced. Anything
 * else throws rather than guessing, because a silently mis-decoded sheet produces
 * artwork that is subtly wrong in a way nobody traces back to here.
 */

import { inflateSync } from 'node:zlib';

export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  let w = 0;
  let h = 0;
  let depth = 0;
  let colour = 0;
  let interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      colour = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8) throw new Error(`PNG bit depth ${depth}; only 8 is supported`);
  if (colour !== 6 && colour !== 2) throw new Error(`PNG colour type ${colour}; only 2 and 6`);
  if (interlace) throw new Error('interlaced PNG; re-export without Adam7');

  const nch = colour === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * nch;
  const out = new Uint8Array(w * h * 4);
  let prev = Buffer.alloc(stride);

  for (let y = 0; y < h; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= nch ? line[i - nch] : 0;
      const b = prev[i];
      const c = i >= nch ? prev[i - nch] : 0;
      if (filter === 1) line[i] = (line[i] + a) & 255;
      else if (filter === 2) line[i] = (line[i] + b) & 255;
      else if (filter === 3) line[i] = (line[i] + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        line[i] = (line[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    for (let x = 0; x < w; x += 1) {
      const s = x * nch;
      const d = (y * w + x) * 4;
      out[d] = line[s];
      out[d + 1] = line[s + 1];
      out[d + 2] = line[s + 2];
      out[d + 3] = nch === 4 ? line[s + 3] : 255;
    }
    prev = line;
  }
  return { width: w, height: h, data: out };
}

/** Wrap decoded pixels in a Canvas so the drawing helpers apply to them. */
export function canvasFromPng(buf) {
  const { width, height, data } = decodePng(buf);
  const c = new Canvas(width, height);
  c.data.set(data);
  return c;
}
