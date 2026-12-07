# Third-party artwork goes here

One directory per pack: `public/assets/third-party/<pack-id>/`.

Nothing in here is loaded until it is declared. Dropping files in this folder does
**not** put them in the game — that is deliberate, so an unlicensed folder cannot
ship by accident.

## To add a pack

1. **Put the files in** `public/assets/third-party/<pack-id>/`.

2. **Put the licence next to them**, as a real file — `LICENCE.txt`, the store's
   receipt, the commission agreement, whatever states the terms. A link is not
   enough: this game is published on a public URL and somebody will need to know
   the terms long after the page has moved.

3. **Declare the pack** in `PACKS` in [`src/content/assets.ts`](../../../src/content/assets.ts):

   ```ts
   {
     id: 'seaside',
     title: 'Seaside Village Pack',
     author: '...',
     url: 'https://...',
     licence: 'CC-BY 4.0',
     licenceFile: 'public/assets/third-party/seaside/LICENCE.txt',
     attribution: 'Art by ... (CC-BY 4.0)',   // if the licence requires it
     tileSize: 32,
     approved: false,
   }
   ```

4. **Declare the assets**, in `ASSETS` or `PROPS` in the same file, with
   `source: 'third-party'` and `pack: 'seaside'`.

   - A packed sheet with everything in it: give each prop the same `file` and a
     `region: { x, y }` saying where in the sheet it is. The loader fetches the
     sheet once and cuts the props out of it.
   - A tileset exported with a gutter between tiles: set `spacing` (and `margin`
     if there is a border). Getting this wrong shows up as a one-pixel seam of the
     neighbouring tile along every edge of every tile.

5. **Run `npm run assets:check`.** It verifies the files exist, that the declared
   grid actually divides the image, that no prop region runs off its sheet, and
   that the licence file is present and not a stub.

6. **Approve it.** `approved: true` is the instructor's decision. Until it is set,
   the loader skips the pack and the game runs without it.

## What the artwork has to match

See **STYLE_GUIDE.md §12**. The short version, taken from
[`docs/references/harbour-target.png`](../../../docs/references/harbour-target.png):

| | |
|---|---|
| grid | 32 × 32 |
| perspective | near-front elevation — you see the fronts of things, and roofs as shallow gables from slightly above |
| outline | complete 1 px dark contour on every object; **none** on terrain |
| light | upper left, on everything, with no exceptions |
| shadow | hard-edged, offset down-right, following the object's silhouette |
| ground | almost flat; detail belongs on objects, not on grass |
| props | supplied **pre-grouped** where possible — crates-with-barrels-with-sacks as one sprite |

A pack that mixes perspectives, or that outlines some objects and not others,
cannot be made coherent by code and should be rejected at this step rather than
after it has been integrated.
