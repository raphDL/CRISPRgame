/*
 * The world editor.
 *
 * Four tools, one canvas, and the same world format the game loads. It knows
 * about terrain, props, the spawn and the camera, and deliberately nothing
 * else: no dialogue, no villagers, no scientific content, no scripting. Those
 * belong to the content files and to the instructor, and a tool that could edit
 * them would be a tool that could quietly break the withholding discipline in
 * AGENTS.md §4.
 *
 * Everything it can place comes from the asset manifest through atlas.ts, and
 * everything it draws goes through the game's own terrain system through
 * render.ts. There is no list of assets and no copy of the terrain rules in
 * this file, which is what makes "register new artwork and it appears" true
 * rather than aspirational.
 */

import './editor.css';
import { QUAY_PLACE, PLAYTEST_KEY } from '../content/places';
import {
  asWorld, cloneWorld, emptyWorld, resizeWorld, validateWorld, worldFromJson, worldToJson,
  type World, type WorldProp,
} from '../content/world';
import { loadAtlas, type Atlas, type PropEntry } from './atlas';
import {
  draw, fitCamera, pickProp, terrainOf, toWorld, type Camera, type Overlays,
} from './render';
import { Doc, readDraft } from './state';

type Tool = 'select' | 'paint' | 'place' | 'spawn';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/* ───────────────────────── boot ───────────────────────── */

const canvas = $<HTMLCanvasElement>('canvas');
const ctx = canvas.getContext('2d')!;

let atlas: Atlas;
let doc: Doc;
let cam: Camera = { x: 0, y: 0, zoom: 1 };
let tool: Tool = 'select';
let material = '';
let libraryKey = '';
let brush = 1;
let selected: number[] = [];
let hoverCell: [number, number] | null = null;
let terrainError: string | null = null;

const overlays: Overlays = { grid: true, collision: false, selected: [] };

/**
 * The starting world.
 *
 * Last session's draft if there is a sound one, otherwise a copy of the quay —
 * not the quay itself, because the editor must never be able to mutate what
 * the game ships. The content files are the source of truth; this is a
 * workbench.
 */
function initialWorld(): World {
  const raw = readDraft();
  if (raw) {
    const got = worldFromJson(raw);
    if ('world' in got) return got.world;
    console.warn('draft discarded:', got.errors);
  }
  return cloneWorld(QUAY_PLACE);
}

async function boot() {
  atlas = await loadAtlas('./');
  doc = new Doc(initialWorld());
  doc.on(() => {
    refreshChrome();
    requestRender();
  });
  material = Object.keys(doc.world.materials)[0] ?? '';
  buildMaterials();
  buildLibrary();
  wire();
  resize();
  fit();
  refreshChrome();

  /*
   * A handle for the test harness, the same bargain as `__w` in WorldScene: the
   * editor is one canvas, so what is selected, what the world now looks like and
   * whether undo worked are not observable from the DOM. Read-write, because a
   * test that cannot place an object cannot test placing an object — but nothing
   * in the editor reads it, so it cannot change behaviour by existing.
   */
  (window as unknown as Record<string, unknown>).__ed = {
    get doc() { return doc; },
    get world() { return doc.world; },
    get atlas() { return atlas; },
    get selected() { return selected; },
    set selected(v: number[]) { selected = v; refreshChrome(); requestRender(); },
    get tool() { return tool; },
    get camera() { return cam; },
    setTool,
    fit,
    paint(cells: Array<[number, number]>, ch: string) {
      material = ch;
      strokeBase = cloneWorld(doc.world);
      strokePainted = new Set();
      for (const c of cells) paintAt(c);
      endStroke();
    },
    place(key: string, x: number, y: number) {
      libraryKey = key;
      // the middle of the cell, as a click would be
      placeAt((x + 0.5) * doc.world.tileSize, (y + 0.5) * doc.world.tileSize);
    },
    deleteSelection,
    duplicateSelection,
    exportText: () => worldToJson(doc.world),
    importText: importJson,
    newWorldOfSize(size: number) {
      const src = QUAY_PLACE;
      const fill = Object.entries(src.materials)
        .find(([, m]) => m.walk)?.[0] ?? Object.keys(src.materials)[0];
      doc.replace(emptyWorld({
        id: `village-${size}`,
        name: `New village ${size}x${size}`,
        size,
        tileSize: src.tileSize,
        tileset: src.tileset,
        actor: src.actor,
        materials: JSON.parse(JSON.stringify(src.materials)),
        fill,
        tileIndex: src.tileIndex,
      }));
      selected = [];
      material = fill;
      buildMaterials();
      gridVersion = -1;
      fit();
    },
    stageForPlaytest() {
      const w = asWorld({ ...doc.world, id: doc.world.id || 'draft' });
      localStorage.setItem(PLAYTEST_KEY, worldToJson(w));
      return validateWorld(w);
    },
  };
}

/* ───────────────────────── rendering ───────────────────────── */

let pending = false;
let grid = terrainGrid();

function terrainGrid() {
  const r = terrainOf(doc?.world ?? QUAY_PLACE);
  if ('error' in r) { terrainError = r.error; return null; }
  terrainError = null;
  return r.grid;
}

let gridVersion = -1;

function requestRender() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    if (gridVersion !== doc.version) {
      grid = terrainGrid();
      gridVersion = doc.version;
    }
    overlays.selected = selected;
    overlays.brush = tool === 'paint' && hoverCell ? brushCells(hoverCell) : undefined;
    overlays.ghost = tool === 'place' && libraryKey && hoverCell
      ? { key: libraryKey, ...snapTo(hoverCell) }
      : undefined;
    draw(ctx, doc.world, atlas, cam, overlays, grid);
    updateStatus();
  });
}

function resize() {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // The camera works in CSS pixels; the backing store is the only thing that
  // knows about device pixels, and it is handled entirely by the transform
  // above. Mixing the two is how an editor ends up clicking in the wrong place
  // on a retina screen.
  requestRender();
}

function viewport() {
  const r = canvas.getBoundingClientRect();
  return { w: r.width, h: r.height };
}

function fit() {
  const { w, h } = viewport();
  cam = fitCamera(doc.world, w, h);
  requestRender();
}

function zoomBy(factor: number, atScreen?: [number, number]) {
  const { w, h } = viewport();
  const [sx, sy] = atScreen ?? [w / 2, h / 2];
  const [wx, wy] = toWorld(cam, sx, sy);
  cam.zoom = Math.min(8, Math.max(0.05, cam.zoom * factor));
  cam.x = wx - sx / cam.zoom;
  cam.y = wy - sy / cam.zoom;
  requestRender();
}

/* ───────────────────────── the panels ───────────────────────── */

function buildMaterials() {
  const host = $('materials');
  host.replaceChildren();
  const sheet = atlas.sheets.get(doc.world.tileset);
  for (const [ch, m] of Object.entries(doc.world.materials)) {
    const b = document.createElement('button');
    b.className = `swatch${ch === material ? ' on' : ''}`;
    b.title = `${ch} — ${m.tile}${m.walk ? '' : ' (blocks)'}`;
    b.dataset.ch = ch;
    const c = document.createElement('canvas');
    c.width = 44;
    c.height = 44;
    const cc = c.getContext('2d')!;
    cc.imageSmoothingEnabled = false;
    const frame = m.frames?.[0] ?? (doc.world.tileIndex?.[m.tile] ?? -1);
    if (sheet && frame >= 0) {
      const fw = sheet.asset.frame.width;
      const fh = sheet.asset.frame.height;
      const sp = sheet.asset.spacing ?? 0;
      const mg = sheet.asset.margin ?? 0;
      cc.drawImage(
        sheet.image,
        mg + (frame % sheet.columns) * (fw + sp),
        mg + Math.floor(frame / sheet.columns) * (fh + sp),
        fw, fh, 0, 0, 44, 44,
      );
    } else {
      cc.fillStyle = '#2A3340';
      cc.fillRect(0, 0, 44, 44);
    }
    b.append(c);
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = ch;
    b.append(tag);
    b.addEventListener('click', () => {
      material = ch;
      setTool('paint');
      buildMaterials();
    });
    host.append(b);
  }
}

function thumbnail(e: PropEntry, box = 54): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const k = Math.min(box / e.frameWidth, box / e.frameHeight, 1);
  c.width = Math.max(1, Math.round(e.frameWidth * k));
  c.height = Math.max(1, Math.round(e.frameHeight * k));
  const cc = c.getContext('2d')!;
  cc.imageSmoothingEnabled = false;
  cc.drawImage(e.image, 0, 0, e.frameWidth, e.frameHeight, 0, 0, c.width, c.height);
  return c;
}

function buildLibrary() {
  const host = $('library');
  const q = $<HTMLInputElement>('search').value.trim().toLowerCase();
  host.replaceChildren();
  for (const cat of atlas.categories) {
    const props = q ? cat.props.filter((p) => p.asset.key.toLowerCase().includes(q)) : cat.props;
    if (!props.length) continue;
    const sec = document.createElement('div');
    sec.className = 'cat';
    const h = document.createElement('h3');
    h.textContent = `${cat.name} (${props.length})`;
    sec.append(h);
    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    for (const e of props) {
      const b = document.createElement('button');
      b.className = `tile${e.asset.key === libraryKey ? ' on' : ''}`;
      b.title = `${e.asset.key}\n${e.frameWidth}x${e.frameHeight}px`
        + `${e.asset.scale ? ` at ${e.asset.scale}x` : ''}`
        + `\n${e.asset.collision.length} cell(s) blocked`;
      b.append(thumbnail(e));
      const label = document.createElement('span');
      label.textContent = e.asset.key.replace(/^q-/, '');
      b.append(label);
      b.addEventListener('click', () => {
        libraryKey = e.asset.key;
        setTool('place');
        buildLibrary();
      });
      tiles.append(b);
    }
    sec.append(tiles);
    host.append(sec);
  }
  if (!host.childElementCount) {
    const p = document.createElement('p');
    p.className = 'dim';
    p.textContent = q ? 'Nothing matches.' : 'No approved assets in the manifest.';
    host.append(p);
  }
}

function refreshChrome() {
  $<HTMLButtonElement>('undo').disabled = !doc.canUndo;
  $<HTMLButtonElement>('redo').disabled = !doc.canRedo;
  $('dirty').textContent = doc.saved ? '' : 'unsaved';
  buildInspector();
  buildWorldProps();
  buildProblems();
}

function field(label: string, input: HTMLElement): HTMLElement {
  const d = document.createElement('div');
  d.className = 'field';
  const l = document.createElement('label');
  l.textContent = label;
  d.append(l, input);
  return d;
}

function numberInput(value: number, step: number, onChange: (v: number) => void) {
  const i = document.createElement('input');
  i.type = 'number';
  i.value = String(value);
  i.step = String(step);
  /*
   * A number input renders its value in the browser's locale, so on a machine
   * set to a comma-decimal locale "0.3" is shown as "0,3" — and on some of them
   * that is what comes back out. `Number('0,3')` is NaN, the guard below
   * swallows it, and a nudge silently refuses to change. Accepting both
   * separators costs one replace and removes a bug that only appears on
   * somebody else's computer.
   */
  i.addEventListener('change', () => {
    const v = Number(String(i.value).replace(',', '.'));
    if (Number.isFinite(v)) onChange(v);
    else i.value = String(value);
  });
  return i;
}

function buildInspector() {
  const host = $('inspector');
  host.replaceChildren();
  if (!selected.length) {
    const p = document.createElement('p');
    p.className = 'dim';
    p.textContent = 'Nothing selected.';
    host.append(p);
    return;
  }
  if (selected.length > 1) {
    const p = document.createElement('p');
    p.textContent = `${selected.length} objects selected.`;
    host.append(p, actions());
    return;
  }
  const i = selected[0];
  const p = doc.world.props[i];
  if (!p) return;
  const e = atlas.props.get(p.key);

  const key = document.createElement('div');
  key.className = 'key';
  key.textContent = p.key;
  host.append(key);

  host.append(
    field('cell x', numberInput(p.x, 1, (v) => patch(i, { x: Math.round(v) }))),
    field('cell y', numberInput(p.y, 1, (v) => patch(i, { y: Math.round(v) }))),
    field('nudge x', numberInput(p.ox ?? 0, 0.25, (v) => patch(i, { ox: v }))),
    field('nudge y', numberInput(p.oy ?? 0, 0.25, (v) => patch(i, { oy: v }))),
  );

  if (e && e.frames > 1) {
    host.append(field('frame', numberInput(p.frame ?? 0, 1, (v) => patch(i, {
      frame: Math.max(0, Math.min(e.frames - 1, Math.round(v))),
    }))));
  }

  const flip = document.createElement('input');
  flip.type = 'checkbox';
  flip.checked = !!p.flip;
  flip.addEventListener('change', () => patch(i, { flip: flip.checked || undefined }));
  host.append(field('flip', flip));

  if (e) {
    const note = document.createElement('p');
    note.className = 'note';
    note.textContent = `${e.frameWidth}x${e.frameHeight} px`
      + `${e.asset.scale ? ` drawn at ${e.asset.scale}x` : ''}`
      + ` · blocks ${e.asset.collision.length} cell(s)`
      + ` · depth ${e.asset.depth}${e.asset.ground ? ' · walk-on' : ''}`;
    host.append(note);
  }
  host.append(actions());
}

function actions(): HTMLElement {
  const d = document.createElement('div');
  d.className = 'actions';
  const mk = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  };
  d.append(
    mk('Duplicate', duplicateSelection),
    mk('Delete', deleteSelection),
    mk('Flip', () => doc.edit('flip', (w) => {
      for (const i of selected) w.props[i].flip = !w.props[i].flip || undefined;
    })),
  );
  return d;
}

function buildWorldProps() {
  const host = $('worldprops');
  host.replaceChildren();
  const w = doc.world;

  const name = document.createElement('input');
  name.type = 'text';
  name.value = w.name;
  name.addEventListener('change', () => doc.edit('rename', (d) => { d.name = name.value; }));
  host.append(field('name', name));

  const id = document.createElement('input');
  id.type = 'text';
  id.value = w.id;
  id.addEventListener('change', () => doc.edit('id', (d) => { d.id = id.value.trim(); }));
  host.append(field('id', id));

  host.append(
    field('width', numberInput(w.width, 1, (v) => resize2(Math.max(1, Math.round(v)), w.height))),
    field('height', numberInput(w.height, 1, (v) => resize2(w.width, Math.max(1, Math.round(v))))),
    field('cell px', numberInput(w.tileSize, 1, (v) => doc.edit('tileSize', (d) => {
      d.tileSize = Math.max(1, Math.round(v));
    }))),
  );

  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = `${w.props.length} object(s) · tileset "${w.tileset}" · actor "${w.actor}"`
    + ` · spawn ${w.spawn.x},${w.spawn.y}`;
  host.append(note);

  const sq = document.createElement('button');
  sq.textContent = 'Make square';
  sq.addEventListener('click', () => {
    const n = Math.max(w.width, w.height);
    resize2(n, n);
  });
  host.append(sq);
}

function resize2(width: number, height: number) {
  doc.edit('resize', (d) => {
    const r = resizeWorld(d, width, height, material || Object.keys(d.materials)[0]);
    Object.assign(d, r);
  });
  fit();
}

function buildProblems() {
  const host = $('problems');
  host.replaceChildren();
  const lines: string[] = [...validateWorld(doc.world)];
  if (terrainError) lines.push(terrainError);
  for (const p of doc.world.props) {
    if (!atlas.props.get(p.key)) lines.push(`no asset called "${p.key}" — it will not draw`);
  }
  for (const m of atlas.problems) lines.push(m);
  if (!lines.length) {
    const p = document.createElement('p');
    p.className = 'dim';
    p.textContent = 'None.';
    host.append(p);
    return;
  }
  for (const l of [...new Set(lines)].slice(0, 12)) {
    const p = document.createElement('p');
    p.className = 'bad';
    p.textContent = l;
    host.append(p);
  }
}

function updateStatus() {
  const w = doc.world;
  const cell = hoverCell ? `${hoverCell[0]},${hoverCell[1]}` : '—';
  $('status').textContent = `${w.name}  ·  ${w.width}x${w.height} cells @ ${w.tileSize}px`
    + `  ·  ${w.props.length} objects  ·  cursor ${cell}  ·  ${Math.round(cam.zoom * 100)}%`;
  $('zoomlabel').textContent = `${Math.round(cam.zoom * 100)}%`;
  const hints: Record<Tool, string> = {
    select: 'drag to move · shift-click to add · Ctrl/Cmd-D duplicate · Del to remove\narrows nudge a cell, shift-arrows nudge a quarter',
    paint: 'drag to paint · [ and ] change the brush',
    place: libraryKey ? `click to place ${libraryKey}` : 'choose an object on the left',
    spawn: 'click a cell to move where the player starts',
  };
  $('hint').textContent = `${hints[tool]}\nspace or middle-drag to pan · wheel to zoom · F to fit`;
}

/* ───────────────────────── editing ───────────────────────── */

function patch(i: number, change: Partial<WorldProp>) {
  doc.edit('edit prop', (w) => { Object.assign(w.props[i], change); });
}

function deleteSelection() {
  if (!selected.length) return;
  const gone = new Set(selected);
  doc.edit('delete', (w) => { w.props = w.props.filter((_, i) => !gone.has(i)); });
  selected = [];
  refreshChrome();
  requestRender();
}

function duplicateSelection() {
  if (!selected.length) return;
  const copies = selected.map((i) => doc.world.props[i]).filter(Boolean);
  doc.edit('duplicate', (w) => {
    for (const p of copies) w.props.push({ ...p, x: p.x + 1, y: p.y + 1 });
  });
  // Select the copies, so the next drag moves what was just made rather than
  // the original underneath it.
  const n = doc.world.props.length;
  selected = copies.map((_, k) => n - copies.length + k);
  refreshChrome();
  requestRender();
}

function brushCells([cx, cy]: [number, number]): Array<[number, number]> {
  const r = (brush - 1) / 2;
  const out: Array<[number, number]> = [];
  for (let y = cy - r; y <= cy + r; y += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      if (x >= 0 && y >= 0 && x < doc.world.width && y < doc.world.height) out.push([x, y]);
    }
  }
  return out;
}

/**
 * Paint, coalescing a stroke into ONE undo step.
 *
 * `strokeBase` is the world as it was when the pointer went down. Every move
 * event rewrites from that base rather than pushing a new step, so undo after
 * dragging a brush across the map takes back the stroke, not the last cell of
 * it. Anything else makes undo useless for the tool it is most needed for.
 */
let strokeBase: World | null = null;
let strokePainted = new Set<string>();

function paintAt(cell: [number, number]) {
  if (!strokeBase) return;
  for (const [x, y] of brushCells(cell)) strokePainted.add(`${x},${y}`);
  const base = strokeBase;
  const rows = [...base.terrain];
  for (const k of strokePainted) {
    const [x, y] = k.split(',').map(Number);
    rows[y] = rows[y].slice(0, x) + material + rows[y].slice(x + 1);
  }
  doc.world = { ...base, terrain: rows };
  doc.version += 1;
  gridVersion = -1;
  requestRender();
}

function endStroke() {
  if (!strokeBase || !strokePainted.size) { strokeBase = null; return; }
  const painted = doc.world;
  doc.world = strokeBase;
  strokeBase = null;
  strokePainted = new Set();
  doc.edit('paint', (w) => { w.terrain = painted.terrain; });
}

function snapTo([cx, cy]: [number, number]): { x: number; y: number; ox: number; oy: number } {
  return { x: cx, y: cy, ox: 0, oy: 0 };
}

/**
 * Turn a point into a cell and a nudge.
 *
 * The point is where the prop's ANCHOR goes — the middle of its base, since
 * that is what the manifest's origin means — and a prop with no nudge anchors
 * at the bottom centre of its cell. So the cell is the one whose anchor is
 * NEAREST, not the one the pointer happens to be inside, and the nudge is
 * whatever is left over.
 *
 * Deriving the cell from `floor` instead looks equivalent and is not: a click
 * on the line between two rows is inside the lower one, so the prop would be
 * recorded a row down with a nudge of a whole cell back up. Same picture, wrong
 * cell — and the cell is what collision and depth sorting use, so the object
 * would block the wrong ground and sort in front of things it is behind.
 *
 * Normalising this way also keeps every nudge within half a cell, which is what
 * makes `ox`/`oy` readable in the file.
 */
function snapPoint(wx: number, wy: number): { x: number; y: number; ox: number; oy: number } {
  const T = doc.world.tileSize;
  const div = Number($<HTMLSelectElement>('snap').value);
  const fx = wx / T - 0.5;
  const fy = wy / T - 1;
  const x = Math.round(fx);
  const y = Math.round(fy);
  let ox = fx - x;
  let oy = fy - y;
  if (div > 0) {
    ox = Math.round(ox * div) / div;
    oy = Math.round(oy * div) / div;
  }
  return { x, y, ox: round4(ox), oy: round4(oy) };
}

function placeAt(wx: number, wy: number) {
  if (!libraryKey) return;
  const s = snapPoint(wx, wy);
  if (s.x < 0 || s.y < 0 || s.x >= doc.world.width || s.y >= doc.world.height) return;
  doc.edit('place', (w) => {
    w.props.push({
      key: libraryKey,
      x: s.x,
      y: s.y,
      ...(s.ox ? { ox: s.ox } : {}),
      ...(s.oy ? { oy: s.oy } : {}),
    });
  });
  selected = [doc.world.props.length - 1];
  refreshChrome();
  requestRender();
}

/* ───────────────────────── pointer ───────────────────────── */

let drag: null | {
  mode: 'pan' | 'move' | 'paint';
  sx: number; sy: number;
  camx: number; camy: number;
  base?: Array<{ i: number; x: number; y: number; ox: number; oy: number }>;
  moved: boolean;
} = null;
let spaceDown = false;

function cellAt(wx: number, wy: number): [number, number] | null {
  const T = doc.world.tileSize;
  const x = Math.floor(wx / T);
  const y = Math.floor(wy / T);
  if (x < 0 || y < 0 || x >= doc.world.width || y >= doc.world.height) return null;
  return [x, y];
}

function pointerWorld(ev: PointerEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  return toWorld(cam, ev.clientX - r.left, ev.clientY - r.top);
}

function onDown(ev: PointerEvent) {
  // Capture keeps a drag alive when the pointer leaves the canvas. It throws on
  // a synthetic event with no real pointer behind it, which is how the test
  // harness drives a drag, and losing capture is not worth failing over.
  try { canvas.setPointerCapture(ev.pointerId); } catch { /* not capturable */ }
  const [wx, wy] = pointerWorld(ev);
  const panning = ev.button === 1 || ev.button === 2 || spaceDown;

  if (panning) {
    drag = { mode: 'pan', sx: ev.clientX, sy: ev.clientY, camx: cam.x, camy: cam.y, moved: false };
    canvas.classList.add('panning');
    return;
  }
  if (ev.button !== 0) return;

  if (tool === 'paint') {
    strokeBase = cloneWorld(doc.world);
    strokePainted = new Set();
    const c = cellAt(wx, wy);
    if (c) paintAt(c);
    drag = { mode: 'paint', sx: ev.clientX, sy: ev.clientY, camx: cam.x, camy: cam.y, moved: false };
    return;
  }
  if (tool === 'place') { placeAt(wx, wy); return; }
  if (tool === 'spawn') {
    const c = cellAt(wx, wy);
    if (c) doc.edit('spawn', (w) => { w.spawn = { x: c[0], y: c[1] }; });
    return;
  }

  // select
  const hit = pickProp(doc.world, atlas, wx, wy);
  if (hit < 0) {
    if (!ev.shiftKey) selected = [];
    refreshChrome();
    requestRender();
    return;
  }
  if (ev.shiftKey) {
    selected = selected.includes(hit) ? selected.filter((i) => i !== hit) : [...selected, hit];
  } else if (!selected.includes(hit)) {
    selected = [hit];
  }
  drag = {
    mode: 'move',
    sx: ev.clientX,
    sy: ev.clientY,
    camx: cam.x,
    camy: cam.y,
    base: selected.map((i) => ({
      i,
      x: doc.world.props[i].x,
      y: doc.world.props[i].y,
      ox: doc.world.props[i].ox ?? 0,
      oy: doc.world.props[i].oy ?? 0,
    })),
    moved: false,
  };
  refreshChrome();
  requestRender();
}

function onMove(ev: PointerEvent) {
  const [wx, wy] = pointerWorld(ev);
  hoverCell = cellAt(wx, wy);

  if (!drag) { requestRender(); return; }
  drag.moved = true;

  if (drag.mode === 'pan') {
    cam.x = drag.camx - (ev.clientX - drag.sx) / cam.zoom;
    cam.y = drag.camy - (ev.clientY - drag.sy) / cam.zoom;
    requestRender();
    return;
  }
  if (drag.mode === 'paint') {
    if (hoverCell) paintAt(hoverCell);
    return;
  }
  // move
  const T = doc.world.tileSize;
  const div = Number($<HTMLSelectElement>('snap').value);
  let dx = (ev.clientX - drag.sx) / cam.zoom / T;
  let dy = (ev.clientY - drag.sy) / cam.zoom / T;
  if (div > 0) {
    dx = Math.round(dx * div) / div;
    dy = Math.round(dy * div) / div;
  }
  const base = drag.base!;
  /*
   * Live preview without pushing history — the undo step is committed on
   * pointer-up, so a drag is one step rather than sixty.
   *
   * Only the props array is rebuilt. Deep-copying the world here instead would
   * serialise the whole terrain on every pointer event, which is invisible on a
   * 20 x 11 quay and a stutter on a 128 x 128 village — and the terrain cannot
   * change during a drag anyway.
   */
  const next: World = { ...doc.world, props: doc.world.props.slice() };
  for (const b of base) {
    next.props[b.i] = { ...next.props[b.i] };
  }
  for (const b of base) {
    const total = { x: b.x + b.ox + dx, y: b.y + b.oy + dy };
    // The cell is whichever one the prop's anchor is nearest; the remainder
    // becomes the nudge. Rounding the pair together is what keeps a free-snap
    // drag from jumping a cell as the offset crosses a half.
    const cellX = Math.floor(total.x + 0.5);
    const cellY = Math.floor(total.y + 0.5);
    const p = next.props[b.i];
    p.x = Math.max(0, Math.min(next.width - 1, cellX));
    p.y = Math.max(0, Math.min(next.height - 1, cellY));
    p.ox = round4(total.x - p.x);
    p.oy = round4(total.y - p.y);
  }
  doc.world = next;
  doc.version += 1;
  requestRender();
}

const round4 = (v: number) => Math.round(v * 10000) / 10000;

function onUp(ev: PointerEvent) {
  canvas.classList.remove('panning');
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.mode === 'paint') { endStroke(); refreshChrome(); return; }
  if (d.mode === 'move' && d.moved) {
    /*
     * The preview has already been applied straight onto `doc.world` without
     * touching history. To make the whole drag ONE undo step, put the world
     * back the way it was before the drag started and then commit the preview
     * through `edit`, which is the only thing that pushes history.
     */
    const moved = doc.world.props.map((p) => ({ ...p }));
    const before: World = { ...doc.world, props: doc.world.props.slice() };
    for (const b of d.base!) {
      before.props[b.i] = {
        ...before.props[b.i],
        x: b.x,
        y: b.y,
        ox: b.ox || undefined,
        oy: b.oy || undefined,
      };
    }
    doc.world = before;
    doc.edit('move', (w) => { w.props = moved; });
  }
  void ev;
  refreshChrome();
}

/* ───────────────────────── files ───────────────────────── */

function exportJson() {
  const text = worldToJson(doc.world);
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${doc.world.id || 'world'}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  doc.saved = true;
  refreshChrome();
}

function importJson(text: string) {
  const got = worldFromJson(text);
  if ('errors' in got) {
    alert(`That file is not a world this editor can open:\n\n${got.errors.join('\n')}`);
    return;
  }
  doc.replace(got.world);
  selected = [];
  material = Object.keys(doc.world.materials)[0] ?? '';
  buildMaterials();
  gridVersion = -1;
  fit();
}

function newWorld() {
  const answer = prompt('New square map — how many cells across?', '24');
  if (answer === null) return;
  const size = Math.max(4, Math.min(256, Math.round(Number(answer) || 24)));
  /*
   * A new map borrows the quay's tileset, legend and character, because that is
   * the only 64 px set the project has. It is a starting point, not a
   * constraint: the legend is in the file and can be edited, and a world that
   * names a different tileset will load it as long as the manifest has one.
   */
  const src = QUAY_PLACE;
  const fill = Object.entries(src.materials)
    .find(([, m]) => m.walk)?.[0] ?? Object.keys(src.materials)[0];
  doc.replace(emptyWorld({
    id: `village-${size}`,
    name: `New village ${size}x${size}`,
    size,
    tileSize: src.tileSize,
    tileset: src.tileset,
    actor: src.actor,
    materials: JSON.parse(JSON.stringify(src.materials)),
    fill,
    tileIndex: src.tileIndex,
  }));
  selected = [];
  material = fill;
  buildMaterials();
  gridVersion = -1;
  fit();
}

function playtest() {
  // Written straight to the key the game reads; nothing leaves the browser.
  // See PLAYTEST_KEY in src/content/places.ts.
  const w = asWorld({ ...doc.world, id: doc.world.id || 'draft' });
  const problems = validateWorld(w);
  if (problems.length) {
    alert(`This world will not load yet:\n\n${problems.join('\n')}`);
    return;
  }
  doc.flushDraft();
  try {
    localStorage.setItem(PLAYTEST_KEY, worldToJson(w));
  } catch (e) {
    alert(`Could not hand the world to the game: ${(e as Error).message}`);
    return;
  }
  window.open('./index.html?place=draft', 'saltwater-playtest');
}

/* ───────────────────────── wiring ───────────────────────── */

function setTool(t: Tool) {
  tool = t;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#tools button')) {
    b.classList.toggle('on', b.dataset.tool === t);
  }
  $('paintpanel').hidden = t !== 'paint';
  canvas.classList.toggle('painting', t === 'paint' || t === 'place' || t === 'spawn');
  requestRender();
}

function wire() {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#tools button')) {
    b.addEventListener('click', () => setTool(b.dataset.tool as Tool));
  }
  $('new').addEventListener('click', newWorld);
  $('export').addEventListener('click', exportJson);
  $('open').addEventListener('click', () => $<HTMLInputElement>('file').click());
  $<HTMLInputElement>('file').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) importJson(await f.text());
    (e.target as HTMLInputElement).value = '';
  });
  $('play').addEventListener('click', playtest);
  $('undo').addEventListener('click', () => { selected = []; doc.undo(); gridVersion = -1; });
  $('redo').addEventListener('click', () => { selected = []; doc.redo(); gridVersion = -1; });
  $('fit').addEventListener('click', fit);
  $('zoomin').addEventListener('click', () => zoomBy(1.25));
  $('zoomout').addEventListener('click', () => zoomBy(0.8));
  $<HTMLInputElement>('showgrid').addEventListener('change', (e) => {
    overlays.grid = (e.target as HTMLInputElement).checked;
    requestRender();
  });
  $<HTMLInputElement>('showcollision').addEventListener('change', (e) => {
    overlays.collision = (e.target as HTMLInputElement).checked;
    requestRender();
  });
  $<HTMLInputElement>('brush').addEventListener('input', (e) => {
    brush = Number((e.target as HTMLInputElement).value);
    $('brushlabel').textContent = String(brush);
    requestRender();
  });
  $<HTMLInputElement>('search').addEventListener('input', buildLibrary);

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, [e.clientX - r.left, e.clientY - r.top]);
  }, { passive: false });

  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });
  window.addEventListener('beforeunload', () => doc.flushDraft());
}

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;

  if (e.code === 'Space') { spaceDown = true; e.preventDefault(); return; }
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    selected = [];
    gridVersion = -1;
    if (e.shiftKey) doc.redo(); else doc.undo();
    return;
  }
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelection(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); exportJson(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelection(); return; }
  if (e.key === 'Escape') { selected = []; refreshChrome(); requestRender(); return; }
  if (e.key === 'v' || e.key === 'V') { setTool('select'); return; }
  if (e.key === 'b' || e.key === 'B') { setTool('paint'); return; }
  if (e.key === 'p' || e.key === 'P') { setTool('place'); return; }
  if (e.key === 'f' || e.key === 'F') { fit(); return; }
  if (e.key === '[') { brush = Math.max(1, brush - 2); syncBrush(); return; }
  if (e.key === ']') { brush = Math.min(9, brush + 2); syncBrush(); return; }

  const nudge: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  };
  const d = nudge[e.key];
  if (d && selected.length) {
    e.preventDefault();
    const step = e.shiftKey ? 0.25 : 1;
    doc.edit('nudge', (w) => {
      for (const i of selected) {
        const p = w.props[i];
        const tx = p.x + (p.ox ?? 0) + d[0] * step;
        const ty = p.y + (p.oy ?? 0) + d[1] * step;
        p.x = Math.max(0, Math.min(w.width - 1, Math.floor(tx + 0.5)));
        p.y = Math.max(0, Math.min(w.height - 1, Math.floor(ty + 0.5)));
        p.ox = round4(tx - p.x) || undefined;
        p.oy = round4(ty - p.y) || undefined;
      }
    });
  }
}

function syncBrush() {
  $<HTMLInputElement>('brush').value = String(brush);
  $('brushlabel').textContent = String(brush);
  requestRender();
}

boot().catch((e) => {
  document.body.innerHTML = `<pre style="padding:20px;color:#E07A5F">`
    + `The editor could not start.\n\n${(e as Error).stack ?? e}</pre>`;
});
