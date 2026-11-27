#!/usr/bin/env node
// =====================================================================
//  모든 화면 자동 촬영:  npm run shots -- [저장 폴더] [--only=이름일부]
//  실제 브라우저로 게임의 화면을 하나씩 만들어 PNG 로 저장합니다.
//  그래픽을 고치기 전과 후를 비교할 때 쓰세요. (기본 폴더: 운영체제 임시 폴더)
//  묶음 이미지(sheet-*.png)는 여러 화면을 한 장에 모아 한눈에 보기 좋습니다.
//    --size=1920x1080   브라우저 창 크기 (기본 1280x720)
// =====================================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitFor, sleep, gameUrl, fileUrl } = require('./cdp');

// 페이지 안에서 쓰는 준비 함수: 시간을 멈춘 플레이 상태를 만듭니다
const PAGE_HELPERS = `
Fx.watch = () => {};   // 촬영 중에는 품질이 자동으로 내려가지 않게
Fx.setLevel(2);
window.__play = (night = 1, opts) => {
  Game.startNight(night, null, opts); G.introT = 99; Game._update(1 / 60);
  const S = G.S; G.timeScale = 0; G.paused = false;
  for (const id in S.monsters) { const m = S.monsters[id]; m.ai = 0; if (id !== 'm3') m.room = 'none'; }
  G.mouse = { x: 640, y: 300 }; G.barInside = false;
  return S;
};
window.__cam = (room, monsters = {}) => {
  const S = __play(); S.camUp = true; S.camAnim = 1; S.curCam = room; S.camDisrupt = 0; S.camBlip = 0;
  for (const id in monsters) S.monsters[id].room = monsters[id];
  return S;
};
`;

const camScene = (name, room, monsters) => [name, `__cam('${room}', ${JSON.stringify(monsters || {})})`];

const SCENES = [
  ['title', `G.screen = 'title'`],
  ['help', `G.screen = 'help'`],
  ['credits', `G.screen = 'credits'`],
  ['intro', `__play(); G.screen = 'intro'; G.introT = 1.5`],
  ['office-center', `__play()`],
  ['office-left-empty', `const S = __play(); S.scrollX = 0; S.lightL = true`],
  ['office-left-m1', `const S = __play(); S.scrollX = 0; S.lightL = true; S.monsters.m1.room = 'leftDoor'`],
  ['office-right-m2', `const S = __play(); S.scrollX = 320; S.lightR = true; S.monsters.m2.room = 'rightDoor'`],
  ['office-right-m4', `const S = __play(); S.scrollX = 320; S.lightR = true; S.monsters.m4.room = 'rightDoor'`],
  ['office-door-closed', `const S = __play(); S.scrollX = 0; S.doorL = true; S.doorAnimL = 1`],
  ['office-low-power-hud', `const S = __play(); S.power = 18; S.usage = 3; UI.toast('KNOCK  -6%', '#ff8a6a')`],
  ['office-easy-cue', `const S = __play(1, { easy: true }); S.scrollX = 0; S.cues.left = 1`],
  ['office-warning-unlit', `const S = __play(); S.scrollX = 0; const m = S.monsters.m1; m.room = 'leftDoor'; m.warned = true; m.doorT = S.patience - 1`],
  ['office-lit-m1-closing-in', `const S = __play(); S.scrollX = 0; S.lightL = true; const m = S.monsters.m1; m.room = 'leftDoor'; m.doorT = S.patience - 1`],
  ['office-tablet-rising', `const S = __play(); S.camUp = true; S.camAnim = 0.55`],
  camScene('cam-1a-stage', 'stage'),
  camScene('cam-1a-stage-all', 'stage', { m1: 'stage', m2: 'stage', m4: 'stage' }),
  camScene('cam-1b-hall', 'hall'),
  camScene('cam-1b-hall-all', 'hall', { m1: 'hall', m2: 'hall', m4: 'hall' }),
  [`cam-1c-cove-0`, `__cam('cove').monsters.m3.stage = 0`],
  [`cam-1c-cove-2`, `__cam('cove').monsters.m3.stage = 2`],
  [`cam-1c-cove-3`, `__cam('cove').monsters.m3.stage = 3`],
  camScene('cam-2a-westhall-m1', 'westHall', { m1: 'westHall' }),
  [`cam-2a-runner`, `const m = __cam('westHall').monsters.m3; m.stage = 3; m.running = true; m.runDur = 2; m.runT = 0.8; m.room = 'westHall'`],
  camScene('cam-2b-westcorner-m1', 'westCorner', { m1: 'westCorner' }),
  camScene('cam-3-storage-m1', 'storage', { m1: 'storage' }),
  camScene('cam-4a-easthall-m2', 'eastHall', { m2: 'eastHall' }),
  camScene('cam-4a-easthall-m4', 'eastHall', { m4: 'eastHall' }),
  camScene('cam-7-restroom-m4', 'restroom', { m4: 'restroom' }),
  camScene('cam-4b-eastcorner-m4', 'eastCorner', { m4: 'eastCorner' }),
  camScene('cam-5-backstage-m1', 'backstage', { m1: 'backstage' }),
  camScene('cam-6-kitchen', 'kitchen'),
  camScene('cam-7-restroom-m2', 'restroom', { m2: 'restroom' }),
  [`cam-signal-lost`, `__cam('hall').camDisrupt = 99`],
  [`cam-switch-glitch`, `__cam('hall').camBlip = 0.25`],
  [`blackout-0`, `const S = __play(); Power.startOut(); S.powerOut.phase = 0`],
  [`blackout-1`, `const S = __play(); Power.startOut(); S.powerOut.phase = 1; S.scrollX = 0`],
  [`blackout-2`, `const S = __play(); Power.startOut(); S.powerOut.phase = 2`],
  ...['m1', 'm2', 'm3', 'm4'].map(id => [`jumpscare-${id}`, `__play(); Game.jumpscare('${id}'); G.S.jumpscare.t = 0.35`]),
  [`dead`, `__play(); G.deadTime = 110; Game.jumpscare('m1'); G.screen = 'dead'; G.deadT = 3`],
  [`win`, `const S = __play(); S.power = 23; G.screen = 'win'; G.winT = 4`],
  [`win-late`, `const S = __play(); S.power = 23; G.screen = 'win'; G.winT = 9.5`],
  [`pause`, `__play(); G.paused = true`],
  [`custom-night`, `G.screen = 'custom'`],
];

function sheetHtml(files, cols) {
  const cells = files.map(f => `<figure><img src="${fileUrl(f)}"><figcaption>${path.basename(f, '.png')}</figcaption></figure>`).join('');
  return `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;padding:4px;font:15px sans-serif;color:#fff}
    figure{margin:0;position:relative} img{width:100%;display:block}
    figcaption{position:absolute;left:0;top:0;background:#000c;padding:1px 6px}
  </style>${cells}`;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = n => { const a = args.find(x => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : null; };
  const out = path.resolve(args.find(a => !a.startsWith('--')) || path.join(os.tmpdir(), 'fnah-shots'));
  const only = opt('only');
  const [width, height] = (opt('size') || '1280x720').split('x').map(Number);
  fs.mkdirSync(out, { recursive: true });

  const b = await launch({ width, height, port: 9336 });
  const saved = [];
  try {
    await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await b.send('Page.navigate', { url: gameUrl() });
    if (!await waitFor(b.js, `typeof G !== 'undefined' && G.screen === 'title'`, 20000)) throw new Error('타이틀까지 로딩되지 않았습니다.');
    await b.js(PAGE_HELPERS);
    for (const [name, code] of SCENES) {
      if (only && !name.includes(only)) continue;
      await b.js(`(() => { ${code}; })()`);
      await sleep(180);
      const file = path.join(out, `${name}.png`);
      await b.screenshot(file);
      saved.push(file);
    }
    // 여러 화면을 한 장으로 (6장씩)
    let n = 1;
    for (let i = 0; i < saved.length; i += 6, n++) {
      const html = path.join(out, `_sheet${n}.html`);
      fs.writeFileSync(html, sheetHtml(saved.slice(i, i + 6), 2));
      await b.send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1290, deviceScaleFactor: 1, mobile: false });
      await b.send('Page.navigate', { url: fileUrl(html) });
      await sleep(400);
      await b.screenshot(path.join(out, `sheet-${n}.png`));
      fs.rmSync(html);
    }
    console.log(`${saved.length}장 저장: ${out}`);
    if (b.errors.length) { console.log('자바스크립트 오류:', [...new Set(b.errors)]); process.exitCode = 1; }
  } finally {
    await b.close();
  }
}

main().catch(e => { console.error('촬영 실패:', e.message); process.exit(1); });
