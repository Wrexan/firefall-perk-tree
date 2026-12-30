# Firefall Perk Calculator

A web build planner for **Firefall** perks: pick up to 10 perks inside a 21-point
budget, see how the build fits the game's battleframes, and share it with a
short code or link.

![Perk calculator](docs/screenshot-main.png)

## Features

- **105 perks** in five sections — Basic, Intermediate, Advanced, Master,
  Achievements — on a scrollable grid, icons in three states (idle / hover /
  selected).
- **10 slots, 21 points** — the point meter shows every point spent; perks that
  no longer fit are dimmed and blocked immediately.
- **Battleframe classes** — 16 battleframes in five families (Dreadnaught,
  Assault, Biotech, Engineer, Recon). 27 perks are class-exclusive (the 16
  frame-unlock passives and the 11 exclusive intermediates):
  - *Compatibility* — the other classes the build fits;
  - *Restrictions* — the class the build belongs to;
  - *Class lock* — locks the build to that class, or pick any of the 16 classes
    in the class panel.
- **Build code** — 20 hex digits, one byte per slot (`FF` = empty). Paste and
  press Enter, or open `?<code>` in the address bar. Copy link, copy code, or
  copy the perk list as Discord markdown (`**Name** — description` per line).
- **Tooltips** on hover (title, cost, description, requirement) and a help panel.
- **Six languages** — English (default), Ukrainian, German, Spanish, Italian,
  Russian — switcher in the top bar, the choice is remembered, `?lang=de` also
  works.
- Drag-to-scroll, wheel and touch scrolling; the 976×840 layout scales to the
  window.
- **Phones (≤760 px)** get their own layout: a sticky top bar, the tree scaled
  to the screen width, and two tabs at the bottom — *Perks* (the tree) and
  *Build* (the whole side panel). Tap a perk to add it, long-press for its card;
  the build's class shows in the top bar — gold ring = restriction, red = class
  lock.

![Class picker](docs/screenshot-classes.png)

<img src="docs/screenshot-mobile.png" width="300" alt="Phone layout">

## Tech stack

Plain **TypeScript + Vite**, no framework, no runtime dependencies.

| | |
| --- | --- |
| Build | Vite 6, TypeScript 5.6 (`tsc --noEmit` + `vite build`) |
| Output | `dist/` — ~160 kB JS + ~19 kB CSS (gzip ~42 + 5 kB) plus static icons and fonts |
| Data | `src/data/perks.json` (structure) and `src/i18n/perks/*.json` (texts) |

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173 (also reachable from the local network)
npm run build      # dist/
npm run preview    # http://localhost:4173
```

## Deployment

Everything is static — no backend, no serverless functions. The build uses a
relative `base` (`./`), so `dist/` works both at a domain root and under a
sub-path like `https://<user>.github.io/<repo>/`.

**GitHub Pages** — the workflow is included (`.github/workflows/deploy.yml`):

1. push to `main`: the workflow runs `npm ci && npm run build`, uploads `dist/`
   and deploys it with `actions/deploy-pages`;
2. one-time in the repository: **Settings → Pages → Build and deployment →
   Source → GitHub Actions**.

> GitHub Pages for a **private** repository requires a paid plan (Pro / Team);
> with a free account the repo has to be public. Cloudflare Pages and Vercel
> build the same `npm run build` → `dist/` from a private repo for free.

## Project structure

```
index.html               stage markup (top bar, tree, right panel, popups)
src/main.ts              DOM, rendering, events
src/logic.ts             pure logic: selection, exclusives, compatibility,
                         point budget, genCode/decodeCode
src/types.ts             types
src/data/perks.json      the 105 perks, structural data (generated)
src/i18n/index.ts        translation loader: t(), perkText(), language switch
src/i18n/locales/*.json  UI translations
src/i18n/perks/*.json    perk translations (title / desc, keyed by slot id)
src/styles.css           dark sci-fi theme
src/fonts.css            Exo 2 @font-face (Latin + Cyrillic subsets)
public/icons/            perk / battleframe / padlock icons
public/fonts/            Exo 2 (SIL OFL)
tools/build_data.py      builds perks.json + the perk translation files
tools/{de,es,it,ru,uk}_texts.py  perk texts per language
tools/extract_assets.py  exports icons from the sprite dump
tools/source/            build inputs (wiki dump, slot map)
docs/                    README screenshots
```

## Data

- Perk names, descriptions, levels, battleframes and the exclusive flags come
  from the **Firefall Archive Wiki** (`firefall-archive.fandom.com/wiki/Perk`,
  patch v1.2.1843).
- `tools/build_data.py` merges `tools/source/` + `tools/*_texts.py` and writes
  `src/data/perks.json` and `src/i18n/perks/{de,en,es,it,ru,uk}.json`.
- The `num` stored in the build code equals the slot id (0…104, `FF` = empty).
- `tools/extract_assets.py` regenerates the icon set (three states per perk,
  battleframe icons, padlock) from a sprite dump — only needed when changing
  the artwork.

```bash
python3 tools/build_data.py          # perks.json + i18n/perks/*.json
python3 tools/extract_assets.py      # icons (needs SPRITES_DIR)
```

## Localization

- `src/i18n/locales/<lang>.json` — UI strings as flat keys (`{name}` placeholders).
- `src/i18n/perks/<lang>.json` — perk `title` and `desc` by slot id, generated by
  `tools/build_data.py` from `tools/<lang>_texts.py`.
- Languages: `en`, `uk`, `de`, `es`, `it`, `ru`.
- Add a language: copy `en.json` in both folders, add `tools/<lang>_texts.py`
  and register the code in `tools/build_data.py` (`translated`), `PACKS` and
  `LANGS` in `src/i18n/index.ts`. Missing keys fall back to English.

## Notes

- No flash of unstyled content: `index.html` carries a tiny inline style that
  paints the real dark background and keeps `#wrap` hidden until `main.ts` has
  rendered the first frame (`body.ready`), so a slow load shows only the
  background, never raw text on white.
- Drag-scrolling the tree listens to `pointermove` / `pointerup` on `window`
  instead of using `setPointerCapture` — with pointer capture the `click` after
  `pointerup` goes to the container and perk clicks stop working; a click that
  arrives within 150 ms after a drag is suppressed.
- Desktop renders into a fixed 976×840 stage scaled to the viewport. Below
  760 px a media query drops the stage and the page becomes a normal vertical
  layout: the tree is zoomed to the screen width, the side panel turns into the
  *Build* tab, and `state` is shared between both tabs (no separate renderer).

## License

[MIT](LICENSE) © 2026 Wrexan — use, copy, modify and distribute freely; keep the
copyright notice and permission notice in all copies or substantial portions.

Perk names and descriptions come from the Firefall Archive Wiki (CC BY-SA 3.0)
and keep that license; the Exo 2 font is under the SIL Open Font License.

## Credits

- Perk data and descriptions: [Firefall Archive Wiki](https://firefall-archive.fandom.com/wiki/Perk) (CC BY-SA 3.0)
- Font: [Exo 2](https://fonts.google.com/specimen/Exo+2) (SIL Open Font License)
- Firefall is a trademark of its respective owners; this is an unofficial fan tool.
