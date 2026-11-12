---
name: visual-review
description: Capture every screen of Five Nights at 현화 in a real browser and review the graphics before and after a change. Use when the user wants the graphics, lighting, colors, HUD, title or effects changed, says something looks wrong, ugly, too dark or too bright, or after editing src/assets.js, src/fx.js, src/views.js or drawing code in src/ui.js. Korean triggers include 그래픽, 화면, 조명, 색감, 너무 어둡다, 너무 밝다, 이상해 보인다, 스크린샷.
---

# Visual review

Judge graphics by looking at real screens, not by reading drawing code. Tests only prove the code runs.

## Workflow

1. **Capture the current state** before editing:
   ```bash
   node tools/screenshots.js <scratch-folder>/before
   ```
   It saves one PNG per screen plus `sheet-N.png`, which holds six screens per image. Read the sheets first because they cost far less than opening each screen. Use your scratchpad, not the project folder.

2. **Make the change.**

3. **Capture again and compare.** `node tools/brightness.js <before> <after>` prints how much of each screen is dark and how much is bright, which is a quick check that a change did what you meant. To retake only some screens, use `--only=<part of name>`, for example `--only=cam-1`. Open a single screen at full size when judging details. Use `--size=1920x1080` to check how it looks on a large screen.

4. **Run the checks:**
   ```bash
   npm test
   ```
   ```bash
   npm run test:browser
   ```

5. **Check speed** if you added anything drawn every frame. A full-screen `filter`, `shadowBlur` or blend mode is the usual cause of slowdowns. Gate it with `Fx.level()` so slow computers skip the expensive part. If frames suddenly drop to 0-2 per second in an automated window while timers keep running, compare against a blank page first: automated windows stop producing frames by themselves. Use `launch` from `tools/cdp.js`, which prevents this.

6. **Report honestly.** Say what you looked at and whether it improved. Attach or name the before and after images. Nobody has judged motion until someone watches the game run, so say so if you only checked still images.

## What to look for

| Problem | Likely cause | Fix |
|---|---|---|
| A character looks pasted on or too bright | Drawn without a scene color | Pass `kind: 'cam'` or `kind: 'door'` to `PH.drawMonster`, and tune `VARIANT` |
| A character looks like a ghost | Bright background and bloom behind it | Raise contrast in `VARIANT`, or lower the bloom amount |
| A bust photo floats in the air | No body | Pass `body: true` to `PH.drawMonster` |
| A room is too dark or too bright, or everything in it is visible | Its lights reach too far or not far enough | Use the `scene-lighting` skill: change `r` and `a` in `RIGS`, never the wall colors |
| A lamp, sign or pair of eyes that should glow is dark | Drawn before the darkness layer | Draw it after `LR.paint` (rooms) or `PH.officeDark` (office) |
| The camera feed is colorless or muddy | Grading is too strong | Tune `Fx.gradeCctv` |
| One capture is unexpectedly dark, or a lit doorway shows black | The random light flicker was caught (a light with a monster in it is off one frame in five) | Retake it before changing anything |

## Rules for this project

- **No WebGL and no pixel reads.** On `file://`, images count as cross-origin. `texImage2D` and `getImageData` throw `SecurityError`, which once froze the game. Use `drawImage` with blend modes instead.
- **Color goes on after the characters.** The camera feed draws room and characters first, then `Fx.gradeCctv`. If you grade a room before the characters are on it, they look pasted on again.
- **Bake what does not change.** Draw static art once with `bakeCanvas`, and add it to `PH.bakeList` so the game does not stutter on first use.
- **Respect `Save.data.reduceFlash`.** No white flashes or fast flicker when it is on.
- **User art still wins.** A PNG at `assets/img/...` replaces the drawn version, so keep the `Assets.get(...)` checks.
