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
    b.js("__w.teleport(15,11); __w.face('down');", settle=0.3)
    b.send("Input.dispatchKeyEvent", type="keyDown", key="e", code="KeyE", windowsVirtualKeyCode=69)
    b.send("Input.dispatchKeyEvent", type="keyUp", key="e", code="KeyE", windowsVirtualKeyCode=69)
    b.pump(1.4)
    check("a door leads into the building it belongs to",
          b.js("return document.querySelector('#hud-place').textContent;")=="The tavern")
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
          b.js("return [__w.player.tx, __w.player.ty];")==[15,12],
          b.js("return [__w.player.tx, __w.player.ty];"))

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
finally:
    print(f"\n{ok} passed, {fail} failed")
    b.close()
