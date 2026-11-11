// =====================================================================
//  화면 효과 (후처리)
//  WebGL 셰이더는 쓸 수 없습니다. file:// 로 열면 이미지가 그려진 캔버스를 WebGL 에
//  올릴 때 SecurityError 가 납니다. 그래서 Canvas 2D 합성(drawImage + 블렌드 모드)만으로
//  같은 효과를 냅니다. 픽셀을 읽지 않으므로 file:// 에서도 안전합니다.
//
//  품질 단계: 2 전체 / 1 번짐·색 번짐 없음 / 0 곡면·주사선·입자까지 없음
//  CONFIG.graphics.quality 가 'auto' 면 프레임이 떨어질 때 자동으로 단계를 내립니다.
// =====================================================================
const Fx = (() => {
  const W = CONFIG.width, H = CONFIG.height;
  const LEVELS = { high: 2, medium: 1, low: 0 };
  const quality = CONFIG.graphics && CONFIG.graphics.quality;
  const auto = !(quality in LEVELS);
  let level = auto ? 2 : LEVELS[quality];
  let onLevelChange = null;

  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

  // ----- 해상도: 큰 화면에서는 더 선명하게 그립니다 -----
  const MAX_SCALE = [1, 1.5, 2];
  function pickScale(cssWidth) {
    const dpr = (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1;
    const k = Math.max(1, Math.min(MAX_SCALE[level], cssWidth * dpr / W));
    return Math.round(k * 4) / 4;
  }

  // ----- 느린 컴퓨터 자동 대응 -----
  // GPU 가속이 없으면 전체 효과는 몇 초에 한 장꼴로 느려서 처음부터 가볍게 시작합니다.
  function detectSoftware() {
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return /swiftshader|llvmpipe|software|basic render/i.test(name);
    } catch (e) { return false; }
  }
  function init() {
    if (auto && detectSoftware()) level = 0;
  }
  let acc = 0, frames = 0, slow = 0;
  function watch(dt) {
    if (!auto || level === 0 || G.paused || document.hidden || dt > 2) return;   // dt > 2: 절전 등으로 멈췄다 깨어남
    if (G.screen !== 'play' && G.screen !== 'title') return;
    acc += dt; frames++;
    if (acc < 2) return;
    const fps = frames / acc;
    acc = 0; frames = 0;
    slow = fps < 40 ? slow + 1 : 0;
    if (slow >= 2) { slow = 0; setLevel(level - 1); }
  }
  function setLevel(v) {
    level = Math.max(0, Math.min(2, v));
    if (onLevelChange) onLevelChange();
  }

  // ----- 미리 만들어 두는 층들 -----
  let vigCv = null;
  function vignette(c, alpha) {
    if (!vigCv) {
      vigCv = mkCanvas(640, 360);
      const x = vigCv.getContext('2d'), g = x.createRadialGradient(320, 180, 110, 320, 180, 400);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      x.fillStyle = g; x.fillRect(0, 0, 640, 360);
    }
    c.save(); c.globalAlpha = alpha; c.drawImage(vigCv, 0, 0, W, H); c.restore();
  }

  let scanCv = null, scanKey = '';
  function scanlines(c, alpha) {
    if (level < 1) return;
    const cw = G.canvas.width, ch = G.canvas.height, key = cw + 'x' + ch;
    if (scanKey !== key) {
      scanKey = key;
      scanCv = mkCanvas(cw, ch);
      const x = scanCv.getContext('2d'), k = cw / W;
      const period = Math.max(2, Math.round(3 * k)), thick = Math.max(1, Math.round(k));
      x.fillStyle = '#000';
      for (let y = 0; y < ch; y += period) x.fillRect(0, y, cw, thick);
    }
    c.save(); c.globalAlpha = alpha; c.drawImage(scanCv, 0, 0, W, H); c.restore();
  }

  let grainCv = null;
  function grainTile() {
    if (grainCv) return grainCv;
    const S = 256;
    grainCv = mkCanvas(S, S);
    const x = grainCv.getContext('2d'), id = x.createImageData(S, S), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 128 + (Math.random() - 0.5) * 110;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    x.putImageData(id, 0, 0);
    return grainCv;
  }
  // 고운 필름 입자. 매 프레임 위치만 바꿔 살아 있는 느낌을 줍니다.
  function grain(c, alpha) {
    if (level < 1 || alpha <= 0) return;
    const p = c.createPattern(grainTile(), 'repeat');
    const ox = Math.floor(Math.random() * 256), oy = Math.floor(Math.random() * 256);
    c.save();
    c.globalCompositeOperation = 'overlay';
    c.globalAlpha = alpha;
    c.fillStyle = p;
    c.translate(-ox, -oy);
    c.fillRect(ox, oy, W, H);
    c.restore();
  }

  // ----- 전체 조도와 노이즈 (CONFIG.graphics.darkness / noise) -----
  // 장면을 다 그린 뒤, 글자와 계기판을 그리기 전에 부릅니다.
  function mood(c) {
    const g = CONFIG.graphics || {};
    const d = Math.max(0, Math.min(1, g.darkness || 0)), n = Math.max(0, Math.min(1, g.noise || 0));
    if (d > 0) {
      c.fillStyle = `rgba(0,0,0,${d * 0.6})`; c.fillRect(0, 0, W, H);
      vignette(c, d * 0.6);
    }
    if (n > 0 && level >= 1) {
      // 어두운 곳에서도 보이는 굵은 노이즈 + 고운 입자
      c.save();
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = n * 0.085; c.imageSmoothingEnabled = false;
      c.drawImage(PH.noiseFrame(), Math.random() * 60, Math.random() * 40, 580, 320, 0, 0, W, H);
      c.restore();
      grain(c, n * 0.18);
    }
  }

  // ----- 밝은 곳이 번지는 효과 (전등, 모니터, 비상구 표시 등) -----
  let bloomCv = null, bloomX = null;
  function bloom(c, src, alpha) {
    if (level < 2) return;
    if (!bloomCv) { bloomCv = mkCanvas(320, 180); bloomX = bloomCv.getContext('2d'); }
    bloomX.globalCompositeOperation = 'copy';
    bloomX.filter = 'brightness(0.72) contrast(2.7) blur(5px)';
    bloomX.drawImage(src, 0, 0, 320, 180);
    bloomX.filter = 'none';
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = alpha;
    c.drawImage(bloomCv, 0, 0, W, H);
    c.restore();
  }

  // ----- 색 번짐: 빨강과 청록을 좌우로 살짝 어긋나게 겹침 -----
  let tintCv = null, tintX = null;
  function chroma(c, src, px, alpha) {
    if (level < 1) return;
    if (!tintCv) { tintCv = mkCanvas(640, 360); tintX = tintCv.getContext('2d'); }
    const layer = (color, dx) => {
      tintX.globalCompositeOperation = 'copy';
      tintX.drawImage(src, 0, 0, 640, 360);
      tintX.globalCompositeOperation = 'multiply';
      tintX.fillStyle = color; tintX.fillRect(0, 0, 640, 360);
      c.drawImage(tintCv, dx, 0, W, H);
    };
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = alpha;
    layer('#ff2a1e', px);
    layer('#12c8ff', -px);
    c.restore();
  }

  // ----- 화면 찢김: 가로 띠 몇 개를 옆으로 밀어 다시 그림 -----
  // 캔버스를 자기 자신에게 여러 번 그리면 매우 느리므로 작은 복사본을 한 번만 만들어 씁니다.
  let tearCv = null, tearX = null;
  function tear(c, src, amount, seed) {
    if (amount <= 0 || level < 1) return;
    if (!tearCv) { tearCv = mkCanvas(640, 360); tearX = tearCv.getContext('2d'); }
    tearX.globalCompositeOperation = 'copy';
    tearX.drawImage(src, 0, 0, 640, 360);
    const n = 4 + Math.floor(amount * 14);
    for (let i = 0; i < n; i++) {
      const y = hash(i, seed) * H, h = 4 + hash(i + 31, seed) * 34;
      const dx = (hash(i + 7, seed) - 0.5) * 220 * amount;
      c.drawImage(tearCv, 0, y / H * 360, 640, h / H * 360, dx, y, W, h);
    }
  }

  // ----- CCTV 화면 처리 -----
  // 인물까지 다 그린 뒤 색을 입혀야 인물과 배경이 한 화면처럼 어울립니다.
  let feed = null, fctx = null, feedK = 0;
  function feedBegin() {
    const k = Math.min(G.scale || 1, 1.5);
    if (!feed || feedK !== k) {
      feed = mkCanvas(Math.round(W * k), Math.round(H * k));
      fctx = feed.getContext('2d');
      feedK = k;
    }
    fctx.setTransform(k, 0, 0, k, 0, 0);
    fctx.globalCompositeOperation = 'source-over';
    fctx.globalAlpha = 1;
    fctx.fillStyle = '#000';
    fctx.fillRect(0, 0, W, H);
    return fctx;
  }
  function gradeCctv(f) {
    f.save();
    if (level >= 1) {   // 채도 낮추기
      f.globalCompositeOperation = 'saturation';
      f.fillStyle = 'rgba(120,120,120,0.45)';
      f.fillRect(0, 0, W, H);
    }
    f.globalCompositeOperation = 'multiply';   // 차가운 색조
    f.fillStyle = '#c3d6cb';
    f.fillRect(0, 0, W, H);
    f.globalCompositeOperation = 'screen';     // 어두운 부분을 살짝 띄움 (아날로그 느낌)
    f.fillStyle = '#0c1210';
    f.fillRect(0, 0, W, H);
    f.restore();
  }
  // 완성된 화면을 곡면 브라운관처럼 내보냄
  function feedPresent(c, o = {}) {
    const glitch = o.glitch || 0, frame = Math.floor(G.t * 24);
    const A = level >= 1 ? 14 : 0, N = level >= 1 ? 36 : 1;
    const fw = feed.width, fh = feed.height, sh = H / N;
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < N; i++) {
      const y = i * sh, t = (y + sh / 2 - H / 2) / (H / 2), dx = A * t * t;
      let off = 0;
      if (glitch > 0 && hash(i, frame) < glitch) off = (hash(i + 97, frame) - 0.5) * 130 * glitch;
      c.drawImage(feed, 0, y / H * fh, fw, sh / H * fh, dx + off, y, W - dx * 2, sh + 0.7);
    }
    if (glitch > 0.04) chroma(c, feed, 3 + glitch * 12, Math.min(0.3, glitch * 0.9));

    if (level >= 1) {
      // 위아래로 천천히 지나가는 밝은 띠
      const by = (G.t * 46) % (H + 240) - 120;
      const g = c.createLinearGradient(0, by, 0, by + 130);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.045)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, by, W, 130);
      // 가끔 나타나는 테이프 잡음 줄
      if (Math.sin(G.t * 0.9) + Math.sin(G.t * 0.37) > 1.72) {
        const ny = (G.t * 90) % H, f = PH.noiseFrame();
        c.save(); c.globalAlpha = 0.45;
        c.drawImage(f, 0, 40, f.width, 8, 0, ny, W, 7);
        c.restore();
      }
    }
    scanlines(c, 0.17);
    bezel(c);
  }

  let bezelCv = null;
  function bezel(c) {
    if (level < 1) return;
    if (!bezelCv) {
      bezelCv = mkCanvas(W, H);
      const x = bezelCv.getContext('2d');
      x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      x.globalCompositeOperation = 'destination-out';
      x.shadowColor = '#000'; x.shadowBlur = 26;
      rr(x, 12, 10, W - 24, H - 20, 46); x.fill();
      x.shadowBlur = 0;
      x.globalCompositeOperation = 'source-over';
      // 유리에 비친 희미한 빛
      const g = x.createLinearGradient(0, 0, W * 0.55, H * 0.55);
      g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(0.45, 'rgba(255,255,255,0.012)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    c.drawImage(bezelCv, 0, 0, W, H);
  }

  // 카메라 단말기를 올리고 내리는 장면
  function tablet(c, a) {
    const y = H * (1 - a);
    let g = c.createLinearGradient(0, y, 0, y + 80);
    g.addColorStop(0, '#26292e'); g.addColorStop(1, '#101114');
    c.fillStyle = g; rr(c, 22, y + 12, W - 44, H + 40, 26); c.fill();
    c.strokeStyle = '#3c4047'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#060807'; rr(c, 46, y + 42, W - 92, H, 14); c.fill();
    c.save(); rr(c, 46, y + 42, W - 92, H, 14); c.clip();
    PH.noise(c, 0.12 + a * 0.2);
    g = c.createRadialGradient(640, y + 340, 40, 640, y + 340, 620);
    g.addColorStop(0, `rgba(150,210,175,${0.05 + a * 0.14})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, y, W, H);
    c.restore();
    c.fillStyle = a > 0.5 ? THEME.phos : THEME.red;
    c.beginPath(); c.arc(W / 2, y + 27, 3.5, 0, 7); c.fill();
  }

  return {
    init, pickScale, watch, setLevel, level: () => level, setLevelListener: f => { onLevelChange = f; },
    vignette, scanlines, grain, mood, bloom, chroma, tear, feedBegin, gradeCctv, feedPresent, tablet, hash,
    feedCanvas: () => feed,
  };
})();
