# Clatter — Project Memory

Compact reference for understanding the game, navigating the codebase, and keeping token usage low. **Read this file first before making changes, then open only the specific module(s) you need.**

## Mandatory Rules

1. **Always deploy to GitHub Pages:** After making any change to the game, always upload and update the live site on GitHub Pages (`https://github.com/DonStarke/clatter`, branch `main`, root `/`) so the latest version is immediately playable at **https://donstarke.github.io/clatter/** on a phone or any other device. Do not leave edits sitting only on the local machine.
2. **Always increment the version number:** On every update, bump `APP_VERSION` in `js/constants.js` (e.g. patch `v2.0.1` for fixes, minor `v2.1.0` for features) and update the matching `?v=X.Y.Z` cache-busting query strings in `index.html` and JS imports. The splash screen reads `APP_VERSION` automatically.
3. **Always create a new changelog file:** For each new version, create a separate `changelog/vX.Y.Z.txt` file listing the changes and additions made in that version. Do **not** read older changelog files unless the user explicitly asks about past history (saves tokens).

## Related Docs

- **`GAME_DESIGN.md`** — Current v2.0.0 game design overview and ruleset.
- **`changelog/`** — One `.txt` file per version (starting at `changelog/v1.0.0.txt`).

## What the Game Is

**Clatter** is a portrait-first, mobile-friendly **3D wooden letter-dice word game** built with vanilla HTML/CSS, ES modules, **Three.js + cannon-es** (via CDN import map), and procedural Web Audio (zero build step).

### Core Loop (v2.0.0)
- Play with a fixed, balanced **7-die wooden set** covering all 26 letters (with **`QU`** replacing `Q`, worth 10 Scrabble points and counting as 2 letters). No dice bag, no special materials, and no per-die locking.
- **Goal:** Beat **8 escalating rounds** (`4 turns` per round) by hitting each round's score target:
  - **Rounds 1–2** (`180`, `260`): Build long words freely (0 marked dice).
  - **Rounds 3–4** (`300`, `360`): **1 marked die (★)** must be included in every submitted word.
  - **Rounds 5–6** (`400`, `460`): **2 marked dice (★)** must be included.
  - **Rounds 7–8** (`500`, `560`): **3 marked dice (★)** must be included. Clearing Round 8 wins the run!
- **Smart Post-Roll Marking:** After the 7 dice settle on the felt, the required number of marked dice (`★`) are chosen smartly from combinations guaranteed to have rich playable word options in `CSW24` (with free auto-reroll fallback if zero combos exist). Marked dice glow warm gold with a pulsing halo ring and floating `★` badge.
- **Per turn:** You get **4 full-board rerolls** (tap **ROLL ALL** or shake your phone firmly to reroll all 7 dice and receive fresh smart marks).
  - Drag dice around the felt tray to arrange/inspect them without re-rolling.
  - Tap dice in the tray to spell words in the Word Rack (selected dice ghost out in the tray).
  - Tap a tile in the rack to immediately remove it **and any later letters**.
  - **SUBMIT WORD:** Disabled until at least 2 letters and all marked `★` dice are in the rack. Validates against the British Scrabble Dictionary (`CSW24`) only on submit, scores left-to-right with chime + pop animation, displays a persistent definition card above the tray and in the round-end modal, and rolls all 7 dice fresh for the next turn.
- **Dictionary mode:** Defaults to `DICT: UK` (`CSW24` via jsDelivr, with fallback to `api.dictionaryapi.dev`). Can toggle to `DICT: FREE`.
- **Splash & Persistence:** Auto-saves active runs to `localStorage` (`clatter_save_v2`) so the splash screen offers `CONTINUE GAME` alongside `NEW GAME`. Starting a new game launches a 4-step tutorial with a `SKIP` button.

### Scoring Formula
`total = pts * mult`
- Length base (`LEN_TABLE`): 2→(5,1), 3→(10,1), 4→(20,2), 5→(35,3), 6→(55,4), 7→(80,6), 8→(95,7).
- Each die adds its standard Scrabble letter value (`LETTER_PTS`, with `QU = 10`).
- **Full tray bonus (all 7 dice used):** `+20 pts`, `+2 mult`.

## File Map (Read Only What You Need)

```text
Clatter/
├── index.html          # Portrait shell, HUD, rack, 3D tray, footer, end modal, splash, tutorial (?v=X.Y.Z)
├── memory.md           # This file (lean code guide & mandatory rules)
├── GAME_DESIGN.md      # v2.0.0 rules & design overview
├── changelog/          # One .txt file per version (e.g. v2.0.0.txt)
├── css/
│   ├── base.css        # Theme variables, resets, #app shell, button states, HUD, mark pill, status pills
│   ├── rack.css        # Word rack card, wooden/marked tiles, digraph sizing, callout animation
│   ├── tray.css        # Full-bleed WebGL #tray-canvas container, definition card, toast
│   ├── controls.css    # Footer Roll/Submit buttons and End-of-Round modal
│   └── overlay.css     # Splash screen and 4-step tutorial overlay
└── js/
    ├── constants.js    # APP_VERSION, LETTER_PTS (incl. QU), LEN_TABLE, ROUND_CONFIG, makeTrayDice()
    ├── state.js        # Shared mutable state, cached DOM refs, showToast
    ├── audio.js        # Procedural wooden dice SoundFX (cup rattle, felt thud, clacks, mark reveal)
    ├── materials3d.js  # Procedural PBR wood/felt textures, engraved 512x512 die faces (incl. QU), ★ badge
    ├── physics.js      # Three.js WebGL tray & 7 wooden dice + cannon-es physics, smart post-roll marking
    ├── dictionary.js   # British Scrabble Dictionary (CSW24 CDN), pickSmartMarkedIndices(), definitions
    ├── scoring.js      # computeScorePreview, validateSubmittedWord, updateRackHeader, renderRack
    ├── game.js         # startRound, startNewRun, submitWord, rerollBoard
    ├── ui.js           # updateHUD, definition card, openEndModal (Round clear / Run victory / Loss)
    ├── shake.js        # 6-DOF DeviceMotion full-board shake-to-roll sensor + active-play guard
    ├── save.js         # localStorage save/load/clear (clatter_save_v2)
    ├── tutorial.js     # 4-step how-to-play overlay with Back/Next/Skip
    └── main.js         # Event delegation, splash/tutorial wiring, resize listener, boot
```

## Working Rules & Token-Saving Tips

- **Stay zero-build:** Plain HTML, CSS, and browser ES modules (`<script type="module">`). Everything must run straight from GitHub Pages.
- **Edit narrowly:** Change only the relevant module (e.g. tweak targets in `js/constants.js`, scoring in `js/scoring.js`, physics/highlighting in `js/physics.js`).
- **Preserve mobile UX:** Keep the `480px` portrait shell, `100dvh`, safe-area insets, and `touch-action` rules intact.
- **Keep `memory.md` current:** If you add new modules or mechanics, update the relevant section briefly.
- **Legacy backup:** `clatter_v3_phase_1_prototype.html` is the original single-file prototype kept locally (not deployed to GitHub Pages).

## GitHub Pages Publishing

- **Repo:** `DonStarke/clatter` (public, default branch `main`)
- **Live URL:** `https://donstarke.github.io/clatter/`
- **Source:** `main` branch root (`/`)
- Deploy `index.html`, `css/*`, `js/*`, `changelog/*`, `GAME_DESIGN.md`, and `memory.md` (exclude local backups like `clatter_v3_phase_1_prototype.html`).
- If `git` is unavailable locally, publish via the GitHub CLI/API (`gh api` Git Trees/Commits API or Contents API).
