// =====================================================================
//  게임 상태 / 메인 루프 / 입력
// =====================================================================
const G = {
  W: CONFIG.width, H: CONFIG.height,
  canvas: null, ctx: null,
  mouse: { x: CONFIG.width / 2, y: CONFIG.height / 2 },
  keys: {},
  screen: 'title', t: 0,
  S: null,
  introT: 0, winT: 0, deadT: 0, deadBy: null,
  customAI: { m1: 0, m2: 0, m3: 0, m4: 0 },
  barInside: false,
  debug: false, timeScale: 1,
};

const Game = (() => {
  function newNightState(night, aiOverride) {
    const def = NIGHTS[night] || NIGHTS[6];
    const ai = aiOverride || def.ai;
    const S = {
      night, custom: !!aiOverride,
      time: 0, hour: 0,
      power: CONFIG.power.start, usage: 1, knocks: 0,
      doorL: false, doorR: false, doorAnimL: 0, doorAnimR: 0,
      lightL: false, lightR: false,
      camUp: false, camAnim: 0, curCam: 'stage', camBlip: 0, camDisrupt: 0, kitchenT: 0,
      scrollX: (CONFIG.officeWidth - G.W) / 2,
      monsters: {},
      powerOut: null, jumpscare: null,
      phoneOn: !aiOverride && !!PHONE[night], phoneT: 0,
      boosts: aiOverride ? null : def.hourBoost,
    };
    for (const id in MONSTERS) S.monsters[id] = AI.create(id, ai[id] || 0);
    return S;
  }

  function startNight(n, aiOverride) {
    Sfx.stopAll();
    G.S = newNightState(n, aiOverride);
    G.screen = 'intro'; G.introT = 0;
    Sfx.play('cam_up');
  }
  function jumpscare(id) {
    const S = G.S;
    if (S.jumpscare) return;
    S.jumpscare = { who: id, t: 0 };
    G.deadBy = id;
    S.camUp = false; S.camAnim = 0;
    Sfx.stopAll(); Sfx.play('scream');
  }
  function winNight() {
    const S = G.S, d = Save.data;
    Sfx.stopAll(); Sfx.play('chime');
    G.screen = 'win'; G.winT = 0;
    if (!S.custom) {
      if (S.night < 5) d.maxNight = Math.max(d.maxNight, S.night + 1);
      if (S.night === 5) d.unlock6 = true;
      if (S.night === 6) d.unlockCustom = true;
      Save.store();
    }
  }
  function applyBoost(h) {
    const S = G.S, b = S.boosts && S.boosts[h];
    if (!b) return;
    for (const id in b) S.monsters[id].ai = Math.min(20, S.monsters[id].ai + b[id]);
  }

  function updatePlay(dt) {
    const S = G.S;
    if (S.jumpscare) {
      S.jumpscare.t += dt;
      if (S.jumpscare.t > 1.3) { G.screen = 'dead'; G.deadT = 0; Sfx.stopAll(); }
      return;
    }
    S.time += dt;
    const h = Math.floor(S.time / CONFIG.hourSeconds);
    if (h !== S.hour) { S.hour = h; applyBoost(h); }
    if (S.time >= CONFIG.hourSeconds * 6) { winNight(); return; }

    // 카메라 바 hover 토글
    const inBar = hit(UI.CAM_BAR, G.mouse.x, G.mouse.y);
    if (inBar && !G.barInside && !S.powerOut) Camera.toggle();
    G.barInside = inBar;

    Office.update(dt);
    Camera.update(dt);
    if (!S.powerOut) { Power.update(dt); if (!S.powerOut) AI.update(dt); }
    else Power.updateOut(dt);
    if (S.jumpscare) return;

    if (S.phoneOn) {
      S.phoneT += dt;
      const lines = PHONE[S.night];
      if (!lines || S.phoneT > 1 + lines.length * CONFIG.phoneLineSec) S.phoneOn = false;
    }
    // 몰래 들어온 괴물이 있으면 카메라를 내리는 순간 점프스케어
    if (!S.camUp && S.camAnim <= 0) {
      for (const id in S.monsters) if (S.monsters[id].inOffice) { jumpscare(id); return; }
    }
  }

  function update(dt) {
    G.t += dt; G.dt = dt;
    PH.tickNoise();
    switch (G.screen) {
      case 'intro':
        G.introT += dt;
        if (G.introT > 3.5) {
          G.screen = 'play';
          Sfx.loop('ambient');
          if (G.S.phoneOn) Sfx.play('ring');
        }
        break;
      case 'play': updatePlay(dt * G.timeScale); break;
      case 'win':
        G.winT += dt;
        if (G.winT > 6.5) {
          const S = G.S;
          if (!CONFIG.exhibition && !S.custom && S.night < 5) startNight(S.night + 1); else G.screen = 'title';
        }
        break;
      case 'dead':
        G.deadT += dt;
        if (G.deadT > 7) G.screen = 'title';
        break;
    }
  }

  function renderPlay(c) {
    const S = G.S;
    if (S.jumpscare) { UI.drawJumpscare(c); return; }
    if (S.camUp && S.camAnim >= 1) Camera.render(c);
    else {
      Office.render(c);
      if (S.camAnim > 0) {   // 태블릿 올리고 내리는 연출
        const y = G.H * (1 - S.camAnim);
        c.fillStyle = '#0d0f12'; c.fillRect(40, y + 20, G.W - 80, G.H);
        c.strokeStyle = '#3a3d44'; c.lineWidth = 10; c.strokeRect(40, y + 20, G.W - 80, G.H);
        PH.noise(c, 0.05);
      }
    }
    if (!S.powerOut) { UI.drawHUD(c); UI.drawCamBar(c); }
    UI.drawPhone(c);
    if (G.debug) drawDebug(c);
  }
  function drawDebug(c) {
    const S = G.S;
    const x = 400, y = 130;
    c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x, y, 380, 170);
    T(c, `[디버그] 시간x${G.timeScale}  t=${S.time.toFixed(0)}s`, x + 10, y + 22, { size: 14, mono: true, color: '#8f8' });
    Object.values(S.monsters).forEach((m, i) => {
      const extra = MONSTERS[m.id].type === 'runner' ? ` 단계${m.stage}${m.running ? ' 달리는중' : ''}` : '';
      T(c, `${MONSTERS[m.id].name} AI${m.ai} @${m.room}${m.inOffice ? ' (사무실!)' : ''}${extra}`, x + 10, y + 48 + i * 22, { size: 14, mono: true, color: '#8f8' });
    });
    T(c, '[ ] 시간 배속   P 전력0   ` 디버그 끄기', x + 10, y + 155, { size: 12, mono: true, color: '#6a6' });
  }

  function render() {
    const c = G.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
    switch (G.screen) {
      case 'title': UI.drawTitle(c); break;
      case 'custom': UI.drawCustom(c); break;
      case 'intro': UI.drawIntro(c); break;
      case 'play': renderPlay(c); break;
      case 'win': UI.drawWin(c); break;
      case 'dead': UI.drawDead(c); break;
    }
  }

  // ----- 입력 -----
  function toGame(e) {
    const r = G.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * G.W / r.width, y: (e.clientY - r.top) * G.H / r.height };
  }
  function onKey(e) {
    G.keys[e.key] = true;
    if (e.key === '`' || e.key === 'F2') { G.debug = !G.debug; e.preventDefault(); return; }
    if (G.screen !== 'play') return;
    const S = G.S, k = e.key.toLowerCase();
    if (e.key === 'Escape') { Sfx.stopAll(); G.screen = 'title'; return; }
    if (S.jumpscare) return;
    if (k === ' ' || k === 's') { e.preventDefault(); if (!e.repeat) Camera.toggle(); }
    if (S.camAnim <= 0 && !e.repeat) {
      if (k === 'a') Office.toggleDoor('left');
      if (k === 'd') Office.toggleDoor('right');
      if (k === 'q') Office.toggleLight('left');
      if (k === 'e') Office.toggleLight('right');
    }
    if (G.debug) {
      if (e.key === ']') G.timeScale = Math.min(32, G.timeScale * 2);
      if (e.key === '[') G.timeScale = Math.max(1, G.timeScale / 2);
      if (k === 'p' && !S.powerOut) { S.power = 0; Power.startOut(); }
    }
  }

  function init() {
    G.canvas = document.getElementById('game');
    G.canvas.width = G.W; G.canvas.height = G.H;
    G.ctx = G.canvas.getContext('2d');
    const resize = () => {
      const s = Math.min(innerWidth / G.W, innerHeight / G.H);
      G.canvas.style.width = G.W * s + 'px'; G.canvas.style.height = G.H * s + 'px';
    };
    addEventListener('resize', resize); resize();
    G.canvas.addEventListener('mousemove', e => { G.mouse = toGame(e); });
    G.canvas.addEventListener('mouseleave', () => { G.mouse = { x: G.W / 2, y: G.H / 2 }; });
    G.canvas.addEventListener('mousedown', e => { Sfx.init(); const p = toGame(e); G.mouse = p; UI.click(p.x, p.y); });
    addEventListener('keydown', e => { Sfx.init(); onKey(e); });
    addEventListener('keyup', e => { G.keys[e.key] = false; });
    Save.load();
    Assets.load();
    document.title = CONFIG.title;
    let last = performance.now();
    const frame = now => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      update(dt); render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  return { init, startNight, jumpscare, winNight, _update: update };
})();

Game.init();
