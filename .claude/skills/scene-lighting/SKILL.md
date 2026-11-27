---
name: scene-lighting
description: Add, move or tune the lights in Five Nights at 현화, so that only what a visible light source reaches can be seen and the rest stays dark. Use when the user says a screen is too bright or too dark, that everything is visible, that light reaches everywhere, wants a room, the office, the corridor outside a door or the title screen darker, scarier or moodier, or when adding a room or moving where a monster stands. Korean triggers include 너무 밝다, 너무 어둡다, 조도, 조명, 빛, 어둠, 그림자, 다 보인다, 안 보인다, 분위기, 무섭게.
---

# Scene lighting

Every scene is drawn fully visible first. A darkness layer then covers it, with holes only where a light reaches. Darkness must come from missing light, never from dark paint: wall and floor colors (`PAL`) stay light, and `RIGS` decides what is seen.

## The one rule

**Every lit area needs a light source the player can see** (a lamp, a monitor, a spotlight, a button LED). If nothing in the picture explains the light, remove the light. If the user says "light reaches everywhere", the fix is fewer or shorter-reaching lights, not a darker overlay on the whole screen.

A good screen has both: a clearly lit area and a clearly dark one. `tests/render.test.js` enforces this for every room (at least 5% lit, at least 30% dark).

## Where things are (`src/assets.js`)

| Scene | Lights are defined in | Notes |
|---|---|---|
| CCTV rooms | `RIGS.<room>.lights` | Room coordinates: x 0 left wall to 1 right wall, y 0 ceiling to 1 floor, z 0 camera to 1 far wall |
| Outside the office doors | `doorScene` | Only a bare wall with light falling on it, on purpose: the user wants nothing to look at there except a monster. `doorSpot` and `doorLight` bring the monster closer and brighter as it waits |
| Office | `officeLightMaps` | Screen-space pools: desk lamp, monitors, button LEDs, light spilling in from a lit doorway |
| Title | Uses `RIGS.westHall` | The approaching figure is placed in `drawTitleFeed` in `src/ui.js` |

A light is `{ x, y, z, r, a }`: `r` is how far it reaches (room width = 1) and `a` its strength. Add `to: [x, y, z]`, `spread` and `soft` (degrees) to aim it. Use the helpers `lampDown(x, y, z, r, a)` for a shaded ceiling lamp and `spot(x, y, z, to, r, a)` for a spotlight.

- **To make an area darker:** lower `r` first. Lowering `a` only dims the middle.
- **To change how black the dark is everywhere:** `graphics.darkness` in `data/config.js` (the owner's knob). Do not change it to fix one room.
- **Monsters are lit by where they stand**, not by the pixels behind them. `RIGS.<room>.spots` holds `[x, z]` per monster. A monster in the dark shows only as a silhouette. The owner had glowing eyes removed, so do not add them back. Move the spot, or the light, if a face must be visible.

## Drawing order

1. Walls, floor, props, unlit lamp bodies.
2. `rig.LR.paint(c)`: the darkness layer.
3. Anything that glows by itself: lit bulbs, beams (`lampGlow`, `lightBeam`, `glowDot`).

Draw a glow before step 2 and it disappears. In the office the same order is in `Office.render` in `src/views.js`: the lit doorway, the monster in it and the button LEDs are drawn after `PH.officeDark`.

Things drawn live over a baked room (the curtain in `drawCove`) must cover themselves: the room skips that rectangle with `paint(c, except)` and the live code draws `LR.dark()` over it.

## Workflow

1. Capture before: `node tools/screenshots.js <scratch>/before` (see the `visual-review` skill).
2. Print what the lights do, without a browser:
   ```bash
   node -e "const g=require('./tests/harness').boot();console.log(g.PH.roomLight('westHall',0.5,1,0.2))"
   ```
   `PH.roomLight(room, x, y, z)` returns 0 to 1. `PH.camSpot(id, room)` shows where a monster stands, `PH.doorLight(D, ratio)` how lit the monster at the door is.
3. Change `RIGS`, capture again, and compare numbers as well as pictures:
   ```bash
   node tools/brightness.js <scratch>/before <scratch>/after
   ```
   "어둠" is the share of the screen under 10% brightness and "밝음" the share over 40%. A screen where 어둠 went up but 밝음 fell to 0 is just invisible, not moody.
4. `npm test`, then `npm run test:browser`.
5. Tell the user which lights changed and show before and after. Nobody has judged flicker or motion until someone plays it.

## Limits

- No WebGL and no pixel reads (`file://`). The darkness layer is plain canvas drawing with `destination-out`.
- The darkness layer and all room lights are baked once. Per-frame work is one small canvas for the office and a cross-fade per monster, so it runs on computers without a GPU. Keep it that way.
- Respect `Save.data.reduceFlash` for any flicker (`roomFlicker`).
