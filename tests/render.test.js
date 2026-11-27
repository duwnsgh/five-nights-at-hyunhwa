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
  for (const screen of ['title', 'help', 'credits', 'custom', 'intro', 'dead', 'win']) { g.G.screen = screen; g.G.S = g.G.S || null; if (screen !== 'intro') check(); }
  const S = g.startPlay(1);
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

test('들이닥치기 직전이라도 불을 안 켜면 문 앞 괴물이 보이지 않는다 (빛나는 눈 없음)', () => {
  const g = boot();
  const S = g.startPlay(1);
  S.monsters.m1.room = 'leftDoor'; S.monsters.m1.warned = true; S.monsters.m1.doorT = S.patience * 0.9;
  let drawn = null;
  const real = g.PH.monsterAtDoor;
  g.PH.monsterAtDoor = (c, id, D, ratio, lit) => { drawn = { id, ratio, lit }; return real(c, id, D, ratio, lit); };
  g.Game._render();
  assert.equal(drawn, null, '불을 안 켜면 그리지 않음');
  // 조명을 켜면 보임
  g.Save.data.reduceFlash = true;        // 조명 깜빡임이 끼어들지 않게
  S.lightL = true;
  g.Game._render();
  assert.equal(drawn && drawn.id, 'm1');
  assert.equal(drawn.lit, true);
  assert.ok(drawn.ratio > 0.8, '오래 기다릴수록 가까이');
});

test('어둠 속 괴물은 눈이 빛나지 않는다', () => {
  const g = boot();
  // 예전에는 어둠 속 눈을 흰 점(사진은 반지름 4.5, 사진이 없을 때의 실루엣은 7)으로 그렸습니다
  const ctx = g.canvas.getContext('2d');
  const arcs = [];
  ctx.arc = (x, y, r) => { arcs.push(r); };
  for (const id in g.MONSTERS) {
    g.PH.drawMonster(ctx, id, 640, 600, 1, { dark: true, body: true, alive: true });
    g.PH.drawMonster(ctx, id, 640, 600, 1, { kind: 'cam', body: true, light: [0, 0] });
  }
  assert.ok(!arcs.includes(4.5) && !arcs.includes(7), '눈 점을 그리지 않음');
});

test('괴물4 는 검은 실루엣이 아니라 원본 사진으로 그린다 (오른쪽 문, 정전, 타이틀)', () => {
  const g = boot();
  const S = g.startPlay(1);
  const atDoor = [], lit = [];
  const realDoor = g.PH.monsterAtDoor, realLit = g.PH.drawLitAt;
  g.PH.monsterAtDoor = (c, id, D, ratio, l) => { atDoor.push({ id, lit: l }); return realDoor(c, id, D, ratio, l); };
  g.PH.drawLitAt = (c, id, ...a) => { lit.push(id); return realLit(c, id, ...a); };
  // 오른쪽 문 앞에서 조명을 켰을 때
  g.Save.data.reduceFlash = true;        // 조명·정전 깜빡임이 끼어들지 않게
  S.monsters.m4.room = 'rightDoor'; S.lightR = true;
  g.Game._render();
  assert.deepEqual(atDoor.pop(), { id: 'm4', lit: true });
  // 정전 때 왼쪽 문
  g.Power.startOut(); S.powerOut.phase = 1;
  g.Game._render();
  assert.deepEqual(atDoor.pop(), { id: 'm4', lit: true });
  // 타이틀 화면의 복도에 다가오는 모습
  g.G.screen = 'title';
  for (let t = 9; t < 32; t += 8) { g.G.t = t; g.Game._render(); }
  assert.ok(lit.length >= 3 && lit.every(id => id === 'm4'));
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

// ----- 조명: 빛이 닿는 곳만 보인다 -----
test('복도는 켜진 등 아래만 밝고, 복도 끝과 카메라 앞은 어둠에 잠긴다', () => {
  const g = boot();
  const L = (room, x, y, z) => g.PH.roomLight(room, x, y, z);
  assert.ok(L('westHall', 0.5, 1, 0.2) > 0.6, '등 바로 아래 바닥');
  assert.ok(L('westHall', 0.5, 1, 0.9) < 0.02, '복도 끝 바닥');
  assert.ok(L('westHall', 0.5, 0.5, 1) < 0.02, '복도 끝 벽');
  assert.ok(L('westHall', 0.5, 1, 0) < 0.1, '카메라 바로 앞');
  assert.ok(L('hall', 0.5, 0.9, 0.5) > 0.6, '식당: 가운데 식탁');
  assert.ok(L('hall', 0.05, 0.5, 0.05) < 0.05, '식당: 앞쪽 구석');
  assert.ok(L('stage', 0.5, 1, 0.1) < 0.05, '무대: 객석');
});

test('모든 방에 빛이 닿는 곳과 닿지 않는 곳이 함께 있다', () => {
  const g = boot();
  for (const room of Object.keys(g.ROOMS)) {
    if (g.ROOMS[room].audioOnly) continue;
    let lit = 0, dark = 0, n = 0;
    for (let x = 0.05; x < 1; x += 0.1) for (let z = 0.05; z < 1; z += 0.1) for (const y of [0, 0.5, 1]) {
      const v = g.PH.roomLight(room, x, y, z); n++;
      if (v > 0.5) lit++; else if (v < 0.08) dark++;
    }
    assert.ok(lit / n >= 0.05, `${room}: 밝은 곳 ${(lit / n * 100).toFixed(0)}% (너무 적으면 그냥 안 보이는 화면)`);
    assert.ok(dark / n >= 0.3, `${room}: 어두운 곳 ${(dark / n * 100).toFixed(0)}% (너무 적으면 빛이 다 닿는 화면)`);
  }
});

test('괴물이 서는 자리는 방 안이고 도면에 가려지지 않는다', () => {
  const g = boot();
  for (const id of Object.keys(g.MONSTERS)) for (const room of g.MONSTERS[id].camRooms || []) {
    if (g.ROOMS[room].audioOnly) continue;
    const sp = g.PH.camSpot(id, room);
    assert.ok(sp.rx > 0.03 && sp.rx < 0.97, `${id}@${room}: 벽 속에 서 있음 (좌우 ${sp.rx.toFixed(2)})`);
    assert.ok(sp.x > 150 && sp.x < 830, `${id}@${room}: 화면 x ${sp.x.toFixed(0)} (오른쪽 아래는 도면이 가림)`);
    assert.ok(sp.s > 0.2 && sp.s < 1.6, `${id}@${room}: 크기 ${sp.s.toFixed(2)}`);
  }
});

test('문 밖 조명을 켠 장면은 이미지 없이도, file:// 에서도 그려진다', () => {
  const g = boot({ fileUrl: true });
  const S = g.startPlay(1);
  S.scrollX = 0; S.lightL = true; S.lightR = true;
  assert.doesNotThrow(() => g.Game._render());
});

test('문 앞 괴물은 기다릴수록 가까이 오고 더 환하게 드러난다', () => {
  const g = boot();
  for (const side of ['left', 'right']) {
    const D = g.CONFIG.doors[side];
    const a = g.PH.doorSpot(D, 0), b = g.PH.doorSpot(D, 0.5), c = g.PH.doorSpot(D, 1);
    assert.ok(a.s < b.s && b.s < c.s, '점점 커짐');
    assert.ok(a.x > D.x && a.x < D.x + D.w && c.x > D.x && c.x < D.x + D.w, '문 안에 보임');
    const l0 = g.PH.doorLight(D, 0), l1 = g.PH.doorLight(D, 1);
    assert.ok(l0 > 0.25 && l0 < 0.7, `처음에는 빛의 가장자리에 서 있음 (${l0.toFixed(2)})`);
    assert.ok(l1 > 0.9, `다 다가오면 환하게 드러남 (${l1.toFixed(2)})`);
  }
});

test('darkness 를 0 으로 두면 어둠 판 없이 전부 보인다', () => {
  const g = boot({ beforeInit: d => { d.CONFIG.graphics.darkness = 0; } });
  assert.equal(g.PH.shadowDepth(), 0);
  const S = g.startPlay(1);
  assert.doesNotThrow(() => g.Game._render());
  S.camUp = true; S.camAnim = 1; S.curCam = 'hall'; S.monsters.m1.room = 'hall';
  assert.doesNotThrow(() => g.Game._render());
});

test('붉은 가장자리 경고는 이지 모드에서만 나온다', () => {
  for (const easy of [false, true]) {
    const g = boot();
    const S = g.startPlay(1, null, { easy });
    S.cues.left = 1;
    const rects = [];
    g.G.ctx.fillRect = (x, y, w, h) => { rects.push([x, y, w, h]); };
    g.Game._render();
    const edge = rects.some(r => r[0] === 0 && r[1] === 0 && r[2] === 130 && r[3] === g.G.H);
    assert.equal(edge, easy, easy ? '이지 모드' : '일반 모드');
  }
});

test('이지 모드의 붉은 빛은 cueStrength 만큼 희미하다', () => {
  // 가장자리 붉은 빛의 가장 진한 곳 알파값
  const edgeAlpha = (opts, beforeInit) => {
    const g = boot({ beforeInit });
    const S = g.startPlay(1, null, opts);
    S.cues.left = 1;
    const stops = [];
    g.G.ctx.createLinearGradient = () => ({ addColorStop: (o, col) => stops.push([o, col]) });
    g.Game._render();
    const s = stops.find(([o, col]) => o === 0 && String(col).startsWith('rgba(210,34,22,'));
    return s ? parseFloat(String(s[1]).split(',')[3]) : 0;
  };
  const full = edgeAlpha({}, d => { d.CONFIG.visualCues = true; });     // 일반 모드에서 직접 켠 경우 (진하게)
  const easy = edgeAlpha({ easy: true });
  const k = boot().sandbox.EASY_NIGHT.cueStrength;
  assert.ok(k < 1, '테스트 전제: 이지 모드가 더 희미함');
  assert.ok(full > 0 && Math.abs(easy / full - k) < 0.01, `진하게 ${full}, 이지 ${easy}`);
});
