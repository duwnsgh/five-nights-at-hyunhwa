// 배경음악과 승리 소리의 재생 규칙
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { boot, ROOT } = require('./harness');
const { applyGain, readBits } = require('../tools/mp3-gain');

// 파일이 모두 로딩된 상태로 게임을 띄움
function bootAudio(o = {}) {
  const g = boot({ fakeAudio: true, ...o });
  if (o.loaded !== false) g.audioEnv.elements.filter(a => !a.isClone).forEach(a => a.fire('canplaythrough'));
  g.Sfx.init();
  return g;
}
const playing = (g, file) => g.audioEnv.elements.filter(a => a.isClone && !a.paused && String(a.src).includes(file));

test('설정한 소리 파일이 실제로 폴더에 있다', () => {
  const g = boot();
  for (const key of Object.keys(g.CONFIG.music)) {
    const file = g.CONFIG.music[key].file;
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${key}: ${file}`);
  }
});

test('밤이 시작되면 BGM 이 반복 재생된다 (인트로에서는 아직 안 나옴)', () => {
  const g = bootAudio();
  g.Game.startNight(1);
  assert.equal(playing(g, 'bgm').length, 0);
  g.step(3.6);
  assert.equal(g.G.screen, 'play');
  const [bgm] = playing(g, 'bgm');
  assert.ok(bgm, 'BGM 재생 중');
  assert.equal(bgm.loop, true);
  assert.equal(bgm.volume, g.CONFIG.music.bgm.volume);
});

test('BGM 파일이 늦게 로딩되어도 도착하는 즉시 재생된다', () => {
  const g = bootAudio({ loaded: false });
  g.startPlay(1);
  assert.equal(playing(g, 'bgm').length, 0);
  const original = g.audioEnv.elements.find(a => !a.isClone && String(a.src).includes('bgm'));
  original.fire('canplaythrough');
  assert.equal(playing(g, 'bgm').length, 1);
});

test('잡히면 BGM 이 멈춘다', () => {
  const g = bootAudio();
  g.startPlay(1);
  g.Game.jumpscare('m1');
  assert.equal(playing(g, 'bgm').length, 0);
});

test('정전되면 BGM 이 멈춘다', () => {
  const g = bootAudio();
  g.startPlay(1);
  g.Power.startOut();
  assert.equal(playing(g, 'bgm').length, 0);
});

test('6시에 도달하면 BGM 이 멈추고 yeah 가 한 번 재생된다', () => {
  const g = bootAudio();
  const S = g.startPlay(1);
  for (const id in S.monsters) S.monsters[id].ai = 0;
  S.time = g.CONFIG.hourSeconds * 6 - 0.05;
  g.step(0.2);
  assert.equal(g.G.screen, 'win');
  assert.equal(playing(g, 'bgm').length, 0);
  const yeah = playing(g, 'yeah');
  assert.equal(yeah.length, 1);
  assert.equal(yeah[0].loop, false);
});

test('잡혔을 때는 yeah 가 나오지 않는다', () => {
  const g = bootAudio();
  g.startPlay(1);
  g.Game.jumpscare('m1');
  g.step(1.5);
  assert.equal(playing(g, 'yeah').length, 0);
});

test('일시정지하면 BGM 도 멈추고, 재개하면 이어진다', () => {
  const g = bootAudio();
  g.startPlay(1);
  const [bgm] = playing(g, 'bgm');
  g.Game.setPaused(true);
  assert.equal(bgm.paused, true);
  g.Game.setPaused(false);
  assert.equal(bgm.paused, false);
});

test('음소거가 BGM 에도 적용된다', () => {
  const g = bootAudio();
  g.startPlay(1);
  const [bgm] = playing(g, 'bgm');
  g.key('KeyM', 'm');
  assert.equal(bgm.muted, true);
  g.key('KeyM', 'm');
  assert.equal(bgm.muted, false);
});

test('음소거 상태로 시작한 BGM 도 소리가 나지 않는다', () => {
  const g = bootAudio();
  g.key('KeyM', 'm');
  g.startPlay(1);
  assert.equal(playing(g, 'bgm')[0].muted, true);
});

test('문 앞 발소리가 나면 BGM 이 잠깐 줄었다가 돌아온다', () => {
  const g = bootAudio();
  const S = g.startPlay(1);
  for (const id in S.monsters) S.monsters[id].ai = 0;
  const [bgm] = playing(g, 'bgm');
  const full = g.CONFIG.music.bgm.volume, ducked = full * g.CONFIG.music.bgm.duck;
  g.Sfx.play('step', { vol: 1, pan: -0.8 });
  g.step(1);
  assert.ok(Math.abs(bgm.volume - ducked) < 0.01, `줄어듦: ${bgm.volume}`);
  g.step(2.5);
  assert.ok(Math.abs(bgm.volume - full) < 0.01, `돌아옴: ${bgm.volume}`);
});

test('멀리서 나는 작은 발소리에는 BGM 이 줄지 않는다', () => {
  const g = bootAudio();
  const S = g.startPlay(1);
  for (const id in S.monsters) S.monsters[id].ai = 0;
  const [bgm] = playing(g, 'bgm');
  g.Sfx.play('step', { vol: 0.15 });
  g.step(0.8);
  assert.equal(bgm.volume, g.CONFIG.music.bgm.volume);
});

test('승리 소리 파일이 없어도 합성음으로 대신해 오류가 나지 않는다', () => {
  const g = bootAudio({ loaded: false });
  assert.doesNotThrow(() => g.Sfx.play('yeah'));
});

test('다시 시작하면 BGM 이 겹치지 않고 하나만 재생된다', () => {
  const g = bootAudio();
  g.startPlay(1);
  g.startPlay(1);
  assert.equal(playing(g, 'bgm').length, 1);
});

// ----- MP3 음량 도구 -----
test('mp3-gain: 프레임 크기를 바꾸지 않고 global_gain 만 올린다', () => {
  const src = fs.readFileSync(path.join(ROOT, '임시-소리/yeah.mp3'));
  const out = Buffer.from(src);
  const { frames } = applyGain(out, 10);
  assert.ok(frames > 400);
  assert.equal(out.length, src.length);
  // 프레임 헤더는 그대로, 바뀐 바이트는 전체의 극히 일부
  let changed = 0;
  for (let i = 0; i < src.length; i++) if (src[i] !== out[i]) changed++;
  assert.ok(changed > 0 && changed < src.length * 0.03, `변경 ${changed}바이트`);
});

test('mp3-gain: 사본은 원본보다 크고, 원본 파일은 그대로다', () => {
  const orig = path.join(ROOT, '임시-소리/yeah.mp3');
  const loud = path.join(ROOT, '임시-소리/yeah-loud.mp3');
  assert.ok(fs.existsSync(loud), '사본이 있어야 함');
  const a = fs.readFileSync(orig), b = fs.readFileSync(loud);
  assert.equal(a.length, b.length);
  assert.ok(!a.equals(b));
  assert.equal(typeof readBits(a, 0, 8), 'number');
});
