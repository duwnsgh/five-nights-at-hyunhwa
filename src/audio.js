// =====================================================================
//  사운드
//  assets/sfx/<키>.mp3 파일이 있으면 그 파일을, 없으면 코드로 합성한 임시 효과음을 씁니다.
// =====================================================================
const Sfx = (() => {
  const KEYS = ['door', 'light', 'cam_switch', 'cam_up', 'step', 'scream', 'chime', 'knock', 'powerdown',
    'musicbox', 'laugh', 'clatter', 'run', 'ambient', 'error', 'sting', 'ring'];
  let ac = null, master = null, noiseBuf = null, volMul = 1;
  const files = {}, loops = {};

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.7; master.connect(ac.destination);
    } catch (e) { ac = null; }
    KEYS.forEach(k => {
      const a = new Audio();
      a.preload = 'auto';
      a.addEventListener('canplaythrough', () => { files[k] = a; }, { once: true });
      a.addEventListener('error', () => {});
      a.src = 'assets/sfx/' + k + '.mp3';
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
    osc.connect(g).connect(master); osc.start(t); osc.stop(t + a + dur + 0.05);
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
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + a + dur + 0.05);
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
    run() { for (let i = 0; i < 10; i++) noise(0.08, { freq: 260, vol: 0.55, delay: i * 0.14 }); },
    error() { tone(160, 0.15, { type: 'square', vol: 0.15 }); },
    sting() { tone(311, 0.6, { type: 'sawtooth', vol: 0.2 }); tone(330, 0.6, { type: 'sawtooth', vol: 0.2 }); noise(0.4, { filter: 'highpass', freq: 1500, vol: 0.25 }); },
    ring() { [0, 0.45, 1.8, 2.25].forEach(d => { tone(880, 0.35, { type: 'square', vol: 0.05, delay: d }); tone(1100, 0.35, { type: 'square', vol: 0.05, delay: d }); }); },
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

  function play(key, o = {}) {
    if (!ac) return;
    volMul = o.vol == null ? 1 : o.vol;
    if (files[key]) {
      const a = files[key].cloneNode(); a.volume = Math.min(1, volMul); a.play().catch(() => {});
    } else if (synth[key]) synth[key]();
    volMul = 1;
  }
  function loop(key) {
    if (!ac || loops[key]) return;
    if (files[key]) {
      const a = files[key].cloneNode(); a.loop = true; a.play().catch(() => {});
      loops[key] = { stop() { a.pause(); } };
    } else if (loopSynth[key]) loops[key] = loopSynth[key]();
  }
  function stopLoop(key) { if (loops[key]) { loops[key].stop(); delete loops[key]; } }
  function stopAll() { Object.keys(loops).forEach(stopLoop); }

  return { init, play, loop, stopLoop, stopAll, KEYS };
})();
