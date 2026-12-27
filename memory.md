# Clatter — Project Memory

Compact reference for understanding the game, navigating the codebase, and keeping token usage low. **Read this file first before making changes, then open only the specific module(s) you need.**

## Mandatory Rules

1. **Always deploy to GitHub Pages:** After making any change to the game, always upload and update the live site on GitHub Pages (`https://github.com/DonStarke/clatter`, branch `main`, root `/`) so the latest version is immediately playable at **https://donstarke.github.io/clatter/** on a phone or any other device. Do not leave edits sitting only on the local machine.
2. **Always increment the version number:** On every update, bump `APP_VERSION` in `js/constants.js` (e.g. patch `v1.0.1` for fixes, minor `v1.1.0` for features) and update the matching `?v=X.Y.Z` cache-busting query strings in `index.html`. The splash screen reads `APP_VERSION` automatically.
3. **Always create a new changelog file:** For each new version, create a separate `changelog/vX.Y.Z.txt` file listing the changes and additions made in that version. Do **not** read older changelog files unless the user explicitly asks about past history (saves tokens).

## Related Docs

- **`GAME_DESIGN.md`** — Full roguelike vision, Foundry shop, Relics, Boss rules, and planned mechanics (clearly tagged `[Implemented]` vs `[Planned]`). Read it when designing new features, not for tiny bug fixes.
- **`changelog/`** — One `.txt` file per version (starting at `changelog/v1.0.0.txt`).

## What the Game Is

**Clatter** (v3) is a portrait-first, mobile-friendly **3D letter-dice roguelike** built with vanilla HTML/CSS, ES modules, **Three.js + cannon-es** (via CDN import map), and procedural Web Audio (zero build step).

### Core Loop
- You start each run with a **12-die pouch** (3 vowel dice + 9 balanced dice across 5 materials).
- Each encounter draws up to **7 dice** into the 3D felt tray and rolls them with bouncy physics.
- **Goal:** Reach the encounter score target (`ENC 1`: 250, scaling by `+190` per encounter) within **4 turns**.
- **Per turn:** You have **2 rerolls** (unlocked dice only). There is no Set option.
  - Drag dice around the tray to inspect/arrange them without re-rolling.
  - Tap dice in the tray to spell words in the Word Rack (selected dice ghost out in the tray).
  - Tap a tile in the rack to immediately remove it **and any later letters**.
  - **LOCK mode:** Tap dice to keep them from rerolling or flushing. Locks clear automatically once rolling finishes.
  - **FLUSH:** Discard unlocked dice and redraw (costs 1 turn).
  - **SUBMIT WORD:** Validates only on submit. Valid words score left-to-right with chime + pop animation, display a dismissible definition card above the tray, discard used dice, check Glass shatter, and draw/roll the next turn.
- **Dictionary mode:** Defaults to `DICT: UK` (British Scrabble Dictionary / CSW24 loaded from jsDelivr via `js/dictionary.js`, with fallback to `api.dictionaryapi.dev`). Can toggle to `DICT: FREE`. Definitions are fetched from `api.dictionaryapi.dev`.
- **Shake-to-Roll:** Uses `DeviceMotionEvent` on mobile (iOS permission prompt via status badge). Tuned to require **3 firm peaks** (`> 17.5 m/s²`) within 700ms so lowering/tilting the phone won't accidentally roll; paused while splash, tutorial, or modals are open.
- **Splash & Persistence:** Auto-saves active runs to `localStorage` (`clatter_save_v1`) so the splash screen offers `CONTINUE GAME` alongside `NEW GAME`. Starting a new game launches a 5-step tutorial with a `SKIP` button.

### Scoring Formula
`total = pts * mult`
- Length base (`LEN_TABLE`): 2→(5,1), 3→(10,1), 4→(20,2), 5→(35,3), 6→(55,4), 7→(80,6), longer adds `+15 pts / +1 mult` per extra letter.
- Each die adds its letter value (`LETTER_PTS`, Scrabble-style).
- **Full tray bonus (7 dice):** `+20 pts`, `+2 mult`.
- **Materials:**
  - **Wood:** Standard.
  - **Ivory:** `+15` pts.
  - **Brass:** `+4` mult.
  - **Glass:** `×2` mult, with a **1/6 chance to shatter** permanently when scored.
  - **Magnet:** `+10` pts per adjacent die in the word rack.

## File Map (Read Only What You Need)

```text
Clatter/
├── index.html          # Portrait shell, HUD, rack, 3D tray, footer, modals, splash, tutorial (?v=X.Y.Z)
├── memory.md           # This file (lean code guide & mandatory rules)
├── GAME_DESIGN.md      # Full modified design doc & roadmap ([Implemented] vs [Planned])
├── changelog/          # One .txt file per version (e.g. v1.0.0.txt)
├── css/
│   ├── base.css        # Theme variables, resets, #app shell, button states, HUD, status pills
│   ├── rack.css        # Word rack card, tiles, callout animation, 5 .mat-* material styles
│   ├── tray.css        # Full-bleed WebGL #tray-canvas container, mode banner, toast
│   ├── controls.css    # Footer tool/action buttons and modals (Set, Pouch, End)
│   └── overlay.css     # Splash screen and 5-step tutorial overlay
└── js/
    ├── constants.js    # APP_VERSION, LETTER_PTS, LEN_TABLE, MAT_META, FACE_ROT, makeStarterPouch()
    ├── state.js        # Shared mutable state, dictCache, cached DOM refs, showToast, shuffle
    ├── audio.js        # Procedural wooden dice SoundFX (cup rattle, felt thud, wood clacks) + compressor
    ├── materials3d.js  # Procedural PBR textures/materials, studio env map, engraved 512x512 die faces
    ├── physics.js      # Three.js WebGL tray & beveled dice + cannon-es rigid-body physics, raycasting
    ├── dictionary.js   # British Scrabble Dictionary (CSW24 CDN) + definition fetcher (dictionaryapi.dev)
    ├── scoring.js      # computeScorePreview, validateSubmittedWord, updateRackHeader, renderRack
    ├── game.js         # drawUpToSeven, startEncounter, startNewRun, submitWord, flushDice, rerollUnlocked
    ├── ui.js           # updateHUD, openSetModal, openPouchModal, openEndModal
    ├── shake.js        # Multi-peak DeviceMotion shake-to-roll sensor + active-play guard
    ├── save.js         # localStorage save/load/clear for continuing runs
    ├── tutorial.js     # 5-step how-to-play overlay with Back/Next/Skip
    └── main.js         # Event delegation, splash/tutorial wiring, resize listener, window.onload bootstrap
```

## Working Rules & Token-Saving Tips

- **Stay zero-build:** Plain HTML, CSS, and browser ES modules (`<script type="module">`). Everything must run straight from GitHub Pages.
- **Edit narrowly:** Change only the relevant module (e.g. tweak scoring balance in `js/constants.js` or `js/scoring.js`, physics feel in `js/physics.js`, visual styling in the matching `css/*.css` file).
- **Avoid re-reading unchanged files:** Use the File Map above to jump directly to the file responsible for a task.
- **Preserve mobile UX:** Keep the `480px` portrait shell, `100dvh`, safe-area insets, and `touch-action` rules intact.
- **3D face alignment:** `FACE_ROT` in `js/constants.js` must stay matched to `.face-0`..`.face-5` transforms in `css/tray.css`.
- **Keep `memory.md` current:** If you add new modules, mechanics, or materials, update the relevant section briefly.
- **Legacy backup:** `clatter_v3_phase_1_prototype.html` is the original single-file prototype kept locally (not deployed to GitHub Pages).

## GitHub Pages Publishing

- **Repo:** `DonStarke/clatter` (public, default branch `main`)
- **Live URL:** `https://donstarke.github.io/clatter/`
- **Source:** `main` branch root (`/`)
- Deploy `index.html`, `css/*`, `js/*`, and `memory.md` (exclude local backups like `clatter_v3_phase_1_prototype.html`).
- If `git` is unavailable locally, publish via the GitHub CLI/API (`gh api` Git Trees/Commits API or Contents API).
