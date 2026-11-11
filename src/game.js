// =====================================================================
//  게임 상태 / 메인 루프 / 입력
// =====================================================================
const G = {
  W: CONFIG.width, H: CONFIG.height,
  canvas: null, ctx: null,
  mouse: { x: CONFIG.width / 2, y: CONFIG.height / 2 },
  keys: {},
  screen: 'loading', t: 0,
  S: null,
  loadT: 0, bakeI: 0,
  introT: 0, winT: 0, deadT: 0, deadBy: null, deadInBlackout: false, deadTime: 0,
  lastStart: null,
  customAI: { m1: 0, m2: 0, m3: 0, m4: 0 },
  barInside: false,
  paused: false,
  scale: 1,                // 화면을 그리는 해상도 배율 (큰 화면일수록 선명하게)
  debug: false, timeScale: 1,
};

const Game = (() => {
  function newNightState(night, aiOverride) {
    const def = (CONFIG.exhibition && night === 1) ? EXHIBITION_NIGHT : (NIGHTS[night] || NIGHTS[6]);
    const ai = aiOverride || def.ai;
    const S = {
      night, custom: !!aiOverride,
      time: 0, hour: 0, hourFlash: 0, patience: def.patience || 8,
      power: CONFIG.power.start, usage: 1, knocks: 0, lowWarned: false,
      doorL: false, doorR: false, doorAnimL: 0, doorAnimR: 0,
      lightL: false, lightR: false,
      camUp: false, camAnim: 0, curCam: 'stage', camBlip: 0, camDisrupt: 0, kitchenT: 0,
      scrollX: (CONFIG.officeWidth - G.W) / 2,
      monsters: {},
      cues: { left: 0, right: 0 }, toasts: [],
      powerOut: null, jumpscare: null,
      phoneOn: !aiOverride && !!PHONE[night], phoneT: 0,
      boosts: aiOverride ? null : def.hourBoost,
    };
    for (const id in MONSTERS) S.monsters[id] = AI.create(id, ai[id] || 0);
    return S;
  }

  function startNight(n, aiOverride) {
    Sfx.resume(); Sfx.stopAll();
    G.S = newNightState(n, aiOverride);
    G.lastStart = { night: n, ai: aiOverride || null };
    G.screen = 'intro'; G.introT = 0;
    G.timeScale = 1; G.paused = false;
    Save.data.stats.plays++; Save.store();
    Sfx.play('cam_up');
  }
  function retry() { const l = G.lastStart; if (l) startNight(l.night, l.ai); }
  function toTitle() {
    Sfx.resume(); Sfx.stopAll();
    G.paused = false;
    G.screen = 'title';
  }
  function recordRun(seconds) {
    const st = Save.data.stats;
    if (!G.S.custom) st.best = Math.max(st.best, seconds);
  }
  function jumpscare(id) {
    const S = G.S;
    if (S.jumpscare) return;
    S.jumpscare = { who: id, t: 0 };
    G.deadBy = id; G.deadInBlackout = !!S.powerOut; G.deadTime = S.time;
    const st = Save.data.stats;
    st.by[id] = (st.by[id] || 0) + 1;
    recordRun(S.time); Save.store();
    S.camUp = false; S.camAnim = 0;
    Sfx.stopAll(); Sfx.play('scream');
  }
  function winNight() {
    const S = G.S, d = Save.data;
    Sfx.stopAll(); Sfx.play('yeah');
    G.screen = 'win'; G.winT = 0;
    d.stats.wins++;
    recordRun(CONFIG.hourSeconds * 6);
    if (!S.custom) {
      if (S.night < 5) d.maxNight = Math.max(d.maxNight, S.night + 1);
      if (S.night === 5) d.unlock6 = true;
      if (S.night === 6) d.unlockCustom = true;
    }
    Save.store();
  }
  function applyBoost(h) {
    const S = G.S, b = S.boosts && S.boosts[h];
    if (!b) return;
    for (const id in b) S.monsters[id].ai = Math.min(20, S.monsters[id].ai + b[id]);
  }
  function setPaused(v) {
    if (v && (G.screen !== 'play' || !G.S || G.S.jumpscare)) return;
    if (G.paused === v) return;
    G.paused = v;
    if (v) Sfx.suspend();
    else {
      Sfx.resume();
      // 일시정지 중 마우스가 바 위로 옮겨 갔어도 카메라가 저절로 올라가지 않게
      G.barInside = hit(UI.CAM_BAR, G.mouse.x, G.mouse.y);
    }
  }
  // 창을 떠나면 눌린 키를 풀고 일시정지 (keyup 이 안 들어와 키가 눌린 채로 남는 것을 방지)
  function onFocusLost() { G.keys = {}; setPaused(true); }

  function tension() {
    const S = G.S, total = CONFIG.hourSeconds * 6;
    const near = Office.atDoor('left') || Office.atDoor('right');
    return 0.15 + 0.45 * (S.time / total) + (near ? 0.3 : 0) + (S.power <= CONFIG.power.lowWarning ? 0.1 : 0);
  }

  function updatePlay(dt) {
    const S = G.S;
    if (S.jumpscare) {
      S.jumpscare.t += dt;
      if (S.jumpscare.t > 1.3) { G.screen = 'dead'; G.deadT = 0; Sfx.stopAll(true); }   // 비명 파일은 끝까지
      return;
    }
    S.time += dt;
    const h = Math.floor(S.time / CONFIG.hourSeconds);
    if (h !== S.hour) {
      S.hour = h; applyBoost(h);
      if (h < 6) { S.hourFlash = 1; Sfx.play('hour', { vol: 0.7 }); }
    }
    if (S.time >= CONFIG.hourSeconds * 6) { winNight(); return; }

    // 카메라 바 hover 토글
    const inBar = hit(UI.CAM_BAR, G.mouse.x, G.mouse.y);
    if (inBar && !G.barInside && !S.powerOut) Camera.toggle();
    G.barInside = inBar;

    Office.update(dt);
    Camera.update(dt);
    UI.tick(dt);
    if (!S.powerOut) {
      Power.update(dt);
      if (!S.powerOut) { AI.update(dt); Sfx.setTension(tension()); Sfx.tick(dt); }
    } else Power.updateOut(dt);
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

  function enterPlay() {
    G.screen = 'play';
    // 마우스가 이미 바 위에 있어도 시작하자마자 카메라가 올라가지 않게
    G.barInside = hit(UI.CAM_BAR, G.mouse.x, G.mouse.y);
    Sfx.loop('ambient');
    Sfx.loop('drone');
    Sfx.loop('bgm');
    if (G.S.phoneOn) Sfx.play('ring');
  }

  function update(dt) {
    G.t += dt; G.dt = dt;
    switch (G.screen) {
      case 'loading': {
        // 이미지가 다 오면 배경을 미리 그려 둠 (게임 중 첫 카메라 전환 때 끊기지 않게)
        G.loadT += dt;
        if (Assets.settled() || G.loadT > 5) {
          const list = PH.bakeList();
          if (G.bakeI < list.length) list[G.bakeI++]();
          else G.screen = 'title';
        }
        break;
      }
      case 'intro':
        G.introT += dt;
        if (G.introT > 3.5) enterPlay();
        break;
      case 'play': if (!G.paused) updatePlay(dt * G.timeScale); break;
      case 'win':
        G.winT += dt;
        if (G.winT > CONFIG.winSeconds) {
          const S = G.S;
          if (!CONFIG.exhibition && !S.custom && S.night < 5) startNight(S.night + 1); else toTitle();
        }
        break;
      case 'dead':
        G.deadT += dt;
        if (G.deadT > 10) toTitle();    // 공략을 읽을 시간을 조금 더
        break;
    }
  }

  function renderPlay(c) {
    const S = G.S;
    if (S.jumpscare) { UI.drawJumpscare(c); return; }
    if (S.camUp && S.camAnim >= 1) Camera.render(c);
    else {
      Office.render(c);
      if (S.camAnim > 0) Fx.tablet(c, S.camAnim);   // 단말기를 올리고 내리는 연출
    }
    UI.drawCues(c);
    if (!S.powerOut) { UI.drawHints(c); UI.drawHUD(c); UI.drawCamBar(c); }
    UI.drawPhone(c);
    if (G.debug) drawDebug(c);
    if (G.paused) UI.drawPause(c);
  }
  function drawDebug(c) {
    const S = G.S;
    const x = 400, y = 130;
    c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x, y, 380, 170);
    T(c, `[디버그] 시간x${G.timeScale}  t=${S.time.toFixed(0)}s`, x + 10, y + 22, { size: 14, mono: true, color: '#8f8' });
    Object.values(S.monsters).forEach((m, i) => {
      const extra = MONSTERS[m.id].type === 'runner' ? ` 단계${m.stage}${m.running ? ' 달리는중' : ''}` : '';
      const wait = m.doorT > 0 ? ` 대기${m.doorT.toFixed(1)}` : '';
      T(c, `${MONSTERS[m.id].name} AI${m.ai} @${m.room}${m.inOffice ? ' (사무실!)' : ''}${extra}${wait}`, x + 10, y + 48 + i * 22, { size: 14, mono: true, color: '#8f8' });
    });
    T(c, '[ ] 시간 배속   P 전력0   ` 디버그 끄기', x + 10, y + 155, { size: 12, mono: true, color: '#6a6' });
  }

  function render() {
    const c = G.ctx;
    c.setTransform(G.scale, 0, 0, G.scale, 0, 0);
    c.fillStyle = '#000'; c.fillRect(0, 0, G.W, G.H);
    switch (G.screen) {
      case 'loading': UI.drawLoading(c); break;
      case 'title': UI.drawTitle(c); break;
      case 'custom': UI.drawCustom(c); break;
      case 'intro': UI.drawIntro(c); break;
      case 'play': renderPlay(c); break;
      case 'win': UI.drawWin(c); break;
      case 'dead': UI.drawDead(c); break;
    }
    const cursor = UI.wantsPointer() ? 'pointer' : 'default';
    if (G.canvas.style.cursor !== cursor) G.canvas.style.cursor = cursor;
  }

  // ----- 입력 -----
  function toGame(e) {
    const r = G.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * G.W / r.width, y: (e.clientY - r.top) * G.H / r.height };
  }
  // e.key 는 한글 입력 상태에서 'ㅁ' 이나 'Process' 로 들어오므로 물리 키 위치(e.code)를 우선합니다.
  const CODES = {
    KeyA: 'a', KeyD: 'd', KeyQ: 'q', KeyE: 'e', KeyS: 's', KeyP: 'p', KeyM: 'm', KeyF: 'f', KeyL: 'l', KeyR: 'r',
    Space: ' ', Enter: 'enter', NumpadEnter: 'enter', Escape: 'escape', Backquote: '`', F2: 'f2',
    BracketLeft: '[', BracketRight: ']', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright',
    Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5', Digit6: '6', Digit7: '7',
    Numpad1: '1', Numpad2: '2', Numpad3: '3', Numpad4: '4', Numpad5: '5', Numpad6: '6', Numpad7: '7',
  };
  const keyOf = e => CODES[e.code] || String(e.key || '').toLowerCase();
  // 전시 모드에서는 관람객이 실수로 켜지 않도록 주소 뒤에 ?debug 를 붙였을 때만 디버그 사용
  const debugAllowed = () => !CONFIG.exhibition || /[?&]debug\b/.test(location.search);

  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch (e) {}
  }
  function onKey(e) {
    G.keys[e.key] = true;
    const k = keyOf(e);
    const confirm = k === 'enter' || k === ' ';
    if (k === 'm' && !e.repeat) { Save.data.muted = !Save.data.muted; Sfx.setMuted(Save.data.muted); Save.store(); return; }
    if (k === 'f' && !e.repeat) { toggleFullscreen(); return; }
    if ((k === '`' || k === 'f2') && debugAllowed()) { G.debug = !G.debug; e.preventDefault(); return; }

    switch (G.screen) {
      case 'title':
        if (confirm) { e.preventDefault(); if (!e.repeat) UI.titleDefault(); }
        if (k === 'l' && !e.repeat) { Save.data.reduceFlash = !Save.data.reduceFlash; Save.store(); }
        if (k === 'r' && G.debug) Save.resetStats();
        return;
      case 'custom': if (k === 'escape') G.screen = 'title'; return;
      case 'dead':
        if (confirm && !e.repeat && G.deadT > 2) { e.preventDefault(); retry(); }
        if (k === 'escape') toTitle();
        return;
      case 'win':
        if (confirm && !e.repeat && G.winT > 3) { e.preventDefault(); G.winT = 99; }
        return;
      case 'play': break;
      default: return;
    }

    const S = G.S;
    if (k === 'escape') { if (!S.jumpscare) setPaused(!G.paused); return; }
    if (G.paused) { if (confirm) { e.preventDefault(); setPaused(false); } return; }
    if (S.jumpscare) return;
    if (k === ' ' || k === 's') { e.preventDefault(); if (!e.repeat) Camera.toggle(); }
    if (S.camUp && S.camAnim >= 1 && !e.repeat) {
      if (k === 'arrowleft') Camera.cycle(-1);
      if (k === 'arrowright') Camera.cycle(1);
      if (k >= '1' && k <= '7') Camera.selectGroup(k);
    }
    if (S.camAnim <= 0 && !e.repeat) {
      if (k === 'a') Office.toggleDoor('left');
      if (k === 'd') Office.toggleDoor('right');
      if (k === 'q') Office.toggleLight('left');
      if (k === 'e') Office.toggleLight('right');
    }
    if (G.debug) {
      if (k === ']') G.timeScale = Math.min(32, G.timeScale * 2);
      if (k === '[') G.timeScale = Math.max(1, G.timeScale / 2);
      if (k === 'p' && !S.powerOut) { S.power = 0; Power.startOut(); }
    }
  }

  function init() {
    G.canvas = document.getElementById('game');
    G.ctx = G.canvas.getContext('2d');
    Fx.init();
    const resize = () => {
      const s = Math.min(innerWidth / G.W, innerHeight / G.H), cssW = G.W * s;
      G.canvas.style.width = cssW + 'px'; G.canvas.style.height = G.H * s + 'px';
      // 화면이 크면 내부 해상도를 올려 글자와 선을 선명하게
      const k = Fx.pickScale(cssW), cw = Math.round(G.W * k), ch = Math.round(G.H * k);
      G.scale = k;
      if (G.canvas.width !== cw || G.canvas.height !== ch) { G.canvas.width = cw; G.canvas.height = ch; }
    };
    addEventListener('resize', resize); resize();
    Fx.setLevelListener(resize);
    const center = () => { G.mouse = { x: G.W / 2, y: G.H / 2 }; };
    // 포인터 이벤트 하나로 마우스와 터치스크린을 함께 처리합니다
    G.canvas.addEventListener('pointermove', e => { G.mouse = toGame(e); });
    G.canvas.addEventListener('pointerleave', center);
    G.canvas.addEventListener('pointerdown', e => { Sfx.init(); const p = toGame(e); G.mouse = p; UI.click(p.x, p.y); });
    // 터치는 손가락을 떼면 시선을 멈춰야 함 (안 그러면 계속 스크롤됨)
    G.canvas.addEventListener('pointerup', e => { if (e.pointerType === 'touch') center(); });
    G.canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { Sfx.init(); onKey(e); });
    addEventListener('keyup', e => { G.keys[e.key] = false; });
    addEventListener('blur', onFocusLost);
    document.addEventListener('visibilitychange', () => { if (document.hidden) onFocusLost(); });
    Save.load();
    Sfx.setMuted(Save.data.muted);
    Sfx.preload();
    Assets.load();
    document.title = CONFIG.title;
    let last = performance.now();
    const frame = now => {
      // 다음 프레임을 먼저 예약: 어떤 오류가 나도 게임 전체가 멈추지는 않게 합니다
      requestAnimationFrame(frame);
      // 첫 프레임의 시각은 위에서 잰 시각보다 이를 수 있어 음수가 되지 않게 막습니다
      const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, raw); last = now;
      Fx.watch(raw);
      update(dt); render();
    };
    requestAnimationFrame(frame);
  }

  return { init, startNight, retry, toTitle, jumpscare, winNight, setPaused, _update: update, _render: render };
})();

Game.init();
