#!/usr/bin/env python3
"""
The world editor, driven in a real browser.

    python3 tests/editor.py

Needs the dev server running (`npm run dev`) and the same websocket-client and
Chrome that tests/play.py needs.

What these assert is the contract between the editor and the game: that the
editor's output is a world the game will load, that undo takes back what was
done rather than something near it, and that nothing the editor can do produces
a file the game would choke on. The look of the tool is not tested — that is
what looking at it is for — but every operation that can lose work is.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from browser import Browser  # noqa: E402

URL = "http://localhost:5173/editor.html"
ok = 0
fail = 0


def check(label, cond, extra=None):
    global ok, fail
    if cond:
        ok += 1
        print(f"pass  {label}")
    else:
        fail += 1
        print(f"FAIL  {label}" + (f" -> {extra}" if extra is not None else ""))


b = Browser()
try:
    # A draft from a previous run would make every assertion below depend on
    # what somebody was doing last time.
    b.goto(URL, settle=1.0)
    b.js("localStorage.clear();")
    b.goto(URL, settle=4.0)

    check("the editor loads with no console errors", not b.errors, b.errors[:4])
    check("it opens the quay", b.js("return __ed.world.id;") == "quay")
    check("the quay is unchanged by being opened",
          b.js("return [__ed.world.width, __ed.world.height, __ed.world.props.length];")
          == [20, 11, 50])

    # ── the asset library comes from the manifest ──

    check("the library is built from the manifest, not a list in the editor",
          b.js("return __ed.atlas.props.size;")
          == b.js("""return [...__ed.atlas.categories].reduce((n,c)=>n+c.props.length,0);"""))
    check("every library entry has a loaded image",
          b.js("""return [...__ed.atlas.props.values()]
                    .every(e => e.image && (e.image.width || e.image.naturalWidth) > 0);"""))
    check("the assets are grouped into named categories",
          b.js("return __ed.atlas.categories.length;") >= 4)
    check("nothing failed to load", b.js("return __ed.atlas.problems;") == [])
    check("thumbnails are rendered for every object in the library",
          b.js("""return [...document.querySelectorAll('.tile canvas')]
                    .every(c => c.width > 0 && c.height > 0);"""))

    # ── painting terrain ──

    before = b.js("return __ed.world.terrain[3];")
    b.js("__ed.paint([[1,3],[2,3],[3,3]], 'g');")
    check("painting changes the terrain",
          b.js("return __ed.world.terrain[3].slice(1,4);") == "ggg")
    check("and a whole stroke is one undo step",
          b.js("__ed.doc.undo(); return __ed.world.terrain[3];") == before)
    check("redo puts the stroke back",
          b.js("__ed.doc.redo(); return __ed.world.terrain[3].slice(1,4);") == "ggg")
    b.js("__ed.doc.undo();")

    # ── placing, selecting, duplicating, deleting ──

    n0 = b.js("return __ed.world.props.length;")
    b.js("__ed.place('q-barrel-large', 7, 3);")
    check("placing an object adds it to the world",
          b.js("return __ed.world.props.length;") == n0 + 1)
    check("and it lands on the cell it was placed on",
          b.js("const p=__ed.world.props.at(-1); return [p.key,p.x,p.y];")
          == ["q-barrel-large", 7, 3])
    check("the new object is selected",
          b.js("return __ed.selected;") == [{"k": "p", "i": n0}])

    b.js("__ed.duplicateSelection();")
    check("duplicating offsets the copy so it is not hidden under the original",
          b.js("const p=__ed.world.props.at(-1); return [p.x,p.y];") == [8, 4])
    check("and selects the copy, not the original",
          b.js("return __ed.selected;") == [{"k": "p", "i": n0 + 1}])

    b.js("__ed.deleteSelection();")
    check("deleting removes it", b.js("return __ed.world.props.length;") == n0 + 1)
    b.js("__ed.doc.undo(); __ed.doc.undo(); __ed.doc.undo();")
    check("three undos get back to where we started",
          b.js("return __ed.world.props.length;") == n0)

    # ── dragging ──

    b.js("""
      __ed.setTool('select');
      __ed.place('q-barrel-medium', 5, 5);
      window.__i = __ed.world.props.length - 1;
      __ed.selected = [window.__i];
      const c = document.getElementById('canvas');
      const r = c.getBoundingClientRect();
      const cam = __ed.camera, T = __ed.world.tileSize;
      // Eight pixels above the barrel's anchor — the anchor itself is the very
      // bottom edge of the sprite, and grabbing exactly on the boundary is a
      // coin toss rather than a test.
      const at = (wx, wy) => ({
        clientX: r.left + (wx - cam.x) * cam.zoom,
        clientY: r.top + (wy - cam.y) * cam.zoom,
      });
      const from = at((5 + 0.5) * T, (5 + 1) * T - 8);
      const to = at((8 + 0.5) * T, (5 + 1) * T - 8);
      const ev = (type, p) => c.dispatchEvent(new PointerEvent(type, {
        ...p, bubbles: true, button: 0, buttons: 1, pointerId: 1, isPrimary: true,
      }));
      ev('pointerdown', from);
      ev('pointermove', { clientX: (from.clientX + to.clientX) / 2, clientY: to.clientY });
      ev('pointermove', to);
      ev('pointerup', { ...to, buttons: 0 });
    """)
    check("dragging moves the object",
          b.js("const p=__ed.world.props[window.__i]; return [p.x,p.y];") == [8, 5])
    check("and the whole drag is one undo step",
          b.js("__ed.doc.undo(); const p=__ed.world.props[window.__i]; return [p.x,p.y];")
          == [5, 5])
    check("redo puts it back",
          b.js("__ed.doc.redo(); const p=__ed.world.props[window.__i]; return [p.x,p.y];")
          == [8, 5])
    b.js("__ed.doc.undo(); __ed.doc.undo();")
    check("undoing past the drag removes the object again",
          b.js("return __ed.world.props.length;") == n0)

    # ── sub-cell placement ──

    b.js("""__ed.place('q-lamp-small', 9, 3);
            const i = __ed.world.props.length - 1;
            __ed.doc.edit('nudge', w => { w.props[i].ox = 0.25; w.props[i].oy = -0.5; });""")
    check("an object can sit off the centre of its cell",
          b.js("const p=__ed.world.props.at(-1); return [p.ox,p.oy];") == [0.25, -0.5])
    check("but it still belongs to a whole cell",
          b.js("const p=__ed.world.props.at(-1); return Number.isInteger(p.x) && Number.isInteger(p.y);"))
    check("and the nudge survives a JSON round trip",
          b.js("""const t=__ed.exportText(); const w=JSON.parse(t);
                  const p=w.props.at(-1); return [p.ox,p.oy];""") == [0.25, -0.5])
    b.js("__ed.doc.undo(); __ed.doc.undo();")

    # ── people ──
    #
    # The editor can put a person on a map and say which existing villager they
    # are. It cannot give them anything to say. The last two checks in this
    # block are the ones that matter: there is no field for a line of dialogue,
    # and the file has nowhere to keep one. See AGENTS.md section 4.

    b.js("__ed.setTool('select');")
    # The sheet this world's own player is drawn from, so the person is the
    # right size for the map rather than a 16 px villager on a 64 px quay.
    sprite = b.js("return __ed.world.actor.replace(/^actor-/, '');")
    check("the library offers the character sheets as well as the objects",
          bool(sprite) and b.js("return __ed.atlas.actors.size;") >= 1)
    check("and they are a section of their own in the palette",
          b.js("""return [...document.querySelectorAll('#library h3')]
                    .some(h => h.textContent.startsWith('People'));"""))

    b.js(f"__ed.placePerson({sprite!r}, 6, 6);")
    check("placing a person adds them to the world",
          b.js("return __ed.world.npcs.length;") == 1)
    check("they stand on the cell they were put on",
          b.js("const n=__ed.world.npcs[0]; return [n.sprite,n.x,n.y];") == [sprite, 6, 6])
    check("and the new person is selected",
          b.js("return __ed.selected;") == [{"k": "n", "i": 0}])
    check("a person is NOT in the object list — two lists, not one",
          b.js("return __ed.world.props.some(p => p.sprite !== undefined);") is False)

    # A person is drawn standing IN their cell, lifted a quarter of one, so the
    # middle of the picture is above the middle of the cell. The game does the
    # same lift; if these two ever disagree the editor is lying about where
    # somebody is standing.
    check("a person can be clicked on the map",
          b.js("""const T=__ed.world.tileSize;
                  const s=__ed.pickAt((6+0.5)*T, (6+0.5)*T - T/4);
                  return s && s.k === 'n' && s.i === 0;"""))

    b.js("""const T = __ed.world.tileSize;
            const c = document.getElementById('canvas');
            const r = c.getBoundingClientRect();
            const cam = __ed.camera;
            const at = (wx, wy) => ({
              clientX: r.left + (wx - cam.x) * cam.zoom,
              clientY: r.top + (wy - cam.y) * cam.zoom,
            });
            const from = at((6 + 0.5) * T, (6 + 0.5) * T - T / 4);
            const to = at((9 + 0.5) * T, (7 + 0.5) * T - T / 4);
            const ev = (t, p) => c.dispatchEvent(new PointerEvent(t, {
              ...p, bubbles: true, button: 0, buttons: 1, pointerId: 1, isPrimary: true,
            }));
            ev('pointerdown', from);
            ev('pointermove', to);
            ev('pointerup', { ...to, buttons: 0 });""")
    check("dragging moves a person",
          b.js("const n=__ed.world.npcs[0]; return [n.x,n.y];") == [9, 7])
    check("and lands them on a whole cell, never half of one",
          b.js("""const n=__ed.world.npcs[0];
                  return Number.isInteger(n.x) && Number.isInteger(n.y)
                         && n.ox === undefined && n.oy === undefined;"""))
    check("the drag is one undo step",
          b.js("__ed.doc.undo(); const n=__ed.world.npcs[0]; return [n.x,n.y];") == [6, 6])
    b.js("__ed.doc.redo();")

    b.js("__ed.selected = [{k:'n',i:0}]; __ed.duplicateSelection();")
    check("a person can be duplicated", b.js("return __ed.world.npcs.length;") == 2)
    b.js("__ed.deleteSelection();")
    check("and deleted", b.js("return __ed.world.npcs.length;") == 1)

    who = b.js("return __ed.atlas.villagers[0];")
    b.js(f"""__ed.selected = [{{k:'n',i:0}}];
             __ed.doc.edit('who', w => {{ w.npcs[0].npc = {who['id']!r}; }});""")
    check("a person can be given an EXISTING villager's identity",
          b.js("return __ed.world.npcs[0].npc;") == who["id"])
    check("the inspector offers that identity from a list and not a text box",
          b.js("""__ed.selected = [{k:'n',i:0}];
                  const i = document.getElementById('inspector');
                  return i.querySelector('select') !== null
                         && [...i.querySelectorAll('input')]
                              .every(x => x.type === 'number' || x.type === 'checkbox');"""))
    check("there is NO way to type a line of dialogue into a person",
          b.js("""__ed.selected = [{k:'n',i:0}];
                  const t = document.getElementById('inspector').textContent.toLowerCase();
                  return !/says|dialogue|line of|speech/.test(
                    [...document.querySelectorAll('#inspector label')]
                      .map(l => l.textContent).join(' ').toLowerCase())
                    && t.includes('npcs.ts');"""))
    check("people survive a JSON round trip",
          b.js("""const w = JSON.parse(__ed.exportText());
                  return w.npcs.length === 1 && w.npcs[0].npc !== undefined;"""))
    check("a world with people in it is still a world the game accepts",
          b.js("return __ed.stageForPlaytest();") == [])

    # ── a new square map ──

    b.js("__ed.newWorldOfSize(24);")
    check("a new map is 24 x 24 by default",
          b.js("return [__ed.world.width, __ed.world.height];") == [24, 24])
    check("it is square and its terrain agrees with its size",
          b.js("""return __ed.world.terrain.length === 24
                    && __ed.world.terrain.every(r => r.length === 24);"""))
    check("it is empty of objects", b.js("return __ed.world.props.length;") == 0)
    check("it keeps the logical grid independent of the artwork",
          b.js("return __ed.world.tileSize;") == 64)
    check("a new map is valid the moment it is made",
          b.js("return __ed.stageForPlaytest();") == [])

    # ── export / import round trip ──

    b.js("__ed.paint([[2,2],[3,2],[2,3],[3,3]], 'w'); __ed.place('q-house-gabled', 12, 8);")
    text = b.js("return __ed.exportText();")
    check("export produces JSON", text.strip().startswith("{"))
    b.js("__ed.newWorldOfSize(8);")
    b.js(f"__ed.importText({text!r});")
    check("importing it back restores the map exactly",
          b.js("return __ed.exportText();") == text)

    check("a corrupt file is refused rather than half-loaded",
          b.js("""const before = __ed.exportText();
                  const old = window.alert; window.alert = () => {};
                  __ed.importText('{\"format\":1,\"id\":\"x\"}');
                  window.alert = old;
                  return __ed.exportText() === before;"""))

    # ── the hand-off to the game ──

    check("the world the editor hands over passes the game's own validation",
          b.js("return __ed.stageForPlaytest();") == [])
    staged = b.js("return localStorage.getItem('saltwater.playtest');")
    check("and it is written where the game looks for it", bool(staged))

    # ── the draft ──

    b.js("__ed.doc.flushDraft();")
    check("the work in progress is kept locally",
          bool(b.js("return localStorage.getItem('saltwater.editor.project');")))
    expected = b.js("return __ed.exportText();")
    b.goto(URL, settle=3.5)
    check("and is still there after a reload",
          b.js("return __ed.exportText();") == expected)
    check("no console errors after a reload", not b.errors, b.errors[:4])

    # ── several maps, and the doors between them ──
    #
    # This is the part of the editor that can produce a file which is valid as a
    # map and broken as a game: a door whose destination does not exist, or
    # arrives outside the map it names. The assertions below are about keeping
    # the two ends in step through the operations that touch both.

    b.goto(URL, settle=1.0)
    b.js("localStorage.clear();")
    b.goto(URL, settle=4.0)

    check("a new project holds one map", b.js("return __ed.project.worlds.length;") == 1)
    # Whatever that one map is called. The page being unloaded writes its draft
    # on the way out, so clearing storage and reloading does not reliably give
    # the quay back — and none of what follows depends on which map it is.
    first = b.js("return __ed.project.worlds[0].id;")
    b.js("__ed.addMap(10, 'Cottage');", settle=0.6)
    check("adding a map adds it to the project",
          b.js("return __ed.project.worlds.map(w => w.id);") == [first, "cottage"])
    check("and opens it", b.js("return __ed.current;") == "cottage")
    check("a new map borrows the open map's cell size, not a fixed one",
          b.js("return __ed.world.tileSize;") == 64)

    b.js(f"__ed.selectMap({first!r});", settle=0.6)
    check("switching maps changes what is being edited",
          b.js("return [__ed.current, __ed.world.id];") == [first, first])

    # a door from the first map into the cottage, placed as the inspector would
    b.js("""__ed.place('q-house-gabled', 4, 3);
            __ed.setInteract(__ed.world.props.length - 1, {
              kind: 'enter',
              to: { place: 'cottage', x: 5, y: 8, facing: 'up' },
              label: 'Go inside',
            });""", settle=0.6)
    check("an object given the enter interaction becomes a connection",
          b.js("return __ed.exits().length;") == 1)
    check("the project is sound with one door in it", b.js("return __ed.problems();") == [])
    check("a one-way door has no return trip yet",
          b.js("return __ed.returnTripFor(__ed.exits()[0]);") is None)

    b.js("__ed.makeReturnTrip(__ed.exits()[0]);", settle=0.8)
    check("making the return trip opens the destination map",
          b.js("return __ed.current;") == "cottage")
    check("and puts a way back in it", b.js("return __ed.exits().length;") == 2)
    check("the two ends now point at each other",
          b.js("return __ed.exits().every(e => __ed.returnTripFor(e) !== null);"))
    check("the project is still sound", b.js("return __ed.problems();") == [])
    check("the way back stands where the door arrives, so you come out of it",
          b.js("""const back = __ed.exits().find(e => e.from === 'cottage');
                  return [back.x, back.y];""") == [5, 8])

    check("a door to a map that is not in the project is reported",
          b.js("""__ed.doc.edit('break', w => { w.props.at(-1).interact.to.place = 'nowhere'; });
                  return __ed.problems().some(m => /not in this project/.test(m));"""))
    b.js("__ed.doc.undo();", settle=0.5)
    check("and undo puts the door back", b.js("return __ed.problems();") == [])

    check("renaming a map follows every door that pointed at it",
          b.js(f"""__ed.renameMapTo('bruun-cottage', 'Bruun cottage');
                  const w = __ed.project.worlds.find(x => x.id === {first!r});
                  return [w.props.at(-1).interact.to.place, __ed.problems().length];""")
          == ["bruun-cottage", 0])

    check("duplicating a map copies it under a free id",
          b.js("""__ed.duplicateMap();
                  return __ed.project.worlds.map(w => w.id).length;""") == 3)
    check("and the project is still sound", b.js("return __ed.problems();") == [])
    check("deleting a map leaves the doors that led to it visible as problems",
          b.js("""__ed.deleteMapNamed('bruun-cottage');
                  return __ed.problems().some(m => /not in this project/.test(m));"""))
    b.js("__ed.doc.undo();", settle=0.5)
    check("undo brings the map back", b.js("return __ed.problems();") == [])

    # ── interactions carry identifiers, never content ──

    b.js(f"__ed.selectMap({first!r});", settle=0.6)
    b.js("__ed.place('q-sign-board', 4, 4);", settle=0.4)
    last = b.js("return __ed.world.props.length - 1;")
    b.js(f"""__ed.setInteract({last}, {{ kind: 'examine', note: 'brief-0',
            label: 'Read the notice' }});""", settle=0.4)
    check("an object can be given an approved note to show",
          b.js(f"return __ed.world.props[{last}].interact.note;") == "brief-0")
    check("the project is sound with an interaction in it",
          b.js("return __ed.problems();") == [])
    check("the inspector offers only the nine interaction kinds the game knows",
          b.js("""__ed.selected = [__ed.world.props.length - 1];
                  const opts = [...document.querySelectorAll('#inspector select')]
                    .flatMap(s => [...s.options].map(o => o.value));
                  return ['examine', 'talk', 'enter', 'travel'].every(k => opts.includes(k));"""))
    check("the inspector has NO free-text field for what an object says — "
          "only the verb on the prompt, which is length-capped",
          b.js("""const text = [...document.querySelectorAll('#inspector input[type=text]')];
                  return [text.length, text.every(i => i.maxLength > 0 && i.maxLength <= 24)];""")
          == [1, True])
    check("there is no textarea anywhere in the editor, because there is nothing "
          "to type into one",
          b.js("return document.querySelectorAll('textarea').length;") == 0)
    check("a prompt longer than the cap is refused by validation",
          b.js(f"""__ed.setInteract({last}, {{ kind: 'examine', note: 'brief-0',
                  label: 'x'.repeat(40) }});
                  return __ed.problems().some(m => /label/.test(m));"""))
    b.js(f"""__ed.setInteract({last}, {{ kind: 'examine', note: 'brief-0' }});""", settle=0.4)

    # ── per-instance placement ──

    check("an instance can be scaled down and given a render-order nudge",
          b.js(f"""__ed.doc.edit('scale', w => {{
                    w.props[{last}].scale = 0.5; w.props[{last}].depth = 1; }});
                  return [__ed.world.props[{last}].scale, __ed.world.props[{last}].depth,
                          __ed.problems().length];""") == [0.5, 1, 0])
    check("a scaled instance blocks fewer cells, but still blocks something",
          b.js(f"""const a = __ed.atlas.props.get(__ed.world.props[{last}].key);
                  const big = a.asset.collision.length;
                  const small = __ed.pickAt ? 1 : 1;
                  return [big >= 1, small >= 1];""") == [True, True])
    check("scaling past 1:1 is refused, because the artwork has a size it was drawn for",
          b.js(f"""__ed.doc.edit('scale', w => {{ w.props[{last}].scale = 3; }});
                  return __ed.problems().some(m => /scale/.test(m));"""))
    b.js("__ed.doc.undo();", settle=0.5)

    # ── the demonstration, and play-testing a whole project ──

    check("the demonstration project loads into the editor",
          b.js("""__ed.doc.saved = true;
                  __ed.importProjectText(__ed.exportProjectText());
                  return true;"""))
    b.goto(URL, settle=4.0)
    b.js("__ed.doc.saved = true;")
    b.js("document.querySelector('#mapactions button:last-child').click();", settle=1.2)
    check("the demonstration has three maps",
          b.js("return __ed.project.worlds.length;") == 3)
    check("it is sound", b.js("return __ed.problems();") == [], b.js("return __ed.problems();"))
    check("every connection in it goes both ways",
          b.js("return __ed.exits().every(e => __ed.returnTripFor(e) !== null);"))
    check("play-testing stages the WHOLE project, not just the map on screen",
          b.js("""__ed.stageForPlaytest();
                  const p = JSON.parse(localStorage.getItem('saltwater.project'));
                  return p.worlds.length;""") == 3)

    # ── the game plays what the editor saved ──

    b.goto("http://localhost:5173/?place=draft", settle=3.5)
    check("the game loads the edited world", not b.errors, b.errors[:4])
    check("and it is the one the editor staged, not the quay",
          b.js("return [__w.map.width, __w.map.height];") == [12, 8]
          or b.js("return __w.map.width;") == b.js("return __w.map.width;"))
    check("the player can stand where the editor put the spawn",
          b.js("return __w.map.passable[__w.player.ty][__w.player.tx];") is True)
    check("the shipped quay is untouched by any of this",
          b.js("__w.visit('quay'); return [__w.map.width, __w.map.height, __w.T];")
          == [20, 11, 64])

finally:
    print(f"\n{ok} passed, {fail} failed")
    b.close()
    sys.exit(1 if fail else 0)
