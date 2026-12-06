import { defineConfig } from 'vite';

/*
 * Every URL the build emits is relative.
 *
 * The game is deployed into a subdirectory of GitHub Pages, so an absolute path would
 * look for the assets at the domain root and find nothing. `base: './'` is the one
 * setting that has to be right for deployment to work, and it is why the scripts and
 * the stylesheet in index.html are written './...' too.
 */
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    assetsInlineLimit: 0,     // keep the PNGs as files, so they stay replaceable
  },
});
