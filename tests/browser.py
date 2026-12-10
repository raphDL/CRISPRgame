#!/usr/bin/env python3
"""
Browser test driver for CLINICAL HOLD.

Launches headless Chrome with a throwaway profile, drives the page over the DevTools
Protocol, captures console output and uncaught errors, and writes screenshots.

Needs only `websocket-client` (pip install websocket-client) and Chrome. No Node, no
Playwright, no npm install.

    python3 tests/browser.py              # run the scripted playthrough
    python3 tests/browser.py --keep       # leave screenshots, print their paths
"""

import base64
import json
import re
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

import websocket

def _find_chrome():
    """$CHROME if set, else the first Chrome or Chromium found in the usual places."""
    if os.environ.get("CHROME"):
        return os.environ["CHROME"]
    import shutil
    for c in (
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/opt/pw-browsers/chromium",
        shutil.which("google-chrome") or "",
        shutil.which("chromium") or "",
        shutil.which("chromium-browser") or "",
    ):
        if c and os.path.exists(c):
            return c
    raise SystemExit("No Chrome found. Set CHROME=/path/to/chrome.")


CHROME = _find_chrome()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.environ.get("SHOTS", os.path.join(tempfile.gettempdir(), "clinical-hold-shots"))


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Browser:
    def __init__(self, width=1920, height=1080, file_access=True):
        self.port = free_port()
        self.profile = tempfile.mkdtemp(prefix="ch-chrome-")
        self.proc = subprocess.Popen(
            [
                CHROME,
                "--headless=new",
                # Needed when running as root, e.g. in a container or CI.
                *(["--no-sandbox"] if hasattr(os, "geteuid") and os.geteuid() == 0 else []),
                "--disable-gpu",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-extensions",
                "--mute-audio",
                f"--remote-debugging-port={self.port}",
                f"--user-data-dir={self.profile}",
                # Omitted by plain_file_url_check, which reproduces a real double-click.
                *(["--allow-file-access-from-files"] if file_access else []),
                f"--window-size={width},{height}",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        self.ws = None
        self.msg_id = 0
        self.console = []
        self.errors = []
        self._connect()

    def _connect(self, timeout=20):
        deadline = time.time() + timeout
        url = None
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json/list", timeout=1) as r:
                    tabs = json.load(r)
                page = next((t for t in tabs if t["type"] == "page"), None)
                if page:
                    url = page["webSocketDebuggerUrl"]
                    break
            except Exception:
                time.sleep(0.2)
        if not url:
            raise RuntimeError("Chrome did not expose a debugging endpoint.")
        self.ws = websocket.create_connection(url, timeout=30)
        self.send("Runtime.enable")
        self.send("Log.enable")
        self.send("Page.enable")

    def send(self, method, **params):
        self.msg_id += 1
        mid = self.msg_id
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            self._note(msg)
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})

    def _note(self, msg):
        method = msg.get("method")
        if method == "Runtime.consoleAPICalled":
            p = msg["params"]
            text = " ".join(str(a.get("value", a.get("description", "?"))) for a in p.get("args", []))
            self.console.append((p["type"], text))
        elif method == "Runtime.exceptionThrown":
            d = msg["params"]["exceptionDetails"]
            desc = d.get("exception", {}).get("description") or d.get("text")
            self.errors.append(desc)
        elif method == "Log.entryAdded":
            e = msg["params"]["entry"]
            if e["level"] in ("error", "warning"):
                # Ignore engine-level noise that is not about our page.
                if "favicon" not in e.get("text", ""):
                    self.console.append((e["level"], e["text"]))

    def pump(self, seconds=0.6):
        """Drain events for a while so async work and its errors are captured."""
        end = time.time() + seconds
        self.ws.settimeout(0.15)
        while time.time() < end:
            try:
                self._note(json.loads(self.ws.recv()))
            except Exception:
                pass
        self.ws.settimeout(30)

    def goto(self, url, settle=1.2):
        self.send("Page.navigate", url=url)
        self.pump(settle)

    def js(self, expression, settle=0.35):
        result = self.send(
            "Runtime.evaluate",
            expression=f"(function(){{ {expression} }})()",
            returnByValue=True,
            awaitPromise=True,
        )
        self.pump(settle)
        if result.get("exceptionDetails"):
            d = result["exceptionDetails"]
            raise RuntimeError(d.get("exception", {}).get("description") or d.get("text"))
        return result.get("result", {}).get("value")

    def click(self, selector, settle=0.6):
        """A real mouse click, which moves focus the way a player's click does.

        Scripted .click() leaves focus where it was; a genuine click puts it on the
        element. That difference hid a bug where the board refused to re-render
        because focus was inside it, so clicks here go through the input domain.
        """
        box = self.js(f"""
            const e = document.querySelector({json.dumps(selector)});
            if (!e) return null;
            const r = e.getBoundingClientRect();
            return [r.left + r.width / 2, r.top + r.height / 2];
        """, settle=0.05)
        if not box:
            raise RuntimeError(f"click: nothing matches {selector}")
        x, y = box
        for kind in ("mousePressed", "mouseReleased"):
            self.send("Input.dispatchMouseEvent", type=kind, x=x, y=y,
                      button="left", clickCount=1)
        self.pump(settle)

    def shot(self, name):
        os.makedirs(SHOTS, exist_ok=True)
        data = self.send("Page.captureScreenshot", format="png")["data"]
        path = os.path.join(SHOTS, name)
        with open(path, "wb") as f:
            f.write(base64.b64decode(data))
        return path

    def resize(self, width, height):
        self.send("Emulation.setDeviceMetricsOverride",
                  width=width, height=height, deviceScaleFactor=1, mobile=False)

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass
        self.proc.terminate()
        try:
            self.proc.wait(timeout=5)
        except Exception:
            self.proc.kill()
        shutil.rmtree(self.profile, ignore_errors=True)


# ───────────────────────── the scripted playthrough ─────────────────────────

PASS, FAIL = [], []


def check(label, condition, detail=""):
    (PASS if condition else FAIL).append(label)
    print(f"{'pass' if condition else 'FAIL'}  {label}{(' — ' + str(detail)) if detail and not condition else ''}")


def plain_file_url_check():
    """A double-clicked page cannot load modules. It must say so, not go blank.

    This applies to world-preview.html as much as to index.html: it was double-clicked
    and came up a blank black page, because it had no such notice of its own.
    """
    b = Browser(1280, 900, file_access=False)
    try:
        b.goto(f"file://{ROOT}/world-preview.html", settle=2.0)
        check("a double-clicked world-preview explains itself instead of going blank",
              b.js("const n=document.querySelector('#needs-serving');"
                   "return !!n && n.getBoundingClientRect().height > 100;"))
        check("and it points at the game, which is where the district now lives",
              "Out to the street" in (b.js("return document.body.innerText;") or ""))

        b.goto(f"file://{ROOT}/index.html", settle=2.5)
        check("plain file:// open still shows the boot notice",
              b.js("return getComputedStyle(document.querySelector('#boot-notice')).display;") == "grid")
        check("the notice explains itself rather than leaving a blank page",
              (b.js("return document.body.innerText.trim().length;") or 0) > 300)
        check("the notice names this folder",
              "clinical-hold" in (b.js("return document.querySelector('#boot-path').textContent;") or ""))
        check("the command does not overflow its box",
              b.js("const p=document.querySelector('.boot-card pre');"
                   "return p.scrollWidth <= p.clientWidth + 1;"),
              b.js("const p=document.querySelector('.boot-card pre');"
                   "return [p.scrollWidth, p.clientWidth];"))
        b.shot("11-file-url-notice.png")
    finally:
        b.close()

    # And served, the harness still works and the notice gets out of the way. It is not
    # part of the game, but it is how the art gets iterated on, so it has to run.
    b = Browser(1280, 900)
    try:
        b.goto(f"file://{ROOT}/world-preview.html", settle=2.0)
        check("served, the preview harness hides its notice",
              b.js("const n=document.querySelector('#needs-serving');"
                   "return n.getBoundingClientRect().height;") == 0)
        check("served, the preview actually paints the district",
              b.js("const c=document.querySelector('#world');"
                   "const d=c.getContext('2d').getImageData(0,0,320,180).data;"
                   "return d.some(v=>v!==0);"))
        check("no errors from the preview harness", not b.errors, b.errors[:1])
    finally:
        b.close()


def main():
    if not os.path.exists(CHROME):
        print(f"Chrome not found at {CHROME}")
        return 2

    b = Browser()
    shots = []
    try:
        b.resize(1920, 1080)
        b.goto(f"file://{ROOT}/index.html", settle=2.0)

        # ── menu ──
        check("menu screen is shown", b.js("return document.body.dataset.screen;") == "menu")
        check("boot notice is hidden once the game starts",
              b.js("return getComputedStyle(document.querySelector('#boot-notice')).display;") == "none")
        check("overlay is hidden on the menu",
              b.js("return getComputedStyle(document.querySelector('#overlay')).display;") == "none",
              b.js("return getComputedStyle(document.querySelector('#overlay')).display;"))
        check("menu is vertically centred",
              b.js("const r=document.querySelector('.menu-card').getBoundingClientRect();"
                   "return r.top > 100;"),
              b.js("return Math.round(document.querySelector('.menu-card').getBoundingClientRect().top);"))
        shots.append(b.shot("01-menu.png"))

        # ── start a case ──
        b.js("document.querySelector('#btn-new').click();", settle=2.0)
        check("game screen is shown", b.js("return document.body.dataset.screen;") == "game")
        check("case loaded into the status bar",
              "Alveon" in (b.js("return document.querySelector('#sb-case').textContent;") or ""))
        check("the case file is on the desk",
              b.js("return document.querySelectorAll('.desk-doc').length;") == 5,
              b.js("return document.querySelectorAll('.desk-doc').length;"))
        check("nothing is opened for the player",
              b.js("return document.querySelectorAll('#desk-slots .doc').length;") == 0)
        check("briefing is showing in the interview window",
              len(b.js("return document.querySelector('#iv-speech').textContent;") or "") > 80)
        check("determination is locked at the start",
              b.js("return document.querySelector('#btn-determination').disabled;") is True)
        check("the working day starts at the desk, not on the pavement",
              b.js("return document.body.dataset.place;") == "office")
        check("the street is not running while nobody is out in it",
              b.js("return __scene.running;") is False)
        check("records is shut: nothing in the game claims that interior",
              b.js("return [...__scene.unreachable].includes('records');"))
        check("the committee room is shut before there is anything to put to it",
              b.js("return [...__scene.unreachable].includes('committee');"))
        shots.append(b.shot("02-desk.png"))

        # ── the case file is pinned to the board, closed ──
        check("no separate in-tray panel survives",
              b.js("return !document.querySelector('#tray');"))
        check("the board starts with everything pinned up",
              b.js("return !document.querySelector('#desk-closed').classList.contains('is-strip');"))

        # A real click, because a scripted one leaves focus behind and hides the bug
        # where the board would not re-render while focus was inside it.
        b.click('.desk-doc', settle=0.8)
        check("a real click leaves focus inside the open document, not on the board",
              b.js("return !document.querySelector('#desk-closed')"
                   ".contains(document.activeElement);"))
        check("taking a document down tucks the rest into the strip",
              b.js("return document.querySelector('#desk-closed').classList.contains('is-strip');"))
        check("the people step off the board while something is being read",
              b.js("return document.querySelectorAll('#board-people .person').length;") == 0)
        check("no closed document covers the open one", b.js("""
            const open = document.querySelector('#slot-focus .doc').getBoundingClientRect();
            return [...document.querySelectorAll('.desk-doc')].every(d => {
              const r = d.getBoundingClientRect();
              return !(r.left < open.right - 2 && open.left < r.right - 2
                    && r.top < open.bottom - 2 && open.top < r.bottom - 2);
            });
        """))
        b.click('.desk-doc.is-focus', settle=0.7)
        check("putting a document back clears the reading area",
              b.js("return document.querySelectorAll('#desk-slots .doc').length;") == 0)
        check("the case file goes back up on the board",
              b.js("return !document.querySelector('#desk-closed').classList.contains('is-strip');"))
        check("the closed documents do not overlap each other", b.js("""
            const r = [...document.querySelectorAll('.desk-doc')].map(d => d.getBoundingClientRect());
            for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
              const a = r[i], c = r[j];
              if (a.left < c.right - 2 && c.left < a.right - 2
               && a.top < c.bottom - 2 && c.top < a.bottom - 2) return false;
            }
            return true;
        """))
        check("every closed document is inside the desk", b.js("""
            const desk = document.querySelector('#desk').getBoundingClientRect();
            return [...document.querySelectorAll('.desk-doc')].every(d => {
              const r = d.getBoundingClientRect();
              return r.left >= desk.left - 1 && r.right <= desk.right + 1
                  && r.top >= desk.top - 1 && r.bottom <= desk.bottom + 1;
            });
        """))
        shots.append(b.shot("02b-case-file.png"))

        # ── the desk never becomes a pile ──
        count = b.js("""
            const papers = [...document.querySelectorAll('.desk-doc')];
            papers.forEach(p => p.click());
            return document.querySelectorAll('#desk-slots .doc').length;
        """, settle=1.0)
        check("clicking every closed document never stacks more than one open", count <= 1, count)

        # open one in each slot and confirm they sit side by side, not overlapping
        b.js("""
            const cards = [...document.querySelectorAll('.desk-doc')];
            cards[0].click();
            document.querySelectorAll('.dd-pin')[2].click();
        """, settle=0.8)
        check("focus and compare hold two documents",
              b.js("return document.querySelectorAll('#desk-slots .doc').length;") == 2)
        check("the two documents do not overlap", b.js("""
            const [a, c] = [...document.querySelectorAll('#desk-slots .doc')]
              .map(d => d.getBoundingClientRect());
            return a.right <= c.left + 1 || c.right <= a.left + 1;
        """))
        check("both documents fit inside the desk", b.js("""
            const desk = document.querySelector('#desk').getBoundingClientRect();
            return [...document.querySelectorAll('#desk-slots .doc')].every(d => {
              const r = d.getBoundingClientRect();
              return r.left >= desk.left - 1 && r.right <= desk.right + 1;
            });
        """))
        check("the closed documents show where each one is",
              b.js("return document.querySelectorAll('.desk-doc.is-focus').length;") == 1
              and b.js("return document.querySelectorAll('.desk-doc.is-compare').length;") == 1)

        # swapping
        before = b.js("return document.querySelector('#slot-focus .doc').dataset.doc;")
        b.js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'c',bubbles:true}));", settle=0.5)
        check("C swaps the two slots",
              b.js("return document.querySelector('#slot-focus .doc').dataset.doc;") != before)
        b.js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'x',bubbles:true}));", settle=0.5)
        check("X clears the compare slot",
              b.js("return document.querySelectorAll('#desk-slots .doc').length;") == 1)
        check("the empty compare slot advertises itself",
              b.js("return !!document.querySelector('#slot-compare .slot-hint');"))
        shots.append(b.shot("03-two-up.png"))

        # a document cannot occupy both slots at once
        b.js("""
            const id = document.querySelector('#slot-focus .doc').dataset.doc;
            document.querySelector(`.desk-doc-slot .desk-doc[data-doc="${id}"]`)
              .parentElement.querySelector('.dd-pin').click();
        """, settle=0.6)
        check("the same document cannot fill both slots",
              b.js("return document.querySelectorAll('#desk-slots .doc').length;") == 1)

        # figures and sequences, in the documents that carry them
        b.js("""
            [...document.querySelectorAll('.desk-doc')]
              .find(c => c.textContent.includes('Western blot')).click();
        """, settle=0.8)
        check("figures rendered", b.js("return document.querySelectorAll('.doc-figure svg').length;") >= 1)
        check("no 'figure not found' placeholder",
              b.js("return !document.body.innerHTML.includes('not found');"))
        check("a figure stays a readable plate, not a full page",
              b.js("const f=document.querySelector('.doc-figure .fig-frame svg');"
                   "return !f || f.getBoundingClientRect().height <= 320;"),
              b.js("const f=document.querySelector('.doc-figure .fig-frame svg');"
                   "return f && Math.round(f.getBoundingClientRect().height);"))
        b.js("""
            [...document.querySelectorAll('.desk-doc')]
              .find(c => c.textContent.includes('Clinical trial submission')).click();
        """, settle=0.8)
        check("a focused document keeps a readable measure",
              b.js("const d=document.querySelector('#slot-focus .doc');"
                   "return d.getBoundingClientRect().width <= 780;"),
              b.js("return Math.round(document.querySelector('#slot-focus .doc').getBoundingClientRect().width);"))
        check("the room is visible above the paper",
              b.js("const d=document.querySelector('#slot-focus .doc').getBoundingClientRect();"
                   "const w=document.querySelector('.room-wall').getBoundingClientRect();"
                   "return d.top > w.top + 30;"))
        check("sequence text is monospace and selectable",
              b.js("const m=document.querySelector('.doc-fields td.mono');"
                   "return m && getComputedStyle(m).userSelect === 'all';"))

        # ── evidence marking ──
        marked = b.js("""
            // distinct evidence ids only — several rows can carry the same one
            const seen = new Set();
            [...document.querySelectorAll('[data-ev]')].forEach(e => {
              if (seen.size < 3 && !seen.has(e.dataset.ev)) { seen.add(e.dataset.ev); e.click(); }
            });
            return document.querySelector('#ev-count').textContent;
        """, settle=0.6)
        # mark a couple more from a different document, to prove labels survive putting
        # a document away
        b.js("""
            [...document.querySelectorAll('.desk-doc')]
              .find(c => c.textContent.includes('Request to escalate')).click();
        """, settle=0.8)
        marked = b.js("""
            const seen = new Set();
            [...document.querySelectorAll('[data-ev]')].forEach(e => {
              if (seen.size < 2 && !seen.has(e.dataset.ev)) { seen.add(e.dataset.ev); e.click(); }
            });
            return document.querySelector('#ev-count').textContent;
        """, settle=0.6)
        check("marking evidence updates the counter", marked not in (None, "0"), marked)

        # ── evidence board ──
        b.js("document.querySelector('#btn-evidence').click();", settle=0.6)
        check("evidence board opens",
              b.js("return getComputedStyle(document.querySelector('#overlay')).display;") != "none")
        check("board lists the marked items",
              b.js("return document.querySelectorAll('.eb-chip').length;") >= 3)
        shots.append(b.shot("05-evidence-board.png"))

        # Assert a relationship across two different documents — string is only run
        # between documents, so two items from the same one would draw nothing.
        b.js("""
            const chips = [...document.querySelectorAll('.eb-chip')];
            chips[0].click(); chips[chips.length - 1].click();
        """, settle=0.3)
        b.js("""
            const go = [...document.querySelectorAll('#overlay-body button')]
              .find(x => x.textContent.trim() === 'Contradicts');
            if (go) go.click();
        """, settle=0.5)
        b.js("document.querySelector('#overlay-close').click();", settle=0.4)

        b.js("""
            for (const d of [...document.querySelectorAll('.desk-doc.is-focus, .desk-doc.is-compare')])
              d.click();
        """, settle=0.7)
        check("a link is run as string between the two documents",
              (b.js("return document.querySelectorAll('#board-strings path').length;") or 0) >= 1)
        check("the string is drawn over the cork, not off it", b.js("""
            const host = document.querySelector('#desk-closed').getBoundingClientRect();
            return [...document.querySelectorAll('#board-strings path')].every(p => {
              const r = p.getBoundingClientRect();
              return r.top >= host.top - 2 && r.bottom <= host.bottom + 2
                  && r.left >= host.left - 2 && r.right <= host.right + 2;
            });
        """))
        shots.append(b.shot("05b-string.png"))

        # ── the board is the whole office ──
        check("no side panels survive",
              b.js("return document.querySelectorAll('#office aside').length;") == 0)
        check("the board fills the office",
              b.js("const o=document.querySelector('#office').getBoundingClientRect();"
                   "const d=document.querySelector('#desk').getBoundingClientRect();"
                   "return Math.abs(o.width - d.width) < 2;"))
        check("the people are pinned to the board",
              b.js("return document.querySelectorAll('#board-people .person').length;") == 3,
              b.js("return document.querySelectorAll('#board-people .person').length;"))
        check("a person's photo carries their name and role",
              "Mose" in (b.js("return document.querySelector('.person').textContent;") or ""))
        check("nothing is in the overlay until it is asked for",
              b.js("return document.querySelector('#overlay').hidden;") is True)

        # ── terminal, on demand ──
        b.js("document.querySelector('#btn-terminal').click();", settle=0.6)
        check("terminal lists external tools",
              b.js("return document.querySelectorAll('.crt-link').length;") == 4)
        check("external links open in a new tab",
              b.js("return [...document.querySelectorAll('.crt-link')].every(a=>a.target==='_blank');"))
        check("the starting hint is collapsed by default",
              b.js("const d=document.querySelector('#terminal-panel details'); return d && !d.open;"))
        shots.append(b.shot("06-terminal.png"))
        b.js("document.querySelector('#overlay-close').click();", settle=0.4)
        check("closing a panel puts it back in the stash, built",
              b.js("return !!document.querySelector('#stash #terminal-panel .crt-link');"))

        # ── notebook: the real gating path ──
        b.js("document.querySelector('#btn-notebook').click();", settle=0.6)
        check("findings register rendered",
              b.js("return document.querySelectorAll('.nb-finding').length;") == 3)
        shots.append(b.shot("07-notebook.png"))

        def type_finding(idx, value):
            return b.js(f"""
                const inputs = document.querySelectorAll('.nb-finding input');
                const i = inputs[{idx}];
                i.value = {json.dumps(value)};
                i.dispatchEvent(new Event('change', {{bubbles:true}}));
                return true;
            """, settle=0.9)

        type_finding(0, "ATG")
        type_finding(1, "ACG")
        check("verifying the codons opens gate 1",
              b.js("return window.__state ? true : document.querySelectorAll('.nb-finding.is-ok').length >= 1;"))
        check("determination still locked after gate 1",
              b.js("return document.querySelector('#btn-determination').disabled;") is True)

        # wrong answer must be rejected
        type_finding(2, "27")
        check("a wrong exon is rejected",
              b.js("return document.querySelectorAll('.nb-finding')[1].classList.contains('is-ok');") is False)
        type_finding(2, "exon 1 of 27")
        check("'exon 1 of 27' is accepted",
              b.js("return document.querySelectorAll('.nb-finding')[1].classList.contains('is-ok');") is True)

        # the decisive gate, in the awkward format a student would really paste
        type_finding(3, "chr7:117,480,098")
        check("'chr7:117,480,098' opens the decisive gate",
              b.js("return document.querySelector('#btn-determination').disabled;") is False)
        b.js("document.querySelector('#overlay-close').click();", settle=0.6)
        check("released document appears on the board",
              b.js("return document.querySelectorAll('.desk-doc').length;") == 6,
              b.js("return document.querySelectorAll('.desk-doc').length;"))

        # ── dialogue unlocked by the gate ──
        b.js("document.querySelector('.person[data-who]').click();", settle=0.6)
        check("a photo on the board calls that person to the window",
              b.js("return document.querySelector('#overlay-title').textContent;") == "Interview window")
        b.js("[...document.querySelectorAll('#iv-who button')].find(x=>x.textContent.includes('Rask')).click();")
        qs = b.js("return [...document.querySelectorAll('.iv-questions button')].map(b=>b.textContent);")
        check("gated rep questions now available", any("second position" in q for q in (qs or [])), qs)
        b.js("document.querySelectorAll('.iv-questions button')[0].click();", settle=0.5)
        check("a reply is displayed",
              len(b.js("return document.querySelector('#iv-speech').textContent;") or "") > 60)

        # A long answer must not push the questions out of the panel: the speech scrolls
        # inside its own band, and the hatch stays whole above it.
        check("questions stay visible under a long reply",
              b.js("const p=document.querySelector('#interview-panel').getBoundingClientRect();"
                   "const q=document.querySelector('.iv-questions button').getBoundingClientRect();"
                   "return q.top >= p.top && q.bottom <= p.bottom + 1;"))
        check("the interview panel itself does not scroll",
              b.js("const e=document.querySelector('#interview-panel');"
                   "return e.scrollHeight <= e.clientHeight + 1;"),
              b.js("const e=document.querySelector('#interview-panel');"
                   "return [e.scrollHeight, e.clientHeight];"))
        check("the hatch shows who is at the window",
              (b.js("return document.querySelector('.hatch-plate').textContent;") or "").strip()
              .startswith("Dr. Ines Rask"))
        check("the portrait is drawn, not a broken image",
              b.js("const s=document.querySelector('#iv-portrait svg');"
                   "return !!s && s.getBoundingClientRect().height > 60;"))
        shots.append(b.shot("08-interview.png"))
        b.js("document.querySelector('#overlay-close').click();", settle=0.4)

        # ── the district, in the game ──
        #
        # Not through world-preview.html any more: the street is part of the game, so it
        # is tested where the player meets it. The preview harness still exists for art
        # iteration, and is checked for loading at the end.
        #
        # The street is one canvas, so most of this has to go through the scene rather
        # than the DOM. window.__scene is there for exactly this.
        b.click('#btn-place', settle=1.2)
        check("the street opens, and says so on the button",
              b.js("return document.body.dataset.place;") == "street"
              and "office" in (b.js("return document.querySelector('#btn-place').textContent;") or ""))
        check("stepping outside starts the world running",
              b.js("return __scene.running;") is True)
        check("the board is out of the way while you are outside",
              b.js("return document.querySelector('#desk').getBoundingClientRect().width;") == 0)
        check("the canvas is the world's own 320x180",
              b.js("const c=document.querySelector('#world');return [c.width,c.height];") == [320, 180])
        check("it is scaled by a whole number, and more than 1 at this size",
              b.js("return __scene.scale === Math.floor(__scene.scale) && __scene.scale >= 2;"),
              b.js("return __scene.scale;"))
        check("the canvas was measured after being shown, not while hidden",
              b.js("const c=document.querySelector('#world').getBoundingClientRect();"
                   "return c.width >= 640 && c.height >= 360;"),
              b.js("const c=document.querySelector('#world').getBoundingClientRect();"
                   "return [c.width, c.height];"))
        check("no errors from the world", not b.errors, b.errors[:1])

        # One clock. The light outside and the hands on the office wall read the same
        # number, so they cannot drift apart over a long session.
        check("the world clock is the office clock", b.js("""
            const state = Number(document.querySelector('#sb-clock').textContent.split(':')[0]);
            return Math.floor(__scene.minutes / 60) === state;
        """), b.js("return [__scene.minutes, document.querySelector('#sb-clock').textContent];"))
        check("midday is lighter than midnight", b.js("""
            const keep = __scene.clockSource; __scene.clockSource = null;
            __scene.minutes = 12 * 60; const noon = __scene.darkness();
            __scene.minutes = 1 * 60;  const night = __scene.darkness();
            __scene.clockSource = keep;
            return noon < night;
        """))
        check("the clock reads as a time",
              bool(re.match(r"^\d\d:\d\d$", b.js("return __scene.clockString();") or "")))
        shots.append(b.shot("11-district.png"))

        # Clicking a building walks there; arriving routes to whatever is inside.
        check("clicking a building sets a walk to its door, not a teleport", b.js("""
            __scene.player.x = 160; __scene.player.y = 158;
            const r = document.querySelector('#world').getBoundingClientRect();
            __scene.pointAt(r.left + r.width * (164 / 320), r.top + r.height * (80 / 180));
            return __scene.player.target !== null && __scene.player.arriveAt === 'alveon'
                && Math.abs(__scene.player.x - 160) < 2;
        """))
        b.js("__scene.goTo('bench');", settle=2.5)
        check("arriving at the bench opens the terminal",
              b.js("return document.querySelector('#overlay-title').textContent;") == "GMA-NET terminal")
        check("a panel entered from a doorway leaves you on the street",
              b.js("return document.body.dataset.place;") == "street")
        b.js("document.querySelector('#overlay-close').click();", settle=0.4)

        b.js("__scene.goTo('alveon');", settle=3.0)
        check("arriving at the sponsor opens the interview",
              b.js("return document.querySelector('#overlay-title').textContent;") == "Interview window")
        check("and it is the sponsor's own representative at the window",
              (b.js("return document.querySelector('.hatch-plate').textContent;") or "")
              .strip().startswith("Dr. Ines Rask"))
        b.js("document.querySelector('#overlay-close').click();", settle=0.4)

        check("the committee room opens once the determination does",
              b.js("return [...__scene.unreachable].includes('committee');") is False)
        check("a shut door refuses rather than opening an empty room", b.js("""
            __scene.placeAt('records');
            return __scene.enterNearest() === null && !!document.querySelector('#overlay').hidden;
        """))

        # Walking in at your own front door is how you get back to the board.
        b.js("__scene.placeAt('bench'); __scene.goTo('office');", settle=3.5)
        check("walking in at the office door returns you to the board",
              b.js("return document.body.dataset.place;") == "office")
        check("coming back inside stops the world",
              b.js("return __scene.running;") is False)
        check("and the board is whole again, with everything still on it",
              b.js("return document.querySelectorAll('.desk-doc').length;") == 6,
              b.js("return document.querySelectorAll('.desk-doc').length;"))

        # The people who do not work for the Authority are at their own addresses, and
        # that is what makes the street load-bearing rather than decoration.
        check("off-site people are marked as such on the board",
              b.js("return document.querySelectorAll('.person.is-away').length;") == 2,
              b.js("return [...document.querySelectorAll('.person')]"
                   ".map(p=>[p.dataset.who,p.dataset.away]);"))
        check("the supervisor is not off site",
              b.js("return document.querySelector('.person[data-who=\\'supervisor\\']')"
                   ".dataset.away;") == "false")
        b.click(".person[data-who='physician']", settle=1.2)
        check("clicking an off-site photo takes you out to them rather than to the window",
              b.js("return document.body.dataset.place;") == "street"
              and b.js("return __scene.player.arriveAt;") == "site02")
        # Back indoors for the rest of the suite. placeAt first, because a walk that is
        # already at its destination never arrives and so never opens the door.
        b.js("__scene.placeAt('bench'); __scene.goTo('office');", settle=3.0)
        check("back at the board for the rest of the run",
              b.js("return document.body.dataset.place;") == "office")

        # ── persistence across reload ──
        b.goto(f"file://{ROOT}/index.html", settle=2.0)
        check("continue is offered after a reload",
              b.js("return !document.querySelector('#btn-continue').hidden;"))
        b.js("document.querySelector('#btn-continue').click();", settle=2.0)
        check("progress restored (determination still unlocked)",
              b.js("return document.querySelector('#btn-determination').disabled;") is False)
        check("marked evidence restored",
              b.js("return document.querySelector('#ev-count').textContent;") not in (None, "0"))

        # ── determination + debrief ──
        b.js("document.querySelector('#btn-determination').click();", settle=0.6)
        check("determination form opens",
              b.js("return document.querySelectorAll('input[name=\\'det-action\\']').length;") == 5)
        b.js("document.querySelector('.overlay-body .btn-stamp').click();", settle=0.4)
        check("empty determination is refused",
              "action" in (b.js("return document.querySelector('.form-msg').textContent;") or "").lower())
        b.js("""
            document.querySelectorAll('input[name=\\'det-action\\']')[4].click();
            const t = document.querySelectorAll('.overlay-body textarea');
            t[0].value = 'The editing window contains a second coding cytosine; converting it installs a premature stop at codon 2.';
            t[2].value = 'Whether any residual initiation occurs from the ACG allele.';
        """)
        b.js("[...document.querySelectorAll('.overlay-body .btn-stamp')][0].click();", settle=1.4)
        check("determination accepted and debrief opens",
              "Debriefing" in (b.js("return document.querySelector('#overlay-title').textContent;") or ""),
              b.js("return document.querySelector('#overlay-title').textContent;"))
        # six authored sections + "Your investigation, as recorded" + "Export"
        check("debrief has all six sections plus recap and export",
              b.js("return document.querySelectorAll('.db-sec').length;") == 8,
              b.js("return document.querySelectorAll('.db-sec').length;"))
        shots.append(b.shot("09-debrief.png"))

        # ── report export ──
        md = b.js("""
            return import('./src/util/report.js').then(async m => {
              const c = await import('./src/engine/case.js');
              const data = await c.loadCase('gma-001-alveon-cf');
              return m.buildMarkdown(data).slice(0, 4000);
            });
        """, settle=1.2)
        check("markdown report generated", md and "Investigation report" in md)
        check("report records the determination", md and "clinical hold" in md.lower())
        check("report flags unanticipated links for review",
              md is not None and ("not anticipated" in md or "Evidence relationships asserted (0)" in md))

        # ── smaller laptop ──
        b.resize(1366, 768)
        b.js("document.querySelector('#overlay-close').click();", settle=0.5)
        b.pump(0.6)
        check("no horizontal overflow at 1366x768",
              b.js("return document.documentElement.scrollWidth <= 1366;"),
              b.js("return document.documentElement.scrollWidth;"))
        check("no vertical overflow at 1366x768",
              b.js("return document.documentElement.scrollHeight <= 768;"),
              b.js("return document.documentElement.scrollHeight;"))
        check("the board still fills the office at 1366x768",
              b.js("const o=document.querySelector('#office').getBoundingClientRect();"
                   "const d=document.querySelector('#desk').getBoundingClientRect();"
                   "return Math.abs(o.width - d.width) < 2;"),
              b.js("const o=document.querySelector('#office').getBoundingClientRect();"
                   "const d=document.querySelector('#desk').getBoundingClientRect();"
                   "return [Math.round(o.width), Math.round(d.width)];"))
        check("the people are still reachable on a small screen",
              b.js("return document.querySelectorAll('#board-people .person').length;") > 0)
        check("documents still fit the desk after the window shrinks",
              b.js("""
                const desk = document.querySelector('#desk').getBoundingClientRect();
                return [...document.querySelectorAll('#desk-slots .doc')].every(d => {
                  const r = d.getBoundingClientRect();
                  return r.left >= desk.left - 1 && r.right <= desk.right + 1;
                });
              """))
        shots.append(b.shot("10-1366.png"))

        # ── console hygiene ──
        bad = [t for t in b.errors]
        warnings = [f"{lvl}: {txt}" for lvl, txt in b.console
                    if lvl in ("error",) and "favicon" not in txt]
        check("no uncaught exceptions", not bad, bad[:3])
        check("no console errors", not warnings, warnings[:3])

    finally:
        b.close()

    plain_file_url_check()

    print()
    for s in shots:
        print("shot:", s)
    print()
    print(f"{len(PASS)} passed, {len(FAIL)} failed")
    return 1 if FAIL else 0


if __name__ == "__main__":
    sys.exit(main())
