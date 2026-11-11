// =====================================================================
//  사운드
//  CONFIG.music 에 적힌 파일, 또는 assets/sfx/<키>.mp3 파일이 있으면 그 파일을,
//  없으면 코드로 합성한 임시 효과음을 씁니다.
// =====================================================================
const Sfx = (() => {
  const KEYS = ['door', 'light', 'cam_switch', 'cam_up', 'step', 'scream', 'chime', 'knock', 'powerdown',
    'musicbox', 'laugh', 'clatter', 'run', 'ambient', 'error', 'sting', 'ring', 'breath', 'alarm', 'hour', 'drone', 'bgm', 'yeah',
    'atdoor_L', 'atdoor_R', 'static'];
  // 이 소리가 나면 게임에 중요한 단서이므로 배경음악을 잠깐 줄입니다
  const DUCK_KEYS = new Set(['atdoor', 'step', 'run', 'knock', 'breath', 'sting', 'laugh', 'alarm', 'powerdown']);
  const MASTER_VOL = 0.7;
  let ac = null, master = null, bus = null, dest = null, noiseBuf = null, volMul = 1;
  let started = false, preloaded = false, muted = false, paused = false, droneGain = null, tensionV = -1;
  let duckT = 0, duckV = 1;
  const files = {}, loops = {}, live = new Set();   // live = 재생 중인 파일 효과음
  const wantLoop = new Set();                       // 파일이 오면 바로 틀어야 할 반복음

  const musicOf = key => (CONFIG.music && CONFIG.music[key]) || null;
  const srcOf = key => { const m = musicOf(key); return m && m.file ? m.file : 'assets/sfx/' + key + '.mp3'; };
  const baseVol = key => { const m = musicOf(key); return m && m.volume != null ? m.volume : 1; };

  // 효과음은 bus 를 거칩니다. 끊을 때 bus 만 갈아 끼우면 미리 예약된 소리까지 한 번에 사라집니다.
  function newBus() {
    bus = ac.createGain(); bus.connect(master);
    dest = bus;
  }
  function init() {
    if (ac) { if (ac.state === 'suspended' && !paused) ac.resume(); return; }
    if (started) return;
    started = true;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = muted ? 0 : MASTER_VOL;
      // 비명과 두드리는 소리가 겹쳐도 찢어지지 않게 압축기를 거쳐 출력
      const comp = ac.createDynamicsCompressor();
      master.connect(comp); comp.connect(ac.destination);
      newBus();
    } catch (e) { ac = null; }
    preload();
  }
  // 파일은 첫 클릭을 기다리지 않고 미리 받아 둡니다 (재생만 클릭 뒤에 가능)
  function preload() {
    if (preloaded) return;
    preloaded = true;
    KEYS.forEach(k => {
      const a = new Audio();
      a.preload = 'auto';
      a.addEventListener('canplaythrough', () => {
        files[k] = a;
        if (wantLoop.delete(k) && ac && !loops[k]) startFileLoop(k);
      }, { once: true });
      a.addEventListener('error', () => {});
      a.src = srcOf(k);
    });
  }

  // ----- 합성 도구 -----
  function env(g, t0, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function tone(f, dur, o = {}) {
    const t = ac.currentTime + (o.delay || 0), a = o.attack || 0.005;
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    env(g, t, a, dur, (o.vol == null ? 0.3 : o.vol) * volMul);
    osc.connect(g).connect(dest); osc.start(t); osc.stop(t + a + dur + 0.05);
  }
  function getNoise() {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function noise(dur, o = {}) {
    const t = ac.currentTime + (o.delay || 0), a = o.attack || 0.005;
    const s = ac.createBufferSource(); s.buffer = getNoise();
    const f = ac.createBiquadFilter(); f.type = o.filter || 'lowpass';
    f.frequency.setValueAtTime(o.freq || 1000, t);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + dur);
    f.Q.value = o.q || 1;
    const g = ac.createGain(); env(g, t, a, dur, (o.vol == null ? 0.3 : o.vol) * volMul);
    s.connect(f).connect(g).connect(dest); s.start(t); s.stop(t + a + dur + 0.05);
  }

  // ----- 임시 효과음 -----
  const synth = {
    door() { noise(0.35, { freq: 600, vol: 0.6 }); tone(70, 0.3, { type: 'square', vol: 0.2, slide: 40 }); },
    cam_switch() { noise(0.08, { filter: 'highpass', freq: 3000, vol: 0.25 }); tone(1200, 0.04, { type: 'square', vol: 0.05 }); },
    cam_up() { noise(0.25, { filter: 'bandpass', freq: 500, freqEnd: 3000, vol: 0.2 }); },
    step() { [0, 0.38].forEach(d => { noise(0.12, { freq: 220, vol: 0.5, delay: d }); tone(60, 0.12, { vol: 0.4, delay: d, slide: 40 }); }); },
    scream() {
      tone(700, 1.3, { type: 'sawtooth', vol: 0.45, slide: 200 });
      tone(737, 1.3, { type: 'sawtooth', vol: 0.35, slide: 170 });
      noise(1.3, { filter: 'bandpass', freq: 2000, q: 0.5, vol: 0.6 });
    },
    chime() {
      const f = [784, 659, 523, 659, 784, 1046];
      f.forEach((x, i) => { tone(x, 1.4, { vol: 0.25, delay: i * 0.55 }); tone(x * 2.01, 0.7, { vol: 0.08, delay: i * 0.55 }); });
    },
    knock() { [0, 0.18, 0.36, 0.9, 1.08].forEach(d => { noise(0.1, { freq: 320, vol: 0.8, delay: d }); tone(90, 0.1, { vol: 0.5, delay: d, slide: 50 }); }); },
    powerdown() { tone(440, 2.2, { type: 'sawtooth', vol: 0.22, slide: 30 }); noise(0.6, { freq: 400, vol: 0.4 }); },
    laugh() { [0, 0.25, 0.5].forEach((d, i) => tone(220 - i * 20, 0.2, { type: 'triangle', vol: 0.35, delay: d, slide: 150 - i * 20 })); },
    clatter() {
      for (let i = 0; i < 6; i++) {
        const d = Math.random() * 0.8;
        noise(0.06, { filter: 'highpass', freq: 2500 + Math.random() * 2000, vol: 0.3, delay: d });
        tone(1500 + Math.random() * 1500, 0.08, { type: 'triangle', vol: 0.08, delay: d });
      }
    },
    // 점점 가까워지는 발소리 (괴물3 이 달려오는 시간과 길이를 맞춤)
    run() { for (let i = 0; i < 16; i++) noise(0.08, { freq: 240 + i * 8, vol: 0.22 + i * 0.03, delay: i * 0.14 }); },
    error() { tone(160, 0.15, { type: 'square', vol: 0.15 }); },
    sting() { tone(311, 0.6, { type: 'sawtooth', vol: 0.2 }); tone(330, 0.6, { type: 'sawtooth', vol: 0.2 }); noise(0.4, { filter: 'highpass', freq: 1500, vol: 0.25 }); },
    ring() { [0, 0.45, 1.8, 2.25].forEach(d => { tone(880, 0.35, { type: 'square', vol: 0.05, delay: d }); tone(1100, 0.35, { type: 'square', vol: 0.05, delay: d }); }); },
    // 바로 옆에서 들리는 숨소리 (문 앞에서 들이닥치기 직전, 또는 몰래 들어왔을 때)
    breath() { [0, 1.15].forEach(d => noise(0.8, { filter: 'bandpass', freq: 480, freqEnd: 900, q: 1.3, vol: 0.32, attack: 0.3, delay: d })); },
    alarm() { [0, 0.34, 0.68].forEach(d => { tone(880, 0.16, { type: 'square', vol: 0.07, delay: d }); tone(660, 0.12, { type: 'square', vol: 0.06, delay: d + 0.17 }); }); },
    hour() { tone(523, 1.1, { vol: 0.12 }); tone(1046, 0.6, { vol: 0.04 }); },
    yeah() { synth.chime(); },   // 승리 소리 파일이 없으면 차임으로 대신
  };
  const loopSynth = {
    light() {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = 120; o2.type = 'square'; o2.frequency.value = 60;
      g.gain.value = 0.025; o.connect(g); o2.connect(g); g.connect(master); o.start(); o2.start();
      return { stop() { try { o.stop(); o2.stop(); } catch (e) {} g.disconnect(); } };
    },
    ambient() {
      const s = ac.createBufferSource(); s.buffer = getNoise(); s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
      const g = ac.createGain(); g.gain.value = 0.07;
      s.connect(f).connect(g).connect(master); s.start();
      return { stop() { try { s.stop(); } catch (e) {} g.disconnect(); } };
    },
    // 시간이 갈수록, 문 앞에 누가 있을수록 커지는 낮은 웅웅거림 (setTension 으로 조절)
    drone() {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = 55;
      o2.type = 'triangle'; o2.frequency.value = 110.7;   // 살짝 어긋나게 해서 맥놀이가 생기도록
      f.type = 'lowpass'; f.frequency.value = 240;
      g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(master);
      o.start(); o2.start();
      droneGain = g; tensionV = -1;
      return { stop() { try { o.stop(); o2.stop(); } catch (e) {} g.disconnect(); droneGain = null; } };
    },
    musicbox() {
      // 오리지널 오르골 멜로디
      const notes = [523, 659, 784, 659, 587, 523, 494, 0, 440, 523, 659, 587, 523, 494, 440, 0,
        392, 440, 494, 523, 587, 523, 494, 440, 392, 0, 392, 0];
      let i = 0, next = ac.currentTime + 0.05;
      const id = setInterval(() => {
        while (next < ac.currentTime + 0.3) {
          const f = notes[i % notes.length];
          if (f) { const d = Math.max(0, next - ac.currentTime); tone(f, 0.45, { type: 'triangle', vol: 0.14, delay: d }); tone(f * 2, 0.25, { vol: 0.04, delay: d }); }
          next += 0.3; i++;
        }
      }, 100);
      return { stop() { clearInterval(id); } };
    },
  };

  // o.vol: 음량(0~1), o.pan: 좌우 위치(-1 왼쪽 ~ 1 오른쪽, 합성음에만 적용)
  // 파일 효과음은 게임이 좌우 방향을 줄 수 없어서, <키>_L / <키>_R 파일이 있으면 방향에 맞는 쪽을 씁니다
  function fileKey(key, pan) {
    if (pan && pan <= -0.3 && files[key + '_L']) return key + '_L';
    if (pan && pan >= 0.3 && files[key + '_R']) return key + '_R';
    return files[key] ? key : (files[key + '_L'] ? key + '_L' : (files[key + '_R'] ? key + '_R' : null));
  }
  // o.vol: 음량 배율,  o.pan: 방향(-1~1),  o.or: 이 소리의 파일도 합성음도 없을 때 대신 낼 소리
  function play(key, o = {}) {
    if (!ac) return;
    const fk = fileKey(key, o.pan);
    if (!fk && !synth[key] && o.or) return play(o.or, Object.assign({}, o, { or: null }));
    volMul = (o.vol == null ? 1 : o.vol) * (fk ? baseVol(fk) : (o.vol == null ? baseVol(key) : 1));
    if (DUCK_KEYS.has(key) && volMul >= 0.4) duckT = 1.6;
    if (fk) {
      const a = files[fk].cloneNode(), m = musicOf(fk); a.volume = Math.min(1, volMul); a.muted = muted;
      if (m && m.start) a.currentTime = m.start;     // 파일 앞의 무음을 건너뜀
      live.add(a); a.addEventListener('ended', () => live.delete(a));
      a.play().catch(() => {});
    } else if (synth[key]) {
      if (o.pan && ac.createStereoPanner) {
        const p = ac.createStereoPanner(); p.pan.value = o.pan; p.connect(bus);
        dest = p;
      }
      synth[key]();
      dest = bus;
    }
    volMul = 1;
  }
  function loop(key) {
    if (!ac || loops[key]) return;
    if (files[key]) startFileLoop(key);
    else if (loopSynth[key]) loops[key] = loopSynth[key]();
    else wantLoop.add(key);     // 음악 파일이 아직 로딩 중이면 오는 즉시 시작
  }
  function startFileLoop(key) {
    const a = files[key].cloneNode(), m = musicOf(key);
    a.loop = true; a.muted = muted; a.volume = Math.min(1, baseVol(key));
    if (m && m.start) a.currentTime = m.start;
    if (!paused) a.play().catch(() => {});
    loops[key] = { el: a, stop() { a.pause(); } };
  }
  function stopLoop(key) {
    wantLoop.delete(key);
    if (loops[key]) { loops[key].stop(); delete loops[key]; }
  }
  // 프레임마다 호출: 중요한 소리가 나는 동안 배경음악을 부드럽게 줄임
  function tick(dt) {
    const l = loops.bgm, m = musicOf('bgm');
    duckT = Math.max(0, duckT - dt);
    if (!l || !l.el || !m) return;
    const target = duckT > 0 ? (m.duck == null ? 1 : m.duck) : 1;
    duckV += (target - duckV) * Math.min(1, dt * 7);
    l.el.volume = Math.min(1, baseVol('bgm') * duckV);
  }
  // 반복음은 물론 이미 예약된 효과음(전화벨 등)까지 즉시 끊습니다
  // keepFiles: 재생 중인 파일 효과음(비명 등)은 끝까지 들리게 둡니다
  function stopAll(keepFiles) {
    wantLoop.clear();
    duckT = 0; duckV = 1;
    Object.keys(loops).forEach(stopLoop);
    if (!keepFiles) { live.forEach(a => a.pause()); live.clear(); }
    if (ac && bus) { bus.disconnect(); newBus(); }
  }
  function setMuted(v) {
    muted = !!v;
    if (master) master.gain.value = muted ? 0 : MASTER_VOL;
    live.forEach(a => { a.muted = muted; });
    Object.values(loops).forEach(l => { if (l.el) l.el.muted = muted; });
  }
  function suspend() {
    if (paused) return;
    paused = true;
    if (ac) ac.suspend();
    live.forEach(a => a.pause());
    Object.values(loops).forEach(l => { if (l.el) l.el.pause(); });
  }
  function resume() {
    if (!paused) return;
    paused = false;
    if (ac) ac.resume();
    live.forEach(a => a.play().catch(() => {}));
    Object.values(loops).forEach(l => { if (l.el) l.el.play().catch(() => {}); });
  }
  function setTension(x) {
    if (!droneGain) return;
    // 배경음악이 깔려 있으면 낮은 웅웅거림은 절반으로 (음악과 겹쳐 탁해지지 않게)
    const v = (0.012 + Math.max(0, Math.min(1, x)) * 0.13) * (loops.bgm ? 0.5 : 1);
    if (Math.abs(v - tensionV) < 0.004) return;
    tensionV = v;
    droneGain.gain.setTargetAtTime(v, ac.currentTime, 1.2);
  }

  return { init, preload, play, loop, stopLoop, stopAll, setMuted, suspend, resume, setTension, tick, KEYS, debugNodes: () => ({ ac, master, loops, files, live }) };
})();
