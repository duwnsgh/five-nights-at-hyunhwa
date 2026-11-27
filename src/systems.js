// =====================================================================
//  저장 / 전력 / 괴물 AI
// =====================================================================

const Save = {
  data: {
    maxNight: 1, unlock6: false, unlockCustom: false,
    muted: false, reduceFlash: false,
    stats: { plays: 0, wins: 0, best: 0, by: {} },   // 전시용 통계 (best = 가장 오래 버틴 시간, 초)
  },
  load() {
    try {
      const s = localStorage.getItem('fnah_save');
      if (!s) return;
      const v = JSON.parse(s);
      // 예전 저장 파일에는 stats 가 없으므로 기본값 위에 덮어씁니다
      Object.assign(this.data, v, { stats: { ...this.data.stats, ...(v.stats || {}) } });
    } catch (e) {}
  },
  store() { try { localStorage.setItem('fnah_save', JSON.stringify(this.data)); } catch (e) {} },
  resetStats() { this.data.stats = { plays: 0, wins: 0, best: 0, by: {} }; this.store(); },
};

// ---------------------------------------------------------------------
// 지금 남은 전력에서의 소모 속도 배율 (CONFIG.power.zones)
function drainMul(power) {
  for (const z of CONFIG.power.zones || []) if (power > z.above) return z.speed;
  return 1;
}
const Power = {
  usage() {
    const S = G.S;
    return 1 + (S.doorL ? 1 : 0) + (S.doorR ? 1 : 0) + ((S.lightL || S.lightR) ? 1 : 0) + (S.camUp ? 1 : 0);
  },
  update(dt) {
    const S = G.S;
    S.usage = this.usage();
    // 남은 전력 구간마다 닳는 속도가 다릅니다 (CONFIG.power.zones)
    S.power -= (S.usage * CONFIG.power.perUsage + (CONFIG.power.nightExtra[S.night] || 0)) * drainMul(S.power) * dt;
    this.checkLevel();
  },
  // 전력이 줄어든 뒤 호출: 경고와 정전 판정
  checkLevel() {
    const S = G.S;
    if (!S.lowWarned && S.power <= CONFIG.power.lowWarning) {
      S.lowWarned = true;
      Sfx.play('alarm');
      UI.toast('LOW POWER', '#ff6a5a');
    }
    if (S.power <= 0) this.startOut();
  },
  startOut() {
    const S = G.S;
    if (S.powerOut) return;
    S.power = 0;
    const hadDoor = S.doorL || S.doorR;
    S.doorL = S.doorR = false; S.lightL = S.lightR = false; S.camUp = false;
    for (const id in S.monsters) S.monsters[id].inOffice = false;
    Sfx.stopAll();
    if (hadDoor) Sfx.play('door');
    Sfx.play('powerdown');
    S.powerOut = { phase: 0, acc: 0, elapsed: 0, t: 0 };
  },
  // 정전 연출: 0 = 암흑 대기, 1 = 괴물4 눈 + 오르골, 2 = 완전 암흑 → 점프스케어
  updateOut(dt) {
    const po = G.S.powerOut, B = CONFIG.power.blackout;
    const k = CONFIG.hourSeconds / 30;     // 한 판 길이에 비례
    po.t += dt; po.acc += dt;
    const step = B.step[po.phase] * k;
    if (po.acc >= step) {
      po.acc -= step; po.elapsed += step;
      if (Math.random() < B.chance || po.elapsed >= B.max[po.phase] * k - 1e-6) this.advance();
    }
  },
  advance() {
    const po = G.S.powerOut;
    po.acc = 0; po.elapsed = 0;
    if (po.phase === 0) { po.phase = 1; Sfx.loop('musicbox'); }
    else if (po.phase === 1) { po.phase = 2; Sfx.stopLoop('musicbox'); }
    else Game.jumpscare('m4');
  },
};

// ---------------------------------------------------------------------
const AI = (() => {
  function create(id, ai) {
    return { id, ai, room: MONSTERS[id].start, timer: 0, inOffice: false, officeTimer: 0,
      stage: 0, running: false, runT: 0, runDur: 1, camWas: false, pending: 0, seen: false,
      doorT: 0, warned: false, blockT: 0, leaveAt: 0 };
  }
  const roll = ai => ai > 0 && (Math.floor(Math.random() * 20) + 1) <= ai;
  const camOn = () => G.S.camUp && G.S.camAnim >= 1;
  const watching = room => camOn() && G.S.curCam === room;
  const panOf = d => (d.side === 'left' ? -0.85 : 0.85);

  // 소리가 나는 쪽을 화면 가장자리 빛으로도 알려 줌 (0~1)
  function cue(side, amount) {
    const S = G.S;
    S.cues[side] = Math.max(S.cues[side], amount);
  }

  function moveTo(m, room) {
    const S = G.S, old = m.room, d = MONSTERS[m.id], pan = panOf(d);
    m.room = room; m.seen = false; m.doorT = 0; m.warned = false;
    m.blockT = 0; m.leaveAt = giveUpTime();
    if (camOn() && (S.curCam === old || S.curCam === room)) S.camDisrupt = 1.5 + Math.random() * 2;
    if (room === 'leftDoor' || room === 'rightDoor') { Sfx.play('step', { vol: 1, pan }); cue(d.side, 1); }
    else if (room === 'westCorner' || room === 'eastCorner') { Sfx.play('step', { vol: 0.5, pan: pan * 0.7 }); cue(d.side, 0.4); }
    else if (room === 'kitchen') Sfx.play('clatter', { vol: 0.6, pan: 0.4 });
    else Sfx.play('step', { vol: 0.15, pan: pan * 0.4 });
  }
  function officeTick(m, dt) {
    // 사무실에 몰래 들어온 상태에서 카메라를 계속 보고 있으면 결국 강제로 내려감
    if (m.inOffice && G.S.camUp) { m.officeTimer -= dt; if (m.officeTimer <= 0) Camera.forceDown(); }
  }
  function sneakIn(m, d, timer) {
    m.inOffice = true; m.room = 'office'; m.officeTimer = timer;
    Sfx.play('breath', { vol: 0.35, pan: panOf(d) });
  }
  // 문 앞에서 기다리기: 문이 열린 채 카메라를 내리고 있으면 인내심이 닳다가 들이닥침.
  // 카메라를 안 쓰면 안전해지는 꼼수를 막고, 문을 닫을 이유를 만들어 줍니다.
  function doorWatch(m, d, closed, dt) {
    const S = G.S;
    if (closed) { m.doorT = 0; m.warned = false; return false; }
    if (S.camUp) return false;
    m.doorT += dt;
    const limit = S.patience * (d.patienceMul || 1);
    if (!m.warned && m.doorT >= limit - 3) {
      m.warned = true;
      Sfx.play('breath', { vol: 0.9, pan: panOf(d) });
      cue(d.side, 0.7);
    }
    if (m.doorT >= limit) { Game.jumpscare(m.id); return true; }
    return false;
  }
  // 닫힌 문 앞에서 버티는 시간(초): CONFIG.doorGiveUp 범위에서 랜덤
  function giveUpTime() {
    const r = CONFIG.doorGiveUp || [2, 3.5];
    return r[0] + Math.random() * (r[1] - r[0]);
  }
  // 문이 닫혀 있으면 잠깐만 버티다 물러남 (문 앞에서 오래 서 있지 않게).
  // 버틴 시간은 그 자리에 온 뒤로 쌓이므로, 문을 여닫으며 시간을 끌어도 늘어나지 않습니다.
  function giveUp(m, closed, dt, back) {
    if (!closed) return false;
    m.blockT += dt;
    if (m.blockT < m.leaveAt) return false;
    moveTo(m, back);
    return true;
  }

  // ----- 문 타입 (괴물1, 괴물2) -----
  function door(m, d, dt, opp) {
    const S = G.S;
    officeTick(m, dt);
    if (m.inOffice) return;
    const closed = d.side === 'left' ? S.doorL : S.doorR;
    if (m.room === d.doorRoom && (doorWatch(m, d, closed, dt) || giveUp(m, closed, dt, d.retreat))) return;
    if (!opp || !roll(m.ai)) return;
    if (m.room === d.doorRoom) {
      if (!closed && S.camUp) {
        sneakIn(m, d, 10 + Math.random() * 15);
        if (d.side === 'left') S.lightL = false; else S.lightR = false;
      }
      return;
    }
    const opts = d.path[m.room];
    if (opts && opts.length) moveTo(m, opts[Math.floor(Math.random() * opts.length)]);
  }

  // ----- 달리기 타입 (괴물3) -----
  function runner(m, d, dt, opp) {
    const S = G.S;
    if (m.running) { m.runT -= dt; if (m.runT <= 0) arrive(m, d); return; }
    // 복도 카메라(CAM 2A)를 막 보기 시작한 순간인지 (보고 있는 동안 계속이 아니라, 그 순간 한 번)
    const cam = watching(d.runRoom), looked = cam && !m.camWas;
    m.camWas = cam;
    if (m.stage >= 3) {
      // 커튼 밖으로 나온 뒤에는 플레이어가 복도 카메라(CAM 2A)를 보는 순간에만 달려옵니다.
      // 그때 문이 닫혀 있으면 달리지 않고, 다음에 그 카메라를 볼 때로 미룹니다.
      const closed = d.side === 'left' ? S.doorL : S.doorR;
      if (looked && !closed) startRun(m, d);
      return;
    }
    // 카메라를 보고 있는 동안에는 단계가 오르지 않음
    if (opp && !S.camUp && roll(m.ai)) m.stage++;
  }
  function startRun(m, d) {
    m.running = true;
    m.runDur = d.runDur;
    m.runT = m.runDur;
    m.room = d.runRoom;
    Sfx.play('run', { pan: panOf(d) });
    cue(d.side, 1);
  }
  function arrive(m, d) {
    const S = G.S;
    m.running = false;
    if (S.doorL) {
      const lost = CONFIG.foxKnockBase + CONFIG.foxKnockStep * S.knocks;
      Sfx.play('knock', { pan: panOf(d) });
      S.power -= lost;
      S.knocks++;
      UI.toast(`KNOCK  -${lost}%`, '#ff8a6a');
      m.stage = Math.random() < 0.5 ? 0 : 1; m.room = d.start;
      Power.checkLevel();
    } else Game.jumpscare(m.id);
  }

  // ----- 보스 타입 (괴물4) -----
  function boss(m, d, dt, opp) {
    const S = G.S;
    officeTick(m, dt);
    if (m.inOffice) return;
    if (m.pending > 0) {
      if (watching(m.room)) return;          // 보고 있으면 이동 대기
      m.pending -= dt;
      if (m.pending <= 0) {
        const n = d.path[m.room];
        if (n && n.length) { moveTo(m, n[0]); Sfx.play('laugh', { pan: 0.5 }); }
      }
      return;
    }
    if (m.room === d.attackFrom && (doorWatch(m, d, S.doorR, dt) || giveUp(m, S.doorR, dt, d.retreat))) return;
    if (!opp) return;
    // 함께 무대에 있어도 AI 0 (영영 안 움직이는) 괴물은 기다리지 않음
    if (m.room === d.start && d.waitFor.some(id => S.monsters[id].room === d.start && S.monsters[id].ai > 0)) return;
    if (watching(m.room) || !roll(m.ai)) return;
    if (m.room === d.attackFrom) {
      if (!S.doorR && S.camUp && S.curCam !== d.attackFrom) sneakIn(m, d, 2 + Math.random() * 3);
      return;
    }
    m.pending = 0.5 + Math.random() * Math.max(0.5, 4 - m.ai * 0.15);
  }

  function update(dt) {
    const S = G.S;
    for (const id in S.monsters) {
      const m = S.monsters[id], d = MONSTERS[id];
      m.timer += dt;
      let opp = false;
      if (m.timer >= d.interval) { m.timer -= d.interval; opp = true; }
      if (d.type === 'door') door(m, d, dt, opp);
      else if (d.type === 'runner') runner(m, d, dt, opp);
      else if (d.type === 'boss') boss(m, d, dt, opp);
      if (S.jumpscare || S.powerOut) return;
    }
  }

  return { create, update };
})();
