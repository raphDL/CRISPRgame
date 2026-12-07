/*
 * The buildings of Saltvik.
 *
 * A building is DATA, not character art. It used to be drawn tile by tile into the
 * object layer, which meant every house was made of the same six tiles and the
 * village was a terrace of identical boxes. Here each one names a kit — a roof
 * material, a wall wash, shutters and a door, generated in tools/make-tiles.mjs —
 * and the engine stamps the courses.
 *
 * The practical point: a building can be moved, widened, restyled or given another
 * chimney by changing one line here, and nothing else in the project changes. The
 * building's `id` is also its interior's id and the key the investigation uses, so
 * ids must not be renamed casually.
 *
 * Courses, top to bottom:
 *
 *     ridge     y                 the capping, with any chimneys standing in it
 *     eave      y + 1             the overhang and its shadow
 *     upper     y + 2 ...         one course per storey above the ground floor,
 *                                 plus the ground floor's own window course
 *     base      y + 1 + storeys   plinth, door
 *
 * so a building is `3 + storeys` rows tall and the door is on its bottom row.
 */

export interface Building {
  /** Also the interior id, and the key DOORS points at. Do not rename lightly. */
  id: string;
  /** A kit from HOUSE_STYLES in tools/make-tiles.mjs. */
  style: string;
  /** Top-left corner of the ridge course. */
  x: number;
  y: number;
  /** Width in tiles. Three is the minimum that leaves room between the verges. */
  w: number;
  /** Wall courses carrying windows. 1 is a cottage, 2 is the tavern and the church. */
  storeys: number;
  /** The door's offset from `x`, on the bottom course. */
  door: number;
  /** Offsets from `x` of chimneys standing on the ridge. */
  chimneys: number[];
  /** Offsets from `x` of windows, per upper course, top course first. */
  windows: number[][];
}

export const BUILDINGS: Building[] = [
  {
    // The tavern faces the harbour, two storeys under pantiles, the grandest thing
    // in the village and the only building with a first floor worth sleeping in.
    id: 'tavern',
    style: 'tavern',
    x: 2, y: 8, w: 8, storeys: 2, door: 4,
    chimneys: [1, 6],
    windows: [[1, 3, 6], [1, 6]],
  },
  {
    id: 'lodging',
    style: 'lodging',
    x: 23, y: 9, w: 6, storeys: 1, door: 2,
    chimneys: [4],
    windows: [[1, 4]],
  },
  {
    id: 'smithy',
    style: 'smithy',
    x: 24, y: 16, w: 6, storeys: 1, door: 3,
    chimneys: [1, 4],
    windows: [[1, 4]],
  },
  {
    id: 'cottage',
    style: 'cottage',
    x: 2, y: 17, w: 6, storeys: 1, door: 3,
    chimneys: [1],
    windows: [[1, 4]],
  },
  {
    id: 'midwifeHouse',
    style: 'midwife',
    x: 23, y: 23, w: 6, storeys: 1, door: 2,
    chimneys: [4],
    windows: [[1, 4]],
  },
  {
    // The church sits at the foot of the village with its back to the fields.
    id: 'church',
    style: 'church',
    x: 11, y: 24, w: 8, storeys: 2, door: 4,
    chimneys: [],
    windows: [[1, 3, 4, 6], [1, 6]],
  },
];

/** Where each door is, keyed by "x,y", for the engine's door lookup. */
export const DOORS: Record<string, string> = Object.fromEntries(
  BUILDINGS.map((b) => [`${b.x + b.door},${b.y + 2 + b.storeys}`, b.id]),
);

/** Every tile a building covers, for validating that nothing else is put there. */
export function footprint(b: Building) {
  const out: Array<[number, number]> = [];
  for (let dy = 0; dy < 3 + b.storeys; dy += 1) {
    for (let dx = 0; dx < b.w; dx += 1) out.push([b.x + dx, b.y + dy]);
  }
  return out;
}
