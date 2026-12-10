import sys, time
sys.path.insert(0, str(__import__('pathlib').Path(__file__).parent))
from browser import Browser
b = Browser(1280, 800)
ok=fail=0
def check(label, cond, extra=None):
    global ok, fail
    if cond: ok+=1; print("pass ", label)
    else: fail+=1; print("FAIL ", label, "" if extra is None else f"-> {extra}")
try:
    b.goto("http://localhost:5173/", settle=4.0)
    check("no console errors on load", not b.errors, b.errors[:1])
    check("the village loaded", b.js("return document.querySelector('#hud-place').textContent;")=="Saltvik")
    check("the clock is running", b.js("return /^\\d\\d:\\d\\d$/.test(document.querySelector('#hud-clock').textContent);"))
    check("the case opens by itself", b.js("return !document.querySelector('#brief').hidden;"))
    check("only one panel is on screen",
          b.js("return [...document.querySelectorAll('.panel')].filter(p=>!p.hidden).length;")==1,
          b.js("return [...document.querySelectorAll('.panel')].filter(p=>!p.hidden).map(p=>p.id);"))
    b.js("document.querySelector('#brief .panel-close').click();", settle=0.4)
    check("closing it leaves the village clear",
          b.js("return [...document.querySelectorAll('.panel')].filter(p=>!p.hidden).length;")==0)
    b.shot("p1-village.png")

    # the portable laboratory
    b.js("document.querySelector('#btn-lab').click();", settle=0.6)
    check("the laboratory opens", b.js("return !document.querySelector('#lab').hidden;"))
    txt = b.js("return document.querySelector('#lab-body').innerText;") or ""
    check("it shows the variant as real text", "g.117480096T>C" in txt, txt[:120])
    check("it shows the ClinVar accession", "VCV000053622" in txt)
    check("the sequence values are selectable text, not canvas",
          b.js("return document.querySelectorAll('#lab-body code').length;")>=5)
    check("it links out to the archives rather than analysing",
          b.js("return [...document.querySelectorAll('#lab-body a')].map(a=>a.hostname).join(',');").count('.')>=3)
    check("every outbound link opens in a new tab",
          b.js("return [...document.querySelectorAll('#lab-body a')].every(a=>a.target==='_blank');"))
    b.shot("p2-lab.png")
    b.js("document.querySelector('#lab .panel-close').click();", settle=0.3)

    # the notebook: a wrong answer is rejected and NOT corrected
    b.js("document.querySelector('#btn-notebook').click();", settle=0.6)
    check("the notebook opens with three findings",
          b.js("return document.querySelectorAll('#nb-body .finding').length;")==3)
    b.js("""const i=document.querySelector('#fi-codon-from'); i.value='GGG';
            i.parentElement.querySelector('button').click();""", settle=0.8)
    st = b.js("return document.querySelector('[data-finding=codon-from] .status').textContent;") or ""
    check("a wrong codon is rejected", "Not that" in st, st)
    check("and the right answer is not given away", "ATG" not in b.js("return document.querySelector('#nb-body').innerText;"))
    b.js("""const i=document.querySelector('#fi-codon-from'); i.value="5'-atg-3'";
            i.parentElement.querySelector('button').click();""", settle=0.8)
    check("a correctly-formatted answer in an awkward form is accepted",
          b.js("return document.querySelector('[data-finding=codon-from]').classList.contains('is-solved');"))
    b.js("""const i=document.querySelector('#fi-exon'); i.value='exon 1 of 27';
            i.parentElement.querySelector('button').click();""", settle=0.8)
    check("'exon 1 of 27' is accepted",
          b.js("return document.querySelector('[data-finding=exon]').classList.contains('is-solved');"))
    check("free prose is recorded, not marked",
          b.js("return !!document.querySelector('#nb-free');"))
    # What a solved finding says is sealed under its answer and opened only
    # once it has been typed. Its plain text is not in this repository, so the
    # test checks that SOMETHING opened rather than what it says.
    check("a solved finding opens its sealed text",
          len(b.js("return document.querySelector('[data-finding=exon] .status').textContent;") or "") > 20,
          b.js("return document.querySelector('[data-finding=exon] .status').textContent;"))
    check("the conclusion stays shut while a finding is open",
          b.js("return document.querySelector('#nb-body .conclusion').hidden;"))
    # The third answer is found the way a stubborn student would find it, by
    # trying every codon, so that it is not written into this file either.
    b.js("""return (async () => { const B='ACGT';
            for (const a of B) for (const c of B) for (const g of B) {
              const row=document.querySelector('[data-finding=codon-to]');
              if (row.classList.contains('is-solved')) return;
              const i=row.querySelector('input'); i.value=a+c+g;
              row.querySelector('button').click();
              await new Promise(r=>setTimeout(r,25));
            } })();""", settle=1.0)
    check("and once every finding is in, the conclusion opens",
          not b.js("return document.querySelector('#nb-body .conclusion').hidden;")
          and len(b.js("return document.querySelector('#nb-body .conclusion').innerText;") or "") > 80)
    b.shot("p3-notebook.png")
    b.js("document.querySelector('#notebook .panel-close').click();", settle=0.3)

    # walking and talking
    before = b.js("return __w.player.tx;")
    for _ in range(14):
        b.send("Input.dispatchKeyEvent", type="keyDown", key="ArrowLeft", code="ArrowLeft", windowsVirtualKeyCode=37)
        b.pump(0.12)
    b.send("Input.dispatchKeyEvent", type="keyUp", key="ArrowLeft", code="ArrowLeft", windowsVirtualKeyCode=37)
    b.pump(0.5)
    check("arrow keys walk the investigator", b.js("return __w.player.tx;") < before,
          [before, b.js("return __w.player.tx;")])
    check("and the village blocks where it should",
          b.js("return __w.map.passable[__w.player.ty][__w.player.tx];") is True)

    b.js("__w.teleport(18,20); __w.face('up');", settle=0.6)
    b.shot("p4-walk.png")

    # How a person moves. The stiff walk was mostly artwork, but two engine
    # faults went with it: everybody set off in a new direction in the same
    # frame they turned, and every villager walked at exactly the same speed.
    turn = b.js("""
      let spot = null;
      for (let y = 1; y < __w.map.height - 1 && !spot; y += 1) {
        for (let x = 2; x < __w.map.width; x += 1) {
          const free = (cx, cy) => __w.map.passable[cy][cx]
            && !__w.npcs.some((n) => n.tx === cx && n.ty === cy);
          if (free(x, y) && free(x - 1, y)) { spot = [x, y]; break; }
        }
      }
      __w.teleport(spot[0], spot[1]); __w.face('down');
      const first = __w.go(__w.player, 'left');
      return [first, __w.player.dir, __w.player.tx === spot[0],
              __w.go(__w.player, 'left'), spot];
    """)
    check("the first press in a new direction turns on the spot",
          turn[:3] == ["turned", "left", True], turn)
    check("and a second press mid-turn does not jump the gun", turn[3] == "blocked", turn)
    b.pump(0.4)
    check("then the step follows",
          b.js("return __w.go(__w.player, 'left');") == "moved")
    b.pump(0.4)
    check("and it is one cell, as it always was",
          b.js("return __w.player.tx;") == turn[4][0] - 1,
          [b.js("return __w.player.tx;"), turn[4]])

    check("villagers do not all walk at the same pace",
          b.js("return new Set(__w.npcs.map(n => n.pace)).size;") > 1,
          b.js("return __w.npcs.map(n => Math.round(n.pace * 100));"))
    check("but the player's pace is exactly one, so the controls never drift",
          b.js("return __w.player.pace;") == 1)

    # depth: a tree's canopy and its trunk sort at the trunk's row, so the player
    # walks behind the tree from above and in front of it from below
    check("tall things sort by where they stand, not where they are drawn",
          b.js("""const o=__w.map.objects, T=__w.map.height;
                 let canopy=null;
                 for (let y=0;y<T;y++) for (let x=0;x<__w.map.width;x++)
                   if (o[y][x].anchor===1 && o[y][x].animate==='tree') canopy=[x,y];
                 if(!canopy) return 'no tree found';
                 const [x,y]=canopy;
                 return o[y][x].anchor===1 && o[y+1][x].anchor===0;""") is True)
    check("and the canopy is walkable so you can stand behind it",
          b.js("return __w.map.objects.some(r=>r.some(c=>c.animate==='tree'&&c.walk));"))

    # night
    b.js("__w.clock.minutes = 22*60;", settle=1.0)
    check("windows and lamps light up after dark",
          b.js("return __w.nightTiles.every(t=>t.img.frame.name==t.night);"),
          b.js("return __w.nightTiles.slice(0,3).map(t=>[t.img.frame.name,t.night]);"))
    check("and the light they throw is drawn over the darkness, not under it",
          b.js("return __w.glows.length>0 && __w.glows.every(g=>g.depth>__w.nightLayer.depth && g.alpha>0.4);"))
    b.shot("p5-night.png")
    b.js("__w.clock.minutes = 12*60;", settle=1.0)
    check("and go out again at midday",
          b.js("return __w.nightTiles.every(t=>t.img.frame.name==t.day) && __w.glows.every(g=>g.alpha===0);"))

    # going indoors and out again
    # Derived from the building data rather than hard-coded, so moving a house in
    # src/content/buildings.ts does not break the test that proves you can enter it.
    tavern = b.js("return Object.keys(__w.doors).find(k=>__w.doors[k]==='tavern').split(',').map(Number);")
    b.js(f"__w.teleport({tavern[0]},{tavern[1]}); __w.face('down');", settle=0.3)
    b.send("Input.dispatchKeyEvent", type="keyDown", key="e", code="KeyE", windowsVirtualKeyCode=69)
    b.send("Input.dispatchKeyEvent", type="keyUp", key="e", code="KeyE", windowsVirtualKeyCode=69)
    b.pump(1.4)
    check("a door leads into the building it belongs to",
          b.js("return document.querySelector('#hud-place').textContent;")=="The tavern",
          b.js("return document.querySelector('#hud-place').textContent;"))
    # Sprites live outside the layer containers, so loading a place has to destroy
    # them by hand. It did not, and every trip through a door left the street's
    # villagers — and a second copy of the player — standing in the room.
    check("and the village's people do not come inside with you",
          b.js("return __w.children.list.filter(o=>o.type==='Sprite').length;")
          == 1 + b.js("return __w.npcs.length;"),
          b.js("return __w.children.list.filter(o=>o.type==='Sprite').length;"))
    b.shot("p6-interior.png")

    # Getting out again. A village door is an object; a room's way out is painted on
    # the ground, and the lookup used to stop at the object layer — so a building
    # could be entered and never left.
    b.js("__w.teleport(__w.map.width>>1, __w.map.height-1);", settle=0.3)
    b.send("Input.dispatchKeyEvent", type="keyDown", key="e", code="KeyE", windowsVirtualKeyCode=69)
    b.send("Input.dispatchKeyEvent", type="keyUp", key="e", code="KeyE", windowsVirtualKeyCode=69)
    b.pump(1.4)
    check("and you can walk back out of it",
          b.js("return document.querySelector('#hud-place').textContent;")=="Saltvik",
          b.js("return document.querySelector('#hud-place').textContent;"))
    check("coming out puts you back at the door you went in by",
          b.js("return [__w.player.tx, __w.player.ty];")==[tavern[0], tavern[1]+1],
          b.js("return [__w.player.tx, __w.player.ty];"))

    # Talking. The dialogue box said "Press E again for more" while E did
    # nothing at all with a panel open; clicking somebody walked you over and
    # stopped; and a villager could wander onto the player's own tile.
    def key(k, code, vk):
        b.send("Input.dispatchKeyEvent", type="keyDown", key=k, code=code, windowsVirtualKeyCode=vk)
        b.send("Input.dispatchKeyEvent", type="keyUp", key=k, code=code, windowsVirtualKeyCode=vk)
        b.pump(0.4)
    b.js("""const m=__w.npcs.find(n=>n.npc&&n.npc.id==='midwife'); m.wait=1e9;
            __w.teleport(m.tx, m.ty-1); __w.face('down');""", settle=0.4)
    key("e", "KeyE", 69)
    first = b.js("return document.querySelector('#dlg-text').textContent;")
    key("e", "KeyE", 69)
    second = b.js("return document.querySelector('#dlg-text').textContent;")
    check("E with somebody speaking gives their next line",
          first != second and b.js("return !document.querySelector('#dialogue').hidden;"), [first, second])
    for _ in range(12):
        if b.js("return document.querySelector('#dlg-more').hidden;"): break
        key("e", "KeyE", 69)
    key("e", "KeyE", 69)
    b.pump(0.4)
    check("and after the last line E closes the box, and does not reopen it",
          b.js("return document.querySelector('#dialogue').hidden;"))
    key("l", "KeyL", 76)
    opened = b.js("return !document.querySelector('#lab').hidden;")
    key("l", "KeyL", 76)
    check("the key that opens the laboratory closes it",
          opened and b.js("return document.querySelector('#lab').hidden;"))
    b.js("""const c=__w.npcs.find(n=>n.npc&&n.npc.id==='child'); c.wait=1e9;
            __w.teleport(c.tx, c.ty-3);""", settle=1.2)
    at = b.js("""const n=__w.npcs.find(n=>n.npc&&n.npc.id==='child'), cam=__w.cameras.main, T=__w.T;
                 return [(n.tx*T+T/2-cam.worldView.x)*cam.zoom, (n.ty*T+T/2-cam.worldView.y)*cam.zoom];""")
    for t in ("mousePressed", "mouseReleased"):
        b.send("Input.dispatchMouseEvent", type=t, x=at[0], y=at[1], button="left", clickCount=1)
    b.pump(3.0)
    check("clicking somebody walks over AND starts the conversation",
          b.js("return !document.querySelector('#dialogue').hidden;")
          and b.js("return document.querySelector('#dlg-name').textContent;") == "Grete",
          b.js("return [__w.player.tx,__w.player.ty,document.querySelector('#dlg-name').textContent];"))
    b.js("document.querySelector('#dialogue .panel-close').click();", settle=0.3)
    b.js("for (const n of __w.npcs) n.wait = 0;", settle=0.1)
    b.pump(4.0)
    check("nobody ever stands on the player's tile",
          not b.js("return __w.npcs.some(n=>n.tx===__w.player.tx&&n.ty===__w.player.ty);"))

    # Tab inside a panel moves between its fields, as it does on any page; it
    # used to be taken by the overview toggle and the camera moved behind it.
    b.js("document.querySelector('#btn-notebook').click();", settle=0.5)
    b.js("document.querySelector('#fi-codon-from').focus();", settle=0.1)
    view = b.js("return __w.view;")
    key("Tab", "Tab", 9)
    check("Tab in the notebook moves the focus, not the camera",
          b.js("return document.activeElement.id;") != "fi-codon-from" and b.js("return __w.view;") == view,
          [b.js("return document.activeElement.id;"), view, b.js("return __w.view;")])
    b.js("document.querySelector('#notebook .panel-close').click();", settle=0.3)

    # the two camera distances
    explore = b.js("return __w.cameras.main.zoom;")
    b.js("__w.setView('overview');", settle=0.6)
    over = b.js("return __w.cameras.main.zoom;")
    check("overview shows the whole village", over < explore and over >= 1, [explore, over])
    check("and the whole of it is on screen",
          b.js("""const c=__w.cameras.main;
                 return __w.map.width*16 <= c.width/c.zoom && __w.map.height*16 <= c.height/c.zoom;"""))
    check("both distances are whole numbers, so nothing is resampled",
          float(explore).is_integer() and float(over).is_integer(), [explore, over])
    b.shot("p7-overview.png")
    b.js("__w.setView('explore');", settle=0.6)
    check("and it goes back", b.js("return __w.cameras.main.zoom;")==explore)

    # the zoom ladder
    #
    # Explore used to be derived from a pixel budget written when every map was
    # 16 px to the cell, so the 64 px quay opened three times too close. The
    # reference frame is now a number of CELLS, and + and - step a ladder of
    # clean zooms. Clean, because a fractional one resamples every tile.
    def zoom():
        return b.js("return __w.cameras.main.zoom;")

    def cells():
        return b.js("""const c=__w.cameras.main;
                       return [Math.round(c.width/(c.zoom*__w.T)),
                               Math.round(c.height/(c.zoom*__w.T))];""")

    wide = cells()
    check("explore frames a sane number of CELLS, whatever the cell size is",
          16 <= wide[0] <= 48 and 9 <= wide[1] <= 28, wide)
    b.js("__w.stepZoom(1);", settle=0.4)
    closer = zoom()
    check("+ zooms in", closer > explore, [explore, closer])
    b.js("__w.stepZoom(-1); __w.stepZoom(-1);", settle=0.4)
    check("- zooms out", zoom() < explore, [explore, zoom()])
    check("every rung of the ladder leaves the pixels unresampled",
          b.js("""const z=__w.cameras.main.zoom;
                  return z >= 1 ? Number.isInteger(z) : Number.isInteger(1/z);"""),
          zoom())
    b.js("__w.resetZoom();", settle=0.4)
    check("and 0 puts it back where it started", zoom()==explore, [explore, zoom()])


    # Every building is drawn from its own kit, so no two share a wall tile. This is
    # the assertion that stops the village sliding back into a terrace of clones.
    shared = b.js("""
      const used = __w.buildings.map(bl => {
        const s = new Set();
        for (let dy = 0; dy < 3 + bl.storeys; dy++)
          for (let dx = 0; dx < bl.w; dx++)
            s.add(__w.map.objects[bl.y+dy][bl.x+dx].index);
        return [bl.id, s];
      });
      const clashes = [];
      for (let i = 0; i < used.length; i++)
        for (let j = i+1; j < used.length; j++)
          if ([...used[i][1]].some(v => used[j][1].has(v)))
            clashes.push(used[i][0] + '/' + used[j][0]);
      return clashes;""")
    check("no two buildings are made of the same tiles", shared == [], shared)
    check("and there are six of them", b.js("return __w.buildings.length;")==6)

    # Every building, entered and left. A single unknown character in one room's
    # character art throws inside loadPlace, after the old sprites are destroyed —
    # which leaves the game in a state where nothing else works either. Checking one
    # room does not catch it; checking all six does.
    rooms = b.js("return Object.values(__w.doors);")
    for rid in rooms:
        where = b.js(f"return Object.keys(__w.doors).find(k=>__w.doors[k]==='{rid}').split(',').map(Number);")
        b.js(f"__w.teleport({where[0]},{where[1]}); __w.face('down');", settle=0.3)
        b.send("Input.dispatchKeyEvent", type="keyDown", key="e", code="KeyE", windowsVirtualKeyCode=69)
        b.send("Input.dispatchKeyEvent", type="keyUp", key="e", code="KeyE", windowsVirtualKeyCode=69)
        b.pump(1.2)
        inside = b.js("return __w.place;")
        check(f"{rid} can be entered", inside == rid, inside)
        b.js("__w.teleport(__w.map.width>>1, __w.map.height-1);", settle=0.2)
        b.send("Input.dispatchKeyEvent", type="keyDown", key="e", code="KeyE", windowsVirtualKeyCode=69)
        b.send("Input.dispatchKeyEvent", type="keyUp", key="e", code="KeyE", windowsVirtualKeyCode=69)
        b.pump(1.2)
        check(f"{rid} can be left", b.js("return __w.place;") == 'village')
    check("no errors after touring the village", not b.errors, b.errors[:2])

    # weather is a front that passes, not a filter left switched on
    check("the weather can be dry",
          b.js("""const w=__w.weather; w.rainTarget=0; w.rain=0; w.fogTarget=0.2; w.fog=0.2;
                 return w.describe();""")=="clear")
    check("and it can rain",
          b.js("const w=__w.weather; w.rain=0.9; return w.describe();")=="rain")
    check("and it can fog in",
          b.js("const w=__w.weather; w.rain=0; w.fog=0.8; return w.describe();")=="fog")

    # sound: synthesised, muted by a control, remembered
    check("there is a sound control", b.js("return !!document.querySelector('#btn-sound');"))
    b.js("document.querySelector('#btn-sound').click();", settle=0.3)
    check("turning it off is remembered",
          b.js("return localStorage.getItem('saltwater.audio.v1');")=="off")
    b.js("document.querySelector('#btn-sound').click();", settle=0.3)

    check("no console errors after playing", not b.errors, b.errors[:2])

    # ── the harbour prototype ──
    # A separate place at a different resolution. It must not need any of the above
    # to change, which is the whole claim the asset manifest makes.
    b.goto("http://localhost:5173/?place=harbour", settle=3.5)
    check("the harbour loads with no console errors", not b.errors, b.errors[:2])
    check("it says where you are",
          b.js("return document.querySelector('#hud-place').textContent;")=="Saltvik harbour")
    check("it draws at 32 pixels to the tile", b.js("return __w.T;")==32)
    check("and the village is still 16",
          b.js("__w.visit('village'); return __w.T;")==16)
    b.js("__w.visit('harbour');", settle=1.2)
    check("the camera distance is still a whole number",
          b.js("return Number.isInteger(__w.cameras.main.zoom);"),
          b.js("return __w.cameras.main.zoom;"))
    check("the whole harbour is on screen in overview",
          b.js("""__w.setView('overview');
                 const c=__w.cameras.main;
                 return __w.map.width*__w.T*c.zoom <= c.width+1
                     && __w.map.height*__w.T*c.zoom <= c.height+1;"""))
    b.js("__w.setView('explore');", settle=0.6)
    check("the sea is not one repeated tile",
          b.js("""const g=__w.map.ground; const s=new Set();
                 for (const r of g) for (const c of r) if (!c.walk) s.add(c.index);
                 return s.size;""")>=3)
    check("the pier can be walked out on",
          b.js("""__w.teleport(12,9);
                 let n=0; for (let y=9;y<18;y++) if (__w.map.passable[y][12]) n++;
                 return n;""")==9)
    check("and you cannot walk off the side of it",
          b.js("return __w.map.passable[14][9] || __w.map.passable[14][15];") is False)
    check("the props are placed, not painted into the map",
          b.js("return __w.propSprites.length;")>=25)
    check("the fishing house blocks the ground it stands on",
          b.js("return __w.map.passable[5][3] || __w.map.passable[5][4] || __w.map.passable[5][5];")
          is False)
    check("terrain boundaries are drawn with fringes, not tile edges",
          b.js("""let n=0; const g=__w.groundLayer.list;
                 for (const o of g) if (o.depth===1) n++;
                 return n;""")>40)
    check("no console errors in the harbour", not b.errors, b.errors[:2])

    # ── the quay: the scene built on the instructor's artwork ──

    b.errors.clear()
    # ── placed interactions, and the connections between three maps ──
    #
    # The demonstration in src/content/demo.ts is used rather than a fixture
    # built here, so these assertions are about the thing that actually ships.
    # What is being tested is the whole chain: a prop carries an interaction, the
    # scene finds it from where the player is standing, and it hands an
    # IDENTIFIER to the interface — which then shows content that already
    # existed. Nothing in this path can produce text that was not approved.

    def press_e():
        b.send("Input.dispatchKeyEvent", type="keyDown", key="e", code="KeyE",
               windowsVirtualKeyCode=69)
        b.send("Input.dispatchKeyEvent", type="keyUp", key="e", code="KeyE",
               windowsVirtualKeyCode=69)
        b.pump(1.4)

    def prompt():
        return b.js("""const p = document.querySelector('#prompt');
                       return p.hidden ? '' : p.textContent;""")

    def face_prop(key):
        """Stand one cell below a prop and look at it."""
        at = b.js(f"""const p = __w.placeProps.find(q => q.key === {key!r});
                      return [p.x, p.y];""")
        b.js(f"__w.teleport({at[0]}, {at[1] + 1}); __w.face('up');", settle=0.5)
        return at

    b.goto("http://localhost:5173/?place=demo-village", settle=3.5)
    check("the demonstration village loads", not b.errors, b.errors[:4])
    check("and it is the village, at 64 pixels to the cell",
          b.js("return [__w.place, __w.T];") == ["demo-village", 64])
    check("the villager placed in it is somebody who already has lines",
          b.js("""return [__w.npcs.length, __w.npcs[0].npc.name.length > 0,
                          __w.npcs[0].npc.lines.length > 0];""") == [1, True, True])

    # The cast redrawn on 7 December 2026: one standing pose, then a real
    # six-frame cycle. The engine reads that off the sheet's own width.
    check("the supplied cast stands on one pose and walks on six",
          b.js("return __w.framesOf(__w.npcs[0]);")
          == {"walk": [1, 2, 3, 4, 5, 6], "idle": [0], "breathe": True},
          b.js("return __w.framesOf(__w.npcs[0]);"))
    cycle = b.js("""const a = __w.npcs[0];
                    const anim = __w.anims.get(__w.sheetOf(a) + '-walk-down');
                    return [anim.frames.length, anim.frameRate];""")
    check("and its cycle lasts exactly one stride, so the feet do not skate",
          abs(cycle[0] / cycle[1] - 0.34) < 0.001, cycle)

    # A single drawn standing pose is a statue, and a village of statues reads
    # as a diorama, so the engine breathes them: one pixel, up and down.
    ys = []
    for _ in range(9):
        ys.append(b.js("return __w.npcs[0].sprite.y;"))
        b.pump(0.25)
    base = b.js("""const a = __w.npcs[0];
                   return a.ty * __w.T + __w.T / 2 - Math.round(__w.T / 4);""")
    check("a villager with one standing pose breathes anyway",
          sorted(set(ys)) == [base, base + 1], [sorted(set(ys)), base])

    check("nothing in front of you, nothing to press",
          (b.js("__w.teleport(1, 12); __w.face('down');", settle=0.5), prompt())[1] == "")

    face_prop("q-sign-board")
    check("facing an object that does something says what E would do",
          "Read the notice" in prompt(), prompt())
    press_e()
    check("and pressing E shows the approved note",
          b.js("return !document.querySelector('#note').hidden;"))
    check("the note is real selectable text rather than pixels, because anything "
          "scientific has to be copyable",
          b.js("return document.querySelector('#note-body p').textContent.length;") > 20)
    b.js("document.querySelector('#note .panel-close').click();", settle=0.5)

    face_prop("q-rocks")
    check("a portal says what it would do too", "Step through" in prompt(), prompt())
    press_e()
    b.pump(1.2)
    check("stepping through the portal arrives in the laboratory",
          b.js("return __w.place;") == "demo-lab", b.js("return __w.place;"))
    check("and the player is where the connection said, facing the way it said",
          b.js("return [__w.player.tx, __w.player.ty, __w.player.dir];") == [11, 8, "up"])
    check("the laboratory is a different map, not a redressed village",
          b.js("return [__w.map.width, __w.map.height];") == [14, 10])
    check("no console errors travelling between maps", not b.errors, b.errors[:4])

    at = face_prop("l-sequencer")
    check("the instrument says it can be read", "Read the trace" in prompt(), prompt())
    press_e()
    check("and it opens the portable laboratory the case already uses",
          b.js("return !document.querySelector('#lab').hidden;"))
    check("which shows a reading that already existed, with its own copy button",
          b.js("""return [document.querySelectorAll('#lab-body [data-sample]').length > 0,
                          document.querySelectorAll('#lab-body button').length > 0];""")
          == [True, True])
    b.js("document.querySelector('#lab .panel-close').click();", settle=0.5)

    face_prop("l-screen-plinth")
    press_e()
    check("the archive terminal offers a link OUT rather than an answer",
          b.js("""const a = document.querySelector('#note-body a');
                  return [!!a, a && a.target === '_blank', a && /^https?:/.test(a.href)];""")
          == [True, True, True])
    b.js("document.querySelector('#note .panel-close').click();", settle=0.5)

    check("the portal works in the other direction as well",
          (b.js("__w.teleport(11, 7); __w.face('down');", settle=0.5),
           press_e(), b.js("return __w.place;"))[2] == "demo-village",
          b.js("return __w.place;"))

    # the door into the cottage. The interaction is on the house itself, so the
    # cell to press E at is the one in front of its front wall.
    # The interaction is on the HOUSE, and a house's footprint is the row its
    # front wall stands on — so the cell to press E at is the one below that row,
    # not below the picture, which is three cells tall.
    b.js("__w.teleport(5, 6); __w.face('up');", settle=0.5)
    check("a door into a building says so", "Go inside" in prompt(), prompt())
    press_e()
    check("and leads into the furnished interior",
          b.js("return __w.place;") == "demo-cottage", b.js("return __w.place;"))
    check("which is furnished out of the interior pack",
          b.js("return __w.placeProps.filter(p => p.key.startsWith('i-')).length;") > 15)
    check("the way out of the interior leads back to the village",
          (b.js("__w.teleport(6, 8); __w.face('up');", settle=0.5),
           press_e(), b.js("return __w.place;"))[2] == "demo-village",
          b.js("return __w.place;"))
    check("and puts you in front of the house you went into",
          b.js("return [__w.player.tx, __w.player.ty];") == [5, 6])

    check("talking to the villager shows HER lines and nobody else's",
          (b.js("""const n = __w.npcs[0];
                   __w.teleport(n.tx, n.ty + 1); __w.face('up');""", settle=0.5),
           press_e(),
           b.js("""return !document.querySelector('#dialogue').hidden
                   && document.querySelector('#dlg-name').textContent;"""))[2]
          == b.js("return __w.npcs[0].npc.name;"))
    b.js("document.querySelector('#dialogue .panel-close')?.click();", settle=0.4)

    check("no console errors anywhere in the demonstration", not b.errors, b.errors[:4])
    b.shot("p9-demo-village.png")

    b.goto("http://localhost:5173/?place=quay", settle=3.5)
    check("the quay loads with no console errors", not b.errors, b.errors[:3])
    check("it draws at 64 pixels to the tile", b.js("return __w.T;")==64)
    check("the grid is the one the plan specifies",
          b.js("return [__w.map.width, __w.map.height];")==[20,11])
    check("every piece of third-party art it names actually loaded",
          b.js("""return __w.propSprites.every(s =>
                   s.texture && s.texture.key !== '__MISSING' && s.texture.key !== '__DEFAULT');"""))
    b.js("__w.setView('overview');", settle=0.6)
    check("the whole quay is on screen in overview",
          b.js("""const c=__w.cameras.main;
                 return __w.map.width*__w.T*c.zoom <= c.width+1
                     && __w.map.height*__w.T*c.zoom <= c.height+1;"""),
          b.js("""const c=__w.cameras.main;
                 return [__w.map.width*__w.T*c.zoom, c.width,
                         __w.map.height*__w.T*c.zoom, c.height];"""))
    # Weather stops at the edge of the map at every zoom. Below 1:1 its clip was
    # computed from scrollX, and the mist hung past the map as grey bands.
    def weather_inside():
        return b.js("""const c=__w.cameras.main, v=c.worldView, z=c.zoom;
                       const r=__w.weather.worldRect(c, c.width, c.height);
                       const L=Math.max(0,-v.x)*z, T=Math.max(0,-v.y)*z;
                       const R=(Math.min(__w.map.width*__w.T, v.right)-v.x)*z;
                       const B=(Math.min(__w.map.height*__w.T, v.bottom)-v.y)*z;
                       return Math.abs(r.x-L)<1 && Math.abs(r.y-T)<1
                           && Math.abs(r.x+r.w-R)<1 && Math.abs(r.y+r.h-B)<1;""")
    check("the weather stops at the edge of the quay in overview", weather_inside())
    b.js("__w.setView('explore');", settle=0.6)
    # The main design is the supplied 64 px art. It used to be walked through at
    # half size on any window smaller than 1536 x 960 — nearly every laptop.
    check("the supplied art is walked through at its own size",
          b.js("return __w.cameras.main.zoom;") == 1, b.js("return __w.cameras.main.zoom;"))
    check("and the weather stops at the edge of the quay there too", weather_inside())
    check("the dock is walkable along its whole run",
          b.js("""let n=0; for (let x=4;x<=11;x++) if (__w.map.passable[9][x]) n++;
                 return n;""")==8)
    check("and the open water beside it is not",
          b.js("return __w.map.passable[9][2] || __w.map.passable[10][9];") is False)
    check("the three buildings block the ground they stand on",
          b.js("""return !__w.map.passable[4][8] && !__w.map.passable[4][15]
                      && !__w.map.passable[9][16];"""))
    check("the yard is walkable, so the scene can be crossed",
          b.js("""let n=0; for (let x=7;x<=18;x++) if (__w.map.passable[5][x]) n++;
                 return n;""")>=10)
    check("the spawn is somewhere you can stand",
          b.js("return __w.map.passable[__w.player.ty][__w.player.tx];") is True)
    check("the terrain is varied rather than one repeated tile",
          b.js("""const s=new Set();
                 for (const r of __w.map.ground) for (const c of r) s.add(c.index);
                 return s.size;""")>=6)
    check("the village is still 16 pixels to the tile",
          b.js("__w.visit('village'); return __w.T;")==16)
    check("and the rejected prototype is still there to compare against",
          b.js("__w.visit('harbour'); return __w.T;")==32)
    # people the editor placed
    #
    # A person who names an existing villager becomes that villager, with their
    # name and their already-approved lines. A person who names nobody is
    # scenery and has nothing to say — the alternative would be a tool that can
    # put new words in a villager's mouth. AGENTS.md section 4.
    b.goto("http://localhost:5173/editor.html", settle=4.0)
    first = b.js("return __ed.atlas.villagers[0].id;")
    sprite = b.js("return __ed.world.actor.replace(/^actor-/, '');")
    b.js(f"__ed.renameMapTo('draft');"
         f"__ed.placePerson({sprite!r}, 10, 5);"
         f"__ed.placePerson({sprite!r}, 11, 5);"
         f"__ed.doc.edit('who', w => {{ w.npcs[1].npc = {first!r};"
         f" w.npcs[0].facing = 'left';"
         # Pinned, because borrowing a villager's identity borrows their roaming
         # too, and a test that asserts where somebody is standing cannot also
         # let them walk off.
         f" w.npcs[0].roam = 0; w.npcs[1].roam = 0; }});")
    check("the editor hands over a world the game accepts, people and all",
          b.js("return __ed.stageForPlaytest();")==[])

    b.goto("http://localhost:5173/?place=draft", settle=3.5)
    check("the game draws the people the editor placed", b.js("return __w.npcs.length;")==2)
    check("they stand on the cells they were given",
          b.js("return __w.npcs.map(n => [n.tx, n.ty]);")==[[10, 5], [11, 5]])
    check("and face the way they were pointed", b.js("return __w.npcs[0].dir;")=="left")
    check("a person blocks their cell, so you cannot walk through one",
          b.js("return __w.canStand(10, 5);") is False)
    check("naming a villager does NOT change how they are drawn",
          b.js("return __w.npcs.map(n => n.npc.sprite);")==[sprite, sprite])
    check("one who names a villager borrows that villager's name AND their lines",
          b.js("""const n=__w.npcs[1].npc;
                  return [n.name.length > 0, n.lines.length > 0];""")==[True, True])
    check("one who names nobody has no name and NOTHING to say",
          b.js("return [__w.npcs[0].npc.name, __w.npcs[0].npc.lines.length];")==["", 0])
    check("but the roaming set in the editor overrides the villager's own",
          b.js("return __w.npcs.map(n => n.npc.roam);")==[0, 0])
    check("no console errors with people on the map", not b.errors, b.errors[:3])
    b.js("localStorage.removeItem('saltwater.playtest');"
         "localStorage.removeItem('saltwater.project');")

    b.goto("http://localhost:5173/?place=quay", settle=3.5)
    b.js("__w.visit('quay');", settle=1.0)
    check("no console errors in the quay", not b.errors, b.errors[:2])
finally:
    print(f"\n{ok} passed, {fail} failed")
    b.close()
