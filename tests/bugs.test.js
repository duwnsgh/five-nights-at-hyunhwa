// 발견된 버그의 회귀 테스트:  node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./harness');

test('index.html 을 더블클릭해 열어도(file://) 멈추지 않는다: 픽셀 읽기를 쓰지 않음', () => {
  const g = boot({ fileUrl: true });
  // 로딩 화면의 미리 그리기 전체 (포스터를 그린 뒤 입자를 입히던 곳에서 멈췄었음)
  assert.doesNotThrow(() => g.PH.bakeList().forEach(job => job()));
  g.PH.clearCache();
  // 첫 밤 시작 후 사무실과 모든 카메라 화면
  const S = g.startPlay(1);
  assert.doesNotThrow(() => g.Game._render());
  S.camUp = true; S.camAnim = 1;
  for (const room of Object.keys(g.ROOMS)) {
    S.curCam = room;
    assert.doesNotThrow(() => g.Game._render(), room);
  }
});

test('첫 프레임 시각이 시작 시각보다 일러도 게임 시계가 음수가 되지 않는다', () => {
  const g = boot();
  // performance.now() 는 0 이므로 음수 시각의 프레임이 곧 "시작보다 이른 프레임"
  g.sandbox.__nextFrame(-250);
  assert.ok(g.G.t >= 0, `G.t = ${g.G.t}`);
  assert.ok(g.G.dt >= 0, `dt = ${g.G.dt}`);
});

test('한글 입력 상태에서도 단축키가 동작한다 (e.key 가 ㅁ 이어도 e.code 로 인식)', () => {
  const g = boot();
  const S = g.startPlay(1);
  g.key('KeyA', 'ㅁ');
  assert.equal(S.doorL, true, 'A 위치 키 → 왼쪽 문');
  g.key('KeyD', 'ㅇ');
  assert.equal(S.doorR, true, 'D 위치 키 → 오른쪽 문');
  g.key('KeyQ', 'ㅂ');
  assert.equal(S.lightL, true, 'Q 위치 키 → 왼쪽 조명');
  g.key('KeyE', 'Process');
  assert.equal(S.lightR, true, 'E 위치 키 → 오른쪽 조명 (IME 는 Process 로도 보고함)');
});

test('마우스가 카메라 바 위에 있는 채로 시작해도 카메라가 저절로 올라가지 않는다', () => {
  const g = boot();
  const b = g.UI.CAM_BAR;
  g.G.mouse = { x: b.x + 10, y: b.y + 10 };
  g.Game.startNight(1);
  g.G.barInside = false;
  g.step(3.6);          // 인트로 → 플레이 진입
  assert.equal(g.G.screen, 'play');
  g.step(0.2);
  assert.equal(g.G.S.camUp, false, '시작하자마자 카메라가 올라가면 안 됨');
  // 바에서 나갔다가 다시 들어오면 평소처럼 올라간다
  g.G.mouse = { x: 640, y: 300 };
  g.step(0.1);
  g.G.mouse = { x: b.x + 10, y: b.y + 10 };
  g.step(0.1);
  assert.equal(g.G.S.camUp, true);
});

test('커스텀 나이트에서 괴물1·2 의 AI 가 0 이어도 괴물4 는 움직인다', () => {
  const g = boot();
  const S = g.startPlay(7, { m1: 0, m2: 0, m3: 0, m4: 20 });
  g.step(10);
  assert.notEqual(S.monsters.m4.room, 'stage', '함께 무대에 있어도 안 움직이는 괴물을 기다리면 안 됨');
});

test('커스텀 나이트가 아니면 괴물4 는 여전히 다른 둘이 무대를 떠나길 기다린다', () => {
  const g = boot();
  const S = g.startPlay(7, { m1: 1, m2: 1, m3: 0, m4: 20 });
  S.monsters.m1.timer = -1e9; S.monsters.m2.timer = -1e9;   // 둘을 무대에 묶어 둠
  g.step(10);
  assert.equal(S.monsters.m4.room, 'stage');
});

test('도면의 CAM 라벨 어디를 눌러도 그 카메라로 전환된다 (좁은 방 포함)', () => {
  const g = boot();
  const S = g.startPlay(1);
  S.camUp = true; S.camAnim = 1;
  // CAM 2A 라벨은 52px, 방은 38px → 라벨 좌우 끝이 방 밖으로 7px 삐져나옴
  const room = g.ROOMS.westHall.map;
  const lx = 850 + room.x + room.w / 2 - 25, ly = 362 + room.y + room.h / 2;
  assert.ok(lx < 850 + room.x, '테스트 전제: 클릭 위치가 방 사각형 바깥');
  g.click(lx, ly);
  assert.equal(S.curCam, 'westHall');
});

test('창 포커스를 잃으면 눌려 있던 방향키가 풀린다', () => {
  const g = boot();
  const S = g.startPlay(1);
  g.keyDown('ArrowLeft', 'ArrowLeft');
  g.step(0.1);
  const x = S.scrollX;
  assert.ok(x < 160, '왼쪽으로 스크롤');
  g.fireWindow('blur');
  // 자동 일시정지가 켜지므로 해제 후 확인
  if (g.G.paused) g.Game.setPaused(false);
  g.step(0.2);
  assert.equal(S.scrollX, x, '포커스를 잃은 뒤에는 더 스크롤되지 않음');
});

test('전화 대사의 괴물 이름은 config 의 이름을 따른다', () => {
  const g = boot();
  const all = Object.values(g.PHONE).flat().join('\n');
  assert.ok(!/괴물\d/.test(all), '대사에 "괴물4" 같은 임시 이름이 남아 있으면 안 됨');
});

test('자막은 단어 중간이 아니라 띄어쓰기에서 줄이 바뀐다', () => {
  const g = boot();
  const ctx = g.G.ctx;   // 가짜 컨텍스트: 글자당 폭 10
  const wrap = g.sandbox.wrapText;
  assert.deepEqual(Array.from(wrap(ctx, '가나다 라마바', 40, 20)), ['가나다', '라마바']);
  assert.deepEqual(Array.from(wrap(ctx, '가나 다라', 100, 20)), ['가나 다라']);
  assert.deepEqual(Array.from(wrap(ctx, 'ABCDEFGHIJ', 40, 20)), ['ABCD', 'EFGH', 'IJ'], '긴 단어는 글자 단위로');
});

test('새 밤을 시작하면 디버그 시간 배속이 초기화된다', () => {
  const g = boot();
  g.G.timeScale = 16;
  g.Game.startNight(1);
  assert.equal(g.G.timeScale, 1);
});
