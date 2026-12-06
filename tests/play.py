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
    check("no console errors after playing", not b.errors, b.errors[:2])
finally:
    print(f"\n{ok} passed, {fail} failed")
    b.close()
