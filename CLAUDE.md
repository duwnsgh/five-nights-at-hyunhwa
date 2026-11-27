# Five Nights at 현화

Plain HTML5 Canvas + JavaScript survival-horror game. Korean UI. See README.md for controls, rules and asset paths.

## Hard constraints
- **Must keep working by double-clicking `index.html` (`file://`).** So: no ES modules, no `fetch` of local files, no build step, no runtime dependencies. Data lives in `data/config.js` as `window.*`, not JSON.
- Scripts are classic `<script>` tags that share globals, in the order listed in `index.html`.
- The owner edits `data/config.js` without knowing how to code. Keep balance, names and text there, with Korean comments that explain each value.
- Code comments and menu text are in Korean. **During play (office, CCTV, HUD, toasts, signs inside rooms) no Korean may appear on screen**: use English or numbers there. A test enforces this.
- Exhibition mode (`CONFIG.exhibition: true`) is the current default and uses `EXHIBITION_NIGHT`, not `NIGHTS[1]`.

## Commands
- `npm test`: runs `tests/*.test.js` with `node --test` (no dependencies). Includes balance guards, so keep it passing after tuning.
- `npm run test:browser`: plays the game in real time from `file://` in headless Edge or Chrome, with no dependencies. Run it after touching startup, image loading or canvas code.
- `npm run shots -- <folder>`: captures every screen in a real browser. See the `visual-review` skill.
- `node tools/brightness.js <folder> [<folder2>]`: how dark each captured screen is, or a before/after comparison. See the `scene-lighting` skill.
- `npm run sim`: balance simulator. `node tools/simulate.js 300 1 CONFIG.power.perUsage=0.25` tries a value without editing the config.
- `npm start`: dev server on http://localhost:8123. Add `?debug` to the URL to unlock the debug panel in exhibition mode.

## How the tests work
`tests/harness.js` loads the real game scripts into a Node `vm` with a fake DOM, in `index.html` order. New script files are picked up automatically. `Game._update(dt)` advances the game and `Game._render()` runs the drawing code against a fake canvas. Add a test here when you fix a bug or change a rule.

## Gotchas
- **Never read pixels from a canvas (`getImageData`, `toDataURL`) that has images drawn on it.** On `file://` every image counts as cross-origin, so it throws `SecurityError`. This once froze the game at the start of the first night. Reading a canvas you only filled by hand is fine.
- **No WebGL either.** On `file://`, `texImage2D` with the game canvas or any image throws `SecurityError`. All effects in `src/fx.js` use `drawImage` and blend modes.
- Camera feed order matters: room, then characters, then `Fx.gradeCctv`. Grading first makes characters look pasted on.
- No full-screen noise or grain anywhere during play or on the title: it made the CCTV lag and the user had it removed. Only the short static on camera switch and signal loss (`PH.noise`) remains.
- **Darkness comes from missing light, not dark paint.** Scenes are drawn fully visible, then a darkness layer covers them with holes where a light reaches (`RIGS`, `doorScene`, `officeLightMaps` in `src/assets.js`). Do not darken a whole screen with an overlay, and do not darken `PAL` colors. Anything that glows (lit bulbs, the lit doorway) is drawn after the darkness layer, or it disappears.
- Monsters are lit by where they stand (`RIGS.<room>.spots`), not by the pixels behind them. In the dark they show only as a silhouette. The owner had glowing eyes removed, so do not add them back.
- Anything drawn every frame must respect `Fx.level()`. The `auto` quality starts at level 0 without GPU acceleration, because level 2 at 1080p in software is close to unusable.
- Automated browser windows stop producing frames after a few seconds, even on a blank page with no game, while JavaScript timers keep running. Do not read a sudden drop to 0-2 fps there as a game bug. `tools/cdp.js` keeps frames coming with `Page.startScreencast`. Frame rate on a real computer without a GPU has not been measured.
- **The game is played with the mouse only.** Do not add gameplay keys. Only operator keys remain (Esc, M, F, L, backtick); read them through `keyOf(e)` in `src/game.js` (uses `e.code`), because `e.key` is `ㅁ` or `Process` in Korean input mode.
- Always call `Sfx.stopAll()` before `Sfx.play()` when both happen together. `stopAll` also cancels sounds that were already scheduled.
- Blackout length and `hourSeconds` are linked: `CONFIG.power.blackout` values are for `hourSeconds: 30` and scale with it.
- `ctx.filter` is used for sprites, so Safari is not supported. Chrome and Edge are the targets.
- After balance changes, compare `npm run sim` before and after. Bots are a baseline, not real players.
