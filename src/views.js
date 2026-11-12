// =====================================================================
//  사무실 / CCTV
// =====================================================================

const Office = (() => {
  let fanA = 0;
  const DOOR = CONFIG.doors, BTN = CONFIG.buttons;

  function disabled(side) {
    return Object.values(G.S.monsters).some(m => m.inOffice && MONSTERS[m.id].side === side && MONSTERS[m.id].type === 'door');
  }
  function atDoor(side) {
    const S = G.S;
    for (const id in S.monsters) {
      const m = S.monsters[id], d = MONSTERS[id];
      if (d.type === 'door' && d.side === side && m.room === d.doorRoom) return m;
    }
    return null;
  }
  function toggleDoor(side) {
    const S = G.S;
    if (S.powerOut || S.jumpscare) return;
    if (disabled(side)) { Sfx.play('error'); return; }
    if (side === 'left') S.doorL = !S.doorL; else S.doorR = !S.doorR;
    Sfx.play('door');
  }
  function toggleLight(side) {
    const S = G.S;
    if (S.powerOut || S.jumpscare || S.camUp) return;
    if (disabled(side)) { Sfx.play('error'); return; }
    if (side === 'left') { S.lightL = !S.lightL; if (S.lightL) S.lightR = false; }
    else { S.lightR = !S.lightR; if (S.lightR) S.lightL = false; }
    const on = side === 'left' ? S.lightL : S.lightR;
    const m = on && atDoor(side);
    // 문 앞의 괴물을 조명으로 처음 확인한 순간의 소리 (그쪽 문 방향에서 들림)
    if (m && !m.seen) { m.seen = true; Sfx.play('atdoor', { pan: side === 'left' ? -0.85 : 0.85, or: 'sting' }); }
  }
  function update(dt) {
    const S = G.S;
    fanA += dt * (S.powerOut ? 0 : 14);
    S.doorAnimL = Math.max(0, Math.min(1, S.doorAnimL + (S.doorL ? 1 : -1) * dt * 6));
    S.doorAnimR = Math.max(0, Math.min(1, S.doorAnimR + (S.doorR ? 1 : -1) * dt * 6));
    if (S.camAnim <= 0) {
      const mx = G.mouse.x, edge = G.W * 0.22;
      let v = 0;
      if (mx < edge) v = -(1 - mx / edge); else if (mx > G.W - edge) v = (mx - (G.W - edge)) / edge;
      if (G.keys.ArrowLeft) v = -1; if (G.keys.ArrowRight) v = 1;
      S.scrollX = Math.max(0, Math.min(CONFIG.officeWidth - G.W, S.scrollX + v * 900 * dt));
    }
    if ((S.lightL || S.lightR) && !S.powerOut) Sfx.loop('light'); else Sfx.stopLoop('light');
    // 카메라를 보는 동안의 지직거림 (파일이 있을 때만)
    if (S.camUp && !S.powerOut && !S.jumpscare) Sfx.loop('static'); else Sfx.stopLoop('static');
  }
  function buttonAt(mx, my) {
    const wx = mx + G.S.scrollX;
    for (const k in BTN) if (hit(BTN[k], wx, my)) return BTN[k];
    return null;
  }
  function click(mx, my) {
    const b = buttonAt(mx, my);
    if (!b) return false;
    if (b.kind === 'door') toggleDoor(b.side); else toggleLight(b.side);
    return true;
  }
  function drawButtons(c) {
    const S = G.S;
    for (const k in BTN) {
      const b = BTN[k], cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const on = b.kind === 'door' ? (b.side === 'left' ? S.doorL : S.doorR) : (b.side === 'left' ? S.lightL : S.lightR);
      const off = S.powerOut, dis = !off && disabled(b.side);
      const isDoor = b.kind === 'door';
      const lit = isDoor ? '#ff4538' : '#fff3d6', dim = isDoor ? '#5c1712' : '#46443e';
      // 금속 테두리
      c.fillStyle = '#16181b'; c.beginPath(); c.arc(cx, cy, 25, 0, 7); c.fill();
      c.strokeStyle = '#555a62'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 25, 0, 7); c.stroke();
      // 램프
      const col = off ? '#0f0d0c' : on ? lit : dim;
      c.save();
      if (on && !off) { c.shadowColor = lit; c.shadowBlur = 24; }
      c.fillStyle = col; c.beginPath(); c.arc(cx, cy, 20, 0, 7); c.fill();
      c.restore();
      // 유리에 맺힌 빛
      const g = c.createRadialGradient(cx - 6, cy - 8, 1, cx, cy, 20);
      g.addColorStop(0, on && !off ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.2)'); g.addColorStop(0.5, 'rgba(255,255,255,0.03)'); g.addColorStop(1, 'rgba(0,0,0,0.38)');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 20, 0, 7); c.fill();
      if (dis) { c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx - 14, cy - 14); c.lineTo(cx + 14, cy + 14); c.stroke(); }
      T(c, `${isDoor ? '문' : '조명'} [${b.key}]`, cx, b.y + b.h + 13, { size: 12, bold: true, align: 'center', color: off ? '#333' : '#b7b3a8' });
    }
  }
  // 켜진 버튼 램프의 빛 (어둠 위에 그려 어두운 문 옆에서도 또렷하게)
  function drawButtonGlow(c) {
    const S = G.S;
    if (S.powerOut) return;
    for (const k in BTN) {
      const b = BTN[k], isDoor = b.kind === 'door';
      const on = isDoor ? (b.side === 'left' ? S.doorL : S.doorR) : (b.side === 'left' ? S.lightL : S.lightR);
      if (!on) continue;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, col = isDoor ? '255,70,56' : '255,243,214';
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(cx, cy, 2, cx, cy, 46);
      g.addColorStop(0, `rgba(${col},0.75)`); g.addColorStop(0.4, `rgba(${col},0.3)`); g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g; c.fillRect(cx - 46, cy - 46, 92, 92);
      if (isDoor) {
        // 닫힌 문은 이 붉은 빛을 받아 어둠 속에서도 닫힌 것이 보입니다
        const dx = b.side === 'left' ? 1 : -1, w = c.createRadialGradient(cx + dx * 60, cy, 10, cx + dx * 60, cy, 250);
        w.addColorStop(0, 'rgba(255,60,44,0.2)'); w.addColorStop(1, 'rgba(255,60,44,0)');
        c.fillStyle = w; c.fillRect(cx + dx * 60 - 250, cy - 250, 500, 500);
      }
      c.restore();
    }
  }
  // 문 앞 괴물이 얼마나 기다렸는지 (0~1). 오래 기다릴수록 문으로 다가옵니다.
  function waitRatio(m) {
    const S = G.S;
    return Math.min(1, m.doorT / (S.patience * (MONSTERS[m.id].patienceMul || 1)));
  }
  function render(c) {
    const S = G.S, sx = Math.round(S.scrollX);
    c.save(); c.translate(-sx, 0);
    c.drawImage(Assets.get('office/office') || PH.officeBase(), 0, 0, CONFIG.officeWidth, 720);
    PH.officeLive(c, S);
    const doors = ['left', 'right'].map(side => {
      const on = side === 'left' ? S.lightL : S.lightR;
      const m = atDoor(side);
      // 문 앞에 누가 있으면 조명이 불안하게 깜빡입니다
      const flick = m && !Save.data.reduceFlash && (Math.floor(G.t * 18) % 5 === 0);
      return { side, D: DOOR[side], m, ratio: m ? waitRatio(m) : 0, lit: on && !flick && !S.powerOut,
        anim: side === 'left' ? S.doorAnimL : S.doorAnimR };
    });
    // ① 닫히는 문
    for (const { side, D, anim } of doors) {
      if (anim <= 0) continue;
      const di = Assets.get('office/door_' + side), off = -(1 - anim) * D.h;
      c.save(); c.beginPath(); c.rect(D.x, D.y, D.w, D.h); c.clip();
      if (di) c.drawImage(di, 0, off, CONFIG.officeWidth, 720); else PH.shutter(c, D, off, false);
      c.restore();
    }
    PH.fan(c, 900, 420, fanA, !S.powerOut);
    drawButtons(c);
    // ② 어둠: 전등과 모니터가 비추는 곳만 남습니다. 문 밖 조명을 켜면 그 빛이 문 둘레로 새어 듭니다.
    PH.officeDark(c, S, { left: doors[0].lit ? 1 - doors[0].anim : 0, right: doors[1].lit ? 1 - doors[1].anim : 0 });
    // ③ 스스로 빛나는 것은 어둠 위에 그립니다: 불 켜진 문 밖, 그 앞의 괴물, 어둠 속의 눈, 버튼 램프
    for (const { side, D, m, ratio, lit, anim } of doors) {
      const open = D.h * (1 - anim);       // 문이 내려오면 아래쪽 열린 부분만 보임
      const eyes = !lit && m && m.warned && !S.powerOut;   // 들이닥치기 직전: 불을 안 켜도 눈이 보입니다 (숨소리와 같은 경고)
      if (open > 0.5 && (lit || eyes)) {
        c.save(); c.beginPath(); c.rect(D.x, D.y + D.h - open, D.w, open); c.clip();
        if (lit) {
          const li = Assets.get('office/light_' + side);
          if (li) c.drawImage(li, 0, 0, CONFIG.officeWidth, 720); else PH.litDoor(c, D);
          if (m) {
            const mi = Assets.get(`office/${m.id}_${side}`);
            if (mi) c.drawImage(mi, 0, 0, CONFIG.officeWidth, 720); else PH.monsterAtDoor(c, m.id, D, ratio, true);
          }
        } else PH.monsterAtDoor(c, m.id, D, ratio, false);
        c.restore();
      }
      if (lit) {
        PH.doorSpill(c, D, side, 1 - anim);
        // 닫힌 문 아래 틈으로 새는 불빛
        if (anim >= 1) { c.fillStyle = 'rgba(255,226,170,0.75)'; c.fillRect(D.x, D.y + D.h - 2, D.w, 2); }
      }
    }
    drawButtonGlow(c);
    c.restore();
    if (!S.powerOut) Fx.bloom(c, G.canvas, 0.22);
    Fx.vignette(c, 0.72);
    if (!S.powerOut) PH.ambience(c, G.dt || 0.016, 0.6, [800 - sx, 400, 430]);
    Fx.mood(c);

    // 전력이 떨어질수록 사무실이 어두워짐
    if (!S.powerOut && S.power < 35) {
      c.fillStyle = `rgba(0,0,0,${(35 - Math.max(0, S.power)) / 35 * 0.3})`;
      c.fillRect(0, 0, G.W, G.H);
    }
    if (S.powerOut) {
      const po = S.powerOut;
      c.save();
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = '#26324f';                 // 달빛만 남은 푸른 어둠
      c.fillRect(0, 0, G.W, G.H);
      c.restore();
      c.fillStyle = `rgba(0,0,0,${po.phase === 2 ? 0.985 : 0.62})`;
      c.fillRect(0, 0, G.W, G.H);
      if (po.phase === 1 && (Save.data.reduceFlash || Math.random() < 0.8)) {
        const img = Assets.get('office/m4_powerout');
        if (img) { c.save(); c.translate(-sx, 0); c.drawImage(img, 0, 0, CONFIG.officeWidth, 720); c.restore(); }
        else {
          const D = DOOR.left, x = D.x + D.w / 2 - sx;
          c.save(); c.beginPath(); c.rect(D.x - sx, D.y, D.w, D.h); c.clip();
          PH.drawMonster(c, 'm4', x, D.y + D.h + 10, 1.0, { dark: true, body: true, alive: true });
          c.restore();
        }
      }
    }
    Fx.grain(c, 0.1);
  }
  return { update, click, buttonAt, render, toggleDoor, toggleLight, atDoor };
})();

// ---------------------------------------------------------------------
const Camera = (() => {
  const MAP = { x: 850, y: 362 };
  // 도면에 그릴 복도 (방과 방을 잇는 선)
  const LINKS = [['stage', 'hall'], ['hall', 'backstage'], ['hall', 'cove'], ['hall', 'westHall'], ['hall', 'eastHall'],
    ['hall', 'restroom'], ['westHall', 'westCorner'], ['westHall', 'storage'], ['eastHall', 'eastCorner'], ['eastHall', 'kitchen'], ['restroom', 'kitchen']];

  function toggle() {
    const S = G.S;
    if (!S || S.powerOut || S.jumpscare) return;
    S.camUp = !S.camUp;
    Sfx.play('cam_up');
    if (S.camUp) { S.lightL = S.lightR = false; S.camBlip = 0.35; }
  }
  function forceDown() { if (G.S.camUp) toggle(); }
  function update(dt) {
    const S = G.S, target = S.camUp ? 1 : 0, sp = dt * 4.5;
    if (target > S.camAnim) S.camAnim = Math.min(1, S.camAnim + sp);
    else if (target < S.camAnim) S.camAnim = Math.max(0, S.camAnim - sp);
    S.camBlip = Math.max(0, S.camBlip - dt);
    S.camDisrupt = Math.max(0, S.camDisrupt - dt);
    if (S.camUp && S.camAnim >= 1 && S.curCam === 'kitchen') {
      S.kitchenT -= dt;
      if (S.kitchenT <= 0) {
        S.kitchenT = 1.5 + Math.random() * 2;
        if (Object.values(S.monsters).some(m => m.room === 'kitchen')) Sfx.play('clatter', { vol: 0.8 });
      }
    }
  }
  // 도면의 CAM 라벨은 좁은 방보다 넓으므로 라벨 영역도 눌리게 합니다
  const LABEL = { w: 52, h: 22 };
  function labelRect(m) {
    return { x: m.x + m.w / 2 - LABEL.w / 2, y: m.y + m.h / 2 - LABEL.h / 2, w: LABEL.w, h: LABEL.h };
  }
  function roomAt(mx, my) {
    const px = mx - MAP.x, py = my - MAP.y;
    for (const r in ROOMS) if (hit(labelRect(ROOMS[r].map), px, py)) return r;
    for (const r in ROOMS) if (hit(ROOMS[r].map, px, py)) return r;
    return null;
  }
  function select(r) {
    const S = G.S;
    if (r && r !== S.curCam) { S.curCam = r; S.camBlip = 0.3; Sfx.play('cam_switch'); }
  }
  function click(mx, my) { const r = roomAt(mx, my); if (r) { select(r); return true; } return false; }

  function drawFeed(f, room) {
    const S = G.S, pan = Math.sin(G.t * 0.4) * 40;
    f.save();
    f.translate(-40 + pan, -22); f.scale(1.0625, 1.0625);
    f.drawImage(Assets.get('cam/' + room) || PH.camBase(room), 0, 0, 1280, 720);
    for (const id in S.monsters) {
      const m = S.monsters[id], d = MONSTERS[id];
      if (d.type === 'runner') {
        if (room === d.start) {
          const img = Assets.get(`cam/${room}_${id}_${m.stage}`);
          if (img) f.drawImage(img, 0, 0, 1280, 720); else PH.drawCove(f, m.stage);
        } else if (room === d.runRoom && m.running) {
          const img = Assets.get(`cam/${room}_${id}_run`);
          if (img) f.drawImage(img, 0, 0, 1280, 720); else PH.drawRunner(f, id, 1 - m.runT / m.runDur);
        }
        continue;
      }
      if (m.room === room) {
        const img = Assets.get(`cam/${room}_${id}`);
        if (img) f.drawImage(img, 0, 0, 1280, 720); else PH.drawInCam(f, id, room);
      }
    }
    f.restore();
    PH.roomFlicker(f, room);
  }
  // 신호가 끊긴 화면
  function drawNoSignal(f) {
    PH.noise(f, 0.9);
    f.fillStyle = 'rgba(0,0,0,0.42)'; f.fillRect(0, 0, G.W, G.H);
    const y = (G.t * 130) % 760 - 40;
    f.fillStyle = 'rgba(255,255,255,0.1)'; f.fillRect(0, y, G.W, 46);
    f.fillStyle = 'rgba(0,0,0,0.75)'; f.fillRect(400, 262, 480, 86);
    T(f, '신호 없음', 640, 322, { size: 44, bold: true, align: 'center', color: THEME.amber, glow: THEME.amberGlow, track: 6 });
  }
  // 소리만 들어오는 방: 음량 막대. 안에 누가 있으면 크게 흔들립니다 (시끄러운 곳에서도 알 수 있게)
  function drawAudioOnly(f) {
    const S = G.S, busy = Object.values(S.monsters).some(m => m.room === S.curCam);
    f.fillStyle = '#050706'; f.fillRect(0, 0, G.W, G.H);
    PH.noise(f, 0.07);
    T(f, '카메라 꺼짐', 640, 236, { size: 32, bold: true, align: 'center', color: '#8d8a80', track: 4 });
    T(f, '오디오만 수신 중', 640, 270, { size: 19, align: 'center', color: THEME.phos, track: 3 });
    const n = 42, bw = 13, gap = 5, x0 = 640 - n * (bw + gap) / 2, base = 450, frame = Math.floor(G.t * 12);
    for (let i = 0; i < n; i++) {
      const env = Math.sin((i / n) * Math.PI);
      const v = Fx.hash(i, frame) * env * (busy ? 120 : 16) + 3;
      f.fillStyle = v > 80 ? THEME.red : v > 44 ? THEME.amber : THEME.phos;
      f.fillRect(x0 + i * (bw + gap), base - v, bw, v);
      f.globalAlpha = 0.25;
      f.fillRect(x0 + i * (bw + gap), base + 3, bw, v * 0.35);
      f.globalAlpha = 1;
    }
  }
  // 화면에 찍히는 글자 (곡면 처리 전에 그려서 화면과 함께 휩니다)
  function drawOSD(f) {
    const S = G.S, R = ROOMS[S.curCam];
    if (Math.floor(G.t * 1.5) % 2 === 0) { f.fillStyle = THEME.red; f.beginPath(); f.arc(62, 60, 9, 0, 7); f.fill(); }
    T(f, 'REC', 82, 68, { size: 21, bold: true, mono: true, color: '#efe9dc', track: 2 });
    T(f, `CAM ${R.cam}`, 52, 110, { size: 32, bold: true, mono: true, color: THEME.amber, glow: THEME.amberGlow });
    T(f, R.name, 52, 140, { size: 22, bold: true, color: '#efe9dc' });
    T(f, UI.clockText(S.time), 52, 166, { size: 17, mono: true, color: '#bdb9ac', track: 1 });
  }
  function drawMap(c) {
    const S = G.S, hover = roomAt(G.mouse.x, G.mouse.y);
    c.save(); c.translate(MAP.x, MAP.y);
    c.fillStyle = 'rgba(6,8,8,0.62)'; rr(c, -10, -32, 420, 345, 8); c.fill();
    c.strokeStyle = THEME.line; c.lineWidth = 1; c.stroke();
    T(c, '현화 레스토랑 도면', 2, -11, { size: 13, bold: true, color: THEME.amberDim, track: 1 });

    // 복도
    c.strokeStyle = 'rgba(255,184,77,0.22)'; c.lineWidth = 2;
    const center = m => [m.x + m.w / 2, m.y + m.h / 2];
    for (const [a, b] of LINKS) {
      const p = center(ROOMS[a].map), q = center(ROOMS[b].map);
      c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
    }
    for (const r in ROOMS) {
      const R = ROOMS[r], m = R.map, cur = S.curCam === r, hov = hover === r;
      c.fillStyle = 'rgba(8,10,10,0.9)'; c.fillRect(m.x, m.y, m.w, m.h);
      if (cur) {
        c.fillStyle = Math.floor(G.t * 2) % 2 === 0 ? 'rgba(255,184,77,0.32)' : 'rgba(255,184,77,0.18)';
        c.fillRect(m.x, m.y, m.w, m.h);
      } else if (hov) { c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(m.x, m.y, m.w, m.h); }
      c.strokeStyle = cur ? THEME.amber : 'rgba(255,255,255,0.42)'; c.lineWidth = cur ? 2 : 1;
      c.strokeRect(m.x + 0.5, m.y + 0.5, m.w - 1, m.h - 1);
      const lb = labelRect(m);
      c.fillStyle = cur ? THEME.amber : hov ? '#4a4a48' : '#1b1d1d'; c.fillRect(lb.x, lb.y, lb.w, lb.h);
      c.strokeStyle = cur ? THEME.amber : 'rgba(255,255,255,0.3)'; c.lineWidth = 1; c.strokeRect(lb.x + 0.5, lb.y + 0.5, lb.w - 1, lb.h - 1);
      T(c, R.cam, lb.x + lb.w / 2, lb.y + 16, { size: 13, bold: true, mono: true, align: 'center', color: cur ? '#120d04' : '#e8e4d8' });
    }
    const o = CONFIG.officeMap;
    c.fillStyle = THEME.red; c.fillRect(o.x, o.y, o.w, o.h);
    T(c, '경비실', o.x + o.w / 2, o.y + o.h / 2 + 5, { size: 14, bold: true, align: 'center', color: '#fff' });
    c.restore();
  }
  function render(c) {
    const S = G.S, room = S.curCam, R = ROOMS[room];
    const f = Fx.feedBegin();
    let glitch = S.camBlip * 1.6;
    if (S.camDisrupt > 0) { drawNoSignal(f); glitch = Math.max(glitch, 0.12); }
    else if (R.audioOnly) drawAudioOnly(f);
    else {
      drawFeed(f, room);
      PH.ambience(f, G.dt || 0.016, 1, PH.roomSpot(room));
      Fx.gradeCctv(f);
      Fx.bloom(f, Fx.feedCanvas(), 0.28);
      Fx.vignette(f, 0.62);
      Fx.grain(f, 0.2);
      Fx.mood(f);
      if (S.camBlip > 0) PH.noise(f, S.camBlip * 1.1);
    }
    drawOSD(f);
    if (Save.data.reduceFlash) glitch = Math.min(glitch, 0.1);
    Fx.feedPresent(c, { glitch: Math.min(0.7, glitch) });
    drawMap(c);
  }
  return { toggle, forceDown, update, click, render, select, roomAt };
})();
