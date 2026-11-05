// =====================================================================
//  화면: 타이틀 / 커스텀 나이트 / 밤 시작 / 6AM / 게임 오버 / HUD / 전화
// =====================================================================
const UI = (() => {
  const CAM_BAR = { x: 340, y: 672, w: 500, h: 38 };
  const PHONE_BTN = { x: 905, y: 32, w: 76, h: 28 };

  function drawButton(c, b) {
    const hov = hit(b, G.mouse.x, G.mouse.y);
    T(c, (hov ? '>> ' : '') + b.label, b.x, b.y + b.h * 0.72, { size: b.size || 32, bold: true, color: hov ? '#fff' : '#bbb' });
  }
  function boxButton(c, b) {
    const hov = hit(b, G.mouse.x, G.mouse.y);
    c.fillStyle = hov ? '#3a3a3a' : '#1e1e1e'; c.fillRect(b.x, b.y, b.w, b.h);
    c.strokeStyle = '#777'; c.lineWidth = 2; c.strokeRect(b.x, b.y, b.w, b.h);
    T(c, b.label, b.x + b.w / 2, b.y + b.h / 2 + 8, { size: b.size || 22, bold: true, align: 'center' });
  }

  // ----- 타이틀 -----
  function titleButtons() {
    const d = Save.data, b = [];
    if (CONFIG.exhibition) {
      b.push({ label: '게임 시작', act: () => Game.startNight(1) });
      b.forEach((x, i) => Object.assign(x, { x: 100, y: 330 + i * 60, w: 440, h: 48 }));
      return b;
    }
    b.push({ label: '새 게임', act: () => { d.maxNight = 1; Save.store(); Game.startNight(1); } });
    if (d.maxNight > 1) b.push({ label: `계속하기  (${d.maxNight}번째 밤)`, act: () => Game.startNight(d.maxNight) });
    if (d.unlock6) b.push({ label: '6번째 밤', act: () => Game.startNight(6) });
    if (d.unlockCustom) b.push({ label: '커스텀 나이트', act: () => { G.screen = 'custom'; } });
    b.forEach((x, i) => Object.assign(x, { x: 100, y: 330 + i * 60, w: 440, h: 48 }));
    return b;
  }
  function drawTitle(c) {
    c.fillStyle = '#050506'; c.fillRect(0, 0, G.W, G.H);
    const bg = Assets.get('ui/title');
    if (bg) c.drawImage(bg, 0, 0, G.W, G.H);
    else {
      const flick = Math.sin(G.t * 2.3) + Math.sin(G.t * 7.1) > 1.2;
      PH.drawMonster(c, 'm4', 940, 1000, 2.0, { alpha: flick ? 0.6 : 0.35, filter: 'brightness(0.5) grayscale(0.6) contrast(1.3)' });
    }
    PH.noise(c, 0.1);
    T(c, 'Five Nights', 100, 150, { size: 70, bold: true });
    T(c, 'at 현화', 100, 232, { size: 70, bold: true });
    titleButtons().forEach(b => drawButton(c, b));
    if (CONFIG.exhibition) {
      const mins = Math.round(CONFIG.hourSeconds * 6 / 60);
      T(c, `목표: 오전 6시까지 살아남기  (약 ${mins}분)`, 100, 300, { size: 22, color: '#ffd84a' });
      if (Math.floor(G.t * 1.6) % 2 === 0) T(c, '아무 곳이나 클릭하면 시작', 100, 450, { size: 20, color: '#999' });
    } else {
      const stars = (Save.data.unlock6 ? '★' : '') + (Save.data.unlockCustom ? '★' : '');
      if (stars) T(c, stars, 100, 300, { size: 30, color: '#ffd84a' });
    }
    T(c, '조작: 마우스  ·  Space 카메라  ·  A / D 문  ·  Q / E 조명  ·  ← → 시선', 100, 660, { size: 16, color: '#777' });
    T(c, 'v0.1 · 임시 그래픽', 1240, 700, { size: 14, align: 'right', color: '#555' });
  }

  // ----- 커스텀 나이트 -----
  function customButtons() {
    const b = [];
    Object.keys(MONSTERS).forEach((id, i) => {
      const cx = 200 + i * 293;
      b.push({ x: cx - 96, y: 488, w: 44, h: 44, label: '◀', act: () => { G.customAI[id] = Math.max(0, G.customAI[id] - 1); } });
      b.push({ x: cx + 52, y: 488, w: 44, h: 44, label: '▶', act: () => { G.customAI[id] = Math.min(20, G.customAI[id] + 1); } });
    });
    b.push({ x: 60, y: 620, w: 200, h: 56, label: '뒤로', act: () => { G.screen = 'title'; } });
    b.push({ x: 1020, y: 620, w: 200, h: 56, label: '준비 완료', act: () => Game.startNight(7, { ...G.customAI }) });
    return b;
  }
  function drawCustom(c) {
    c.fillStyle = '#070708'; c.fillRect(0, 0, G.W, G.H);
    T(c, '커스텀 나이트', 640, 80, { size: 44, bold: true, align: 'center' });
    T(c, 'AI 레벨 0 ~ 20', 640, 116, { size: 18, align: 'center', color: '#999' });
    Object.keys(MONSTERS).forEach((id, i) => {
      const cx = 200 + i * 293;
      c.fillStyle = '#141416'; c.fillRect(cx - 120, 150, 240, 400);
      c.save(); c.beginPath(); c.rect(cx - 120, 150, 240, 300); c.clip();
      PH.drawMonster(c, id, cx, 440, 0.62, {});
      c.restore();
      T(c, MONSTERS[id].name, cx, 474, { size: 22, bold: true, align: 'center' });
      T(c, String(G.customAI[id]), cx, 524, { size: 40, bold: true, align: 'center', mono: true });
    });
    customButtons().forEach(b => boxButton(c, b));
  }

  // ----- 밤 시작 -----
  function drawIntro(c) {
    const t = G.introT, S = G.S;
    c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
    c.save(); c.globalAlpha = t > 2.8 ? Math.max(0, 1 - (t - 2.8) / 0.7) : 1;
    T(c, '12:00 AM', 640, 330, { size: 60, bold: true, align: 'center' });
    T(c, S.custom ? '커스텀 나이트' : `${S.night}번째 밤`, 640, 395, { size: 32, align: 'center', color: '#ccc' });
    c.restore();
    if (t < 0.4) PH.noise(c, 1 - t / 0.4);
  }

  // ----- 6AM -----
  function drawWin(c) {
    const t = G.winT;
    c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
    const p = Math.min(1, Math.max(0, (t - 1) / 1.6));
    c.save(); c.beginPath(); c.rect(500, 270, 130, 110); c.clip();
    T(c, '5', 620, 360 - p * 110, { size: 100, bold: true, align: 'right', mono: true });
    T(c, '6', 620, 470 - p * 110, { size: 100, bold: true, align: 'right', mono: true });
    c.restore();
    T(c, 'AM', 640, 360, { size: 100, bold: true, mono: true });
    if (t > 3) T(c, CONFIG.exhibition ? '생존 성공! 축하합니다!' : G.S.custom ? '커스텀 나이트 생존!' : `${G.S.night}번째 밤 생존!`, 640, 470, { size: 30, align: 'center', color: '#ffd84a' });
  }

  // ----- 게임 오버 -----
  function drawJumpscare(c) {
    const js = G.S.jumpscare, img = Assets.get('jumpscare/' + js.who);
    if (img) {
      const s = 1 + Math.min(js.t, 1) * 0.25, sh = 24;
      const w = G.W * s, h = G.H * s;
      c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
      c.drawImage(img, (G.W - w) / 2 + (Math.random() - 0.5) * sh, (G.H - h) / 2 + (Math.random() - 0.5) * sh, w, h);
    } else PH.drawJump(c, js.who, js.t);
    if (js.t < 0.07) { c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(0, 0, G.W, G.H); }
  }
  function drawDead(c) {
    c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
    PH.noise(c, Math.max(0.25, 1 - G.deadT / 2));
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 0, G.W, G.H);
    T(c, 'GAME OVER', 640, 340, { size: 76, bold: true, align: 'center', mono: true });
    if (G.deadBy) T(c, `${MONSTERS[G.deadBy].name}에게 잡혔습니다`, 640, 400, { size: 24, align: 'center', color: '#bbb' });
    if (G.deadT > 2) T(c, '클릭하면 타이틀로', 640, 660, { size: 16, align: 'center', color: '#777' });
  }

  // ----- HUD -----
  function drawHUD(c) {
    const S = G.S;
    const hour = Math.min(5, Math.floor(S.time / CONFIG.hourSeconds));
    T(c, `${hour === 0 ? 12 : hour} AM`, 1240, 66, { size: 46, bold: true, align: 'right', mono: true });
    T(c, S.custom ? '커스텀 나이트' : `${S.night}번째 밤`, 1240, 98, { size: 20, align: 'right', color: '#ccc' });
    T(c, `남은 전력: ${Math.max(0, Math.ceil(S.power))}%`, 36, 640, { size: 24, bold: true });
    T(c, '사용량:', 36, 682, { size: 20 });
    for (let i = 0; i < S.usage; i++) {
      c.fillStyle = i < 2 ? '#3fbf4a' : i < 3 ? '#e2c23a' : '#e04040';
      c.fillRect(114 + i * 24, 662, 18, 26);
    }
  }
  function drawCamBar(c) {
    const b = CAM_BAR, hov = hit(b, G.mouse.x, G.mouse.y);
    c.fillStyle = hov ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)'; c.fillRect(b.x, b.y, b.w, b.h);
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.strokeRect(b.x, b.y, b.w, b.h);
    const a = G.S.camUp ? '▼' : '▲';
    T(c, `${a}${a}   카메라   ${a}${a}`, b.x + b.w / 2, b.y + 26, { size: 18, bold: true, align: 'center' });
  }
  function phoneLine() {
    const S = G.S;
    if (!S.phoneOn || S.phoneT < 1) return null;
    const lines = PHONE[S.night], idx = Math.floor((S.phoneT - 1) / CONFIG.phoneLineSec);
    return lines && idx < lines.length ? lines[idx] : null;
  }
  function drawPhone(c) {
    const line = phoneLine();
    if (!line) return;
    c.fillStyle = 'rgba(0,0,0,0.72)'; c.fillRect(290, 24, 700, 86);
    c.strokeStyle = 'rgba(255,255,255,0.3)'; c.strokeRect(290, 24, 700, 86);
    T(c, '☎ 전화', 306, 48, { size: 15, bold: true, color: '#8fd' });
    wrapText(c, line, 590, 19).slice(0, 2).forEach((l, i) => T(c, l, 306, 76 + i * 26, { size: 19 }));
    boxButton(c, { ...PHONE_BTN, label: '음소거', size: 14 });
  }

  // ----- 클릭 -----
  function click(mx, my) {
    if (G.screen === 'title') {
      const b = titleButtons().find(b => hit(b, mx, my));
      if (b) b.act(); else if (CONFIG.exhibition) Game.startNight(1);
      return;
    }
    if (G.screen === 'custom') { const b = customButtons().find(b => hit(b, mx, my)); if (b) b.act(); return; }
    if (G.screen === 'dead' && G.deadT > 2) { G.screen = 'title'; return; }
    if (G.screen === 'play') {
      const S = G.S;
      if (S.jumpscare) return;
      if (phoneLine() && hit(PHONE_BTN, mx, my)) { S.phoneOn = false; return; }
      if (S.powerOut) return;
      if (S.camUp && S.camAnim >= 1) Camera.click(mx, my);
      else if (S.camAnim <= 0) Office.click(mx, my);
    }
  }

  return { CAM_BAR, drawTitle, drawCustom, drawIntro, drawWin, drawJumpscare, drawDead, drawHUD, drawCamBar, drawPhone, click };
})();
