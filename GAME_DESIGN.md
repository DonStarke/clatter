# Clatter — Game Design Overview (v3.0.0)

## Vision

**CLATTER** is a portrait-mode, tactile 3D wooden letter-dice word game focused on **Lock & Chase** excitement, crafting long words, and satisfying between-round upgrades. Roll 7 friendly carved wooden dice onto an emerald felt tray, lock the letters you want in your Word Rack, gamble rerolls to chase 6–7+ letter monsters, weave in Gold `★` bonus dice and Wild `?` faces, and pick upgrades across a winnable 5-round run (plus Endless Mode).

---

## Core Loop & Rules

- **5-Round Run + Endless Mode:**
  - **4 turns** and a shared pool of **6 rerolls** per round.
  - **Round 1 (`220`):** Warm Up — 1 Gold `★` bonus die.
  - **Round 2 (`380`):** Heating Up — 1 Gold `★` bonus die.
  - **Round 3 (`580`):** Big Words — 1 Gold `★` bonus die.
  - **Round 4 (`820`):** Double Gold — 2 Gold `★` bonus dice.
  - **Round 5 (`1,100`):** Final Round — 2 Gold `★` bonus dice. Clearing Round 5 wins the run!
  - **Endless Mode (Rounds 6+):** After beating Round 5, optionally pick another upgrade and continue into escalating Endless rounds (`1,480`, `1,970`, `2,570`...) chasing personal bests.
  - **Spare-Turn Carryover:** Each unused turn when clearing a round grants **+1 bonus reroll** (up to `+2`) in the next round.
- **Friendly 7-Die Wooden Set (with Wild `?`):**
  - Tuned for smooth 5–7+ letter words (~38% vowels/Y) without dead-letter lockouts:
    - `d1`: `A, E, I, O, U, E`
    - `d2`: `A, E, I, O, U, Y`
    - `d3`: `S, T, R, N, L, E`
    - `d4`: `S, T, R, N, D, A`
    - `d5`: `C, M, P, H, L, O`
    - `d6`: `D, G, B, F, R, I`
    - `d7`: `?, K, V, W, Z, QU` (`?` = purple-gold **Wild** face, pick any letter A–Z!)
- **Lock & Chase Rerolling:**
  - Tapping dice in the tray locks them into your **Word Rack**.
  - Tapping **ROLL** rerolls **only the unlocked dice** on the felt (or all dice if your rack is empty).
  - Tapping any tile in the Word Rack removes **only that single tile**, making partial-word editing effortless.
  - Locked Gold `★` dice stay golden across partial rerolls!
- **Gold `★` Bonus Dice (Pure Reward, Never Mandatory):**
  - After rolls settle, 1–2 playable dice glow warm gold (`★`).
  - Including a Gold `★` die in your word adds **`+2 Mult`** (or **`+4 Mult`** with *Midas Touch*).
- **Long-Word Momentum:**
  - **5+ letter words** build a **🔥 Hot Streak** (`+1 Mult` per consecutive 5+ word, up to `+5×`).
  - **6+ letter words** refund **`+1 Reroll`** immediately!
  - **7+ dice used (Full Tray):** `+25 pts`, `+2 mult`.
- **Between-Round Perks (Pick 1 of 3):**
  - After clearing every round, choose 1 of 3 simple upgrades: *Wild Engraver* (upgrade a rare face to `?`), *Golden Luck* (`+1` Gold `★` die), *Wordsmith* (`+2×` on 5+ letters), *Deep Cup* (`+2` rerolls/round), *Extra Turn* (`5` turns/round), *Midas Touch* (Gold `★` gives `+4×`), *Heavy Ink* (`+3` base pts/letter), *Master Crafter* (`+30 pts & +2×` on 6+ letters), or *Eighth Die* (add a friendly 8th die `E, A, S, T, R, ?`).
- **Scoring Formula:**
  `Word Score = (Base Length Pts + Letter Pts + Perk/Full-Tray Pts) × (Base Length Mult + Gold ★ Mult + Streak Mult + Perk/Full-Tray Mult)`
  - `LEN_TABLE`: 2→(5, 1×), 3→(12, 1×), 4→(24, 2×), 5→(40, 3×), 6→(62, 4×), 7→(90, 6×), 8→(115, 7×), 9→(140, 8×).
- **Dictionary & Persistence:**
  - `DICT: UK` validates against `CSW24` on submit with definitions; `DICT: FREE` allows any 2+ letter word.
  - Auto-saves active runs (`clatter_save_v3`) and tracks personal best run score, highest round, and top word (`clatter_highscores_v3`).
