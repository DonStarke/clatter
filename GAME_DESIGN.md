# Clatter — Game Design Overview & Roadmap

Modified from the original design conversation to reflect the current **v1.0.0** build accurately while preserving the full roguelike vision. Every feature is marked **`[Implemented]`** or **`[Planned]`** so future work never confuses live mechanics with roadmap goals.

## Vision

**CLATTER** is a portrait-mode, tactile 3D wooden word-building roguelike designed around phone motion sensors (Pixel 9 accelerometer/gyroscope), crisp linear haptics, and warm procedural wooden dice audio. You shake your phone like a leather dice cup, toss custom lettered dice onto a felt tray, and forge high-scoring words to beat escalating encounters.

---

## Core Loop & Rules

- **Run Structure:**
  - `[Implemented]` Endless escalating encounters (`ENC 1`: 250 target, `+190` per encounter), **4 turns** per encounter.
  - `[Planned]` **8 Chapters**, each with 3 encounters: **Standard Trial → Elite Trial → Boss**.
- **The Pouch & The Tray:**
  - `[Implemented]` **12-die starter pouch** (3 vowel dice + 9 balanced dice across Wood, Ivory, Brass, Glass, Magnet). Draw up to **7 dice** per turn.
  - `[Planned]` Tighter 7-die starter pouch option (2 Vowel, 3 Common Consonant, 2 High-Value Consonant) once **The Foundry** and **Smelting** are added.
- **Rolling & Shake Controls:**
  - `[Implemented]` Tap **ROLL** or give the phone a firm multi-peak shake (`DeviceMotionEvent`, tuned with 3 peaks in 700ms so lowering/tilting won't trigger rolls). Optional shake permission badge (`SHAKE: TAP / READY / BLOCKED`).
  - `[Planned]` **Shake Velocity:** Gentle shake = low-bounce roll keeping heavy dice near their previous face; hard shake = max randomness & High-G Relic triggers.
  - `[Planned]` **Pinball Nudge (1x per encounter):** Sharp tilt/flick nudges a die one face over; flicking too hard causes a **Tilt** knocking adjacent dice.
- **Lock, Set, Flush & Re-roll:**
  - `[Implemented]` **2 rerolls per turn** (unlocked dice only).
  - `[Implemented]` **LOCK mode** to keep dice across rerolls/flushes.
  - `[Implemented]` **SET mode** (`1` token per encounter) to rotate any die to a chosen face.
  - `[Implemented]` **FLUSH** discards unlocked dice and redraws (costs 1 turn).
  - `[Planned]` Tune to **1 Free Re-roll per turn** + Gold rewards for unused Turns and Re-rolls once the shop economy is live.
- **Word Building & Validation:**
  - `[Implemented]` Tap dice in the tray to add to the Word Rack; tap a tile again to remove, or use `◀ ▶` to reorder.
  - `[Implemented]` `DICT: FREE` (any 2+ unused letters) or `DICT: ONLINE` (`api.dictionaryapi.dev` with 2.5s offline fallback).
  - `[Planned]` Swipe across tray faces to spell and flick upward to submit.
- **Scoring Formula:**
  `Word Score = (Base Length Pts + Letter Pts + Bonuses) × Mult`
  - `[Implemented]` Scrabble-style `LETTER_PTS` (A/E/S/T = 1, J/X = 8, Q/Z = 10).
  - `[Implemented]` `LEN_TABLE`: 2→(5, 1x), 3→(10, 1x), 4→(20, 2x), 5→(35, 3x), 6→(55, 4x), 7→(80, 6x); longer adds `+15 pts / +1 mult` per extra letter.
  - `[Implemented]` **Full Tray Bonus (7 dice):** `+20 pts`, `+2 mult` *(original doc envisioned `×2` final multiplier — tunable)*.
- **Onboarding & Persistence:**
  - `[Implemented]` Splash screen with version badge, auto-saved **Continue Game** (`localStorage`), and **New Game**.
  - `[Implemented]` 5-step interactive **How to Play** tutorial on New Game with a **Skip** button.

---

## Dice Materials

| Material | Status | Feel & Sound | Scoring Effect |
| --- | --- | --- | --- |
| **Wood** | `[Implemented]` | Standard weight/bounce, warm hollow wood knock & felt thud | No special effect (letter pts only) |
| **Ivory** | `[Implemented]` | Brighter ceramic/ivory click | `+15` Base Points |
| **Brass** | `[Implemented]` | Deeper, heavier metallic knock | `+4` Mult *(vision doc: +2 Mult)* |
| **Glass** | `[Implemented]` | Crisp high clink + shatter SFX | `×2` Mult, **1-in-6 chance to shatter** permanently after scoring *(vision doc: ×2 total score)* |
| **Magnet** | `[Implemented]` | Double snappy clack | `+10` Base Points per adjacent die in the Word Rack *(vision doc: touching dice on tray)* |
| **Loaded** | `[Planned]` | Off-center rattle | Pick one face; 50% chance to land face-up |

---

## The Shop Phase: The Foundry `[Planned]`

Between encounters, spend **Gold** (awarded for clears + unused Turns/Re-rolls) across four categories:

### 1. Forge New Dice
- **Digraph Die:** Faces feature two-letter combos (`TH`, `CH`, `SH`, `QU`, `ST`, `ING`) counting as 2 letters for Length Bonuses.
- **Suffix Die:** Loaded with `S`, `S`, `ED`, `ER`, `LY`, `Y` to reliably extend base words.
- **Wild Die:** Two blank wildcard faces (choose any letter) and four low-scoring vowels.

### 2. Chisel & Enamel (Face Upgrades)
- **Chisel:** Permanently carve a new letter or digraph over an unwanted face.
- **Gild:** Paint a face gold; using it grants `+3 Gold`.
- **Echo Etching:** Face counts twice in your word (e.g. `L` → `LL`, `E` → `EE`).
- **Multiplier Inlay:** Adds `+2x Mult` whenever that specific face is scored.

### 3. Temper Materials
Change a die's material (Wood, Brass, Glass, Loaded, Magnet, Ivory) to alter both physics/audio and scoring.

### 4. Relics (Max 5) & Smelting
Passive rule-breakers that define a run:
- **Heavy Hand:** High-G shake grants all dice `+4` Base Points, but doubles Glass shatter risk.
- **Palindrome Mirror:** Palindromes score `×4`.
- **Prefix Engine:** Words starting with `UN-`, `RE-`, or `PRE-` refund your Turn.
- **Vowel Tax:** Every vowel grants `+2 Mult`, but costs `1 Gold`.
- **Smelt:** Pay Gold to permanently destroy a die, thinning your Pouch so custom dice appear more often.

---

## Boss Encounters `[Planned]`

Every 3rd encounter introduces a Boss rule:
- **The Censor:** Bans one random letter per turn; dice showing that letter are locked out.
- **The Glass Floor:** Shake gently; shaking above a moderate G-force cracks the tray and drops one random die for that turn.
- **The Minimalist:** Words longer than 4 letters score `0`, pushing high-value letters and Brass/Glass combos.
- **The Rust:** After every roll, one unused die turns to **Lead** (0 points, cannot be re-rolled) for the rest of the encounter.
