#!/usr/bin/env node
// =====================================================================
//  밸런스 시뮬레이터:  node tools/simulate.js [판 수=300] [밤=1 또는 easy] [설정=값 ...]
//    예) node tools/simulate.js 300 1 CONFIG.power.perUsage=0.23 NIGHTS.1.ai.m4=1
//        data/config.js 를 고치지 않고 값을 바꿔 비교해 볼 수 있습니다.
//    이지 모드) node tools/simulate.js 300 easy EASY_NIGHT.patience=7
//  실제 게임 코드 위에서 가상 플레이어를 돌려 생존율과 사망 원인을 집계합니다.
//  봇은 사람처럼 "볼 수 있는 것만" 보고 움직입니다.
//    - 문 앞 괴물: 조명을 켰을 때만 / 카메라: 지금 보는 방만 / 괴물3 달리기: 소리로
//  봇은 사람의 대역이 아니라 기준선입니다. 숫자의 절댓값보다 변경 전후 비교에 쓰세요.
// =====================================================================
const { boot } = require('../tests/harness');

const DT = 1 / 30;

// 봇이 쓰는 입력 도구. 대기 시간(초)을 yield 하는 제너레이터로 행동을 표현합니다.
function makeApi(g, rnd) {
  const S = () => g.G.S;
  const api = {
    wait: s => s,
    doorClosed: side => (side === 'left' ? S().doorL : S().doorR),
    setDoor(side, closed) {
      if (S().camUp) return;
      if (api.doorClosed(side) !== closed) g.Office.toggleDoor(side);
    },
    setLight(side, on) {
      const cur = side === 'left' ? S().lightL : S().lightR;
      if (cur !== on) g.Office.toggleLight(side);
    },
    // 조명을 켰을 때 "눈에 보이는" 문 앞 괴물 (문이 닫혀 있으면 보이지 않음)
    seenAtDoor: side => (api.doorClosed(side) ? null : g.Office.atDoor(side)),
    camUp() { if (!S().camUp) g.Camera.toggle(); },
    camDown() { if (S().camUp) g.Camera.toggle(); },
    select: room => g.Camera.select(room),
    // 지금 보는 카메라에 찍히는 정보
    camSees(id, room) {
      if (!S().camUp || S().camAnim < 1 || S().camDisrupt > 0 || S().curCam !== room) return false;
      return S().monsters[id].room === room;
    },
    coveStage() {
      if (!S().camUp || S().camAnim < 1 || S().camDisrupt > 0 || S().curCam !== 'cove') return null;
      return S().monsters.m3.stage;
    },
    chance: p => rnd() < p,
    jitter: (a, b) => a + rnd() * (b - a),
  };
  return api;
}

// ----- 기준선 봇 -----
function* idle() { for (;;) yield 1; }

// 양쪽 문을 처음부터 끝까지 닫고 버티기
function* camper(api) {
  api.setDoor('left', true); api.setDoor('right', true);
  for (;;) yield 1;
}

// 카메라를 전혀 쓰지 않고, 달리는 소리가 들릴 때만 왼쪽 문을 닫는 꼼수 플레이
function* noCamera(api, ctx) {
  for (;;) {
    if (ctx.heardRun) {
      ctx.heardRun = false;
      yield ctx.params.reaction;
      api.setDoor('left', true);
      yield 3;
      api.setDoor('left', false);
    }
    yield 0.1;
  }
}

// 카메라 없이 조명과 소리만으로 버티기: 카메라가 정말 필요한지 확인하는 기준선
function* lightsOnly(api, ctx) {
  const until = { left: 0, right: 0 };
  function* peek(side) {
    if (api.doorClosed(side)) {
      if (ctx.now() < until[side]) return;
      api.setDoor(side, false);
      yield 0.25;
    }
    api.setLight(side, true);
    yield 0.5;
    if (api.seenAtDoor(side)) { yield 0.5; api.setDoor(side, true); until[side] = ctx.now() + 5; }
    api.setLight(side, false);
  }
  for (;;) {
    if (ctx.heardRun) { ctx.heardRun = false; yield 0.5; api.setDoor('left', true); until.left = ctx.now() + 3; }
    yield* peek('left');
    yield* peek('right');
    yield 1;
  }
}

// 사람에 가까운 플레이: 왼쪽 조명 → 오른쪽 조명 → 카메라 확인을 반복
function* player(api, ctx) {
  const p = ctx.params;
  const holdUntil = { left: 0, right: 0 };

  function* reactToRun() {
    if (!ctx.heardRun) return;
    ctx.heardRun = false;
    api.camDown();
    yield p.reaction;
    api.setDoor('left', true);
    holdUntil.left = ctx.now() + 3;
  }

  function* peek(side) {
    // 닫아 둔 문은 잠시 뒤 다시 열어 본다
    if (api.doorClosed(side)) {
      if (ctx.now() < holdUntil[side]) return;
      api.setDoor(side, false);
      yield 0.25;
    }
    api.setLight(side, true);
    yield p.peekSec;
    const m = api.seenAtDoor(side);
    if (m && !api.chance(p.miss)) {
      yield p.reaction;
      api.setDoor(side, true);
      holdUntil[side] = ctx.now() + api.jitter(4, 8);
    }
    api.setLight(side, false);
  }

  for (;;) {
    yield* reactToRun();
    yield* peek('left');
    yield* reactToRun();
    yield* peek('right');
    yield* reactToRun();

    // 전력이 넉넉하면 카메라도 확인
    if (ctx.powerLeft() > p.camMinPower) {
      api.camUp();
      // 카메라를 보다가도 달려오는 소리가 들리면 바로 그만두고 대응 (괴물3은 카메라를 올리는 순간 달려옴)
      const watch = function* (sec) {
        for (let t = 0; t < sec; t += 0.1) { if (ctx.heardRun) return true; yield 0.1; }
        return ctx.heardRun;
      };
      if (yield* watch(0.3)) { yield* reactToRun(); continue; }
      // 커튼 무대 → 동쪽 복도 끝 순서로 확인
      api.select('cove');
      if (yield* watch(p.camSec * 0.5)) { yield* reactToRun(); continue; }
      const stage = api.coveStage();
      api.select('eastCorner');
      if (yield* watch(p.camSec * 0.5)) { yield* reactToRun(); continue; }
      const m4Near = api.camSees('m4', 'eastCorner');
      api.camDown();
      yield 0.3;
      if (stage != null && stage >= 2 && !api.chance(p.miss)) {
        api.setDoor('left', true);
        holdUntil.left = ctx.now() + 6;
      }
      if (m4Near && !api.chance(p.miss)) {
        api.setDoor('right', true);
        holdUntil.right = ctx.now() + 6;
      }
    }
    yield p.rest;
    yield* reactToRun();
  }
}

const BOTS = {
  idle: { fn: idle, label: '가만히 있기', params: { reaction: 0 } },
  camper: { fn: camper, label: '양쪽 문 계속 닫기', params: { reaction: 0 } },
  noCamera: { fn: noCamera, label: '카메라 안 쓰기(꼼수)', params: { reaction: 0.5 } },
  lightsOnly: { fn: lightsOnly, label: '조명만 쓰기', params: { reaction: 0.5 } },
  novice: { fn: player, label: '초보', params: { reaction: 1.3, peekSec: 0.9, camSec: 3.2, rest: 3.5, miss: 0.2, camMinPower: 12 } },
  average: { fn: player, label: '보통', params: { reaction: 0.8, peekSec: 0.7, camSec: 2.4, rest: 1.8, miss: 0.08, camMinPower: 10 } },
  expert: { fn: player, label: '숙련', params: { reaction: 0.45, peekSec: 0.5, camSec: 1.8, rest: 0.8, miss: 0.02, camMinPower: 8 } },
};

// "CONFIG.power.perUsage=0.23" 같은 덮어쓰기 적용
function applyOverrides(data, overrides) {
  for (const o of overrides) {
    const [pathText, value] = o.split('=');
    const keys = pathText.split('.');
    const last = keys.pop();
    const target = keys.reduce((obj, k) => obj[k], data);
    target[last] = JSON.parse(value);
  }
}

function playOne(botKey, night, seed, overrides = []) {
  const g = boot({ seed, beforeInit: data => applyOverrides(data, overrides) });
  const rnd = (() => { let s = seed * 7919 + 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const def = BOTS[botKey];
  const realPlay = g.Sfx.play;
  const ctx = {
    heardRun: false, params: def.params,
    now: () => g.G.S.time, power: () => g.G.S.power,
    // 남은 전력을 '버틸 수 있는 시간' 기준으로 환산 (구간마다 닳는 속도가 달라서, 느리게 닳는 구간의 1% 는 더 오래 감)
    powerLeft: () => { const p = g.G.S.power, z = (g.CONFIG.power.zones || []).find(z => p > z.above); return p / (z ? z.speed : 1); },
  };
  g.Sfx.play = function (k, o) { if (k === 'run') ctx.heardRun = true; return realPlay.call(g.Sfx, k, o); };
  if (night === 'easy') g.startPlay(1, null, { easy: true }); else g.startPlay(night);
  const it = def.fn(makeApi(g, rnd), ctx);
  let waitLeft = 0;
  let safety = 0;
  let blackoutAt = null;
  while (g.G.screen === 'play' && !g.G.S.jumpscare && safety++ < 30 * 60 * 10) {
    waitLeft -= DT;
    while (waitLeft <= 0) {
      const r = it.next();
      if (r.done) { waitLeft = 1e9; break; }
      waitLeft += r.value;
      if (r.value > 0) break;
    }
    g.Game._update(DT);
    if (blackoutAt == null && g.G.S.powerOut) blackoutAt = g.G.S.time;
  }
  const S = g.G.S;
  return {
    won: g.G.screen === 'win',
    time: S.time,
    power: Math.max(0, S.power),
    by: S.jumpscare ? S.jumpscare.who : null,
    blackout: !!S.powerOut,
    blackoutAt,
    knocks: S.knocks,
  };
}

function run(games, night, overrides = []) {
  const rows = [];
  for (const key of Object.keys(BOTS)) {
    const res = [];
    for (let i = 0; i < games; i++) res.push(playOne(key, night, i + 1, overrides));
    const wins = res.filter(r => r.won);
    const deaths = res.filter(r => !r.won);
    const by = {};
    deaths.forEach(r => { const k = r.blackout ? `${r.by}(정전)` : r.by; by[k] = (by[k] || 0) + 1; });
    const avg = (a, f) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0);
    rows.push({
      bot: BOTS[key].label,
      winPct: (wins.length / games * 100).toFixed(1) + '%',
      avgSurvive: avg(res, r => r.time).toFixed(0) + 's',
      powerAtWin: wins.length ? avg(wins, r => r.power).toFixed(0) + '%' : '-',
      blackoutPct: (res.filter(r => r.blackout).length / games * 100).toFixed(0) + '%',
      blackoutAt: (() => { const b = res.filter(r => r.blackout); return b.length ? avg(b, r => r.blackoutAt).toFixed(0) + 's' : '-'; })(),
      deathBy: Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${(v / games * 100).toFixed(0)}%`).join(' ') || '-',
    });
  }
  return rows;
}

if (require.main === module) {
  const games = +process.argv[2] || 300, night = process.argv[3] === 'easy' ? 'easy' : (+process.argv[3] || 1);
  const overrides = process.argv.slice(4);
  console.log(`${night === 'easy' ? '이지 모드' : '밤 ' + night}, 봇별 ${games}판${overrides.length ? '  [' + overrides.join(' ') + ']' : ''}`);
  console.table(run(games, night, overrides));
}

module.exports = { run, playOne, BOTS };
