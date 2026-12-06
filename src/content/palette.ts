/*
 * The palette. Every colour in the game is here and nowhere else.
 *
 * Two families that must never blend, because the contrast between them carries the
 * whole premise:
 *
 *   VILLAGE   1890s. Warm, earthy, soot and lamplight. Nothing in it is saturated,
 *             because nothing in a wet northern village is.
 *   INSTRUMENT The equipment the investigator carries. Cyan, dark blue, green, and
 *             far brighter than anything the village can produce. It should look
 *             wrong there, and it should look like the only thing in the frame that
 *             knows the answer.
 *
 * Thirty-two colours in total. A limited palette is not a restriction here, it is the
 * thing that makes a generated tileset and a hand-drawn one sit together.
 */

export const VILLAGE = {
  // earth and paths
  soil: '#4A3B2E',
  soilDark: '#3A2E24',
  soilLit: '#5C4A39',
  mud: '#564433',
  cobble: '#6B6256',
  cobbleDark: '#564E45',
  cobbleLit: '#7E7466',

  // growing things
  grass: '#4E5A33',
  grassDark: '#3C4728',
  grassLit: '#626E3E',
  leaf: '#3E4F2E',
  leafLit: '#55683C',
  trunk: '#453527',

  // building fabric
  thatch: '#8A6F42',
  thatchDark: '#6B5433',
  thatchLit: '#A4874F',
  plaster: '#9A8C72',
  plasterDark: '#7A6E59',
  plasterLit: '#B5A687',
  timber: '#4C3A2A',
  timberDark: '#3A2C20',
  stone: '#756E62',
  stoneDark: '#5A544A',

  // water, sky, smoke
  water: '#3C5059',
  waterDark: '#2E3E46',
  waterLit: '#4E6670',
  smoke: '#8E8A80',
  ash: '#6E6A62',

  // light and dark
  night: '#101A2A',
  lamp: '#E0A94E',
  lampPale: '#F2D28C',
  shadow: '#1C1710',
} as const;

export const INSTRUMENT = {
  cyan: '#4FE3D7',
  cyanDim: '#2A8F8A',
  blue: '#17283F',
  blueDeep: '#0C1726',
  green: '#6FE08A',
  greenDim: '#2F7A47',
  amber: '#E8B44A',
  red: '#D9544B',
  text: '#CFEFEA',
  grid: '#1F3B52',
} as const;
