import { defineConfig } from 'vite';
import { resolve } from 'node:path';

/*
 * Every URL the build emits is relative.
 *
 * The game is deployed into a subdirectory of GitHub Pages, so an absolute path would
 * look for the assets at the domain root and find nothing. `base: './'` is the one
 * setting that has to be right for deployment to work, and it is why the scripts and
 * the stylesheet in index.html are written './...' too.
 *
 * THE EDITOR IS NOT IN THE STUDENT BUILD.
 *
 * `editor.html` sits at the project root, so the dev server serves it and
 * `npm run editor` opens it — but the production build names its inputs
 * explicitly, and index.html is the only one. Vite's default is to take every
 * HTML file at the root, which would have published the editor to GitHub Pages
 * the first time anybody deployed; listing the inputs is what stops that, and
 * it is a one-line mistake to undo, so the test suite asserts the build does
 * not emit it.
 *
 * `npm run build:editor` exists for taking the tool somewhere without a dev
 * server. It writes to dist-editor/, which is not what gets deployed.
 */
const EDITOR = process.env.SALTWATER_EDITOR === '1';

export default defineConfig({
  base: './',
  build: {
    outDir: EDITOR ? 'dist-editor' : 'dist',
    target: 'es2022',
    assetsInlineLimit: 0,     // keep the PNGs as files, so they stay replaceable
    rollupOptions: {
      input: EDITOR
        ? {
          main: resolve(import.meta.dirname, 'index.html'),
          editor: resolve(import.meta.dirname, 'editor.html'),
        }
        : { main: resolve(import.meta.dirname, 'index.html') },
    },
  },
});
