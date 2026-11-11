# Five Nights at 현화

A 2D survival-horror game where you hold out until 6AM in an office with doors, lights, CCTV and limited power.
It is plain HTML5 Canvas and JavaScript, with no build step.

## How to run
- **Simplest:** double-click `index.html` (Chrome or Edge recommended).
- **Development server:** `npm start` (or `powershell -ExecutionPolicy Bypass -File tools/serve.ps1`), then open http://localhost:8123

## Exhibition mode (currently on)
- In `data/config.js`, `exhibition: true` makes the game play **only one night, on repeat**. Clear or game over returns to the title, and clicking anywhere starts again.
- One game takes about **3 minutes** (`hourSeconds: 30`, so 30 s per in-game hour). Raising this number makes games longer.
- Difficulty is set in `EXHIBITION_NIGHT` in `data/config.js` (starting AI levels, `hourBoost` increases each hour, and `patience`).
- Set `exhibition: false` to switch back to normal mode: nights 1–6 plus custom night (`NIGHTS` in the same file).

### Running an exhibition
- Press **F** for full screen.
- The title screen shows how many games were played, how many survived and the best time. These are saved in the browser.
- After a game over, a click retries straight away. If nobody touches it for 10 s, it returns to the title for the next visitor.
- The debug panel is locked in exhibition mode so visitors cannot open it by accident. To use it, open the game with `?debug` on the end of the address (for example `http://localhost:8123/?debug`). On the title screen in debug mode, **R** resets the visitor stats.
- The title screen warns about loud sounds and flashing. **L** turns on reduced flashing (no white flash, no light flicker, less shaking).
- Footsteps also show as a red glow on that side of the screen, so the game stays playable in a noisy hall. Turn it off with `visualCues: false`.

## Controls
| Input | Action |
|---|---|
| Move the mouse to the screen edges / ← → | Look left and right in the office |
| Hover over the "카메라" bar at the bottom / Space | Raise or lower the CCTV |
| Click the map (while the camera is up) | Switch camera. Cameras cannot be switched with the keyboard |
| Click the red button / A, D | Left / right door |
| Click the white button / Q, E | Left / right light |
| Enter or Space | Start, retry, or continue on the title, game over and clear screens |
| Esc | Pause (the pause menu has "back to title") |
| M | Sound on / off |
| F | Full screen |
| L (title screen) | Reduced flashing on / off |
| \` (backtick) | Debug panel (monster positions; `[` `]` change time speed, `P` drains the power) |

Letter keys work the same whether the keyboard is in Korean or English input mode. The game also pauses by itself when you switch to another window or tab, and it works on touch screens.

## Game rules (Night 1 to 6, plus Custom Night)
- **Power:** usage = 1 + left door + right door + light + camera. It drains every second. Below 20% an alarm sounds and the lights flicker more. At 0 you get the blackout sequence (about 20 s, 30 s at most). If 6AM arrives first, you survive.
- **괴물1 (left) and 괴물2 (right):** walk along the corridors to the doors. If the door is closed when they reach it, they go back to the hall.
  If the door is open while you are looking at the camera, they sneak into the office. When you lower the camera, the jumpscare plays.
  If the door stays open while the camera is down, they burst in after `patience` seconds (8 s in exhibition mode). They creep closer the longer they wait. For the last 3 s you hear breathing and can see their eyes in the dark doorway, even with the light off.
- **괴물3 (curtain stage, CAM 1C):** advances one stage at a time while you are not watching the cameras. After stage 3 it waits, and runs down the west corridor only at the moment you look at CAM 2A (2.8 s to lower the camera and close the left door). If the left door is closed when you look, it does not run and waits for the next time.
  If the left door is closed it knocks and takes power (more each time). If the door is open, the jumpscare plays.
- **괴물4:** starts moving only after 괴물1 and 괴물2 have left the stage. It does not move while you are watching it on camera.
  Lights do not show it, so you need to check CAM 4B. If the right door is open while you are looking at a camera other than CAM 4B, it attacks. If you ignore it with the camera down, it bursts in after 1.5 × `patience`.
  In a blackout it appears at the left door with music-box music.
- **Sound tells you where they are:** sounds on the left or right come from that speaker, so headphones or stereo speakers help.

## Folder layout
```
index.html
data/config.js     ← balance, map, monster names/paths, AI levels per night, phone lines, death tips (edit these)
src/assets.js      image loading + drawn graphics (office, rooms, characters)
src/fx.js          screen effects (camera look, glow, film grain, automatic quality)
src/audio.js       sounds (placeholder synthesized sounds)
src/systems.js     save, power, monster AI
src/views.js       office and CCTV screens
src/ui.js          loading, title, custom night, 6AM, game over, pause, HUD
src/game.js        main loop and input
assets/img/        ← put your images here
assets/sfx/        ← put your sound effects here
tests/             automated tests (run the real game code without a browser)
tools/simulate.js  balance simulator
tools/screenshots.js  captures every screen for comparing graphics
tools/mp3-gain.js  makes a quiet MP3 louder without losing quality
tools/sfx-wav.js   trims silence and makes left/right copies of a sound effect
임시-소리/          background music, the 6AM sound and sound effects
tools/serve.ps1    development server
```

## Graphics
Screen effects are in `src/fx.js`. They use Canvas 2D only, because WebGL cannot read images on `file://`.

- **Quality:** `graphics: { quality: 'auto' }` in `data/config.js`. `auto` starts light on computers without GPU acceleration and lowers the effects if the frame rate falls below 40. If the exhibition PC stutters, set `'medium'` or `'low'`.
- **Brightness and noise:** `darkness` (0 to 1) darkens the office, cameras and title, but not the text or gauges. `noise` (0 to 1) sets how strong the screen noise is.
- **Resolution:** the game draws at up to 2× on large screens, so text and lines stay sharp.
- **Your own art still wins:** a PNG at the paths below replaces the drawn version and still gets the same camera effects.

To see every screen at once, run this and open the `sheet-*.png` files:

```bash
npm run shots -- my-shots
```

Add `--size=1920x1080` to check a large screen or `--only=cam` to capture only some screens.

## Testing and balance
You need [Node.js](https://nodejs.org) for these. The game itself does not.

```bash
npm test
```

```bash
npm run sim
```

```bash
npm run test:browser
```

`npm test` runs the game without a real screen. `npm run test:browser` opens the game the way a double-click does (`file://`) in your installed Edge or Chrome, with no window, and plays through one game in real time. Run it after changing how the game starts or how images are drawn, because browsers restrict `file://` pages in ways that `npm test` cannot see.

`npm run sim` plays hundreds of games with virtual players (beginner, average, expert, plus cheesy strategies such as never using the camera) on the real game code, then prints survival rates and causes of death.
To try a value without editing the config, add it after the command:

```bash
node tools/simulate.js 300 1 CONFIG.power.perUsage=0.25 EXHIBITION_NIGHT.patience=6
```

The virtual players are a baseline, not real people, so use the numbers to compare before and after a change. Real first-time players will probably do worse than the "beginner" bot.

The console shows `404` errors for optional images and sounds that are not there. This is expected: the game checks for each optional file so that you can add one just by dropping it in.

## Character images
Replace `assets/img/monsters/m1.png` ~ `m4.png` (transparent PNGs) and the change shows up everywhere: office doors, CCTV, jumpscares, title and custom night.
Size, bust (upper-body) mode, glowing-eye positions in the dark and the jumpscare zoom area are set in the `sprite` entries in `data/config.js`.
(Originals are in `images/`: m1 = 1 (3), m2 = 1 (4), m3 = 1 (2), m4 = 1 (1))

## Swapping images (backgrounds etc., optional)
Backgrounds are drawn in code, so these files are not required. Add them only if you want to use your own artwork.
Put a **PNG** at the path below and it is used automatically. Any image you have not added stays as the placeholder graphic.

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

## Music
Set in `music` in `data/config.js`:

| Key | Current file | When it plays |
|---|---|---|
| `bgm` | `임시-소리/bgm.mp3` | On repeat from the start of the night. Stops at a blackout, a jumpscare or 6AM |
| `yeah` | `임시-소리/yeah-loud.mp3` | Once when you reach 6AM. The 6AM screen stays for `winSeconds` so it can finish |

- To use another file, change `file`. To change the music volume, change `volume` (0 to 1).
- The music dips for a moment on important sounds such as footsteps at the door (`duck`), so it does not hide them.
- Browsers do not allow sound before the first click, so the title screen is silent.
- `yeah-loud.mp3` is `yeah.mp3` made 15 dB louder, because the original is about 8× quieter than the music at its peak. Volume cannot go above 1, so a file that is too quiet has to be made louder itself. This does not re-encode or lower the quality, and it leaves the original alone:

```bash
node tools/mp3-gain.js 임시-소리/yeah.mp3 임시-소리/yeah-loud.mp3 15
```

## Swapping sounds
Put an `assets/sfx/<key>.mp3` file in place, or add a line to `music` in `data/config.js` with the file's path. Any missing sound is replaced by a synthesized placeholder.

Sound effect files in use now (all in `임시-소리/`):

| Key | File | When it plays |
|---|---|---|
| `door` | `SFX_door_open_and_closing.mp3` | Opening or closing a door |
| `scream` | `SFX_the_jumpscare-loud.mp3` | Jumpscare. Keeps playing over the game over screen. A copy of the original made 3 dB louder |
| `static` | `SFX_noise.mp3` | While the camera is up |
| `atdoor_L` `atdoor_R` | `monster_at_door-left.wav` `-right.wav` | You light up a monster at the left or right door for the first time |

- `start` skips the silence at the beginning of a file, so the sound starts the moment you press the button.
- The game cannot position a sound file left or right (a `file://` limit), only the synthesized sounds. For a sound where direction is a clue, make a left and a right copy and register them as `<key>_L` and `<key>_R`. This also trims silence:

```bash
node tools/sfx-wav.js 임시-소리/SFX_monster_at_door.mp3 임시-소리/monster_at_door-left.wav --pan=-0.8
```

`door` `light`(loop) `cam_switch` `cam_up` `step` `scream` `chime` `knock` `powerdown` `musicbox`(loop) `laugh` `clatter` `run` `ambient`(loop) `error` `sting` `ring` `breath` `alarm` `hour` `drone`(loop)

## Changing names
Edit `name` in `MONSTERS` in `data/config.js`. Changing it there updates every on-screen label. In phone lines (`PHONE`), write `{m1}` ~ `{m4}` to insert a monster's name.
