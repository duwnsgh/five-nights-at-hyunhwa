// 모든 화면의 그리기 코드가 오류 없이 실행되는지 확인합니다 (오타, 없는 변수 등을 잡음)
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./harness');

function drawsCleanly(g, label) {
  assert.doesNotThrow(() => { g.Game._render(); g.G.dt = 1 / 60; g.Game._render(); }, label);
}

test('로딩 / 타이틀 / 커스텀 나이트 화면', () => {
  const g = boot();
  drawsCleanly(g, 'loading');
  g.G.screen = 'title';
  drawsCleanly(g, 'title');
  g.Save.data.stats.plays = 3; g.Save.data.stats.wins = 1; g.Save.data.stats.best = 120;
  drawsCleanly(g, 'title + stats');
  g.G.debug = true;
  drawsCleanly(g, 'title + debug');
  g.G.screen = 'custom';
  drawsCleanly(g, 'custom');
});

test('일반 모드 타이틀 (해금 포함)', () => {
  const g = boot({ beforeInit: d => { d.CONFIG.exhibition = false; } });
  g.G.screen = 'title';
  Object.assign(g.Save.data, { maxNight: 3, unlock6: true, unlockCustom: true });
  drawsCleanly(g, 'normal title');
});

test('밤 시작 → 사무실 (문, 조명, 괴물, 안내, 신호, 토스트)', () => {
  const g = boot();
  g.Game.startNight(1);
  drawsCleanly(g, 'intro');
  const S = g.startPlay(1);
  drawsCleanly(g, 'office');
  S.phoneT = 2;
  drawsCleanly(g, 'phone');
  S.lightL = true; S.monsters.m1.room = 'leftDoor';
  S.lightR = true; S.monsters.m2.room = 'rightDoor';
  S.doorL = true; S.doorAnimL = 0.5;
  S.cues.left = 1; S.cues.right = 0.5;
  g.UI.toast('테스트', '#fff');
  S.power = 10; S.usage = 5; S.hourFlash = 1;
  drawsCleanly(g, 'office busy');
  g.Save.data.reduceFlash = true;
  drawsCleanly(g, 'office reduce flash');
  g.G.debug = true;
  drawsCleanly(g, 'debug panel');
});

test('모든 카메라 화면 (각 방의 괴물, 커튼 단계, 달리기, 오디오 전용, 신호 없음)', () => {
  const g = boot();
  const S = g.startPlay(1);
  S.camUp = true; S.camAnim = 1;
  for (const room of Object.keys(g.ROOMS)) {
    S.curCam = room;
    for (const id of ['m1', 'm2', 'm4']) S.monsters[id].room = room;
    drawsCleanly(g, `cam ${room}`);
  }
  S.curCam = 'cove';
  for (let stage = 0; stage <= 3; stage++) { S.monsters.m3.stage = stage; drawsCleanly(g, `cove ${stage}`); }
  S.curCam = 'westHall'; S.monsters.m3.running = true; S.monsters.m3.runT = 1; S.monsters.m3.runDur = 2;
  drawsCleanly(g, 'runner');
  S.camDisrupt = 1;
  drawsCleanly(g, 'disrupt');
  S.camDisrupt = 0; S.camAnim = 0.5;
  drawsCleanly(g, 'tablet animation');
});

test('정전 / 점프스케어 / 게임 오버 / 승리 / 일시정지', () => {
  const g = boot();
  let S = g.startPlay(1);
  g.G.paused = true;
  drawsCleanly(g, 'pause');
  g.G.paused = false;
  g.Power.startOut();
  for (const phase of [0, 1, 2]) { S.powerOut.phase = phase; drawsCleanly(g, `blackout ${phase}`); }

  for (const id of ['m1', 'm2', 'm3', 'm4']) {
    S = g.startPlay(1);
    g.Game.jumpscare(id);
    drawsCleanly(g, `jumpscare ${id}`);
    g.step(1.4);
    assert.equal(g.G.screen, 'dead');
    g.G.deadT = 3;
    drawsCleanly(g, `dead ${id}`);
  }
  g.G.deadInBlackout = true;
  drawsCleanly(g, 'dead in blackout');

  S = g.startPlay(1);
  g.G.screen = 'win'; g.G.winT = 4;
  drawsCleanly(g, 'win');
  S.powerOut = { phase: 0, acc: 0, elapsed: 0, t: 0 };
  drawsCleanly(g, 'win in blackout');
});

test('마우스 커서 판정이 모든 화면에서 오류 없이 동작한다', () => {
  const g = boot();
  const check = () => assert.doesNotThrow(() => g.UI.wantsPointer());
  check();
  for (const screen of ['title', 'custom', 'intro', 'dead', 'win']) { g.G.screen = screen; g.G.S = g.G.S || null; if (screen !== 'intro') check(); }
  const S = g.startPlay(1);
  S.phoneOn = true; S.phoneT = 2;
  check();
  S.camUp = true; S.camAnim = 1;
  check();
  g.G.paused = true;
  check();
});

// ----- 품질 단계별 그리기 -----
test('품질 단계 0, 1, 2 모두에서 모든 주요 화면이 오류 없이 그려진다', () => {
  for (const lv of [0, 1, 2]) {
    const g = boot();
    g.Fx.setLevel(lv);
    g.G.screen = 'title';
    drawsCleanly(g, `title L${lv}`);
    const S = g.startPlay(1);
    drawsCleanly(g, `office L${lv}`);
    S.camUp = true; S.camAnim = 1; S.camBlip = 0.3;
    drawsCleanly(g, `cam L${lv}`);
    S.camAnim = 0.5;
    drawsCleanly(g, `tablet L${lv}`);
    S.camUp = false; S.camAnim = 0; S.power = 10;
    drawsCleanly(g, `low power L${lv}`);
    g.Game.jumpscare('m1');
    drawsCleanly(g, `jumpscare L${lv}`);
  }
});

test('들이닥치기 직전이면 불을 안 켜도 문 앞 괴물을 그린다', () => {
  const g = boot();
  const S = g.startPlay(1);
  S.monsters.m1.room = 'leftDoor'; S.monsters.m1.warned = true; S.monsters.m1.doorT = S.patience - 1;
  let drawn = null;
  const real = g.PH.monsterAtDoor;
  g.PH.monsterAtDoor = (c, id, D, ratio, lit) => { drawn = { id, ratio, lit }; return real(c, id, D, ratio, lit); };
  g.Game._render();
  assert.equal(drawn.id, 'm1');
  assert.equal(drawn.lit, false, '어둠 속 실루엣');
  assert.ok(drawn.ratio > 0.8, '오래 기다릴수록 가까이');
});

test('경고 전에는 불을 켜야만 문 앞 괴물이 보인다', () => {
  const g = boot();
  const S = g.startPlay(1);
  S.monsters.m1.room = 'leftDoor';
  let drawn = false;
  g.PH.monsterAtDoor = () => { drawn = true; };
  g.Game._render();
  assert.equal(drawn, false);
});

test('아무 이미지 없이도(파일 누락) 그리기가 깨지지 않는다', () => {
  const g = boot();
  assert.doesNotThrow(() => g.PH.bakeList().forEach(job => job()));
});

// ----- 해상도와 자동 품질 -----
test('화면 크기에 맞춰 내부 해상도를 고른다', () => {
  const g = boot();
  assert.equal(g.Fx.pickScale(1280), 1);
  assert.equal(g.Fx.pickScale(1920), 1.5);
  assert.equal(g.Fx.pickScale(3840), 2);
  assert.equal(g.Fx.pickScale(800), 1, '작은 창에서도 1배 아래로 내리지 않음');
  g.Fx.setLevel(0);
  assert.equal(g.Fx.pickScale(3840), 1, '최저 품질은 항상 1배');
});

test('프레임이 낮으면 품질이 자동으로 내려가고, 충분하면 유지된다', () => {
  const g = boot();
  g.startPlay(1);
  for (let i = 0; i < 600; i++) g.Fx.watch(1 / 60);
  assert.equal(g.Fx.level(), 2, '60fps 는 유지');
  for (let i = 0; i < 70; i++) g.Fx.watch(1 / 15);
  assert.ok(g.Fx.level() < 2, '15fps 면 내려감');
  for (let i = 0; i < 200; i++) g.Fx.watch(1 / 15);
  assert.equal(g.Fx.level(), 0);
});

test('아주 느린 컴퓨터(초당 2장)에서도 품질이 내려간다', () => {
  const g = boot();
  g.G.screen = 'title';
  for (let i = 0; i < 24; i++) g.Fx.watch(0.6);
  assert.equal(g.Fx.level(), 0);
});

test('탭이 숨겨져 있거나 일시정지 중이면 품질을 내리지 않는다', () => {
  const g = boot();
  g.startPlay(1);
  g.sandbox.document.hidden = true;
  for (let i = 0; i < 100; i++) g.Fx.watch(1 / 5);
  assert.equal(g.Fx.level(), 2);
  g.sandbox.document.hidden = false;
  g.G.paused = true;
  for (let i = 0; i < 100; i++) g.Fx.watch(1 / 5);
  assert.equal(g.Fx.level(), 2);
});

test('품질을 설정으로 고정하면 자동으로 바뀌지 않는다', () => {
  const g = boot({ beforeInit: d => { d.CONFIG.graphics.quality = 'high'; } });
  g.startPlay(1);
  for (let i = 0; i < 300; i++) g.Fx.watch(1 / 5);
  assert.equal(g.Fx.level(), 2);
});

test('품질이 내려가면 캔버스 해상도도 함께 내려간다', () => {
  const g = boot();
  g.sandbox.innerWidth = 1920; g.sandbox.innerHeight = 1080;
  g.fireWindow('resize');
  assert.equal(g.G.scale, 1.5);
  assert.equal(g.canvas.width, 1920);
  g.Fx.setLevel(0);
  assert.equal(g.G.scale, 1);
  assert.equal(g.canvas.width, 1280);
});
