// =====================================================================
//  저장 / 전력 / 괴물 AI
// =====================================================================

const Save = {
  data: { maxNight: 1, unlock6: false, unlockCustom: false },
  load() { try { const s = localStorage.getItem('fnah_save'); if (s) Object.assign(this.data, JSON.parse(s)); } catch (e) {} },
  store() { try { localStorage.setItem('fnah_save', JSON.stringify(this.data)); } catch (e) {} },
};

// ---------------------------------------------------------------------
const Power = {
  usage() {
    const S = G.S;
    return 1 + (S.doorL ? 1 : 0) + (S.doorR ? 1 : 0) + ((S.lightL || S.lightR) ? 1 : 0) + (S.camUp ? 1 : 0);
  },
  update(dt) {
    const S = G.S;
    S.usage = this.usage();
    S.power -= (S.usage * CONFIG.power.perUsage + (CONFIG.power.nightExtra[S.night] || 0)) * dt;
    if (S.power <= 0) this.startOut();
  },
  startOut() {
    const S = G.S;
    if (S.powerOut) return;
    S.power = 0;
    if (S.doorL || S.doorR) Sfx.play('door');
    S.doorL = S.doorR = false; S.lightL = S.lightR = false; S.camUp = false;
    for (const id in S.monsters) S.monsters[id].inOffice = false;
    Sfx.stopAll(); Sfx.play('powerdown');
    S.powerOut = { phase: 0, acc: 0, elapsed: 0, t: 0 };
  },
  // 정전 연출: 0 = 암흑 대기, 1 = 괴물4 눈 + 오르골, 2 = 완전 암흑 → 점프스케어
  updateOut(dt) {
    const po = G.S.powerOut;
    po.t += dt; po.acc += dt;
    const step = po.phase === 2 ? 2 : 5;
    if (po.acc >= step) {
      po.acc -= step; po.elapsed += step;
      if (Math.random() < 0.2 || po.elapsed >= 20) this.advance();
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
      stage: 0, running: false, runT: 0, runDur: 1, runWait: 0, pending: 0, seen: false };
  }
  const roll = ai => ai > 0 && (Math.floor(Math.random() * 20) + 1) <= ai;
  const camOn = () => G.S.camUp && G.S.camAnim >= 1;
  const watching = room => camOn() && G.S.curCam === room;

  function moveTo(m, room) {
    const S = G.S, old = m.room;
    m.room = room; m.seen = false;
    if (camOn() && (S.curCam === old || S.curCam === room)) S.camDisrupt = 1.5 + Math.random() * 2;
    if (room === 'leftDoor' || room === 'rightDoor') Sfx.play('step', { vol: 1 });
    else if (room === 'westCorner' || room === 'eastCorner') Sfx.play('step', { vol: 0.5 });
    else if (room === 'kitchen') Sfx.play('clatter', { vol: 0.6 });
    else Sfx.play('step', { vol: 0.15 });
  }
  function officeTick(m, dt) {
    // 사무실에 몰래 들어온 상태에서 카메라를 계속 보고 있으면 결국 강제로 내려감
    if (m.inOffice && G.S.camUp) { m.officeTimer -= dt; if (m.officeTimer <= 0) Camera.forceDown(); }
  }

  // ----- 문 타입 (괴물1, 괴물2) -----
  function door(m, d, dt, opp) {
    const S = G.S;
    officeTick(m, dt);
    if (!opp || m.inOffice || !roll(m.ai)) return;
    if (m.room === d.doorRoom) {
      const closed = d.side === 'left' ? S.doorL : S.doorR;
      if (closed) moveTo(m, d.retreat);
      else if (S.camUp) {
        m.inOffice = true; m.room = 'office'; m.officeTimer = 10 + Math.random() * 15;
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
    if (m.stage >= 3) {
      m.runWait -= dt;
      if (watching(d.runRoom) || m.runWait <= 0) startRun(m, d);
      return;
    }
    // 카메라를 보고 있는 동안에는 단계가 오르지 않음
    if (opp && !S.camUp && roll(m.ai)) { m.stage++; if (m.stage >= 3) m.runWait = d.runWait; }
  }
  function startRun(m, d) {
    m.running = true; m.runDur = watching(d.runRoom) ? 2.2 : 1.6; m.runT = m.runDur;
    m.room = d.runRoom; Sfx.play('run');
  }
  function arrive(m, d) {
    const S = G.S;
    m.running = false;
    if (S.doorL) {
      Sfx.play('knock');
      S.power -= CONFIG.foxKnockBase + CONFIG.foxKnockStep * S.knocks;
      S.knocks++;
      m.stage = Math.random() < 0.5 ? 0 : 1; m.room = d.start;
      if (S.power <= 0) Power.startOut();
    } else Game.jumpscare(m.id);
  }

  // ----- 보스 타입 (괴물4) -----
  function boss(m, d, dt, opp) {
    const S = G.S;
    officeTick(m, dt);
    if (m.pending > 0) {
      if (watching(m.room)) return;          // 보고 있으면 이동 대기
      m.pending -= dt;
      if (m.pending <= 0) {
        const n = d.path[m.room];
        if (n && n.length) { moveTo(m, n[0]); Sfx.play('laugh'); }
      }
      return;
    }
    if (!opp || m.inOffice) return;
    if (m.room === d.start && d.waitFor.some(id => S.monsters[id].room === d.start)) return;
    if (watching(m.room) || !roll(m.ai)) return;
    if (m.room === d.attackFrom) {
      if (S.doorR) moveTo(m, d.retreat);
      else if (S.camUp && S.curCam !== d.attackFrom) { m.inOffice = true; m.room = 'office'; m.officeTimer = 2 + Math.random() * 3; }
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
