# Clatter — Game Design Overview (v2.0.0)

## Vision

**CLATTER** is a portrait-mode, tactile 3D wooden letter-dice word game designed around phone motion sensors, crisp linear haptics, and warm procedural wooden dice audio. Shake your phone like a leather dice cup, toss 7 classic wooden letter dice onto an emerald felt tray, and craft high-scoring words across an 8-round escalation of marked-dice constraints.

---

## Core Loop & Rules

- **8-Round Run Structure:**
  - **4 turns** per round.
  - **Rounds 1–2 (Long Words):** Targets `180` and `260` — build long, high-value words with no forced dice.
  - **Rounds 3–4 (1 Marked Die):** Targets `300` and `360` — **1 gold-highlighted die (`★`)** must be included in every submitted word.
  - **Rounds 5–6 (2 Marked Dice):** Targets `400` and `460` — **2 gold-highlighted dice (`★`)** must be included in every submitted word.
  - **Rounds 7–8 (3 Marked Dice):** Targets `500` and `560` — **3 gold-highlighted dice (`★`)** must be included. Clearing Round 8 wins the run!
- **Fixed 7-Die Wooden Set (No Bag, No Special Materials):**
  - All 7 dice are uniform carved wood with standard Scrabble letter points (`A–T = 1`, `D/G = 2`, `B/C/M/P = 3`, `F/H/V/W/Y = 4`, `K = 5`, `J/X = 8`, `QU/Z = 10`).
  - Covers all 26 letters across 42 faces, with **`QU`** replacing `Q` (counting as 2 letters in word length and 10 Scrabble points):
    - `d1`: `A, E, I, O, U, E`
    - `d2`: `A, E, I, O, U, Y`
    - `d3`: `S, T, R, N, L, E`
    - `d4`: `S, T, R, N, D, A`
    - `d5`: `C, M, P, H, L, O`
    - `d6`: `D, G, B, F, W, I`
    - `d7`: `K, V, J, X, Z, QU`
- **Smart Post-Roll Marking:**
  - After all 7 dice settle on the felt, the game selects the required `1`, `2`, or `3` highlighted dice from combinations guaranteed to have rich playable word options in `CSW24` (tiered preference for ≥ 5 words of 4+ letters and ≥ 10 total words, stepping down gracefully, with a free auto-reroll fallback if zero combos exist).
  - Marked dice glow warm gold in 3D with a pulsing felt halo ring and floating `★` badge.
- **Full-Board Rolling & Shake Controls:**
  - **4 full-board rerolls** per turn (tap **ROLL ALL** or shake your phone firmly).
  - No per-die locking — every reroll tumbles all 7 dice fresh and assigns new smart marks upon landing.
  - Drag dice gently around the felt tray to organize and inspect letters without spending a reroll.
- **Word Building & Validation:**
  - Tap dice in the tray to add to the Word Rack; tap any tile in the rack to remove it and all later letters.
  - Submit requires at least 2 letters and every currently marked `★` die.
  - `DICT: UK` validates against the British Scrabble Dictionary (`CSW24` via jsDelivr, with online API fallback) only on submit, displaying definitions above the tray and on the round-end modal. `DICT: FREE` allows any 2+ letter word.
- **Scoring Formula:**
  `Word Score = (Base Length Pts + Letter Pts + Full Tray Bonus) × Mult`
  - Standard Scrabble `LETTER_PTS` (with `QU = 10`).
  - `LEN_TABLE`: 2→(5, 1×), 3→(10, 1×), 4→(20, 2×), 5→(35, 3×), 6→(55, 4×), 7→(80, 6×), 8→(95, 7×).
  - **Full Tray Bonus (all 7 dice used):** `+20 pts`, `+2 mult`.
- **Onboarding & Persistence:**
  - Splash screen with version badge, auto-saved **Continue Game** (`localStorage` key `clatter_save_v2`), and **New Game**.
  - 4-step interactive **How to Play** tutorial on New Game with a **Skip** button.
