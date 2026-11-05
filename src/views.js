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
    if (m && !m.seen) { m.seen = true; Sfx.play('sting'); }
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
  }
  function click(mx, my) {
    const wx = mx + G.S.scrollX;
    for (const k in BTN) {
      const b = BTN[k];
      if (hit(b, wx, my)) { b.kind === 'door' ? toggleDoor(b.side) : toggleLight(b.side); return true; }
    }
    return false;
  }
  function drawButtons(c) {
    const S = G.S;
    for (const k in BTN) {
      const b = BTN[k], cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const on = b.kind === 'door' ? (b.side === 'left' ? S.doorL : S.doorR) : (b.side === 'left' ? S.lightL : S.lightR);
      const off = S.powerOut, dis = !off && disabled(b.side);
      let col;
      if (b.kind === 'door') col = off ? '#200808' : on ? '#ff4d4d' : '#6a1a1a';
      else col = off ? '#151515' : on ? '#f5f5f5' : '#4a4a4a';
      c.save();
      if (on && !off) { c.shadowColor = col; c.shadowBlur = 20; }
      c.fillStyle = col; c.beginPath(); c.arc(cx, cy, 22, 0, 7); c.fill();
      c.restore();
      c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 22, 0, 7); c.stroke();
      if (dis) { c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx - 14, cy - 14); c.lineTo(cx + 14, cy + 14); c.stroke(); }
      T(c, b.kind === 'door' ? '문' : '조명', cx, b.y + b.h + 14, { size: 13, align: 'center', color: off ? '#333' : '#aaa' });
    }
  }
  function render(c) {
    const S = G.S, sx = Math.round(S.scrollX);
    c.save(); c.translate(-sx, 0);
    c.drawImage(Assets.get('office/office') || PH.officeBase(), 0, 0, CONFIG.officeWidth, 720);
    for (const side of ['left', 'right']) {
      const D = DOOR[side];
      const on = side === 'left' ? S.lightL : S.lightR;
      const anim = side === 'left' ? S.doorAnimL : S.doorAnimR;
      const m = atDoor(side);
      const flick = m && (Math.floor(G.t * 18) % 5 === 0);
      if (on && !flick) {
        const li = Assets.get('office/light_' + side);
        if (li) c.drawImage(li, 0, 0, CONFIG.officeWidth, 720); else PH.litDoor(c, D);
        if (m) {
          const mi = Assets.get(`office/${m.id}_${side}`);
          if (mi) c.drawImage(mi, 0, 0, CONFIG.officeWidth, 720); else PH.monsterAtDoor(c, m.id, D);
        }
      }
      if (anim > 0) {
        const di = Assets.get('office/door_' + side), off = -(1 - anim) * D.h;
        c.save(); c.beginPath(); c.rect(D.x, D.y, D.w, D.h); c.clip();
        if (di) c.drawImage(di, 0, off, CONFIG.officeWidth, 720); else PH.shutter(c, D, off);
        c.restore();
      }
    }
    PH.fan(c, 900, 420, fanA);
    drawButtons(c);
    c.restore();
    PH.vignette(c);
    if (!S.powerOut) PH.ambience(c, G.dt || 0.016, 0.6);

    if (S.powerOut) {
      const po = S.powerOut;
      c.fillStyle = `rgba(0,0,0,${po.phase === 2 ? 0.985 : 0.87})`; c.fillRect(0, 0, G.W, G.H);
      if (po.phase === 1 && Math.random() < 0.8) {
        const img = Assets.get('office/m4_powerout');
        if (img) { c.save(); c.translate(-sx, 0); c.drawImage(img, 0, 0, CONFIG.officeWidth, 720); c.restore(); }
        else {
          const D = DOOR.left, x = D.x + D.w / 2 - sx;
          c.save(); c.beginPath(); c.rect(D.x - sx, D.y, D.w, D.h); c.clip();
          PH.drawMonster(c, 'm4', x, D.y + D.h + 10, 1.0, { dark: true });
          c.restore();
        }
      }
    }
  }
  return { update, click, render, toggleDoor, toggleLight, atDoor };
})();

// ---------------------------------------------------------------------
const Camera = (() => {
  const MAP = { x: 850, y: 362 };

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
  function roomAt(mx, my) {
    for (const r in ROOMS) {
      const m = ROOMS[r].map;
      if (hit({ x: MAP.x + m.x, y: MAP.y + m.y, w: m.w, h: m.h }, mx, my)) return r;
    }
    return null;
  }
  function select(r) {
    const S = G.S;
    if (r && r !== S.curCam) { S.curCam = r; S.camBlip = 0.3; Sfx.play('cam_switch'); }
  }
  function click(mx, my) { const r = roomAt(mx, my); if (r) { select(r); return true; } return false; }

  function drawFeed(c, room) {
    const S = G.S, pan = Math.sin(G.t * 0.4) * 40;
    c.save();
    c.translate(-40 + pan, -22); c.scale(1.0625, 1.0625);
    c.drawImage(Assets.get('cam/' + room) || PH.camBase(room), 0, 0, 1280, 720);
    for (const id in S.monsters) {
      const m = S.monsters[id], d = MONSTERS[id];
      if (d.type === 'runner') {
        if (room === d.start) {
          const img = Assets.get(`cam/${room}_${id}_${m.stage}`);
          if (img) c.drawImage(img, 0, 0, 1280, 720); else PH.drawCove(c, m.stage);
        } else if (room === d.runRoom && m.running) {
          const img = Assets.get(`cam/${room}_${id}_run`);
          if (img) c.drawImage(img, 0, 0, 1280, 720); else PH.drawRunner(c, id, 1 - m.runT / m.runDur);
        }
        continue;
      }
      if (m.room === room) {
        const img = Assets.get(`cam/${room}_${id}`);
        if (img) c.drawImage(img, 0, 0, 1280, 720); else PH.drawInCam(c, id, room);
      }
    }
    c.restore();
  }
  function drawMap(c) {
    const S = G.S;
    c.save(); c.translate(MAP.x, MAP.y);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(-10, -32, 420, 345);
    T(c, '현화 레스토랑 도면', 0, -12, { size: 14, color: '#999' });
    for (const r in ROOMS) {
      const R = ROOMS[r], m = R.map, cur = S.curCam === r;
      if (cur && Math.floor(G.t * 2) % 2 === 0) { c.fillStyle = 'rgba(80,200,120,0.55)'; c.fillRect(m.x, m.y, m.w, m.h); }
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2; c.strokeRect(m.x, m.y, m.w, m.h);
      const bx = m.x + m.w / 2 - 26, by = m.y + m.h / 2 - 11;
      c.fillStyle = cur ? '#2e7d4a' : '#2a2a2a'; c.fillRect(bx, by, 52, 22);
      c.strokeStyle = '#888'; c.lineWidth = 1; c.strokeRect(bx, by, 52, 22);
      T(c, 'CAM ' + R.cam, bx + 26, by + 16, { size: 12, bold: true, align: 'center' });
    }
    const o = CONFIG.officeMap;
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(o.x, o.y, o.w, o.h);
    T(c, '당신', o.x + o.w / 2, o.y + o.h / 2 + 6, { size: 15, bold: true, align: 'center', color: '#111' });
    c.restore();
  }
  function render(c) {
    const S = G.S, room = S.curCam, R = ROOMS[room];
    if (S.camDisrupt > 0) {
      c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H); PH.noise(c, 0.85);
      T(c, '신호 없음', 640, 300, { size: 40, bold: true, align: 'center' });
    } else if (R.audioOnly) {
      c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H); PH.noise(c, 0.12);
      T(c, '카메라 비활성 — 오디오만 수신 중', 640, 300, { size: 30, bold: true, align: 'center' });
    } else {
      drawFeed(c, room);
      PH.ambience(c, G.dt || 0.016, 1);
      PH.noise(c, 0.1 + S.camBlip * 2.5);
    }
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.strokeRect(20, 20, 1240, 680);
    if (Math.floor(G.t * 1.5) % 2 === 0) { c.fillStyle = '#e22'; c.beginPath(); c.arc(56, 58, 11, 0, 7); c.fill(); }
    T(c, 'REC', 76, 66, { size: 22, bold: true });
    T(c, `CAM ${R.cam}  ${R.name}`, 40, 112, { size: 28, bold: true });
    drawMap(c);
  }
  return { toggle, forceDown, update, click, render, select };
})();
