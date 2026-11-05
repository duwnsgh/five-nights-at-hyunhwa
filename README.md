# Five Nights at 현화

A 2D survival-horror game where you hold out until 6AM in an office with doors, lights, CCTV and limited power.
It is plain HTML5 Canvas and JavaScript, with no build step.

## How to run
- **Simplest:** double-click `index.html` (Chrome or Edge recommended).
- **Development server:** `powershell -ExecutionPolicy Bypass -File tools/serve.ps1`, then open http://localhost:8123

## Exhibition mode (currently on)
- In `data/config.js`, `exhibition: true` makes the game play **only day 1, on repeat**. Clear or game over returns to the title, and clicking anywhere starts again.
- One game takes about **3 minutes** (`hourSeconds: 30`, so 30 s per in-game hour). Raising this number makes games longer.
- Difficulty is set in `NIGHTS[1]` in `data/config.js` (starting AI levels plus the `hourBoost` increases each hour).
- Set `exhibition: false` to switch back to normal mode: nights 1–6 plus custom night.

## Controls
| Input | Action |
|---|---|
| Move the mouse to the screen edges / ← → | Look left and right in the office |
| Hover over the "카메라" bar at the bottom / Space | Raise or lower the CCTV |
| Click the red button / A, D | Left / right door |
| Click the white button / Q, E | Left / right light |
| Esc | Back to the title |
| \` (backtick) | Debug panel (monster positions; `[` `]` change time speed, `P` drains the power) |

## Game rules (Night 1 to 6, plus Custom Night)
- **Power:** usage = 1 + left door + right door + light + camera. It drains every second. At 0 you get the blackout sequence.
- **괴물1 (left) and 괴물2 (right):** walk along the corridors to the doors. If the door is closed when they reach it, they go back to the hall.
  If the door is open while you are looking at the camera, they sneak into the office. When you lower the camera, the jumpscare plays.
- **괴물3 (curtain stage, CAM 1C):** advances one stage at a time while you are not watching the cameras. At stage 3 it runs down the west corridor.
  If the left door is closed it knocks and takes power (more each time). If the door is open, the jumpscare plays.
- **괴물4:** starts moving only after 괴물1 and 괴물2 have left the stage. It does not move while you are watching it on camera.
  If the right door is open while you are looking at a camera other than CAM 4B, it attacks.
  In a blackout it appears at the left door with music-box music.

## Folder layout
```
index.html
data/config.js     ← balance, map, monster names/paths, AI levels per night, phone lines (edit these)
src/assets.js      image loading + placeholder graphics
src/audio.js       sounds (placeholder synthesized sounds)
src/systems.js     save, power, monster AI
src/views.js       office and CCTV screens
src/ui.js          title, custom night, 6AM, game over, HUD
src/game.js        main loop and input
assets/img/        ← put your images here
assets/sfx/        ← put your sound effects here
```

## Character images
Replace `assets/img/monsters/m1.png` ~ `m4.png` (transparent PNGs) and the change shows up everywhere: office doors, CCTV, jumpscares, title and custom night.
Size, bust (upper-body) mode, glowing-eye positions in the dark and the jumpscare zoom area are set in the `sprite` entries in `data/config.js`.
(Originals are in `images/`: m1 = 1 (3), m2 = 1 (4), m3 = 1 (2), m4 = 1 (1))

## Swapping images (backgrounds etc., optional)
Backgrounds are drawn in code, so these files are not required. Add them only if you want to use your own artwork.
Put a **PNG** at the path below and it is used automatically. Any image you have not added stays as the placeholder graphic.
Placeholder screens also show their file path in the bottom-left corner.

### Office (1600×720, all layers drawn at the same size)
| File | Contents |
|---|---|
| `office/office.png` | Base office background |
| `office/light_left.png`, `light_right.png` | Lit left/right doorway (transparent PNG, only the doorway area drawn) |
| `office/m1_left.png` | 괴물1 standing at the left door (shown when the light is on) |
| `office/m2_right.png` | 괴물2 standing at the right door |
| `office/door_left.png`, `door_right.png` | Closed shutter (slides down inside the doorway) |
| `office/m4_powerout.png` | 괴물4's eyes/face at the left door during a blackout |

Door positions: left `x140 y150 w220 h450`, right `x1240 y150 w220 h450` (can be changed in `config.js`)

### CCTV (1280×720)
- Base room image: `cam/<room>.png`
- Monster overlay (transparent PNG drawn over the room image): `cam/<room>_<monster>.png`

| Room key | CAM | Monsters that can appear |
|---|---|---|
| `stage` | 1A Main stage | m1, m2, m4 |
| `hall` | 1B Dining hall | m1, m2, m4 |
| `cove` | 1C Curtain stage | `cove_m3_0` ~ `cove_m3_3` (curtain stages 0–3; stage 3 is empty) |
| `backstage` | 5 Backstage | m1 |
| `storage` | 3 Storage | m1 |
| `westHall` | 2A West hall | m1, `westHall_m3_run` (괴물3 running) |
| `westCorner` | 2B West hall end | m1 |
| `restroom` | 7 Restrooms | m2, m4 |
| `kitchen` | 6 Kitchen | audio only (no image needed) |
| `eastHall` | 4A East hall | m2, m4 |
| `eastCorner` | 4B East hall end | m2, m4 |

Example: `assets/img/cam/hall.png` (empty hall) + `assets/img/cam/hall_m1.png` (괴물1 only, transparent background)

### Other
- `jumpscare/m1.png` ~ `m4.png` (1280×720)
- `ui/title.png` (title background, 1280×720)

## Swapping sounds
Put an `assets/sfx/<key>.mp3` file in place. Any missing sound is replaced by a synthesized placeholder.

`door` `light`(loop) `cam_switch` `cam_up` `step` `scream` `chime` `knock` `powerdown` `musicbox`(loop) `laugh` `clatter` `run` `ambient`(loop) `error` `sting` `ring`

## Changing names
Edit `name` in `MONSTERS` in `data/config.js`. Changing it there updates every on-screen label.
