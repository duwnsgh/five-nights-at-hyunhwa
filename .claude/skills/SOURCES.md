# Installed skills

Third-party skills are unmodified copies, pinned to the commit below. To update one, copy it again from its repository and read the changes first.

| Skill | Source | Commit | License | Needs |
|---|---|---|---|---|
| `webapp-testing` | [anthropics/skills](https://github.com/anthropics/skills/tree/2c5958ecac7cee2b583967a2c4981d0f4a75c579/skills/webapp-testing) | `2c5958ecac` | Apache-2.0 | `pip install playwright`. Use `channel="msedge"`, or run `playwright install chromium` |
| `game-engine` | [github/awesome-copilot](https://github.com/github/awesome-copilot/tree/797337f33f73e35d08d82f840e21c4b8c4932d88/skills/game-engine) | `797337f33f` | MIT | Nothing |
| `sound-effects` | [elevenlabs/skills](https://github.com/elevenlabs/skills/tree/9763c39a9d7add478b2f2d8229f0caadf5414f5f/sound-effects) | `9763c39a9d` | MIT | ElevenLabs account and `ELEVENLABS_API_KEY` |
| `text-to-speech` | [elevenlabs/skills](https://github.com/elevenlabs/skills/tree/9763c39a9d7add478b2f2d8229f0caadf5414f5f/text-to-speech) | `9763c39a9d` | MIT | ElevenLabs account and `ELEVENLABS_API_KEY` |
| `generate-image` | [github/awesome-copilot](https://github.com/github/awesome-copilot/tree/797337f33f73e35d08d82f840e21c4b8c4932d88/skills/generate-image) | `797337f33f` | MIT | OpenAI or Gemini API key. Set the key yourself as an environment variable, not in chat |
| `balance-tuning` | Written for this project | - | - | Node.js |
| `visual-review` | Written for this project | - | - | Node.js and Edge or Chrome |
| `scene-lighting` | Written for this project | - | - | Node.js |

Not installed on purpose: GLSL and WebGL shader skills. On `file://`, uploading the game canvas or any image to WebGL throws `SecurityError`, so they cannot work in this game.

Looked at for lighting and not installed, because they are written for 3D engines (lightmaps, light probes, Godot or Blender nodes) and would give wrong advice for a Canvas 2D game: `lighting-design` (omer-metin/skills-for-antigravity), `godot-genre-horror` and `godot-3d-lighting` (thedivergentai/gd-agentic-skills), `threejs-materials-lighting` and `game-feel` (gamedev-skills/awesome-gamedev-agent-skills), `game-art` (sickn33/antigravity-awesome-skills). The useful principles from them (every light needs a purpose, contrast needs darkness, bake what does not change) are written into `scene-lighting` for this game instead.
