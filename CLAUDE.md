# CLAUDE.md

**Read [AGENTS.md](AGENTS.md) in full before doing anything in this repository.**
It is the contract: the hard constraints, the architecture, the withholding
discipline that protects the course's answer keys, and how to extend the project
without editing the engine. This file exists only because Claude Code looks for
this name; AGENTS.md is the real document and the two must never drift, so
nothing is copied here beyond the five rules most easily broken by accident.

1. **Never write a path starting with `/`.** The site deploys to a subdirectory;
   `vite.config.ts` sets `base: './'`.
2. **No backend, no API keys, no AI service at runtime.** Progress lives in
   LocalStorage and nothing is transmitted anywhere.
3. **The game must not do the student's science**, and **no scientific content
   is ever invented.** Everything scientific is copied from the course material
   and marked with its provenance. See AGENTS.md §2 and §4.
4. **Artwork is supplied, not generated.** Do not download, buy or import
   third-party assets. See STYLE_GUIDE.md §12.
5. **Local git only.** Do not push, and do not change repository settings,
   unless asked in so many words.

Where to start, depending on what you have been asked for:

| | |
|---|---|
| anything at all | [AGENTS.md](AGENTS.md) — read first, every time |
| where the project stands, and what is still open | [docs/HANDOFF.md](docs/HANDOFF.md) |
| what the game plays like, and what to improve next | [docs/AUDIT.md](docs/AUDIT.md) |
| art, animation, the mistakes already made once | [STYLE_GUIDE.md](STYLE_GUIDE.md) |
| the world editor and the world format | [docs/EDITOR.md](docs/EDITOR.md) |
| what each supplied sheet is and how it is cut | [docs/references/README.md](docs/references/README.md) |

Run the tests before saying something works (`npm test`, plus the two browser
suites in [docs/HANDOFF.md](docs/HANDOFF.md)). AGENTS.md §8: do not claim
something works unless it has been tested in a browser.
