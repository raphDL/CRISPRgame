/*
 * Protection for hand-painted art.
 *
 * The generators in this folder are a scaffold, not the art department. The moment
 * somebody opens tiles.png in Aseprite and improves it by hand, the next innocent
 * `npm run assets` would throw that work away — and there would be no warning, because
 * the generator has no idea the file changed.
 *
 * So every write goes through here:
 *
 *   · the generator records a sha-256 of each file it writes, in assets.lock.json
 *   · before overwriting, it re-hashes what is on disk
 *   · if the hash does not match what it last wrote, the file has been edited by a
 *     person, and it is LEFT ALONE and reported
 *   · `npm run assets -- --force` overwrites anyway, for when that is really meant
 *
 * The lock file is committed. A fresh clone therefore knows which files are still
 * machine-drawn and which are somebody's work.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

export class AssetGuard {
  /**
   * @param {string} lockPath where assets.lock.json lives
   * @param {boolean} force overwrite hand-edited files anyway
   */
  constructor(lockPath, force = false) {
    this.lockPath = lockPath;
    this.force = force;
    this.lock = existsSync(lockPath)
      ? JSON.parse(readFileSync(lockPath, 'utf8'))
      : { note: 'sha-256 of each file as last written by tools/make-assets.mjs. Committed on purpose: see tools/guard.mjs.', files: {} };
    this.written = [];
    this.protected = [];
    this.unchanged = [];
  }

  /**
   * @param {string} path absolute path to write
   * @param {Buffer} buf new contents
   * @param {string} label short name for the report
   */
  write(path, buf, label) {
    const next = sha(buf);
    const recorded = this.lock.files[label];

    if (existsSync(path)) {
      const current = sha(readFileSync(path));
      if (current === next) {
        // Byte-identical. The generators are deterministic, so this is the normal
        // case and it must not dirty the working tree.
        this.unchanged.push(label);
        this.lock.files[label] = next;
        return 'unchanged';
      }
      if (recorded && current !== recorded && !this.force) {
        // On disk is neither what we last wrote nor what we are about to write:
        // somebody has painted on it.
        this.protected.push(label);
        return 'protected';
      }
    }

    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, buf);
    this.lock.files[label] = next;
    this.written.push(label);
    return 'written';
  }

  save() {
    writeFileSync(this.lockPath, `${JSON.stringify(this.lock, null, 2)}\n`);
  }

  report() {
    const lines = [];
    if (this.written.length) lines.push(`  ${this.written.length} written`);
    if (this.unchanged.length) lines.push(`  ${this.unchanged.length} already current`);
    if (this.protected.length) {
      lines.push('');
      lines.push(`  ${this.protected.length} file(s) LEFT ALONE — they have been edited by hand:`);
      for (const f of this.protected) lines.push(`      ${f}`);
      lines.push('');
      lines.push('  The generator did not touch them. To overwrite anyway:');
      lines.push('      npm run assets -- --force');
    }
    return lines.join('\n');
  }
}
