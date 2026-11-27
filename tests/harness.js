// =====================================================================
//  헤드리스 하네스: 브라우저 없이 "실제 게임 코드"를 Node 에서 실행합니다.
//  index.html 의 <script> 순서 그대로 불러오므로 게임 소스를 고칠 필요가 없고,
//  새 스크립트를 추가해도 자동으로 따라옵니다.
// =====================================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

// 그리기 호출은 전부 무시하는 가짜 2D 컨텍스트
// o.fileUrl: index.html 을 더블클릭해 연 file:// 환경처럼 픽셀 읽기를 막습니다
function fakeCtx(o = {}) {
  return new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'getImageData' && o.fileUrl) {
        return () => { throw new Error('SecurityError: The canvas has been tainted by cross-origin data.'); };
      }
      if (k === 'createImageData' || k === 'getImageData') {
        return (...a) => {
          const w = a.length === 2 ? a[0] : a[2], h = a.length === 2 ? a[1] : a[3];
          return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
        };
      }
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'measureText') return s => ({ width: String(s).length * 10 });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

function fakeElement(o) {
  const listeners = {};
  return {
    width: 1280, height: 720, style: {}, listeners,
    getContext: () => fakeCtx(o),
    addEventListener(k, f) { (listeners[k] = listeners[k] || []).push(f); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  };
}

// 소리 동작을 시험할 때 쓰는 가짜 오디오 (o.fakeAudio)
function fakeAudioEnv() {
  const elements = [];
  class FakeAudio {
    constructor() { this.listeners = {}; this.volume = 1; this.muted = false; this.loop = false; this.paused = true; this.playCount = 0; elements.push(this); }
    addEventListener(k, f) { (this.listeners[k] = this.listeners[k] || []).push(f); }
    fire(k) { (this.listeners[k] || []).forEach(f => f()); }
    set src(v) { this._src = v; }
    get src() { return this._src; }
    cloneNode() { const a = new FakeAudio(); a._src = this._src; a.isClone = true; return a; }
    play() { this.paused = false; this.playCount++; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({
    gain: param(), frequency: param(), Q: param(), pan: param(), type: '', buffer: null, loop: false,
    connect(x) { return x; }, disconnect() {}, start() {}, stop() {},
  });
  class FakeAudioContext {
    constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 100; this.destination = node(); }
    createGain() { return node(); }
    createDynamicsCompressor() { return node(); }
    createOscillator() { return node(); }
    createBiquadFilter() { return node(); }
    createBufferSource() { return node(); }
    createStereoPanner() { return node(); }
    createBuffer(c, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() { this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
  }
  return { FakeAudio, FakeAudioContext, elements };
}

// index.html 의 스크립트를 한 번만 컴파일해 재사용 (시뮬레이션은 수천 번 부팅함)
let compiled = null;
function loadScripts() {
  if (compiled) return compiled;
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
  compiled = srcs.map(src => new vm.Script(fs.readFileSync(path.join(ROOT, src), 'utf8'), { filename: src }));
  return compiled;
}

// 재현 가능한 난수 (mulberry32)
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 게임 한 벌을 새로 띄웁니다.
 * @param {object} o
 * @param {number} [o.seed]   난수 시드
 * @param {string} [o.search] location.search (예: '?debug')
 * @param {boolean} [o.fileUrl] file:// 로 연 것처럼 캔버스 픽셀 읽기를 막음
 * @param {(ctx:any)=>void} [o.beforeInit] 설정 파일 로드 직후 값을 바꾸고 싶을 때
 */
function boot(o = {}) {
  const winListeners = {};
  const docListeners = {};
  const storage = new Map();
  const canvas = fakeElement(o);
  const sandbox = {
    console, performance: { now: () => 0 },
    setInterval: () => 0, clearInterval: () => {}, setTimeout: () => 0, clearTimeout: () => {},
    requestAnimationFrame: f => { sandbox.__nextFrame = f; return 0; },
    innerWidth: 1280, innerHeight: 720,
    addEventListener(k, f) { (winListeners[k] = winListeners[k] || []).push(f); },
    location: { search: o.search || '', href: 'http://localhost/' },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    document: {
      hidden: false, title: '', fullscreenElement: null,
      documentElement: { requestFullscreen: () => Promise.resolve() },
      exitFullscreen: () => Promise.resolve(),
      getElementById: () => canvas,
      createElement: () => fakeElement(o),
      addEventListener(k, f) { (docListeners[k] = docListeners[k] || []).push(f); },
    },
    Image: class { set src(_) {} },
    Audio: class { addEventListener() {} set src(_) {} },
  };
  const audioEnv = o.fakeAudio ? fakeAudioEnv() : null;
  if (audioEnv) { sandbox.Audio = audioEnv.FakeAudio; sandbox.AudioContext = audioEnv.FakeAudioContext; }
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  if (o.storage) for (const k in o.storage) storage.set(k, o.storage[k]);
  vm.runInContext(`Math.random = __rng;`, Object.assign(ctx, { __rng: seededRandom(o.seed == null ? 1 : o.seed) }));

  loadScripts().forEach((script, i) => {
    script.runInContext(ctx);
    if (i === 0 && o.beforeInit) o.beforeInit(vm.runInContext('({CONFIG, MONSTERS, NIGHTS, EXHIBITION_NIGHT, EASY_NIGHT})', ctx));
  });

  // const 로 선언된 전역은 컨텍스트 프로퍼티로 안 보여서 스크립트로 꺼냅니다
  const api = vm.runInContext('({ G, Game, AI, Power, Office, Camera, Sfx, UI, Save, PH, Fx, CONFIG, MONSTERS, NIGHTS, ROOMS })', ctx);

  const fire = (table, kind, ev) => (table[kind] || []).forEach(f => f(ev));
  return {
    ...api,
    canvas, storage, sandbox, audioEnv,
    /** 게임 시간을 진행합니다 */
    step(seconds, dt = 1 / 30) {
      const n = Math.round(seconds / dt);
      for (let i = 0; i < n; i++) api.Game._update(dt);
    },
    key(code, key, extra = {}) {
      const ev = { code, key: key === undefined ? code : key, repeat: false, preventDefault() {}, ...extra };
      fire(winListeners, 'keydown', ev);
      fire(winListeners, 'keyup', ev);
    },
    keyDown(code, key) { fire(winListeners, 'keydown', { code, key: key === undefined ? code : key, repeat: false, preventDefault() {} }); },
    mouseMove(x, y) { (canvas.listeners.mousemove || []).concat(canvas.listeners.pointermove || []).forEach(f => f({ clientX: x, clientY: y, pointerType: 'mouse' })); },
    click(x, y) { (canvas.listeners.mousedown || []).concat(canvas.listeners.pointerdown || []).forEach(f => f({ clientX: x, clientY: y, pointerType: 'mouse', preventDefault() {} })); },
    fireWindow(kind, ev = {}) { fire(winListeners, kind, ev); },
    fireDocument(kind, ev = {}) { fire(docListeners, kind, ev); },
    /** 인트로를 건너뛰고 바로 플레이 상태로 */
    startPlay(night = 1, ai, opts) {
      api.Game.startNight(night, ai, opts);
      api.G.introT = 99;
      api.Game._update(1 / 60);
      return api.G.S;
    },
  };
}

module.exports = { boot, ROOT, seededRandom };
