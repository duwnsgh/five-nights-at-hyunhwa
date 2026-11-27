---
name: balance-tuning
description: Tune the difficulty of Five Nights at 현화 and measure the result with the bot simulator. Use when the user wants the game easier or harder, asks about survival rates, says a monster is too strong or too weak, or changes AI levels, power drain, patience or night settings in data/config.js. Korean triggers include 난이도, 밸런스, 생존율, 너무 어렵다, 너무 쉽다, 괴물이 너무 세다.
---

# Balance tuning

Change balance by measuring it, not by guessing. The simulator runs virtual players on the real game code.

## Workflow

1. **Measure the current state** and keep the output for comparison:
   ```bash
   npm run sim
   ```
   This runs 300 games per bot on the exhibition night. For a normal-mode night, use `node tools/simulate.js 300 <night> CONFIG.exhibition=false`.

2. **Try values without editing files.** Add `path=value` overrides. They only apply to that run:
   ```bash
   node tools/simulate.js 200 1 CONFIG.power.perUsage=0.25 EXHIBITION_NIGHT.patience=6
   ```
   Run several candidates in parallel when comparing.

3. **Apply the winner to `data/config.js`.** Keep the Korean comments accurate, because the owner tunes this file without knowing how to code.

4. **Verify:**
   ```bash
   npm test
   ```
   `tests/rules.test.js` has balance guards. If a guard fails, either the change broke the game or the target moved. Decide which, and only then update the guard.

5. **Report a before and after table** to the user, and say that bots are a baseline, not real people. Real first-time players will usually do worse than the `초보` bot, so suggest a playtest with a few people for final numbers.

## What to aim for

Exhibition night (`EXHIBITION_NIGHT`), current values for reference. In November 2026 the owner asked for a much harder game, so the targets are low on purpose:

| Bot | Target | Current |
|---|---|---|
| 초보 (beginner) | 3–10% | about 1% (below target, see below) |
| 보통 (average) | 15–25% | about 1% |
| 숙련 (expert) | 25–40% | about 1% |
| 카메라 안 쓰기 (never uses the camera) | under 5% | 0% |
| 조명만 쓰기 (lights only) | no target | 100% |
| 양쪽 문 계속 닫기 (both doors shut) | 0% | 0% |

On 2026-11-27 마빡유빈 (m4) became a normal door monster that the door light shows. Since then nothing forces the camera, so the lights-only bot always wins. The owner chose to accept this, and the lights-only guard was removed from `tests/rules.test.js`. If the owner later wants the camera to matter again, the simplest fix discussed was to make 외계인 마유빈 (m3) run on its own when the curtain camera (CAM 1C) has not been checked for a while.

Later on 2026-11-27 the owner asked that 0% power always kill, even if 6 AM comes during the blackout. Experts used to win by outlasting the blackout, so every bot fell to about 1% (experts hit a blackout in 97% of games). Skill barely matters in this mode now. This was reported to the owner and not yet retuned. The guards that the beginner wins over 3% and that the expert beats the beginner were moved to easy mode. Restore them for the exhibition night once it is retuned.

Easy mode (`EASY_NIGHT`, the 이지 모드 button on the title) is tuned separately. Measure it with `node tools/simulate.js 300 easy`:

| Bot | Target | Current |
|---|---|---|
| 초보 (beginner) | 50–80% | about 71% |
| 보통 (average) | 85–98% | about 96% |
| 숙련 (expert) | 90–99% | about 97% |

Skill must still pay off: expert above average above beginner. `tests/rules.test.js` checks that in easy mode the beginner wins over 40% of 60 games and less often than the expert.

Normal mode should get harder each night. Night 1 should be the easiest.

## Reading the numbers

| Symptom | Likely cause | Try |
|---|---|---|
| Expert wins less than or the same as average | Power is too tight, so skill cannot help | Lower `CONFIG.power.perUsage` |
| `blackoutPct` is high for good bots | Same as above | Lower `perUsage` or `power.nightExtra` |
| Bots win while in a blackout | Blackout is too long | Lower `CONFIG.power.blackout.max` |
| Never-uses-camera bot wins | Doors do not matter | Lower `patience` |
| One monster dominates `deathBy` | That monster's AI level is too high | Lower its `ai` or `hourBoost` |
| Beginners die to `m3` | Too little time to react | Raise `MONSTERS.m3.runDur` |

## Settings

All are in `data/config.js`:

- `CONFIG.power.perUsage`, `CONFIG.power.nightExtra`: power drain
- `CONFIG.power.blackout`: blackout length
- `CONFIG.foxKnockBase`, `CONFIG.foxKnockStep`: power lost when 괴물3 knocks
- `CONFIG.hourSeconds`: game length (blackout length scales with it)
- `EXHIBITION_NIGHT` and `NIGHTS[n]`: `ai` (0–20), `hourBoost`, `patience`
- `EASY_NIGHT`: the same fields, plus `powerMul` (power drain multiplier, 1 = same as normal) and `visualCues` (red edge warning). It only affects easy mode
- `MONSTERS.<id>`: `interval`, `patienceMul`, `runDur`
- `CONFIG.doorGiveUp`: how long a monster stays at a closed door before it leaves (`[min, max]` seconds). Short values keep monsters from standing at the door for a long time

## Things to avoid

- Do not change the same setting for both exhibition and normal mode by accident. `CONFIG.exhibition: true` uses `EXHIBITION_NIGHT`, not `NIGHTS[1]`.
- Do not judge from small runs. Use at least 200 games per bot before deciding.
- If you add a new mechanic, add or update a bot in `tools/simulate.js`. Bots only see what a player could see, so give them the same information.
