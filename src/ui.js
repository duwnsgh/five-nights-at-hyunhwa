// =====================================================================
//  화면: 로딩 / 타이틀 / 게임 방법 / 크레딧 / 커스텀 나이트 / 밤 시작 / 6AM / 게임 오버 / HUD / 일시정지
// =====================================================================
const UI = (() => {
  // 카메라 바: 마우스를 올리기만 하면 카메라가 올라가거나 내려갑니다. 놓치지 않도록 크게 둡니다.
  const CAM_BAR = { x: 330, y: 636, w: 500, h: 84 };

  const clamp01 = v => Math.max(0, Math.min(1, v));
  // 공통 판: 어두운 유리판에 호박색 테두리
  function panel(c, x, y, w, h, o = {}) {
    c.fillStyle = o.fill || THEME.ink; rr(c, x, y, w, h, o.r == null ? 6 : o.r); c.fill();
    c.strokeStyle = o.line || THEME.line; c.lineWidth = 1; c.stroke();
  }
  function drawButton(c, b) {
    const hov = hit(b, G.mouse.x, G.mouse.y);
    if (hov) {
      const g = c.createLinearGradient(b.x - 16, 0, b.x + b.w, 0);
      g.addColorStop(0, 'rgba(255,184,77,0.3)'); g.addColorStop(1, 'rgba(255,184,77,0)');
      c.fillStyle = g; c.fillRect(b.x - 16, b.y, b.w, b.h);
      c.fillStyle = THEME.amber; c.fillRect(b.x - 16, b.y, 4, b.h);
    }
    T(c, b.label, b.x + (hov ? 8 : 0), b.y + b.h * 0.72, { size: b.size || 30, bold: true, color: hov ? '#fff' : '#cfcabc' });
    // 버튼 옆의 짧은 설명 (이지 모드)
    if (b.hint) T(c, b.hint, b.x + 168 + (hov ? 8 : 0), b.y + b.h * 0.68, { size: 15, color: hov ? '#e8d9b8' : '#9d988a' });
  }
  function boxButton(c, b) {
    const hov = hit(b, G.mouse.x, G.mouse.y);
    panel(c, b.x, b.y, b.w, b.h, { fill: hov ? 'rgba(255,184,77,0.24)' : 'rgba(16,17,18,0.92)', line: hov ? THEME.amber : 'rgba(255,255,255,0.28)', r: 4 });
    T(c, b.label, b.x + b.w / 2, b.y + b.h / 2 + (b.size || 22) * 0.36, { size: b.size || 22, bold: true, align: 'center', color: hov ? '#fff' : '#ddd8ca' });
  }
  // 게임 시간(초) → 화면에 보이는 시각 (0 = 12시 … 5 = 5시, 6 = 6시)
  // 각 시각이 머무는 길이는 CONFIG.hourLength 의 비율을 따르고, 전체 길이는 hourSeconds × 6 입니다.
  function hourOf(sec) {
    const total = CONFIG.hourSeconds * 6;
    if (sec >= total) return 6;
    const w = CONFIG.hourLength && CONFIG.hourLength.length === 6 ? CONFIG.hourLength : [1, 1, 1, 1, 1, 1];
    const sum = w.reduce((a, b) => a + b, 0);
    let end = 0;
    for (let h = 0; h < 6; h++) { end += total * w[h] / sum; if (sec < end) return h; }
    return 6;
  }
  // 게임 시간(초) → "3 AM". 긴장감을 위해 분은 보여 주지 않습니다.
  function clockText(sec) {
    const h = hourOf(sec);
    return `${h === 0 ? 12 : h} AM`;
  }

  // ----- 로딩 -----
  function drawLoading(c) {
    c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
    const total = PH.bakeList().length;
    const p = Assets.settled() ? 0.5 + 0.5 * G.bakeI / total : 0.5 * Assets.progress();
    T(c, '장비 점검 중', 640, 338, { size: 20, bold: true, align: 'center', color: THEME.amberDim, track: 4 });
    c.strokeStyle = THEME.line; c.lineWidth = 1; c.strokeRect(440.5, 358.5, 400, 10);
    c.fillStyle = THEME.amber; c.fillRect(443, 361, 395 * p, 5);
  }

  // ----- 타이틀 -----
  function titleButtons() {
    const d = Save.data, b = [];
    if (CONFIG.exhibition) {
      // 일반 모드(EXHIBITION_NIGHT)와 이지 모드(EASY_NIGHT)를 골라 시작합니다
      b.push({ label: '일반 모드', act: () => Game.startNight(1) });
      b.push({ label: '이지 모드', hint: (CONFIG.help || {}).easyHint, act: () => Game.startNight(1, null, { easy: true }) });
      b.push({ label: '게임 방법', act: () => { G.screen = 'help'; } });
      b.push({ label: '크레딧', act: () => { G.screen = 'credits'; } });
      b.forEach((x, i) => Object.assign(x, { x: 100, y: 352 + i * 56, w: 440, h: 48 }));
      return b;
    }
    b.push({ label: '새 게임', act: () => { d.maxNight = 1; Save.store(); Game.startNight(1); } });
    if (d.maxNight > 1) b.push({ label: `계속하기  (${d.maxNight}번째 밤)`, act: () => Game.startNight(d.maxNight) });
    if (d.unlock6) b.push({ label: '6번째 밤', act: () => Game.startNight(6) });
    if (d.unlockCustom) b.push({ label: '커스텀 나이트', act: () => { G.screen = 'custom'; } });
    b.push({ label: '게임 방법', act: () => { G.screen = 'help'; } });
    b.push({ label: '크레딧', act: () => { G.screen = 'credits'; } });
    b.forEach((x, i) => Object.assign(x, { x: 100, y: 352 + i * 60, w: 440, h: 48 }));
    return b;
  }
  // 낡아서 군데군데 벗겨진 인쇄 글자. 한 번 그려 두고 재사용합니다.
  let logoCv = null;
  function logo() {
    if (logoCv) return logoCv;
    const k = Math.min(2, G.scale || 1), cv = mkCanvas(Math.round(720 * k), Math.round(240 * k)), x = cv.getContext('2d');
    x.scale(k, k);
    T(x, 'FIVE NIGHTS', 2, 104, { size: 104, font: 'Impact,"Arial Black","Malgun Gothic",sans-serif', color: '#ece6d8', track: 5 });
    T(x, 'at', 6, 190, { size: 42, bold: true, color: '#bfb9aa' });
    T(x, '현화', 64, 208, { size: 96, bold: true, color: THEME.red });
    x.globalCompositeOperation = 'destination-out';
    let s = 91;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
      x.globalAlpha = 0.15 + rnd() * 0.6;
      x.fillRect(rnd() * 720, rnd() * 240, 1 + rnd() * 3, 1 + rnd() * 2);
    }
    for (let i = 0; i < 26; i++) {
      x.globalAlpha = 0.25 + rnd() * 0.4;
      x.fillRect(rnd() * 720, rnd() * 240, 10 + rnd() * 90, 1);
    }
    logoCv = cv;
    return cv;
  }
  // 타이틀 배경: 실제 감시 화면. 깜빡일 때마다 복도 끝의 그림자가 조금씩 다가옵니다.
  function drawTitleFeed(c) {
    const t = G.t, CYCLE = 8, calm = Save.data.reduceFlash;
    const phase = Math.floor(t / CYCLE) % 4;
    const pos = [null, [640, 430, 0.2], [650, 490, 0.42], [620, 650, 0.92]][phase];
    const f = Fx.feedBegin();
    f.save();
    f.translate(-40 + Math.sin(t * 0.22) * 34, -22); f.scale(1.0625, 1.0625);
    f.drawImage(PH.camBase('westHall'), 0, 0, 1280, 720);
    if (pos) PH.drawLitAt(f, 'm4', 'westHall', pos[0], pos[1], pos[2]);
    f.restore();
    PH.roomFlicker(f, 'westHall');
    Fx.gradeCctv(f);
    Fx.vignette(f, 0.68);
    // 화면에 찍힌 글자
    if (Math.floor(t * 1.5) % 2 === 0) { f.fillStyle = THEME.red; f.beginPath(); f.arc(1096, 60, 8, 0, 7); f.fill(); }
    T(f, 'REC', 1114, 67, { size: 20, bold: true, mono: true, color: '#efe9dc', track: 2 });
    T(f, 'CAM 2A', 1226, 104, { size: 22, bold: true, mono: true, align: 'right', color: THEME.amber });
    T(f, '서쪽 복도', 1226, 130, { size: 17, bold: true, align: 'right', color: '#d9d4c6' });
    const blink = !calm && (t % CYCLE) < 0.24;
    if (blink) PH.noise(f, 0.75);
    Fx.feedPresent(c, { glitch: blink ? 0.5 : 0 });
    // 왼쪽을 어둡게 해 글자가 잘 보이도록
    const g = c.createLinearGradient(0, 0, 620, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.88)'); g.addColorStop(0.55, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 620, G.H);
  }
  function drawTitle(c) {
    const bg = Assets.get('ui/title');
    if (bg) c.drawImage(bg, 0, 0, G.W, G.H); else drawTitleFeed(c);
    const flicker = Save.data.reduceFlash ? 1 : (Math.sin(G.t * 11) + Math.sin(G.t * 23.7) > 1.72 ? 0.62 : 0.97);
    c.save();
    c.globalAlpha = flicker;
    c.shadowColor = 'rgba(255,60,40,0.4)'; c.shadowBlur = 22;
    c.drawImage(logo(), 96, 56, 720, 240);
    c.restore();
    titleButtons().forEach(b => drawButton(c, b));
    const st = Save.data.stats;
    if (CONFIG.exhibition) {
      T(c, '오전 6시까지 살아남기', 100, 328, { size: 21, bold: true, color: THEME.amber });
      // 도전 기록은 일반 모드 판만 셉니다
      if (st.plays > 0) {
        T(c, `${st.plays}판 도전  ·  ${st.wins}번 생존`, 100, 604, { size: 19, color: '#c4bfb1' });
        if (st.best > 0) T(c, `최고 기록  ${clockText(st.best)}`, 100, 632, { size: 19, mono: true, color: THEME.amber });
      }
    } else {
      const stars = (Save.data.unlock6 ? '★' : '') + (Save.data.unlockCustom ? '★' : '');
      if (stars) T(c, stars, 100, 332, { size: 28, color: THEME.amber });
    }
    // 조작과 규칙 설명은 "게임 방법" 메뉴에 있습니다. 여기에는 안전 경고만 둡니다.
    T(c, CONFIG.caution, 100, 678, { size: 15, bold: true, color: '#d98e4a' });
    if (CONFIG.version) T(c, CONFIG.version, 1236, 678, { size: 15, bold: true, mono: true, align: 'right', color: '#a8a496', track: 1 });
    if (G.debug) T(c, 'R: 도전 기록 초기화', 1236, 650, { size: 14, align: 'right', color: '#6a6' });
  }

  // ----- 크레딧 (타이틀에서 여는 화면). 내용은 data/config.js 의 credits -----
  function creditButtons() {
    return [{ x: 60, y: 644, w: 200, h: 52, label: '뒤로', act: () => { G.screen = 'title'; } }];
  }
  function drawCredits(c) {
    c.fillStyle = '#060707'; c.fillRect(0, 0, G.W, G.H);
    T(c, '크레딧', 60, 66, { size: 38, bold: true, color: '#ece6d8', track: 4 });
    c.fillStyle = THEME.red; c.fillRect(60, 80, 110, 3);
    const groups = CONFIG.credits || [];
    // 전체 높이를 재서 화면 가운데에 놓습니다
    const lineH = 44, headH = 62, gap = 34;
    const total = groups.reduce((h, g) => h + headH + g.names.length * lineH, 0) + gap * Math.max(0, groups.length - 1);
    let y = Math.max(130, (G.H - total) / 2);
    for (const g of groups) {
      T(c, g.title, 640, y + 24, { size: 22, bold: true, align: 'center', color: THEME.amber, track: 6, glow: THEME.amberGlow, glowSize: 12 });
      c.fillStyle = THEME.line; c.fillRect(540, y + 40, 200, 1);
      y += headH;
      g.names.forEach((name, i) => T(c, name, 640, y + 30 + i * lineH, { size: 28, bold: true, align: 'center', color: '#efe9dc' }));
      y += g.names.length * lineH + gap;
    }
    creditButtons().forEach(b => boxButton(c, b));
    Fx.scanlines(c, 0.12);
    Fx.vignette(c, 0.55);
  }

  // ----- 게임 방법 (타이틀에서 여는 안내 화면) -----
  // 내용은 data/config.js 의 help 와 MONSTERS 의 tip 에서 가져옵니다.
  function helpButtons() {
    const back = { x: 60, y: 644, w: 200, h: 52, label: '뒤로', act: () => { G.screen = 'title'; } };
    if (!CONFIG.exhibition) return [back, { x: 1020, y: 644, w: 200, h: 52, label: '게임 시작', act: () => Game.startNight(1) }];
    return [back,
      { x: 800, y: 644, w: 200, h: 52, label: '이지 모드', act: () => Game.startNight(1, null, { easy: true }) },
      { x: 1020, y: 644, w: 200, h: 52, label: '일반 모드', act: () => Game.startNight(1) },
    ];
  }
  function drawHelp(c) {
    const H = CONFIG.help || {};
    c.fillStyle = '#060707'; c.fillRect(0, 0, G.W, G.H);
    T(c, '게임 방법', 60, 66, { size: 38, bold: true, color: '#ece6d8', track: 4 });
    c.fillStyle = THEME.red; c.fillRect(60, 80, 150, 3);
    const head = (text, x, y) => T(c, text, x, y, { size: 15, bold: true, color: THEME.amber, track: 3 });

    // 왼쪽: 목표, 조작, 기억할 것
    let y = 122;
    head('목표', 60, y);
    const goal = wrapText(c, H.goal || '', 540, 19);
    goal.forEach((l, i) => T(c, l, 60, y + 30 + i * 27, { size: 19, bold: true, color: '#efe9dc' }));
    y += 30 + goal.length * 27 + 22;
    head('조작', 60, y);
    (H.controls || []).forEach(([k, what], i) => {
      const ry = y + 30 + i * 30;
      T(c, k, 60, ry, { size: 17, bold: true, color: THEME.amber });
      T(c, what, 250, ry, { size: 17, color: '#d9d4c6' });
    });
    y += 30 + (H.controls || []).length * 30 + 20;
    head('기억할 것', 60, y);
    let ry = y + 30;
    (H.rules || []).forEach(text => {
      c.fillStyle = THEME.amberDim; c.fillRect(60, ry - 12, 5, 5);
      wrapText(c, text, 520, 17).forEach(l => { T(c, l, 76, ry, { size: 17, color: '#d9d4c6' }); ry += 25; });
      ry += 5;
    });

    // 오른쪽: 녀석들
    head('녀석들', 660, 122);
    Object.keys(MONSTERS).forEach((id, i) => {
      const d = MONSTERS[id], x = 660, top = 140 + i * 122;
      panel(c, x, top, 560, 112, { fill: '#101112' });
      c.fillStyle = d.color; c.fillRect(x, top, 4, 112);
      c.save(); c.beginPath(); c.rect(x + 8, top + 4, 100, 104); c.clip();
      PH.drawMonster(c, id, x + 58, top + 108, 0.23, { kind: 'door', body: true, alive: true });
      c.restore();
      T(c, d.name, x + 124, top + 30, { size: 19, bold: true, color: '#efe9dc' });
      wrapText(c, d.tip || '', 410, 16).slice(0, 3).forEach((l, n) => T(c, l, x + 124, top + 56 + n * 23, { size: 16, color: '#c4bfb1' }));
    });

    helpButtons().forEach(b => boxButton(c, b));
    Fx.vignette(c, 0.4);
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
    c.fillStyle = '#060707'; c.fillRect(0, 0, G.W, G.H);
    T(c, '커스텀 나이트', 640, 76, { size: 42, bold: true, align: 'center', color: '#ece6d8' });
    T(c, 'AI 레벨 0 ~ 20', 640, 112, { size: 17, align: 'center', color: THEME.amberDim, track: 2 });
    Object.keys(MONSTERS).forEach((id, i) => {
      const cx = 200 + i * 293;
      panel(c, cx - 120, 150, 240, 400, { fill: '#101112' });
      c.save(); c.beginPath(); c.rect(cx - 120, 150, 240, 300); c.clip();
      PH.drawMonster(c, id, cx, 440, 0.62, { kind: 'door', body: true, alive: true });
      c.restore();
      T(c, MONSTERS[id].name, cx, 474, { size: 21, bold: true, align: 'center', color: '#ece6d8' });
      T(c, String(G.customAI[id]), cx, 524, { size: 38, bold: true, align: 'center', mono: true, color: THEME.amber });
    });
    customButtons().forEach(b => boxButton(c, b));
    Fx.vignette(c, 0.5);
  }

  // ----- 밤 시작 -----
  function drawIntro(c) {
    const t = G.introT, S = G.S;
    c.fillStyle = '#020202'; c.fillRect(0, 0, G.W, G.H);
    c.save();
    c.globalAlpha = t > 2.8 ? Math.max(0, 1 - (t - 2.8) / 0.7) : 1;
    // 왼쪽부터 글자가 찍혀 나옴
    c.save(); c.beginPath(); c.rect(400, 262, 480 * clamp01(t / 0.7), 90); c.clip();
    T(c, '12:00 AM', 640, 332, { size: 68, bold: true, mono: true, align: 'center', color: THEME.amber, glow: THEME.amberGlow, glowSize: 22 });
    c.restore();
    if (t > 0.8) T(c, S.custom ? 'CUSTOM NIGHT' : S.easy ? `NIGHT ${S.night}  EASY` : `NIGHT ${S.night}`, 640, 392, { size: 28, bold: true, align: 'center', color: '#cfcabc', track: 6 });
    c.restore();
    if (t < 0.4) PH.noise(c, 1 - t / 0.4);
    Fx.scanlines(c, 0.25);
    Fx.vignette(c, 0.6);
  }

  // ----- 6AM: 어둠이 걷히고 해가 뜸 -----
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = a => `rgb(${a[0]},${a[1]},${a[2]})`;
  // 부드러운 햇살 (한 번 그려 두고 재사용)
  let raysCv = null;
  function rays() {
    if (raysCv) return raysCv;
    raysCv = mkCanvas(640, 360);
    const x = raysCv.getContext('2d');
    x.filter = 'blur(6px)';
    x.translate(320, 360);
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.21;
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 520);
      g.addColorStop(0, 'rgba(255,220,160,0.22)'); g.addColorStop(1, 'rgba(255,220,160,0)');
      x.fillStyle = g;
      x.beginPath(); x.moveTo(0, 0);
      x.lineTo(Math.cos(a - 0.05) * 560, Math.sin(a - 0.05) * 560);
      x.lineTo(Math.cos(a + 0.05) * 560, Math.sin(a + 0.05) * 560);
      x.closePath(); x.fill();
    }
    return raysCv;
  }
  function drawWin(c) {
    const t = G.winT, S = G.S, W = G.W, H = G.H;
    const dawn = clamp01((t - 1.2) / 6.5);
    let g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(mix([1, 1, 4], [36, 52, 96], dawn)));
    g.addColorStop(0.62, rgb(mix([0, 0, 0], [150, 74, 62], dawn)));
    g.addColorStop(1, rgb(mix([0, 0, 0], [255, 178, 96], dawn)));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 지평선의 해
    const sy = H + 150 - dawn * 150, sr = 220 + dawn * 340;
    g = c.createRadialGradient(640, sy, 20, 640, sy, sr);
    g.addColorStop(0, `rgba(255,236,190,${dawn * 0.95})`); g.addColorStop(0.4, `rgba(255,190,110,${dawn * 0.55})`); g.addColorStop(1, 'rgba(255,160,80,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 햇살
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = dawn;
    c.drawImage(rays(), 0, sy - H, W, H);
    c.restore();
    // 떠오르는 먼지
    for (let i = 0; i < 46; i++) {
      const sp = 14 + Fx.hash(i, 3) * 34, px = Fx.hash(i, 1) * W + Math.sin(t * 0.6 + i) * 22;
      const py = H - ((Fx.hash(i, 2) * H + t * sp) % H), size = 1 + Fx.hash(i, 4) * 2.6;
      c.fillStyle = `rgba(255,234,190,${(0.12 + Fx.hash(i, 5) * 0.5) * clamp01(t - 1)})`;
      c.fillRect(px, py, size, size);
    }
    // 5 → 6 넘어가는 시계
    const p = Math.min(1, Math.max(0, (t - 1) / 1.6));
    const opts = { size: 112, bold: true, mono: true, color: '#fff6e0', glow: 'rgba(255,190,110,0.8)', glowSize: 24 };
    c.save(); c.beginPath(); c.rect(490, 250, 140, 125); c.clip();
    T(c, '5', 622, 360 - p * 125, { ...opts, align: 'right' });
    T(c, '6', 622, 485 - p * 125, { ...opts, align: 'right' });
    c.restore();
    T(c, 'AM', 640, 360, opts);
    if (t > 3) {
      const fade = clamp01((t - 3) / 0.5);
      c.save(); c.globalAlpha = fade;
      T(c, CONFIG.exhibition ? (S.easy ? '이지 모드 생존 성공!' : '생존 성공!') : S.custom ? '커스텀 나이트 생존!' : `${S.night}번째 밤 생존!`, 640, 450, { size: 40, bold: true, align: 'center', color: '#fff', glow: 'rgba(90,30,10,0.9)', glowSize: 12 });
      T(c, `남은 전력 ${Math.max(0, Math.ceil(S.power))}%`, 640, 490, { size: 20, bold: true, align: 'center', color: '#fff2d8', glow: 'rgba(60,20,10,0.9)', glowSize: 8 });
      T(c, '클릭하면 계속', 640, 670, { size: 15, align: 'center', color: 'rgba(40,20,10,0.75)' });
      c.restore();
    }
    Fx.vignette(c, 0.5 * (1 - dawn * 0.7));
    Fx.grain(c, 0.1);
  }

  // ----- 게임 오버 -----
  function drawJumpscare(c) {
    const js = G.S.jumpscare, img = Assets.get('jumpscare/' + js.who), calm = Save.data.reduceFlash;
    const since = PH.sinceHit(js.t), hit = calm ? 0 : Math.max(0, 1 - since / 0.28);   // 막 달려든 직후일수록 1
    if (img) {
      // 준비된 점프스케어 그림: 작게 보이다가 화면을 넘치게 확 덮침 (PH.jumpZoom 과 같은 박자)
      const s = 0.35 + PH.jumpZoom(js.t) * 0.55, sh = calm ? 6 : 24 + hit * 70;
      const w = G.W * s, h = G.H * s;
      c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
      c.drawImage(img, (G.W - w) / 2 + (Math.random() - 0.5) * sh, (G.H - h) / 2 + (Math.random() - 0.5) * sh, w, h);
    } else PH.drawJump(c, js.who, js.t);
    if (!calm) {
      Fx.chroma(c, G.canvas, 5 + hit * 22 + Math.random() * 10, 0.42 + hit * 0.25);
      Fx.tear(c, G.canvas, 0.45 + hit * 0.45, Math.floor(G.t * 30));
      // 달려드는 순간 번쩍: 처음은 하얗게, 그다음부터는 색이 뒤집힌 한 장면 뒤에 하얗게
      if (since < 0.07) {
        if (js.t > 0.2 && since < 0.035) {
          c.save(); c.globalCompositeOperation = 'difference'; c.fillStyle = '#fff'; c.fillRect(0, 0, G.W, G.H); c.restore();
        } else { c.fillStyle = `rgba(255,255,255,${(0.85 * (1 - since / 0.07)).toFixed(3)})`; c.fillRect(0, 0, G.W, G.H); }
      }
    }
    PH.noise(c, calm ? 0.05 : 0.14);
    Fx.scanlines(c, 0.2);
    Fx.vignette(c, 0.72);
  }
  function drawDead(c) {
    c.fillStyle = '#040202'; c.fillRect(0, 0, G.W, G.H);
    PH.noise(c, Math.max(0.16, 0.95 - G.deadT / 1.6));
    // 잡은 괴물이 어둠 속에 남아 있음
    if (G.deadBy) {
      c.save(); c.globalAlpha = clamp01(G.deadT / 2) * 0.5;
      PH.drawMonster(c, G.deadBy, 1040, 790, 1.5, { dark: true, body: true, alive: true });
      c.restore();
    }
    const g = c.createLinearGradient(0, 0, G.W, 0);
    g.addColorStop(0, 'rgba(60,4,2,0.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, G.W, G.H);
    const jx = !Save.data.reduceFlash && Fx.hash(1, Math.floor(G.t * 9)) > 0.9 ? 5 : 0;
    T(c, 'GAME OVER', 100 + jx, 210, { size: 88, font: 'Impact,"Arial Black",sans-serif', color: '#e9e2d2', glow: 'rgba(255,50,30,0.65)', glowSize: 24, track: 5 });
    c.fillStyle = THEME.red; c.fillRect(100, 228, 410, 4);
    if (G.deadBy) T(c, `${MONSTERS[G.deadBy].name}에게 잡혔습니다`, 100, 276, { size: 25, bold: true, color: '#efe9dc' });
    T(c, `${clockText(G.deadTime)}까지 버텼습니다`, 100, 310, { size: 19, mono: true, color: THEME.amber });
    if (G.deadT > 2) T(c, '클릭하면 다시 도전  ·  Esc 타이틀로', 100, 660, { size: 16, color: '#a8a496' });
    Fx.scanlines(c, 0.2);
    Fx.vignette(c, 0.7);
  }

  // ----- 일시정지 -----
  function pauseButtons() {
    return [
      { x: 500, y: 340, w: 280, h: 56, label: '계속하기', act: () => Game.setPaused(false) },
      { x: 500, y: 410, w: 280, h: 56, label: '타이틀로', act: () => Game.toTitle() },
    ];
  }
  function drawPause(c) {
    c.fillStyle = 'rgba(0,0,0,0.78)'; c.fillRect(0, 0, G.W, G.H);
    T(c, '일시정지', 640, 290, { size: 46, bold: true, align: 'center', color: THEME.amber, glow: THEME.amberGlow, track: 8 });
    pauseButtons().forEach(b => boxButton(c, b));
    T(c, 'Esc 계속하기', 640, 510, { size: 16, align: 'center', color: '#8f8b7e' });
  }

  // ----- HUD -----
  function toast(text, color) {
    if (!G.S) return;
    G.S.toasts.push({ text, color: color || '#fff', t: 0 });
    if (G.S.toasts.length > 3) G.S.toasts.shift();
  }
  function tick(dt) {
    const S = G.S;
    S.cues.left = Math.max(0, S.cues.left - dt * 0.8);
    S.cues.right = Math.max(0, S.cues.right - dt * 0.8);
    S.hourFlash = Math.max(0, S.hourFlash - dt * 0.7);
    S.toasts.forEach(x => { x.t += dt; });
    S.toasts = S.toasts.filter(x => x.t < 2.6);
  }
  function drawHUD(c) {
    const S = G.S;
    // 시계: 시(時)만 보여 줍니다. 남은 시간을 알려 주는 진행 막대나 분은 일부러 없앴습니다.
    const hour = Math.min(5, hourOf(S.time));
    panel(c, 1068, 22, 190, 96);
    T(c, `${hour === 0 ? 12 : hour} AM`, 1244, 68, { size: 44, bold: true, align: 'right', mono: true, color: S.hourFlash > 0 ? '#fff2c4' : THEME.amber, glow: THEME.amberGlow, glowSize: S.hourFlash > 0 ? 26 : 12 });
    T(c, S.custom ? 'CUSTOM' : S.easy ? `NIGHT ${S.night}  EASY` : `NIGHT ${S.night}`, 1244, 100, { size: 16, bold: true, align: 'right', color: '#c4bfb1' });

    // 전력 계기판
    const pct = Math.max(0, Math.ceil(S.power));
    const low = S.power <= CONFIG.power.lowWarning;
    const blink = low && Math.floor(G.t * 3) % 2 === 0;
    panel(c, 22, 590, 296, 110, { line: low ? 'rgba(255,74,58,0.65)' : THEME.line });
    T(c, 'POWER', 38, 620, { size: 16, bold: true, color: low ? THEME.red : THEME.amberDim, track: 3 });
    T(c, `${pct}%`, 302, 624, { size: 30, bold: true, mono: true, align: 'right', color: blink ? THEME.red : low ? '#ffb0a0' : '#efe9dc' });
    const cells = 14, cw = 264 / cells;
    for (let i = 0; i < cells; i++) {
      const on = (i + 0.5) / cells * 100 <= S.power;
      c.fillStyle = on ? (low ? THEME.red : pct < 50 ? THEME.amber : THEME.phos) : 'rgba(255,255,255,0.08)';
      c.fillRect(38 + i * cw, 634, cw - 3, 16);
    }
    T(c, 'USE', 38, 682, { size: 15, bold: true, color: '#a8a496' });
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i >= S.usage ? 'rgba(255,255,255,0.08)' : i < 2 ? THEME.phos : i < 3 ? THEME.amber : THEME.red;
      c.fillRect(100 + i * 24, 668, 19, 17);
    }
    S.toasts.forEach((x, i) => {
      c.save(); c.globalAlpha = Math.min(1, (2.6 - x.t) / 0.6);
      T(c, x.text, 38, 572 - i * 30, { size: 22, bold: true, color: x.color, glow: 'rgba(0,0,0,0.9)', glowSize: 6 });
      c.restore();
    });
  }
  function drawCamBar(c) {
    const b = CAM_BAR, hov = hit(b, G.mouse.x, G.mouse.y), up = G.S.camUp;
    panel(c, b.x, b.y, b.w, b.h, { fill: hov ? 'rgba(255,184,77,0.26)' : 'rgba(10,11,12,0.68)', line: hov ? THEME.amber : THEME.line, r: 4 });
    const a = up ? '▼' : '▲';
    T(c, `${a}   ${up ? 'CLOSE' : 'CAMERA'}   ${a}`, b.x + b.w / 2, b.y + b.h / 2 + 9, { size: 24, bold: true, align: 'center', color: hov ? '#fff' : THEME.amber, track: 3 });
  }
  // 발소리가 나는 쪽 화면 가장자리에 붉은 빛 (이지 모드, 또는 CONFIG.visualCues 를 켰을 때)
  function drawCues(c) {
    if (!G.S.visualCues) return;
    const cu = G.S.cues, k = G.S.cueStrength == null ? 1 : G.S.cueStrength;   // 진하기 (EASY_NIGHT.cueStrength)
    [['left', 0, 130], ['right', G.W, G.W - 130]].forEach(([side, x0, x1]) => {
      const a = cu[side];
      if (a <= 0) return;
      const g = c.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, `rgba(210,34,22,${0.46 * k * Math.min(1, a)})`); g.addColorStop(1, 'rgba(210,34,22,0)');
      c.fillStyle = g; c.fillRect(Math.min(x0, x1), 0, 130, G.H);
    });
  }

  // ----- 마우스 커서 모양 -----
  function wantsPointer() {
    const { x, y } = G.mouse;
    switch (G.screen) {
      case 'title': return CONFIG.exhibition || titleButtons().some(b => hit(b, x, y));
      case 'custom': return customButtons().some(b => hit(b, x, y));
      case 'help': return helpButtons().some(b => hit(b, x, y));
      case 'credits': return creditButtons().some(b => hit(b, x, y));
      case 'dead': return G.deadT > 2;
      case 'win': return G.winT > 3;
      case 'play': {
        const S = G.S;
        if (G.paused) return pauseButtons().some(b => hit(b, x, y));
        if (S.jumpscare) return false;
        if (S.powerOut) return false;
        if (S.camUp && S.camAnim >= 1) return !!Camera.roomAt(x, y);
        return S.camAnim <= 0 && Office.buttonAt(x, y);
      }
      default: return false;
    }
  }

  // ----- 클릭 -----
  function click(mx, my) {
    if (G.screen === 'title') {
      const b = titleButtons().find(b => hit(b, mx, my));
      if (b) b.act(); else if (CONFIG.exhibition) Game.startNight(1);
      return;
    }
    if (G.screen === 'custom') { const b = customButtons().find(b => hit(b, mx, my)); if (b) b.act(); return; }
    if (G.screen === 'help') { const b = helpButtons().find(b => hit(b, mx, my)); if (b) b.act(); return; }
    if (G.screen === 'credits') { const b = creditButtons().find(b => hit(b, mx, my)); if (b) b.act(); return; }
    if (G.screen === 'dead' && G.deadT > 2) { Game.retry(); return; }
    if (G.screen === 'win' && G.winT > 3) { G.winT = 99; return; }
    if (G.screen === 'play') {
      const S = G.S;
      if (G.paused) { const b = pauseButtons().find(b => hit(b, mx, my)); if (b) b.act(); return; }
      if (S.jumpscare) return;
      if (S.powerOut) return;
      if (S.camUp && S.camAnim >= 1) Camera.click(mx, my);
      else if (S.camAnim <= 0) Office.click(mx, my);
    }
  }

  return {
    CAM_BAR, hourOf, clockText, logo, rays, drawLoading, drawTitle, drawHelp, drawCredits, drawCustom, drawIntro, drawWin, drawJumpscare, drawDead,
    drawPause, drawHUD, drawCamBar, drawCues, toast, tick, wantsPointer, click,
  };
})();
