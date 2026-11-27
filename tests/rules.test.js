// 게임 규칙과 새 기능의 회귀 테스트:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./harness');
const { playOne } = require('../tools/simulate');

// 괴물을 움직이지 않게 고정 (특정 상황만 시험할 때)
function freeze(S, ...ids) {
  for (const id of ids) { S.monsters[id].ai = 0; }
}

// ----- 문 타입 괴물 -----
test('문이 닫혀 있으면 괴물은 돌아간다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm2', 'm3', 'm4');
  S.monsters.m1.ai = 20; S.monsters.m1.room = 'leftDoor';
  g.Office.toggleDoor('left');
  g.step(6);
  assert.equal(S.jumpscare, null);
  assert.notEqual(S.monsters.m1.room, 'leftDoor');
});

test('문이 열린 채 카메라를 보면 몰래 들어오고, 카메라를 내리면 잡힌다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm2', 'm3', 'm4');
  S.monsters.m1.ai = 20; S.monsters.m1.room = 'leftDoor';
  g.Camera.toggle();
  g.step(6);
  assert.equal(S.monsters.m1.inOffice, true);
  assert.equal(S.jumpscare, null, '카메라를 보는 동안은 아직 안 잡힘');
  g.Camera.toggle();
  g.step(0.5);
  assert.equal(S.jumpscare && S.jumpscare.who, 'm1');
});

test('문 앞에 온 괴물을 카메라 없이 방치하면 정해진 시간 뒤 들이닥친다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  S.monsters.m1.room = 'leftDoor';
  g.step(S.patience - 0.5);
  assert.equal(S.jumpscare, null, '기다려 주는 시간 안에는 안전');
  g.step(1);
  assert.equal(S.jumpscare && S.jumpscare.who, 'm1');
});

test('문을 닫으면 기다림이 초기화되어 들이닥치지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  S.monsters.m1.room = 'leftDoor';
  g.step(S.patience - 1);
  g.Office.toggleDoor('left');
  g.step(S.patience + 2);
  assert.equal(S.jumpscare, null);
  assert.equal(S.monsters.m1.doorT, 0);
});

test('문을 닫으면 문 앞 괴물은 오래 버티지 않고 정해진 시간 안에 물러난다 (AI 레벨과 상관없이)', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const m1 = S.monsters.m1, [lo, hi] = g.CONFIG.doorGiveUp;
  assert.ok(hi <= 5, `문 앞에서 최대 ${hi}초까지만 버팀`);
  m1.room = 'leftDoor'; m1.leaveAt = hi;
  g.Office.toggleDoor('left');
  g.step(lo - 0.2);
  assert.equal(m1.room, 'leftDoor', '최소 시간까지는 버팀');
  g.step(hi - lo + 0.4);
  assert.equal(m1.room, g.MONSTERS.m1.retreat);
  assert.equal(S.jumpscare, null);
});

test('문을 여닫아도 괴물이 닫힌 문 앞에서 버티는 시간은 늘어나지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const m1 = S.monsters.m1;
  m1.room = 'leftDoor'; m1.leaveAt = 3;
  g.Office.toggleDoor('left'); g.step(2);
  g.Office.toggleDoor('left'); g.step(0.5);
  assert.equal(m1.room, 'leftDoor');
  g.Office.toggleDoor('left'); g.step(1.2);
  assert.equal(m1.room, g.MONSTERS.m1.retreat, '닫혀 있던 시간을 합쳐서 셈');
});

test('괴물4 도 닫힌 오른쪽 문 앞에서 오래 버티지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const m4 = S.monsters.m4;
  m4.room = 'rightDoor'; m4.leaveAt = g.CONFIG.doorGiveUp[1];
  g.Office.toggleDoor('right');
  g.step(g.CONFIG.doorGiveUp[1] + 0.2);
  assert.equal(m4.room, g.MONSTERS.m4.retreat);
});

test('괴물4 는 다른 괴물처럼 오른쪽 문으로 오고, 조명을 켜면 보인다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const d = g.MONSTERS.m4;
  assert.equal(d.type, 'door');
  assert.equal(d.doorRoom, 'rightDoor');
  // 무대에서 오른쪽 문까지 길이 이어져 있음
  const seen = new Set(['stage']), queue = ['stage'];
  while (queue.length) for (const n of d.path[queue.shift()] || []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  assert.ok(seen.has('rightDoor'), '오른쪽 문까지 갈 수 있음');
  S.monsters.m4.room = 'rightDoor';
  assert.equal(g.Office.atDoor('right'), S.monsters.m4);
  g.Office.toggleLight('right');
  assert.equal(S.monsters.m4.seen, true, '조명으로 확인됨');
});

test('오른쪽 문 앞에는 괴물2 와 괴물4 중 한 명만 선다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm3');
  S.monsters.m2.ai = 0; S.monsters.m2.room = 'rightDoor';
  S.monsters.m4.ai = 20; S.monsters.m4.room = 'eastCorner';
  g.MONSTERS.m4.path.eastCorner = ['rightDoor'];   // 복도로 돌아가지 않고 문 쪽으로만 가려 하게
  g.Camera.toggle();                     // 카메라를 올려 두면 문 앞 괴물이 들이닥치지 않음
  for (let i = 0; i < 30; i++) {
    g.step(1);
    assert.notEqual(S.monsters.m4.room, 'rightDoor', `${i + 1}초: 괴물2 가 문 앞에 있는 동안은 다가오지 않음`);
  }
  S.monsters.m2.room = 'hall';           // 괴물2 가 물러나면
  let came = false;
  for (let i = 0; i < 30 && !came; i++) { g.step(1); came = S.monsters.m4.room === 'rightDoor'; }
  assert.ok(came, '빈 문 앞으로는 다가옴');
});

// ----- 점프스케어 -----
test('점프스케어: 괴물이 작게 보이다가 순식간에 화면을 덮고, 달려들 때마다 더 가까워진다', () => {
  const g = boot();
  const z = g.PH.jumpZoom, hits = g.PH.jumpHits;
  assert.ok(z(0) < 0.5, `처음엔 작게 (${z(0).toFixed(2)})`);
  assert.ok(z(0.1) > 1.4, `0.1초 만에 화면보다 크게 (${z(0.1).toFixed(2)})`);
  for (let i = 1; i < hits.length; i++) {
    assert.ok(z(hits[i] + 0.1) > z(hits[i] - 0.02) + 0.3, `${hits[i]}초에 한 번 더 확 다가옴`);
  }
  assert.ok(hits[hits.length - 1] < 1.3, '게임 오버 화면 전에 마지막으로 달려듦');
});

test('카메라를 보는 동안에는 기다림 시간이 흐르지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  S.monsters.m1.room = 'leftDoor';
  g.Camera.toggle();
  g.step(S.patience + 3);
  assert.equal(S.monsters.m1.doorT, 0);
  assert.equal(S.jumpscare, null);
});

// ----- 괴물4 -----
test('괴물4 도 오른쪽 문 앞에서 방치하면 다른 괴물과 같은 시간 뒤 들이닥친다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  S.monsters.m4.room = 'rightDoor';
  g.step(S.patience - 0.5);
  assert.equal(S.jumpscare, null);
  g.step(1);
  assert.equal(S.jumpscare && S.jumpscare.who, 'm4');
});

test('괴물4 를 오른쪽 문으로 막으면 물러난다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3');
  S.monsters.m4.ai = 20; S.monsters.m4.room = 'rightDoor';
  g.Office.toggleDoor('right');
  g.step(4);
  assert.equal(S.monsters.m4.room, g.MONSTERS.m4.retreat);
  assert.equal(S.jumpscare, null);
});

// ----- 괴물3 -----
// 복도 카메라(CAM 2A)를 봐서 괴물3이 달리기 시작하게 함
const raiseCam = (g, S) => { S.camUp = false; S.camAnim = 0; g.step(0.05); S.camUp = true; S.camAnim = 1; S.curCam = 'westHall'; g.step(0.05); };

test('괴물3: 달려오는 중에 문을 닫으면 전력을 깎고 돌아가며, 두드릴수록 더 많이 깎는다', () => {
  const g = boot();
  g.CONFIG.power.zones = [];      // 두드려서 깎이는 양만 재도록 구간별 속도는 끔
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const m3 = S.monsters.m3;

  const knock = () => {
    S.doorL = false;
    m3.stage = 3;
    raiseCam(g, S);
    assert.equal(m3.running, true, 'CAM 2A 를 보면 달리기 시작');
    S.camUp = false; S.camAnim = 0; S.doorL = true;
    const before = S.power;
    g.step(3.5);
    return before - S.power;
  };
  const first = knock(), second = knock();
  assert.ok(first > 1 && first < 3, `첫 번째는 약 1% (실제 ${first.toFixed(1)})`);
  assert.ok(second > 6 && second < 8, `두 번째는 약 6% (실제 ${second.toFixed(1)})`);
  assert.equal(S.jumpscare, null);
  assert.equal(m3.room, 'cove');
  assert.ok(S.toasts.length > 0, '깎인 양을 화면에 알려 줌');
});

test('괴물3: 문이 열려 있으면 잡힌다. 사람이 반응할 시간은 2초 이상 있다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  S.monsters.m3.stage = 3;
  raiseCam(g, S);
  g.step(2.5);
  assert.equal(S.jumpscare, null, '달리기 시작 후 2.5초까지는 문을 닫을 수 있음');
  g.step(0.5);
  assert.equal(S.jumpscare && S.jumpscare.who, 'm3');
});

test('괴물3: 커튼을 나와도 CAM 2A 를 보기 전에는 달려오지 않는다 (다른 카메라는 괜찮음)', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const m3 = S.monsters.m3;
  m3.stage = 3;
  g.step(30);
  S.camUp = true; S.camAnim = 1; S.curCam = 'cove';
  g.step(5);
  assert.equal(m3.running, false);
  assert.equal(S.jumpscare, null);
});

test('괴물3: 문이 닫혀 있을 때 CAM 2A 를 보면 달리지 않고 다음 기회로 미룬다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const m3 = S.monsters.m3;
  m3.stage = 3;
  S.doorL = true;
  const power = S.power;
  raiseCam(g, S);
  g.step(4);
  assert.equal(m3.running, false, '달리지 않음');
  assert.equal(m3.stage, 3, '커튼 밖에서 계속 기다림');
  assert.equal(S.knocks, 0, '문을 두드리지도 않음');
  // 보고 있는 채로 문을 열어도 바로 오지 않고, 다음에 CAM 2A 를 볼 때 달려옴
  S.doorL = false;
  g.step(2);
  assert.equal(m3.running, false);
  raiseCam(g, S);
  assert.equal(m3.running, true);
});

test('문 앞 괴물을 조명으로 처음 확인하면 한 번만 표시된다 (소리는 그때 재생)', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const m1 = S.monsters.m1;
  m1.room = 'leftDoor'; m1.seen = false;
  g.Office.toggleLight('left');
  assert.equal(m1.seen, true);
});

// ----- 전력 / 정전 -----
test('정전은 30초 안에 끝나고, 괴물4 의 습격으로 이어진다', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const g = boot({ seed });
    const S = g.startPlay(1);
    S.time = 0;
    g.Power.startOut();
    let t = 0;
    while (!S.jumpscare && t < 40) { g.step(0.5); t += 0.5; }
    assert.ok(S.jumpscare, `시드 ${seed}: 습격이 일어나야 함`);
    assert.equal(S.jumpscare.who, 'm4');
    assert.ok(t <= 30.5, `시드 ${seed}: ${t}초`);
    assert.equal(g.G.deadInBlackout, true);
  }
});

test('전력이 부족해지면 한 번만 경고한다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  const played = [];
  const real = g.Sfx.play;
  g.Sfx.play = (k, o) => { played.push(k); return real(k, o); };
  S.power = g.CONFIG.power.lowWarning + 0.1;
  g.step(3);
  assert.equal(played.filter(k => k === 'alarm').length, 1);
  assert.equal(S.lowWarned, true);
});

test('정전 후 카메라 바를 건드려도 카메라가 올라가지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1);
  g.Power.startOut();
  const b = g.UI.CAM_BAR;
  g.G.mouse = { x: b.x + 5, y: b.y + 5 };
  g.step(0.2);
  assert.equal(S.camUp, false);
});

// ----- 진행 흐름 -----
test('6시가 되면 승리하고 통계가 기록되며, 전시 모드는 타이틀로 돌아간다', () => {
  const g = boot();
  const S = g.startPlay(1);
  freeze(S, 'm1', 'm2', 'm3', 'm4');
  S.time = g.CONFIG.hourSeconds * 6 - 0.1;
  g.step(0.3);
  assert.equal(g.G.screen, 'win');
  assert.equal(g.Save.data.stats.wins, 1);
  assert.equal(g.Save.data.stats.best, g.CONFIG.hourSeconds * 6);
  g.step(g.CONFIG.winSeconds - 1);
  assert.equal(g.G.screen, 'win', '승리 소리가 끝날 때까지 화면 유지');
  g.step(1.5);
  assert.equal(g.G.screen, 'title');
});

test('잡히면 기록이 남고, 게임 오버에서 클릭하면 같은 밤을 다시 시작한다', () => {
  const g = boot();
  const S = g.startPlay(1);
  S.time = 100;
  g.Game.jumpscare('m2');
  assert.equal(g.Save.data.stats.by.m2, 1);
  assert.equal(g.Save.data.stats.best, 100);
  g.step(1.4);
  assert.equal(g.G.screen, 'dead');
  g.click(640, 360);
  assert.equal(g.G.screen, 'dead', '실수 클릭 방지: 처음 2초는 무시');
  g.step(2.2);
  g.click(640, 360);
  assert.equal(g.G.screen, 'intro');
  assert.notEqual(g.G.S, S, '새 게임 상태');
  assert.equal(g.Save.data.stats.plays, 2);
});

test('아무도 조작하지 않으면 게임 오버 화면은 타이틀로 돌아가 다음 관람객을 기다린다', () => {
  const g = boot();
  g.startPlay(1);
  g.Game.jumpscare('m1');
  g.step(1.4);
  g.step(10.2);
  assert.equal(g.G.screen, 'title');
});

test('커스텀 나이트를 다시 시작해도 설정한 AI 가 유지된다', () => {
  const g = boot();
  g.startPlay(7, { m1: 3, m2: 4, m3: 5, m4: 6 });
  g.Game.jumpscare('m1');
  g.step(1.4 + 2.2);
  g.click(640, 360);
  assert.equal(g.G.S.custom, true);
  assert.equal(g.G.S.monsters.m4.ai, 6);
});

test('전시 모드와 일반 모드는 1일차 난이도를 따로 쓴다', () => {
  const ex = boot();
  assert.equal(ex.startPlay(1).monsters.m1.ai, ex.sandbox.EXHIBITION_NIGHT.ai.m1);
  assert.notEqual(ex.sandbox.EXHIBITION_NIGHT.ai.m1, ex.NIGHTS[1].ai.m1, '테스트 전제: 두 모드의 값이 다름');
  const normal = boot({ beforeInit: d => { d.CONFIG.exhibition = false; } });
  assert.equal(normal.startPlay(1).monsters.m1.ai, 1);
});

test('타이틀은 키보드가 아니라 클릭으로 시작한다', () => {
  const g = boot();
  g.G.screen = 'title';
  g.key('Enter', 'Enter');
  g.key('Space', ' ');
  assert.equal(g.G.screen, 'title');
  g.click(900, 500);
  assert.equal(g.G.screen, 'intro');
});

// ----- 일시정지 -----
test('Esc 로 일시정지하면 시간이 멈추고, 다시 누르면 이어진다', () => {
  const g = boot();
  const S = g.startPlay(1);
  g.step(1);
  const t = S.time;
  g.key('Escape', 'Escape');
  assert.equal(g.G.paused, true);
  g.step(2);
  assert.equal(S.time, t);
  assert.equal(g.G.screen, 'play', '타이틀로 튕기지 않음');
  g.key('Escape', 'Escape');
  assert.equal(g.G.paused, false);
  g.step(1);
  assert.ok(S.time > t);
});

test('탭을 숨기거나 창을 떠나면 자동으로 일시정지된다', () => {
  const g = boot();
  g.startPlay(1);
  g.sandbox.document.hidden = true;
  g.fireDocument('visibilitychange');
  assert.equal(g.G.paused, true);
  g.Game.setPaused(false);
  g.fireWindow('blur');
  assert.equal(g.G.paused, true);
});

test('일시정지 중 마우스를 카메라 바로 옮겨도 재개할 때 카메라가 올라가지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1);
  g.key('Escape', 'Escape');
  const b = g.UI.CAM_BAR;
  g.G.mouse = { x: b.x + 5, y: b.y + 5 };
  g.key('Escape', 'Escape');
  g.step(0.2);
  assert.equal(S.camUp, false);
});

test('일시정지 메뉴의 타이틀로 버튼이 동작한다', () => {
  const g = boot();
  g.startPlay(1);
  g.key('Escape', 'Escape');
  g.click(640, 438);
  assert.equal(g.G.screen, 'title');
  assert.equal(g.G.paused, false);
});

test('점프스케어 중에는 일시정지할 수 없다', () => {
  const g = boot();
  g.startPlay(1);
  g.Game.jumpscare('m1');
  g.key('Escape', 'Escape');
  assert.equal(g.G.paused, false);
});

// ----- 조작 편의 -----
test('카메라는 키보드로 옮겨 다닐 수 없다 (도면을 마우스로 눌러야 함)', () => {
  const g = boot();
  const S = g.startPlay(1);
  S.camUp = true; S.camAnim = 1;
  const before = S.curCam;
  g.key('ArrowRight', 'ArrowRight');
  g.key('ArrowLeft', 'ArrowLeft');
  g.key('Digit4', '4');
  g.key('Numpad2', '2');
  assert.equal(S.curCam, before);
  // 마우스로는 전환됨
  const room = g.ROOMS.eastHall.map;
  g.click(850 + room.x + room.w / 2, 362 + room.y + room.h / 2);
  assert.equal(S.curCam, 'eastHall');
});

test('카메라 바는 넓어서 마우스를 올리기 쉽다', () => {
  const g = boot();
  const b = g.UI.CAM_BAR;
  assert.ok(b.h >= 70 && b.w >= 450, `바 크기 ${b.w}x${b.h}`);
  assert.ok(b.y + b.h >= 715, '화면 맨 아래까지 닿음 (마우스를 끝까지 내리기만 하면 됨)');
  const S = g.startPlay(1);
  g.G.mouse = { x: 640, y: 300 }; g.step(0.1);
  g.G.mouse = { x: b.x + b.w / 2, y: 718 }; g.step(0.1);
  assert.equal(S.camUp, true);
});

test('음소거 설정은 저장되어 다음 실행에도 유지된다', () => {
  const g = boot();
  g.key('KeyM', 'm');
  assert.equal(g.Save.data.muted, true);
  const raw = g.storage.get('fnah_save');
  const again = boot({ storage: { fnah_save: raw } });
  assert.equal(again.Save.data.muted, true);
});

// ----- 전시 운영 -----
test('디버그는 전시 모드에서 잠겨 있고, 주소에 ?debug 를 붙이면 열린다', () => {
  const locked = boot();
  locked.key('Backquote', '`');
  assert.equal(locked.G.debug, false);
  const open = boot({ search: '?debug' });
  open.key('Backquote', '`');
  assert.equal(open.G.debug, true);
});

test('일반 모드에서는 디버그를 바로 켤 수 있다', () => {
  const g = boot({ beforeInit: d => { d.CONFIG.exhibition = false; } });
  g.key('Backquote', '`');
  assert.equal(g.G.debug, true);
});

test('예전 저장 파일(통계 없음)도 그대로 불러온다', () => {
  const g = boot({ storage: { fnah_save: JSON.stringify({ maxNight: 3, unlock6: true }) } });
  assert.equal(g.Save.data.maxNight, 3);
  assert.equal(g.Save.data.unlock6, true);
  assert.equal(g.Save.data.stats.plays, 0);
});

test('망가진 저장 파일이 있어도 게임이 켜진다', () => {
  const g = boot({ storage: { fnah_save: '{망가짐' } });
  assert.equal(g.Save.data.maxNight, 1);
});

// ----- 표시 -----
test('시계 표시: 분 없이 시만 보이고, 4시와 5시가 조금 더 길게 머문다', () => {
  const g = boot();
  const total = g.CONFIG.hourSeconds * 6;
  assert.equal(g.UI.clockText(0), '12 AM');
  assert.equal(g.UI.clockText(total), '6 AM');
  // 각 시각이 머무는 시간 재기
  const len = [0, 0, 0, 0, 0, 0];
  for (let t = 0; t < total; t += 0.01) len[g.UI.hourOf(t)] += 0.01;
  const sum = len.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - total) < 0.1, '전체 길이는 그대로');
  assert.ok(len[4] > len[3] * 1.15 && len[5] > len[3] * 1.15, `4시·5시가 더 김: ${len.map(v => v.toFixed(1))}`);
  assert.ok(Math.abs(len[0] - len[3]) < 0.1, '12시~3시는 같은 길이');
});

test('시계가 바뀔 때 소리와 반짝임이 보이는 시각에 맞춰 나오고, 6시는 여전히 hourSeconds × 6 에 온다', () => {
  const g = boot();
  const S = g.startPlay(1);
  for (const id in S.monsters) S.monsters[id].ai = 0;
  const flashes = [];
  let last = 0;
  while (g.G.screen === 'play' && S.time < 999) {
    g.step(0.1);
    for (const id in S.monsters) S.monsters[id].ai = 0;
    S.power = 100;
    if (S.hourFlash > 0.95 && S.time - last > 1) { flashes.push(S.time); last = S.time; }
  }
  assert.equal(g.G.screen, 'win');
  assert.ok(Math.abs(S.time - g.CONFIG.hourSeconds * 6) < 0.2, `6시 도착 ${S.time}`);
  assert.equal(flashes.length, 5, `1시~5시에 한 번씩: ${flashes.map(v => v.toFixed(1))}`);
  for (const t of flashes) assert.equal(g.UI.hourOf(t), g.UI.hourOf(t + 0.5), '바뀐 직후의 시각과 일치');
});

test('게임 중에는 전화 안내, 힌트, 공략 같은 설명 글자가 나오지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1);
  assert.equal(S.phoneOn, undefined, '전화 안내 없음');
  assert.equal(g.UI.drawPhone, undefined);
  assert.equal(g.UI.drawHints, undefined);
  const texts = [];
  const real = g.G.ctx.fillText;
  g.G.ctx.fillText = function (t) { texts.push(String(t)); return real && real.apply(this, arguments); };
  g.Game._render();
  g.Game.jumpscare('m1'); g.step(4);
  assert.equal(g.G.screen, 'dead');
  g.Game._render();
  const all = texts.join('|');
  assert.ok(!all.includes('다음에는'), '게임 오버 화면에 공략 문구 없음');
  assert.ok(!all.includes(g.MONSTERS.m1.tip.slice(0, 8)), '괴물 설명은 게임 방법 메뉴에만');
});

test('타이틀의 게임 방법 메뉴에서 조작, 규칙, 괴물 설명을 볼 수 있다', () => {
  const g = boot();
  const b = { x: 100, y: 352 + 56 * 2, w: 440, h: 48 };   // 세 번째 버튼 (일반 모드, 이지 모드 다음)
  g.G.screen = 'title';
  g.click(b.x + 20, b.y + 20);
  assert.equal(g.G.screen, 'help');
  const texts = [];
  const real = g.G.ctx.fillText;
  g.G.ctx.fillText = function (t) { texts.push(String(t)); return real && real.apply(this, arguments); };
  g.Game._render();
  const all = texts.join('|');
  assert.ok(all.includes('게임 방법'));
  for (const [k] of g.CONFIG.help.controls) assert.ok(all.includes(k), '조작: ' + k);
  for (const id of Object.keys(g.MONSTERS)) assert.ok(all.includes(g.MONSTERS[id].name), '괴물: ' + id);
  // Esc 로 타이틀로, 일반 모드 버튼으로 바로 시작
  g.key('Escape', 'Escape');
  assert.equal(g.G.screen, 'title');
  g.click(b.x + 20, b.y + 20);
  g.click(1020 + 20, 644 + 20);
  assert.equal(g.G.screen, 'intro');
});

test('이미지가 응답하지 않아도 5초 뒤에는 타이틀로 넘어간다', () => {
  const g = boot();
  assert.equal(g.G.screen, 'loading');
  g.step(5.2);
  g.step(1);    // 미리 그리기 작업이 프레임마다 하나씩 끝남
  assert.equal(g.G.screen, 'title');
});

// ----- 밸런스 안전장치 (봇 기준, 숫자가 크게 틀어지면 알려 줌) -----
function winRate(bot, night, games) {
  let wins = 0;
  for (let i = 1; i <= games; i++) if (playOne(bot, night, i).won) wins++;
  return wins / games;
}

test('밸런스: 카메라를 안 쓰는 꼼수로는 이길 수 없다', () => {
  assert.ok(winRate('noCamera', 1, 40) < 0.1);
});

// '카메라 없이 조명만으로는 버티기 어렵다'는 검사는 뺐습니다.
// 2026-11-27 마빡유빈이 조명에 보이는 문 괴물로 바뀌면서 조명만으로도 깰 수 있게 되었고,
// 만든 사람이 그대로 두기로 했습니다. 카메라를 다시 꼭 필요하게 만들면 이 검사를 되살리세요.

test('밸런스: 양쪽 문을 닫아 두기만 해서는 이길 수 없다', () => {
  assert.equal(winRate('camper', 1, 40), 0);
});

// 이지 모드는 전력이 천천히 닳아서, EASY_NIGHT.powerMul 을 너무 낮추면 문만 닫고 버티기가 통해 버립니다
test('밸런스: 이지 모드에서도 양쪽 문을 닫아 두기만 해서는 이길 수 없다', () => {
  assert.equal(winRate('camper', 'easy', 40), 0);
});

test('밸런스: 실력이 좋을수록 더 잘 살아남는다', () => {
  const novice = winRate('novice', 1, 60), expert = winRate('expert', 1, 60);
  assert.ok(novice < expert, `초보 ${novice} / 숙련 ${expert}`);
  assert.ok(novice > 0.03, `초보도 이길 가능성이 있어야 함 (${novice})`);
  assert.ok(expert < 0.99, `숙련도 질 수 있어야 함 (${expert})`);
});

// 전력 0% 면 반드시 잡히므로, 잘하는 사람이 전력 때문에 지는 일은 드물어야 합니다 (power.perUsage 로 맞춤)
test('밸런스: 잘 아껴 쓰면 전력이 바닥나 잡히는 일은 드물다', () => {
  let out = 0;
  for (let i = 1; i <= 60; i++) { const r = playOne('expert', 1, i); if (!r.won && r.blackout) out++; }
  assert.ok(out / 60 < 0.15, `숙련 봇이 정전으로 잡힌 비율 ${(out / 60).toFixed(2)}`);
});

// 이지 모드는 괴물과 문 앞 대기 시간이 일반 모드와 같고, 전력과 화면 가장자리 경고만 다릅니다.
// 봇은 화면 경고를 쓰지 않으므로 이지 모드 생존율은 일반 모드와 비슷하게 나옵니다 (전력으로 잡히는 일만 줄어듦).
test('밸런스: 이지 모드에서는 전력이 바닥나 잡히는 일이 일반 모드보다 많지 않다', () => {
  const outs = night => { let n = 0; for (let i = 1; i <= 60; i++) { const r = playOne('expert', night, i); if (!r.won && r.blackout) n++; } return n; };
  assert.ok(outs('easy') <= outs(1));
});

test('타이틀의 크레딧 메뉴에 설정한 이름이 모두 나온다', () => {
  const g = boot();
  g.G.screen = 'title';
  g.click(120, 352 + 56 * 3 + 20);          // 네 번째 버튼
  assert.equal(g.G.screen, 'credits');
  const texts = [];
  g.G.ctx.fillText = function (t) { texts.push(String(t)); };
  g.Game._render();
  const all = texts.join('|');
  for (const group of g.CONFIG.credits) {
    assert.ok(all.includes(group.title), group.title);
    for (const name of group.names) assert.ok(all.includes(name), name);
  }
  g.click(60 + 20, 644 + 20);               // 뒤로
  assert.equal(g.G.screen, 'title');
});

test('플레이 중 화면에는 한글이 나오지 않는다 (사무실, 모든 카메라, 알림)', () => {
  const g = boot();
  const S = g.startPlay(1);
  const texts = [];
  const spy = { apply(t, self, args) { texts.push(String(args[0])); } };
  const watch = ctx => { ctx.fillText = new Proxy(function () {}, spy); };
  // 게임 화면과, 미리 그려 두는 방 그림 모두를 살핍니다
  const real = g.sandbox.document.createElement;
  g.sandbox.document.createElement = function (tag) { const el = real.call(this, tag); if (el && el.getContext) { const gc = el.getContext; let c = null; el.getContext = (...a) => { if (!c) { c = gc.apply(el, a); watch(c); } return c; }; } return el; };
  watch(g.G.ctx);
  g.PH.clearCache();
  g.UI.toast('LOW POWER', '#fff');
  S.power = 10; g.sandbox.Power && 0;
  g.Game._render();
  S.scrollX = 0; S.lightL = true; S.doorR = true; S.doorAnimR = 1;
  g.Game._render();
  S.camUp = true; S.camAnim = 1;
  for (const room of Object.keys(g.ROOMS)) { S.curCam = room; g.Game._render(); }
  S.monsters.m3.stage = 3; S.curCam = 'cove'; g.Game._render();
  S.camDisrupt = 1; g.Game._render();
  const korean = texts.filter(t => /[가-힣ㄱ-ㅎ]/.test(t));
  assert.ok(texts.length > 20, '글자를 실제로 살폈는지');
  assert.deepEqual(korean, []);
});

test('전력은 남은 양의 구간마다 다른 속도로 닳는다: 처음엔 빠르고 바닥에 가까울수록 느리다', () => {
  const g = boot();
  const S = g.startPlay(1);
  for (const id in S.monsters) S.monsters[id].ai = 0;
  const rate = p => { S.power = p; g.step(1); return p - S.power; };
  const high = rate(90), mid = rate(45), low = rate(20), last = rate(5);
  assert.ok(high > mid && mid > low && low > last, `90%: ${high.toFixed(3)}  45%: ${mid.toFixed(3)}  20%: ${low.toFixed(3)}  5%: ${last.toFixed(3)}`);
  const z = g.CONFIG.power.zones;
  assert.ok(Math.abs(high / last - z[0].speed / z[z.length - 1].speed) < 0.05, '설정한 배율대로');
});

// ----- 이지 모드 -----
test('이지 모드는 괴물 움직임과 문 앞 대기 시간이 일반 모드와 같고, 다시 시작해도 이지 모드다', () => {
  const g = boot();
  const X = g.sandbox.EXHIBITION_NIGHT;
  const S = g.startPlay(1, null, { easy: true });
  assert.equal(S.easy, true);
  for (const id in X.ai) assert.equal(S.monsters[id].ai, X.ai[id], '괴물 움직임 그대로: ' + id);
  assert.equal(S.patience, X.patience, '문 앞 대기 시간 그대로');
  assert.deepEqual(S.boosts, X.hourBoost, '시간마다 빨라지는 정도 그대로');
  assert.equal(S.visualCues, true, '이지 모드는 붉은 가장자리 경고가 켜짐');
  assert.ok(S.powerMul < 1, '전력은 천천히 닳음');
  g.Game.jumpscare('m1');
  g.step(1.4 + 2.2);
  g.click(640, 360);
  assert.equal(g.G.screen, 'intro');
  assert.equal(g.G.S.easy, true, '다시 시작해도 이지 모드');
  // 일반 모드는 그대로
  const n = boot().startPlay(1);
  assert.equal(n.easy, false);
  assert.equal(n.visualCues, false);
});

test('이지 모드는 전력이 powerMul 만큼 천천히 닳는다', () => {
  const drain = easy => {
    const g = boot();
    const S = g.startPlay(1, null, { easy });
    for (const id in S.monsters) S.monsters[id].ai = 0;     // 괴물 때문에 쓰는 전력은 빼고 비교
    g.step(10);
    return 100 - S.power;
  };
  const normal = drain(false), easy = drain(true);
  const mul = boot().sandbox.EASY_NIGHT.powerMul;
  assert.ok(mul < 1, '테스트 전제: 이지 모드가 더 천천히 닳음');
  assert.ok(Math.abs(easy / normal - mul) < 0.02, `일반 ${normal.toFixed(2)}%, 이지 ${easy.toFixed(2)}%`);
});

test('이지 모드 판은 타이틀의 도전 기록에 넣지 않는다', () => {
  const g = boot();
  const S = g.startPlay(1, null, { easy: true });
  S.time = 100;
  g.Game.jumpscare('m2');
  const st = g.Save.data.stats;
  assert.equal(st.plays, 0);
  assert.equal(st.best, 0);
  assert.equal(st.by.m2 || 0, 0);
  const w = boot();
  const S2 = w.startPlay(1, null, { easy: true });
  S2.time = w.CONFIG.hourSeconds * 6 - 0.1;
  w.step(0.3);
  assert.equal(w.G.screen, 'win');
  assert.equal(w.Save.data.stats.wins, 0);
  assert.equal(w.Save.data.stats.best, 0);
});

test('타이틀과 게임 방법에서 일반 모드와 이지 모드를 골라 시작한다', () => {
  const g = boot();
  g.G.screen = 'title';
  g.click(200, 352 + 56 + 24);          // 두 번째 버튼: 이지 모드
  assert.equal(g.G.screen, 'intro');
  assert.equal(g.G.S.easy, true);
  g.G.screen = 'title';
  g.click(200, 352 + 24);               // 첫 번째 버튼: 일반 모드
  assert.equal(g.G.S.easy, false);
  g.G.screen = 'help';
  g.click(900, 670);                    // 게임 방법의 이지 모드 버튼
  assert.equal(g.G.S.easy, true);
  g.G.screen = 'help';
  g.click(1120, 670);                   // 게임 방법의 일반 모드 버튼
  assert.equal(g.G.S.easy, false);
});

test('게임 방법의 "기억할 것"에 (미해금) 자리표시가 남아 있지 않다', () => {
  const g = boot();
  const rules = g.CONFIG.help.rules;
  assert.ok(rules.length >= 3);
  for (const r of rules) assert.ok(!r.includes('미해금') && r.length > 8, r);
});
