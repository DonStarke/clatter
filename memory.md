# Clatter — Project Memory

Compact reference for understanding the game, navigating the codebase, and keeping token usage low. **Read this file first before making changes, then open only the specific module(s) you need.**

## Mandatory Rules

1. **Always deploy to GitHub Pages:** After making any change to the game, always upload and update the live site on GitHub Pages (`https://github.com/DonStarke/clatter`, branch `main`, root `/`) so the latest version is immediately playable at **https://donstarke.github.io/clatter/** on a phone or any other device. Do not leave edits sitting only on the local machine.
2. **Always increment the version number:** On every update, bump `APP_VERSION` in `js/constants.js` (e.g. patch `v3.0.1` for fixes, minor `v3.1.0` for features) and update the matching `?v=X.Y.Z` cache-busting query strings in `index.html` and JS imports. The splash screen reads `APP_VERSION` automatically.
3. **Always create a new changelog file:** For each new version, create a separate `changelog/vX.Y.Z.txt` file listing the changes and additions made in that version. Do **not** read older changelog files unless the user explicitly asks about past history (saves tokens).

## Related Docs

- **`GAME_DESIGN.md`** — Current v3.0.0 game design overview and ruleset.
- **`changelog/`** — One `.txt` file per version (starting at `changelog/v1.0.0.txt`).

## What the Game Is

**Clatter** is a portrait-first, mobile-friendly **3D wooden letter-dice word game** built with vanilla HTML/CSS, ES modules, **Three.js + cannon-es** (via CDN import map), and procedural Web Audio (zero build step).

### Core Loop (v3.0.0)
- **Friendly 7-die wooden set** tuned for long words (~38% vowels/Y), including a purple-gold **Wild `?`** face on `d7` (tap to choose any letter A–Z!) and `QU` (10 pts, 2 letters). Can expand to 8 dice via the *Eighth Die* perk.
- **Goal:** Beat **5 escalating rounds** (`220`, `380`, `580`, `820`, `1,100`) to win the run, then optionally continue into **Endless Mode (Rounds 6+)** chasing personal bests!
- **Lock & Chase Rerolling:** Each round gives **4 turns** and a shared pool of **6 rerolls** (plus up to **+2 carryover rerolls** from spare turns).
  - Tap dice in the tray to **LOCK** them into the Word Rack; tapping **ROLL** rerolls **only the unlocked dice** in 3D physics!
  - Tap any single tile in the Word Rack to unlock just that die back to the tray.
- **Gold `★` Bonus Dice:** 1–2 playable dice glow gold after rolling. Using a Gold `★` die is optional and grants **`+2 Mult`** (or **`+4 Mult`** with *Midas Touch*). Locked Gold dice keep their `★` during partial rerolls.
- **Long-Word Momentum:**
  - **5+ letter words** build a **🔥 Hot Streak** (`+1 Mult` per consecutive 5+ word, up to `+5×`).
  - **6+ letter words** immediately refund **`+1 Reroll`**.
  - **7+ dice used** trigger a **✦ Full Tray Bonus** (`+25 pts`, `+2 mult`).
- **Between-Round Upgrades:** Clearing any round offers **1 of 3 simple perks** (*Wild Engraver*, *Golden Luck*, *Wordsmith*, *Deep Cup*, *Extra Turn*, *Midas Touch*, *Heavy Ink*, *Master Crafter*, *Eighth Die*).
- **Dictionary & Persistence:** Defaults to `DICT: UK` (`CSW24` via jsDelivr + `dictionaryapi.dev` fallback), toggleable to `DICT: FREE`. Auto-saves active runs (`clatter_save_v3`) and personal bests (`clatter_highscores_v3`). Shake-to-roll (`js/shake.js`) is currently unhooked/ignored by request.

### Scoring Formula
`total = pts * mult`
- Length base (`LEN_TABLE`): 2→(5,1), 3→(12,1), 4→(24,2), 5→(40,3), 6→(62,4), 7→(90,6), 8→(115,7), 9→(140,8).
- Each die adds its standard Scrabble value (`LETTER_PTS`, `? = 2`, `QU = 10`) + perk letter bonuses.
- Multipliers stack from word length, Gold `★` dice (`+2×` or `+4×` each), Hot Streak (`+1×`..`+5×`), Full Tray (`+25 pts, +2×` at 7+ dice), and active perks.

## File Map (Read Only What You Need)

```text
Clatter/
├── index.html          # Portrait shell, HUD, rack, 3D tray + Wild picker, perk/end modals, splash, tutorial (?v=X.Y.Z)
├── memory.md           # This file (lean code guide & mandatory rules)
├── GAME_DESIGN.md      # v3.0.0 rules & design overview
├── changelog/          # One .txt file per version (e.g. v3.0.0.txt)
├── css/
│   ├── base.css        # Theme variables, HUD, danger/low counters, Gold/Streak/Perk pills
│   ├── rack.css        # Word rack card, wooden/marked/wild tiles, digraph sizing, callout animation
│   ├── tray.css        # Full-bleed WebGL #tray-canvas container, definition card, Wild A-Z picker, toast
│   ├── controls.css    # Footer Roll/Submit buttons, End/Perk picker modal, Active Perks viewer
│   └── overlay.css     # Splash screen (with Best Run banner) and 4-step tutorial overlay
└── js/
    ├── constants.js    # APP_VERSION, LETTER_PTS (incl. '?' & QU), LEN_TABLE, 5-round + Endless config, friendly 7-die set
    ├── perks.js        # 9 between-round perks, modifier aggregation, rolling 3 choices, applying upgrades
    ├── state.js        # Shared mutable state, cached DOM refs, showToast
    ├── audio.js        # Procedural wooden dice SoundFX (cup rattle, felt thud, clacks, mark/wild/perk chimes)
    ├── materials3d.js  # Procedural PBR wood/felt textures, carved 512x512 faces (incl. purple-gold Wild '?'), ★ badge
    ├── physics.js      # Three.js WebGL tray & 7-8 wooden dice + cannon-es physics, Lock & Chase partial rolling, Gold ★ picker
    ├── dictionary.js   # British Scrabble Dictionary (CSW24 CDN), Wild-aware pickBonusGoldIndices(), definitions
    ├── scoring.js      # computeScorePreview (Gold, Streak, Perks, Full Tray), validateSubmittedWord, renderRack
    ├── game.js         # startRound, startNewRun, choosePerkAndStartNext, submitWord, Lock & Chase rerollBoard
    ├── ui.js           # updateHUD, Wild A-Z picker, Active Perks viewer, definition card, End/Perk modal
    ├── shake.js        # Legacy 6-DOF DeviceMotion sensor (currently unhooked while shake mechanic is ignored)
    ├── save.js         # localStorage save/load/clear (clatter_save_v3) + personal bests (clatter_highscores_v3)
    ├── tutorial.js     # 4-step how-to-play overlay with Back/Next/Skip
    └── main.js         # Event delegation, Wild die tap flow, splash/tutorial wiring, resize listener, boot
```

## Working Rules & Token-Saving Tips

- **Stay zero-build:** Plain HTML, CSS, and browser ES modules (`<script type="module">`). Everything must run straight from GitHub Pages.
- **Edit narrowly:** Change only the relevant module (e.g. tweak targets in `js/constants.js`, perks in `js/perks.js`, scoring in `js/scoring.js`, physics in `js/physics.js`).
- **Preserve mobile UX:** Keep the `480px` portrait shell, `100dvh`, safe-area insets, and `touch-action` rules intact.
- **Keep `memory.md` current:** If you add new modules or mechanics, update the relevant section briefly.
- **Legacy backup:** `clatter_v3_phase_1_prototype.html` is the original single-file prototype kept locally (not deployed to GitHub Pages).

## GitHub Pages Publishing

- **Repo:** `DonStarke/clatter` (public, default branch `main`)
- **Live URL:** `https://donstarke.github.io/clatter/`
- **Source:** `main` branch root (`/`)
- Deploy `index.html`, `css/*`, `js/*`, `changelog/*`, `GAME_DESIGN.md`, and `memory.md` (exclude local backups like `clatter_v3_phase_1_prototype.html`).
- If `git` is unavailable locally, publish via the GitHub CLI/API (`gh api` Git Trees/Commits API or Contents API).
