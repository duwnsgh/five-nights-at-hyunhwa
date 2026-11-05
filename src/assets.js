// =====================================================================
//  이미지 로더 + 코드로 그리는 그래픽
//  assets/img/<키>.png 파일이 있으면 그 이미지를, 없으면 코드로 그린 그림을 씁니다.
// =====================================================================

// ---------- 공용 그리기 헬퍼 ----------
function T(c, s, x, y, o = {}) {
  c.font = `${o.bold ? 'bold ' : ''}${o.size || 20}px ${o.mono ? '"Consolas","Courier New",monospace' : CONFIG.font}`;
  c.fillStyle = o.color || '#fff';
  c.textAlign = o.align || 'left';
  c.textBaseline = o.base || 'alphabetic';
  c.fillText(s, x, y);
}
function wrapText(c, s, maxW, size) {
  c.font = `${size}px ${CONFIG.font}`;
  const lines = []; let cur = '';
  for (const ch of s) {
    if (c.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; }
    else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function shade(hex, amt) {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function hit(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }

// ---------- 이미지 로더 ----------
const Assets = (() => {
  const recs = {};
  function keyList() {
    const k = [
      'ui/title',
      'office/office', 'office/light_left', 'office/light_right',
      'office/door_left', 'office/door_right',
      'office/m1_left', 'office/m2_right', 'office/m4_powerout',
    ];
    for (const r in ROOMS) if (!ROOMS[r].audioOnly) k.push('cam/' + r);
    for (const id in MONSTERS) {
      k.push('jumpscare/' + id);
      if (MONSTERS[id].sprite) k.push(MONSTERS[id].sprite.file);
      MONSTERS[id].camRooms.forEach(r => k.push(`cam/${r}_${id}`));
    }
    for (let s = 0; s < 4; s++) k.push('cam/cove_m3_' + s);
    k.push('cam/westHall_m3_run');
    return k;
  }
  function load() {
    keyList().forEach(key => {
      const img = new Image();
      const rec = { img, ok: false };
      img.onload = () => { rec.ok = true; };
      img.onerror = () => {};
      img.src = 'assets/img/' + key + '.png';
      recs[key] = rec;
    });
  }
  // 배경 포스터 (assets/img/posters/p1.jpg ~ p4.jpg) - 로드되면 배경을 다시 그림
  const POSTER_COUNT = 4, posters = [];
  function loadPosters() {
    for (let i = 1; i <= POSTER_COUNT; i++) {
      const img = new Image(), rec = { img, ok: false };
      img.onload = () => { rec.ok = true; PH.clearCache(); };
      img.onerror = () => {};
      img.src = `assets/img/posters/p${i}.jpg`;
      posters.push(rec);
    }
  }
  function poster(i) { const r = posters[((i % POSTER_COUNT) + POSTER_COUNT) % POSTER_COUNT]; return r && r.ok ? r.img : null; }
  function get(key) { const r = recs[key]; return r && r.ok ? r.img : null; }
  function loaded() { return Object.keys(recs).filter(k => recs[k].ok); }
  return { load: () => { load(); loadPosters(); }, get, keyList, loaded, poster };
})();

// =====================================================================
//  그래픽
// =====================================================================
const PH = (() => {
  const CAM_FILTER = 'brightness(0.68) contrast(1.15) saturate(0.7) sepia(0.18)';
  const LIT_FILTER = 'brightness(0.92) contrast(1.1) sepia(0.28)';

  // ----- 랜덤 / 기하 -----
  function rng(str) {
    let s = 7; for (const ch of str) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  // 원근 방: bw = 뒷벽 사각형, 앞면 = (0,0)~(W,H).  u: 0=앞 1=뒤
  function Room(bw, W, H, zMax) {
    const P = u => { const z = 1 + (zMax - 1) * u; return (1 / z - 1 / zMax) / (1 - 1 / zMax); };
    const sc = p => lerp(bw.h / H, 1, p);
    return {
      bw, W, H, P,
      floor(w, u) { const p = P(u); return [lerp(bw.x + w * bw.w, w * W, p), lerp(bw.y + bw.h, H, p), sc(p)]; },
      ceil(w, u) { const p = P(u); return [lerp(bw.x + w * bw.w, w * W, p), lerp(bw.y, 0, p), sc(p)]; },
      left(v, u) { const p = P(u); return [lerp(bw.x, 0, p), lerp(bw.y + v * bw.h, v * H, p), sc(p)]; },
      right(v, u) { const p = P(u); return [lerp(bw.x + bw.w, W, p), lerp(bw.y + v * bw.h, v * H, p), sc(p)]; },
      back(w, v) { return [bw.x + w * bw.w, bw.y + v * bw.h, bw.h / H]; },
    };
  }
  function poly(c, pts, fill) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
  }
  const quad = (fn, a0, a1, u0, u1) => [fn(a0, u0), fn(a1, u0), fn(a1, u1), fn(a0, u1)];
  const up = (p, h) => [p[0], p[1] - h * p[2], p[2]];
  function checker(c, fn, cols, rows, A, B, a0 = 0, a1 = 1, u0 = 0, u1 = 1) {
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      poly(c, quad(fn, lerp(a0, a1, j / cols), lerp(a0, a1, (j + 1) / cols), lerp(u0, u1, i / rows), lerp(u0, u1, (i + 1) / rows)), (i + j) % 2 ? A : B);
    }
  }
  function wallBand(c, R, v0, v1, cols, rowsDepth, A, B) {
    checker(c, R.left, cols, rowsDepth, A, B, v0, v1);
    checker(c, R.right, cols, rowsDepth, A, B, v0, v1);
    const bw = R.bw, n = Math.max(4, Math.round(bw.w / (bw.h * (v1 - v0) / cols)));
    for (let i = 0; i < cols; i++) for (let j = 0; j < n; j++) {
      c.fillStyle = (i + j) % 2 ? A : B;
      c.fillRect(bw.x + bw.w * j / n, bw.y + bw.h * lerp(v0, v1, i / cols), bw.w / n + 0.5, bw.h * (v1 - v0) / cols + 0.5);
    }
  }
  // 기본 방 껍데기
  function shell(c, R, pal, o = {}) {
    const { bw, W, H } = R;
    c.fillStyle = '#050506'; c.fillRect(0, 0, W, H);
    poly(c, quad(R.ceil, 0, 1, 0, 1), pal.ceil);
    checker(c, R.ceil, 8, o.ceilRows || 6, pal.ceil, shade(pal.ceil, -0.25));
    poly(c, quad(R.left, 0, 1, 0, 1), pal.wall);
    poly(c, quad(R.right, 0, 1, 0, 1), pal.wall);
    c.fillStyle = pal.backWall || pal.wall; c.fillRect(bw.x, bw.y, bw.w, bw.h);
    if (pal.tileA) {
      wallBand(c, R, 0.64, 1, 3, o.bandRows || 8, pal.tileA, pal.tileB);
      poly(c, quad(R.left, 0.6, 0.64, 0, 1), pal.stripe); poly(c, quad(R.right, 0.6, 0.64, 0, 1), pal.stripe);
      c.fillStyle = pal.stripe; c.fillRect(bw.x, bw.y + bw.h * 0.6, bw.w, bw.h * 0.04);
    }
    checker(c, R.floor, o.floorCols || 12, o.floorRows || 9, pal.floorA, pal.floorB);
    // 모서리 그림자
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 3;
    c.strokeRect(bw.x, bw.y, bw.w, bw.h);
  }
  function lightPool(c, W, H, x, y, r, dark, warm = 'rgba(255,214,150,0.16)') {
    c.save();
    c.globalCompositeOperation = 'screen';
    let g = c.createRadialGradient(x, y, 0, x, y, r * 0.7);
    g.addColorStop(0, warm); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.restore();
    g = c.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${dark})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  function grime(c, rnd, W, H, n) {
    for (let i = 0; i < n; i++) {
      const x = rnd() * W, y = rnd() * H, r = 20 + rnd() * 140;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(25,18,8,${0.05 + rnd() * 0.16})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < n / 2; i++) {
      const x = rnd() * W, y = rnd() * H * 0.6, len = 30 + rnd() * 160;
      const g = c.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, `rgba(30,20,10,${0.12 + rnd() * 0.2})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x, y, 2 + rnd() * 4, len);
    }
  }
  function grain(c, W, H, amt) {
    const id = c.getImageData(0, 0, W, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * amt;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    c.putImageData(id, 0, 0);
  }
  function vignetteOn(c, W, H, a) {
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  function framedPoster(c, x, y, w, h, bg, draw) {
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x + 6, y + 8, w, h);
    c.fillStyle = '#d8d0bc'; c.fillRect(x - 5, y - 5, w + 10, h + 10);
    c.fillStyle = bg; c.fillRect(x, y, w, h);
    if (draw) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); draw(c, x, y, w, h); c.restore(); }
    c.fillStyle = 'rgba(220,210,180,0.7)'; c.fillRect(x + w / 2 - 14, y - 10, 28, 12);
  }
  function star(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    c.closePath(); c.fill();
  }
  function kidDrawing(c, x, y, w, h, rnd) {
    c.fillStyle = '#e8e2d2'; c.fillRect(x, y, w, h);
    const cols = ['#c33', '#36c', '#3a3', '#e90', '#a3c'];
    c.lineWidth = 3; c.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const cx = x + w * (0.3 + k * 0.4), cy = y + h * 0.45, r = w * 0.14;
      c.strokeStyle = cols[Math.floor(rnd() * cols.length)];
      c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
      c.beginPath(); c.moveTo(cx, cy + r); c.lineTo(cx, cy + r * 2.4); c.moveTo(cx - r, cy + r * 1.6); c.lineTo(cx + r, cy + r * 1.6); c.stroke();
      c.fillStyle = '#222'; c.fillRect(cx - r * 0.4, cy - r * 0.2, 3, 3); c.fillRect(cx + r * 0.3, cy - r * 0.2, 3, 3);
    }
    c.strokeStyle = '#eb0'; c.beginPath(); c.arc(x + w * 0.85, y + h * 0.15, w * 0.08, 0, 7); c.stroke();
  }
  function sidePoster(c, fn, v0, v1, u0, u1, col, img, isLeft) {
    poly(c, quad(fn, v0 - 0.015, v1 + 0.015, u0 - 0.01, u1 + 0.01), '#cfc6b0');
    if (!img) {
      poly(c, quad(fn, v0, v1, u0, u1), col);
      poly(c, quad(fn, v0 + (v1 - v0) * 0.55, v0 + (v1 - v0) * 0.7, u0 + 0.01, u1 - 0.01), 'rgba(255,255,255,0.25)');
      return;
    }
    // 원근 벽에 사진 붙이기: 세로 띠로 잘라서 그림
    const N = 40;
    c.save(); c.filter = 'brightness(0.85) saturate(0.85) sepia(0.15)';
    for (let i = 0; i < N; i++) {
      const ua = lerp(u0, u1, i / N), ub = lerp(u0, u1, (i + 1) / N);
      const a = fn(v0, ua), b = fn(v1, ua), d = fn(v0, ub), e = fn(v1, ub);
      const x0 = Math.min(a[0], d[0]), x1 = Math.max(a[0], d[0]);
      const yTop = (a[1] + d[1]) / 2, yBot = (b[1] + e[1]) / 2;
      const col = isLeft ? i / N : 1 - (i + 1) / N;
      c.drawImage(img, col * img.width, 0, img.width / N, img.height, x0, yTop, Math.max(1, x1 - x0 + 0.6), yBot - yTop);
    }
    c.restore();
  }
  // 액자 포스터 (사진을 꽉 채우게 잘라서)
  function photoPoster(c, x, y, w, h, img, fallback) {
    framedPoster(c, x, y, w, h, fallback || '#333', img ? (c, x, y, w, h) => {
      const s = Math.max(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s;
      c.filter = 'brightness(0.88) saturate(0.85) sepia(0.12)';
      c.drawImage(img, x + (w - dw) / 2, y + (h - dh) * 0.2, dw, dh);
      c.filter = 'none';
      const g = c.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
      c.fillStyle = g; c.fillRect(x, y, w, h);
    } : null);
  }
  function balloons(c, rnd, list) {
    for (const [x, y, col] of list) {
      c.strokeStyle = 'rgba(200,200,200,0.4)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, y + 30); c.quadraticCurveTo(x + (rnd() - 0.5) * 30, y + 80, x + (rnd() - 0.5) * 20, y + 140); c.stroke();
      const g = c.createRadialGradient(x - 8, y - 10, 2, x, y, 30);
      g.addColorStop(0, shade(col, 0.5)); g.addColorStop(1, shade(col, -0.3));
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, 24, 30, 0, 0, 7); c.fill();
      c.fillStyle = shade(col, -0.3); c.beginPath(); c.moveTo(x - 4, y + 30); c.lineTo(x + 4, y + 30); c.lineTo(x, y + 36); c.fill();
    }
  }
  function clearCache() {
    officeCache = null;
    for (const k in camCache) delete camCache[k];
    for (const k in litCache) delete litCache[k];
  }

  // ----- 노이즈 -----
  const nc = mkCanvas(320, 180), nctx = nc.getContext('2d'), nimg = nctx.createImageData(320, 180);
  function tickNoise() {
    const d = nimg.data;
    for (let i = 0; i < d.length; i += 4) { const v = (Math.random() * 255) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    nctx.putImageData(nimg, 0, 0);
  }
  function noise(c, a) {
    if (a <= 0) return;
    c.save(); c.globalAlpha = Math.min(1, a); c.imageSmoothingEnabled = false;
    c.drawImage(nc, 0, 0, 1280, 720); c.restore();
  }
  function vignette(c) { vignetteOn(c, 1280, 720, 0.75); }

  // =================================================================
  //  캐릭터
  // =================================================================
  const spriteCache = {};
  function spriteImg(id) {
    const d = MONSTERS[id].sprite;
    if (!d) return null;
    const img = Assets.get(d.file);
    if (!img) return null;
    if (!d.bust) return img;
    if (spriteCache[id]) return spriteCache[id];
    const cv = mkCanvas(img.width, img.height), c = cv.getContext('2d');
    c.drawImage(img, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    const g = c.createLinearGradient(0, img.height * 0.5, 0, img.height);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = g; c.fillRect(0, 0, img.width, img.height);
    spriteCache[id] = cv; return cv;
  }
  function drawMonster(c, id, x, y, s, o = {}) {
    const img = spriteImg(id);
    if (!img) return drawSilhouette(c, id, x, y, s, o);
    const d = MONSTERS[id].sprite, h = d.h, w = h * img.width / img.height, top = -(d.bottom || 0) - h;
    c.save(); c.translate(x, y); c.scale(s, s);
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (!d.bust && !o.dark) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.45);
      g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, w * 0.45, 18, 0, 0, 7); c.fill();
    }
    c.filter = o.dark ? 'brightness(0.09) saturate(0)' : (o.filter || 'none');
    c.drawImage(img, -w / 2, top, w, h);
    c.filter = 'none';
    if ((o.dark || o.glow) && d.eyes) {
      c.shadowColor = '#fff'; c.shadowBlur = 16; c.fillStyle = '#fff';
      for (const e of d.eyes) { c.beginPath(); c.arc(-w / 2 + e[0] / img.width * w, top + e[1] / img.height * h, 4.5, 0, 7); c.fill(); }
      c.shadowBlur = 0;
    }
    if (o.label) T(c, MONSTERS[id].name, 0, 36, { size: 24, bold: true, align: 'center' });
    c.restore();
  }
  // 이미지가 없을 때 쓰는 단순 실루엣
  function drawSilhouette(c, id, x, y, s, o = {}) {
    const col = MONSTERS[id].color, dark = !!o.dark;
    const body = dark ? '#0d0d10' : col, deep = dark ? '#09090b' : shade(col, -0.45);
    c.save(); c.translate(x, y); c.scale(s, s);
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    c.fillStyle = deep; c.fillRect(-42, -60, 30, 60); c.fillRect(12, -60, 30, 60);
    c.fillStyle = body; rr(c, -55, -235, 110, 185, 32); c.fill();
    c.fillStyle = deep; rr(c, -82, -222, 26, 130, 12); c.fill(); rr(c, 56, -222, 26, 130, 12); c.fill();
    c.fillStyle = body; c.beginPath(); c.arc(0, -290, 62, 0, 7); c.fill();
    c.fillStyle = dark ? '#fff' : '#f2f2f2';
    c.beginPath(); c.arc(-22, -298, dark ? 7 : 14, 0, 7); c.arc(22, -298, dark ? 7 : 14, 0, 7); c.fill();
    if (o.label) T(c, MONSTERS[id].name, 0, 34, { size: 24, bold: true, align: 'center' });
    c.restore();
  }

  // =================================================================
  //  사무실
  // =================================================================
  let officeCache = null;
  function officeBase() {
    if (officeCache) return officeCache;
    const W = 1600, H = 720, cv = mkCanvas(W, H), c = cv.getContext('2d'), rnd = rng('office');
    // 벽
    let g = c.createLinearGradient(0, 0, 0, 560);
    g.addColorStop(0, '#15191f'); g.addColorStop(1, '#232a31');
    c.fillStyle = g; c.fillRect(0, 0, W, 560);
    // 벽 패널 줄
    c.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 0; x < W; x += 80) c.fillRect(x, 60, 3, 360);
    // 타일 띠
    for (let y = 424; y < 560; y += 17) for (let x = 0; x < W; x += 17) {
      c.fillStyle = ((x + y) / 17) % 2 ? '#1b2a33' : '#0d1418'; c.fillRect(x, y, 17, 17);
    }
    c.fillStyle = '#6b1d1d'; c.fillRect(0, 414, W, 10);
    // 천장 + 파이프
    c.fillStyle = '#08090b'; c.fillRect(0, 0, W, 62);
    for (const [py, pr, col] of [[30, 13, '#2a2e33'], [50, 8, '#33302a']]) {
      g = c.createLinearGradient(0, py - pr, 0, py + pr);
      g.addColorStop(0, shade(col, 0.4)); g.addColorStop(0.5, col); g.addColorStop(1, '#050505');
      c.fillStyle = g; c.fillRect(0, py - pr, W, pr * 2);
      for (let x = 120; x < W; x += 260) { c.fillStyle = '#111'; c.fillRect(x, py - pr - 3, 10, pr * 2 + 6); }
    }
    c.strokeStyle = '#0a0a0a'; c.lineWidth = 3;
    for (let i = 0; i < 5; i++) { const x = 300 + i * 260; c.beginPath(); c.moveTo(x, 62); c.quadraticCurveTo(x + 60, 120 + rnd() * 40, x + 130, 62); c.stroke(); }
    // 바닥 (원근 체커)
    const back = 560, vx = 800;
    for (let i = 0; i < 7; i++) {
      const p0 = i / 7, p1 = (i + 1) / 7, e0 = p0 * p0, e1 = p1 * p1;
      const y0 = lerp(back, H, e0), y1 = lerp(back, H, e1), s0 = lerp(1, 2.6, e0), s1 = lerp(1, 2.6, e1);
      for (let j = -8; j < 28; j++) {
        const xa = j * 70, xb = (j + 1) * 70;
        poly(c, [[vx + (xa - vx) * s0, y0], [vx + (xb - vx) * s0, y0], [vx + (xb - vx) * s1, y1], [vx + (xa - vx) * s1, y1]], (i + j) % 2 ? '#22201d' : '#3b3833');
      }
    }
    c.fillStyle = '#0c0c0c'; c.fillRect(0, back - 4, W, 6);
    // 문틀
    for (const side of ['left', 'right']) {
      const D = CONFIG.doors[side];
      g = c.createLinearGradient(D.x - 26, 0, D.x + D.w + 26, 0);
      g.addColorStop(0, '#2a2d33'); g.addColorStop(0.5, '#4a4e57'); g.addColorStop(1, '#2a2d33');
      c.fillStyle = g; c.fillRect(D.x - 26, D.y - 26, D.w + 52, D.h + 26);
      for (let y = D.y - 26; y < D.y + D.h; y += 22) {
        c.fillStyle = ((y / 22) | 0) % 2 ? '#d8b020' : '#151515';
        c.fillRect(D.x - 22, y, 12, 22); c.fillRect(D.x + D.w + 10, y, 12, 22);
      }
      c.fillStyle = '#020202'; c.fillRect(D.x, D.y, D.w, D.h);
      c.fillStyle = '#777';
      for (const bx of [D.x - 18, D.x + D.w + 14]) for (const by of [D.y - 16, D.y + D.h / 2, D.y + D.h - 20]) { c.beginPath(); c.arc(bx + 2, by, 3, 0, 7); c.fill(); }
      // 버튼 패널
      const px = side === 'left' ? 48 : 1468;
      g = c.createLinearGradient(px, 0, px + 84, 0);
      g.addColorStop(0, '#3b3f46'); g.addColorStop(1, '#23262b');
      c.fillStyle = g; rr(c, px, 280, 84, 178, 6); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#888';
      for (const [sx, sy] of [[8, 8], [76, 8], [8, 170], [76, 170]]) { c.beginPath(); c.arc(px + sx, 280 + sy, 3, 0, 7); c.fill(); }
    }
    // 포스터
    // 포스터 (images/poster 의 사진들)
    photoPoster(c, 430, 96, 150, 250, Assets.poster(0), '#3a1f2f');
    photoPoster(c, 640, 110, 140, 190, Assets.poster(2), '#2a3a5a');
    photoPoster(c, 935, 104, 100, 184, Assets.poster(3), '#1d3a33');
    photoPoster(c, 1062, 120, 130, 137, Assets.poster(1), '#5a2a2a');
    // 아이들 그림
    for (let i = 0; i < 2; i++) {
      const x = 800 + (rnd() - 0.5) * 10, y = 112 + i * 100 + (rnd() - 0.5) * 10;
      c.save(); c.translate(x + 45, y + 40); c.rotate((rnd() - 0.5) * 0.12);
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(-41, -34, 90, 80);
      kidDrawing(c, -45, -40, 90, 80, rnd);
      c.fillStyle = 'rgba(230,220,190,0.75)'; c.fillRect(-12, -46, 24, 10);
      c.restore();
    }
    // 책상
    g = c.createLinearGradient(0, 458, 0, 640);
    g.addColorStop(0, '#4a3828'); g.addColorStop(1, '#22180f');
    c.fillStyle = g; c.fillRect(545, 482, 510, 158);
    c.fillStyle = 'rgba(0,0,0,0.3)'; for (let x = 560; x < 1050; x += 60) c.fillRect(x, 490, 2, 140);
    poly(c, [[505, 486], [1095, 486], [1065, 452], [535, 452]], '#5a4532');
    c.fillStyle = '#2b2016'; c.fillRect(505, 486, 590, 10);
    // 모니터 2대 (CRT)
    for (const [mx, mw] of [[590, 170], [772, 92]]) {
      const mh = mw * 0.75, my = 455 - mh;
      g = c.createLinearGradient(mx, my, mx, my + mh);
      g.addColorStop(0, '#3a3a36'); g.addColorStop(1, '#1d1d1b');
      c.fillStyle = g; rr(c, mx, my, mw, mh, 10); c.fill();
      c.fillStyle = '#0b1a10'; rr(c, mx + 12, my + 10, mw - 24, mh - 26, 8); c.fill();
      const sg = c.createRadialGradient(mx + mw / 2, my + mh / 2, 5, mx + mw / 2, my + mh / 2, mw * 0.6);
      sg.addColorStop(0, 'rgba(90,255,140,0.35)'); sg.addColorStop(1, 'rgba(20,80,40,0.1)');
      c.fillStyle = sg; rr(c, mx + 12, my + 10, mw - 24, mh - 26, 8); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = my + 12; y < my + mh - 16; y += 4) c.fillRect(mx + 12, y, mw - 24, 1);
      c.fillStyle = '#7dffa8'; c.font = '11px Consolas, monospace'; c.textAlign = 'left';
      c.fillText('> CAM SYS', mx + 22, my + 30); c.fillText('> PWR OK', mx + 22, my + 44);
    }
    // 키보드, 서류, 컵, 인형
    poly(c, [[640, 476], [800, 476], [790, 462], [650, 462]], '#2a2a28');
    c.save(); c.translate(560, 470); c.rotate(-0.15); c.fillStyle = '#d6cfbe'; c.fillRect(0, -12, 70, 26); c.fillStyle = '#bdb6a5'; c.fillRect(6, -8, 50, 2); c.fillRect(6, -2, 44, 2); c.restore();
    c.save(); c.translate(950, 468); c.rotate(0.1); c.fillStyle = '#e2dccb'; c.fillRect(0, -10, 60, 22); c.restore();
    c.fillStyle = '#c33'; rr(c, 1000, 418, 26, 44, 4); c.fill(); c.fillStyle = '#eee'; c.fillRect(1000, 430, 26, 10);
    c.strokeStyle = '#ddd'; c.lineWidth = 3; c.beginPath(); c.moveTo(1015, 418); c.lineTo(1022, 396); c.stroke();
    c.fillStyle = '#ddd5c5'; rr(c, 1040, 436, 22, 24, 3); c.fill();
    c.strokeStyle = '#ddd5c5'; c.beginPath(); c.arc(1064, 446, 6, -1.4, 1.4); c.stroke();
    // 선풍기 받침
    c.fillStyle = '#1f1f1f'; c.fillRect(893, 420, 14, 36); rr(c, 870, 452, 60, 8, 3); c.fill();
    // 조명
    c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(800, 62); c.lineTo(800, 120); c.stroke();
    poly(c, [[770, 120], [830, 120], [845, 140], [755, 140]], '#2f3236');
    c.fillStyle = '#ffe9b0'; c.fillRect(775, 138, 50, 4);
    c.save(); c.globalCompositeOperation = 'screen';
    g = c.createLinearGradient(0, 140, 0, 560);
    g.addColorStop(0, 'rgba(255,225,160,0.22)'); g.addColorStop(1, 'rgba(255,225,160,0)');
    c.fillStyle = g; poly(c, [[760, 140], [840, 140], [1150, 640], [450, 640]]); c.fill();
    c.restore();
    lightPool(c, W, H, 800, 360, 900, 0.82, 'rgba(255,214,150,0.12)');
    grime(c, rnd, W, H, 70);
    grain(c, W, H, 14);
    officeCache = cv; return cv;
  }
  function fan(c, x, y, a) {
    c.save(); c.translate(x, y);
    c.fillStyle = '#1d1d1d';
    for (let i = 0; i < 3; i++) { c.save(); c.rotate(a + i * 2.094); c.beginPath(); c.ellipse(0, -15, 8, 16, 0, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = '#333'; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill();
    c.strokeStyle = '#4a4a4a'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 32, 0, 7); c.stroke();
    for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(t) * 32, Math.sin(t) * 32); c.stroke(); }
    c.restore();
  }
  // 불 켜진 문 밖 복도
  const litCache = {};
  function litDoor(c, D) {
    const key = D.x;
    if (!litCache[key]) {
      const cv = mkCanvas(D.w, D.h), x = cv.getContext('2d'), rnd = rng('lit' + key);
      const R = Room({ x: D.w * 0.36, y: D.h * 0.3, w: D.w * 0.28, h: D.h * 0.3 }, D.w, D.h, 6);
      shell(x, R, { ceil: '#2a2620', wall: '#4a4436', tileA: '#5a5444', tileB: '#2e2a22', stripe: '#7a2a22', floorA: '#6d6656', floorB: '#2f2b24' }, { floorCols: 6, floorRows: 8, bandRows: 6 });
      x.fillStyle = '#0a0806'; x.fillRect(R.bw.x + R.bw.w * 0.25, R.bw.y + R.bw.h * 0.15, R.bw.w * 0.5, R.bw.h * 0.85);
      sidePoster(x, D.x < 800 ? R.right : R.left, 0.2, 0.55, 0.3, 0.55, '#3a5070', Assets.poster(D.x < 800 ? 1 : 2), D.x >= 800);
      x.save(); x.globalCompositeOperation = 'screen';
      const g = x.createRadialGradient(D.w / 2, 0, 10, D.w / 2, D.h * 0.4, D.h);
      g.addColorStop(0, 'rgba(255,230,170,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, D.w, D.h); x.restore();
      lightPool(x, D.w, D.h, D.w / 2, D.h * 0.55, D.h * 0.8, 0.7);
      grime(x, rnd, D.w, D.h, 15);
      litCache[key] = cv;
    }
    c.drawImage(litCache[key], D.x, D.y);
  }
  function monsterAtDoor(c, id, D) {
    c.save(); c.beginPath(); c.rect(D.x, D.y, D.w, D.h); c.clip();
    drawMonster(c, id, D.x + D.w / 2, D.y + D.h + 8, 0.98, { filter: LIT_FILTER });
    c.restore();
  }
  function shutter(c, D, off) {
    const y = D.y + off;
    const g = c.createLinearGradient(D.x, 0, D.x + D.w, 0);
    g.addColorStop(0, '#2c2f35'); g.addColorStop(0.5, '#5b6069'); g.addColorStop(1, '#2c2f35');
    c.fillStyle = g; c.fillRect(D.x, y, D.w, D.h);
    for (let i = 0; i < D.h - 30; i += 30) {
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(D.x, y + i, D.w, 2);
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(D.x, y + i + 24, D.w, 6);
    }
    for (let i = 0; i < D.w; i += 28) { c.fillStyle = (i / 28) % 2 ? '#d8b020' : '#111'; c.fillRect(D.x + i, y + D.h - 26, 28, 26); }
    c.fillStyle = '#1a1a1a'; c.fillRect(D.x, y + D.h - 30, D.w, 4);
  }
  function eyes(c, x, y) {
    c.save(); c.shadowColor = '#fff'; c.shadowBlur = 22; c.fillStyle = '#fafafa';
    c.beginPath(); c.arc(x - 26, y, 8, 0, 7); c.arc(x + 26, y, 8, 0, 7); c.fill(); c.restore();
  }

  // =================================================================
  //  CCTV 방
  // =================================================================
  const PAL = {
    diner: { ceil: '#17181b', wall: '#2a2f3a', backWall: '#2d3340', tileA: '#d8d2c4', tileB: '#1a1a1d', stripe: '#8a2222', floorA: '#3c3a36', floorB: '#141414' },
    stage: { ceil: '#120f13', wall: '#2a1f2b', backWall: '#2a1f2b', tileA: '#3a2a3e', tileB: '#1a121c', stripe: '#9a7a20', floorA: '#3a3632', floorB: '#121212' },
    back: { ceil: '#121315', wall: '#2c3034', tileA: '#3a3f44', tileB: '#202326', stripe: '#3e3e3e', floorA: '#2e2d2a', floorB: '#1c1b19' },
    hallway: { ceil: '#141518', wall: '#28303a', tileA: '#c9c2b2', tileB: '#18191c', stripe: '#7a2020', floorA: '#3a3833', floorB: '#141414' },
    rest: { ceil: '#17191c', wall: '#8c9296', backWall: '#8c9296', tileA: '#a8b0b4', tileB: '#7c8488', stripe: '#3a6a8a', floorA: '#6d7275', floorB: '#3c4144' },
  };
  function tables(c, R, rows, rnd) {
    for (const t of rows) {
      const [w0, w1, u0, u1] = t, h = 70;
      for (const [lw, lu] of [[w0 + 0.01, u0 + 0.02], [w1 - 0.01, u0 + 0.02], [w0 + 0.01, u1 - 0.02], [w1 - 0.01, u1 - 0.02]]) {
        const p = R.floor(lw, lu); c.fillStyle = '#111'; c.fillRect(p[0] - 3 * p[2], p[1] - h * p[2], 6 * p[2], h * p[2]);
      }
      const a = up(R.floor(w0, u0), h), b = up(R.floor(w1, u0), h), cc = up(R.floor(w1, u1), h), d = up(R.floor(w0, u1), h);
      poly(c, [a, b, cc, d], '#d9d3c6');
      poly(c, [a, b, up(R.floor(w1, u0), h - 26), up(R.floor(w0, u0), h - 26)], '#b4ad9f');
      c.strokeStyle = 'rgba(180,40,40,0.5)'; c.lineWidth = 2;
      for (let k = 1; k < 6; k++) { const pa = up(R.floor(lerp(w0, w1, k / 6), u0), h), pb = up(R.floor(lerp(w0, w1, k / 6), u1), h); c.beginPath(); c.moveTo(pa[0], pa[1]); c.lineTo(pb[0], pb[1]); c.stroke(); }
      const n = 5;
      for (let k = 0; k < n; k++) for (const side of [0.3, 0.7]) {
        const p = up(R.floor(lerp(w0, w1, side), lerp(u0, u1, (k + 0.5) / n)), h), s = p[2];
        c.fillStyle = '#eee'; c.beginPath(); c.ellipse(p[0], p[1], 14 * s, 5 * s, 0, 0, 7); c.fill();
        if (rnd() < 0.6) {
          c.fillStyle = ['#c33', '#36c', '#3a3', '#e90', '#a3c'][Math.floor(rnd() * 5)];
          c.beginPath(); c.moveTo(p[0] - 9 * s, p[1] - 2 * s); c.lineTo(p[0], p[1] - 32 * s); c.lineTo(p[0] + 9 * s, p[1] - 2 * s); c.fill();
          c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(p[0], p[1] - 32 * s, 3 * s, 0, 7); c.fill();
        }
      }
    }
  }
  function banner(c, x0, x1, y, sag, cols) {
    c.strokeStyle = '#222'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y); c.stroke();
    const n = Math.floor((x1 - x0) / 34);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(x0, x1, t), yy = y + sag * 4 * t * (1 - t);
      c.fillStyle = cols[i % cols.length]; c.beginPath(); c.moveTo(x - 11, yy); c.lineTo(x + 11, yy); c.lineTo(x, yy + 22); c.fill();
    }
  }
  function drawRoomArt(c, room) {
    const W = 1280, H = 720, rnd = rng(room);
    let R;
    switch (room) {
      case 'stage': {
        R = Room({ x: 220, y: 90, w: 840, h: 420 }, W, H, 4);
        shell(c, R, PAL.stage);
        const bw = R.bw;
        // 벨벳 커튼 배경
        for (let x = bw.x; x < bw.x + bw.w; x += 28) {
          const g = c.createLinearGradient(x, 0, x + 28, 0);
          g.addColorStop(0, '#3a0c12'); g.addColorStop(0.5, '#7a1824'); g.addColorStop(1, '#3a0c12');
          c.fillStyle = g; c.fillRect(x, bw.y, 28, bw.h - 40);
        }
        c.fillStyle = '#5a1018';
        for (let x = bw.x; x < bw.x + bw.w; x += 70) { c.beginPath(); c.arc(x + 35, bw.y + 20, 36, 0, Math.PI); c.fill(); }
        c.fillStyle = '#3b0a10'; c.fillRect(bw.x, bw.y, bw.w, 22);
        // 간판
        rr(c, 470, 120, 340, 70, 10); c.fillStyle = '#20141c'; c.fill(); c.strokeStyle = '#b8902a'; c.lineWidth = 4; c.stroke();
        T(c, 'SHOWTIME', 640, 168, { size: 40, bold: true, align: 'center', color: '#f4d06a' });
        for (let i = 0; i < 14; i++) { const x = 482 + i * 24; c.fillStyle = i % 2 ? '#ffe9a0' : '#ffb84a'; c.beginPath(); c.arc(x, 128, 4, 0, 7); c.arc(x, 182, 4, 0, 7); c.fill(); }
        star(c, 420, 155, 26, '#d8a830'); star(c, 860, 155, 26, '#d8a830');
        // 무대 단상
        const uF = 0.6, sh = 110;
        const a = up(R.floor(0.04, uF), sh), b = up(R.floor(0.96, uF), sh), fa = R.floor(0.04, uF), fb = R.floor(0.96, uF);
        poly(c, [up(R.back(0.04, 1), sh), up(R.back(0.96, 1), sh), b, a], '#7a5a3a');
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2;
        for (let k = 1; k < 12; k++) { const p = up(R.floor(lerp(0.04, 0.96, k / 12), uF), sh); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(lerp(bw.x, bw.x + bw.w, lerp(0.04, 0.96, k / 12)), bw.y + bw.h - sh * bw.h / H); c.stroke(); }
        poly(c, [a, b, fb, fa], '#3a2414');
        for (let i = 0; i < 18; i++) { const x = lerp(a[0], b[0], (i + 0.5) / 18); c.fillStyle = ['#e33', '#3c3', '#36e', '#ec3'][i % 4]; c.beginPath(); c.arc(x, a[1] + 14, 5, 0, 7); c.fill(); }
        // 스피커
        for (const sx of [70, 1120]) { c.fillStyle = '#141414'; c.fillRect(sx, 300, 90, 170); c.fillStyle = '#262626'; c.beginPath(); c.arc(sx + 45, 350, 26, 0, 7); c.arc(sx + 45, 425, 34, 0, 7); c.fill(); }
        lightPool(c, W, H, 640, 300, 760, 0.75, 'rgba(255,200,160,0.2)');
        break;
      }
      case 'hall': {
        R = Room({ x: 260, y: 130, w: 760, h: 330 }, W, H, 5);
        shell(c, R, PAL.diner);
        photoPoster(c, 290, 150, 95, 172, Assets.poster(3), '#2a3a5a');
        photoPoster(c, 410, 150, 104, 172, Assets.poster(0), '#3a1f2f');
        framedPoster(c, 545, 160, 190, 70, '#1d3a33', (c, x, y, w, h) => T(c, '현화 패밀리', x + w / 2, y + 46, { size: 28, bold: true, align: 'center', color: '#f2efe0' }));
        star(c, 590, 270, 16, '#d8a830'); star(c, 640, 262, 22, '#f2c84a'); star(c, 690, 270, 16, '#d8a830');
        photoPoster(c, 762, 150, 128, 172, Assets.poster(2), '#5a2a2a');
        photoPoster(c, 912, 170, 86, 92, Assets.poster(1), '#5a2a2a');
        banner(c, 0, 1280, 40, 30, ['#c33', '#fc3', '#36c', '#3a3']);
        balloons(c, rnd, [[90, 230, '#d33'], [140, 200, '#39d'], [1150, 220, '#dc3'], [1200, 250, '#3b5']]);
        tables(c, R, [[0.08, 0.3, 0.12, 0.85], [0.4, 0.6, 0.12, 0.85], [0.7, 0.92, 0.12, 0.85]], rnd);
        lightPool(c, W, H, 640, 300, 820, 0.8);
        break;
      }
      case 'cove': {
        R = Room({ x: 200, y: 80, w: 880, h: 470 }, W, H, 3);
        shell(c, R, { ...PAL.stage, backWall: '#1d1424' });
        for (let i = 0; i < 40; i++) star(c, 220 + rnd() * 840, 90 + rnd() * 260, 3 + rnd() * 5, 'rgba(230,200,120,0.35)');
        // 작은 무대 틀
        c.fillStyle = '#3a2416'; c.fillRect(350, 110, 580, 490);
        c.fillStyle = '#1a0e0e'; c.fillRect(380, 140, 520, 440);
        c.fillStyle = '#5a3a20'; c.fillRect(340, 580, 600, 34);
        c.fillStyle = '#2a180c'; c.fillRect(340, 614, 600, 20);
        rr(c, 520, 64, 240, 54, 8); c.fillStyle = '#20141c'; c.fill(); c.strokeStyle = '#b8902a'; c.lineWidth = 3; c.stroke();
        T(c, '커튼 무대', 640, 101, { size: 28, bold: true, align: 'center', color: '#f4d06a' });
        star(c, 490, 91, 16, '#d8a830'); star(c, 790, 91, 16, '#d8a830');
        lightPool(c, W, H, 640, 330, 700, 0.7, 'rgba(200,150,255,0.12)');
        break;
      }
      case 'backstage': {
        R = Room({ x: 180, y: 70, w: 920, h: 470 }, W, H, 3);
        shell(c, R, PAL.back);
        const bw = R.bw;
        for (const sy of [190, 330]) {
          c.fillStyle = '#4a3d2e'; c.fillRect(bw.x + 60, sy, bw.w - 120, 14);
          c.fillStyle = '#2a221a'; c.fillRect(bw.x + 60, sy + 14, bw.w - 120, 6);
          for (let i = 0; i < 6; i++) {
            const hx = bw.x + 140 + i * 130 + (rnd() - 0.5) * 20, hy = sy - 42;
            c.fillStyle = '#c9c2b4'; c.beginPath(); c.ellipse(hx, hy, 30, 40, 0, 0, 7); c.fill();
            c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(hx + 8, hy + 4, 22, 36, 0, 0, 7); c.fill();
            c.fillStyle = '#050505'; c.beginPath(); c.ellipse(hx - 11, hy - 6, 7, 9, 0, 0, 7); c.ellipse(hx + 11, hy - 6, 7, 9, 0, 0, 7); c.fill();
            c.fillRect(hx - 10, hy + 18, 20, 3);
          }
        }
        // 작업대
        const a = up(R.floor(0.05, 0.25), 80), b = up(R.floor(0.45, 0.25), 80), cc = up(R.floor(0.45, 0.6), 80), d = up(R.floor(0.05, 0.6), 80);
        poly(c, [a, b, cc, d], '#5a4632'); poly(c, [a, b, up(R.floor(0.45, 0.25), 60), up(R.floor(0.05, 0.25), 60)], '#3a2c1e');
        c.fillStyle = '#888'; c.fillRect(a[0] + 60, a[1] - 20, 70, 8); c.fillStyle = '#a33'; c.fillRect(a[0] + 150, a[1] - 26, 26, 16);
        // 전구
        c.strokeStyle = '#111'; c.beginPath(); c.moveTo(640, 0); c.lineTo(640, 150); c.stroke();
        c.fillStyle = '#ffeec0'; c.beginPath(); c.arc(640, 160, 10, 0, 7); c.fill();
        lightPool(c, W, H, 640, 200, 720, 0.85, 'rgba(255,230,170,0.25)');
        break;
      }
      case 'storage': {
        R = Room({ x: 230, y: 100, w: 820, h: 430 }, W, H, 3.5);
        shell(c, R, PAL.back);
        const bw = R.bw;
        for (const [sx, sw] of [[bw.x + 30, 360], [bw.x + 430, 360]]) {
          c.fillStyle = '#5a5e64';
          c.fillRect(sx, bw.y + 30, 8, bw.h - 30); c.fillRect(sx + sw - 8, bw.y + 30, 8, bw.h - 30);
          for (let k = 0; k < 4; k++) {
            const sy = bw.y + 60 + k * 95;
            c.fillStyle = '#6a6e74'; c.fillRect(sx, sy + 80, sw, 6);
            let x = sx + 12;
            while (x < sx + sw - 50) {
              const w = 50 + rnd() * 50, h = 40 + rnd() * 38;
              c.fillStyle = shade('#8a6a40', (rnd() - 0.5) * 0.4); c.fillRect(x, sy + 80 - h, w, h);
              c.fillStyle = 'rgba(210,190,140,0.6)'; c.fillRect(x + w / 2 - 4, sy + 80 - h, 8, h);
              c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + w - 6, sy + 80 - h, 6, h);
              x += w + 6;
            }
          }
        }
        T(c, '파티 용품', bw.x + 210, bw.y + 22, { size: 18, bold: true, align: 'center', color: '#ccc' });
        T(c, '청소 용품', bw.x + 610, bw.y + 22, { size: 18, bold: true, align: 'center', color: '#ccc' });
        const p = R.floor(0.8, 0.35);
        c.fillStyle = '#d8b020'; rr(c, p[0] - 40 * p[2], p[1] - 60 * p[2], 80 * p[2], 60 * p[2], 6); c.fill();
        c.strokeStyle = '#8a6a3a'; c.lineWidth = 5; c.beginPath(); c.moveTo(p[0], p[1] - 50 * p[2]); c.lineTo(p[0] + 40, p[1] - 260 * p[2]); c.stroke();
        lightPool(c, W, H, 640, 260, 650, 0.88);
        break;
      }
      case 'westHall': case 'eastHall': {
        R = Room({ x: 548, y: 236, w: 184, h: 184 }, W, H, 12);
        shell(c, R, PAL.hallway, { floorCols: 6, floorRows: 18, bandRows: 18, ceilRows: 12 });
        c.fillStyle = '#060606'; c.fillRect(R.bw.x + 50, R.bw.y + 40, 84, 144);
        c.fillStyle = '#1e6a3a'; c.fillRect(R.bw.x + 62, R.bw.y + 20, 60, 16);
        T(c, '비상구', R.bw.x + 92, R.bw.y + 33, { size: 11, bold: true, align: 'center' });
        let pi = room === 'westHall' ? 0 : 2;
        for (const u of [0.12, 0.42, 0.72]) {
          const q = quad(R.ceil, 0.4, 0.6, u, u + 0.06); poly(c, q, '#e8e2c8');
          sidePoster(c, R.left, 0.18, 0.56, u + 0.02, u + 0.14, '#3a5070', Assets.poster(pi++), true);
          sidePoster(c, R.right, 0.18, 0.56, u + 0.08, u + 0.18, '#6a3040', Assets.poster(pi++), false);
        }
        poly(c, quad(room === 'westHall' ? R.right : R.left, 0.15, 1, 0.5, 0.6), '#050505');
        lightPool(c, W, H, 640, 300, 640, 0.9, 'rgba(255,230,180,0.14)');
        break;
      }
      case 'westCorner': case 'eastCorner': {
        R = Room({ x: 110, y: 40, w: 1060, h: 580 }, W, H, 1.6);
        shell(c, R, PAL.hallway, { floorRows: 3, bandRows: 2, ceilRows: 2 });
        framedPoster(c, 420, 110, 440, 270, '#2a2236', (c, x, y, w, h) => {
          T(c, '현화 친구들 규칙', x + w / 2, y + 50, { size: 30, bold: true, align: 'center', color: '#f2c84a' });
          ['1. 복도에서 뛰지 않아요', '2. 친구들을 만지지 않아요', '3. 밤에는 집에 가요'].forEach((l, i) => T(c, l, x + 40, y + 110 + i * 46, { size: 24, color: '#eee' }));
        });
        photoPoster(c, 200, 120, 160, 230, Assets.poster(room === 'westCorner' ? 0 : 3), '#3a1f2f');
        c.fillStyle = '#8a6a40'; c.fillRect(920, 140, 180, 140);
        for (let i = 0; i < 5; i++) { c.fillStyle = ['#ffe', '#fec', '#cef', '#efc', '#fdd'][i]; c.save(); c.translate(940 + (i % 3) * 52, 160 + Math.floor(i / 3) * 60); c.rotate((rnd() - 0.5) * 0.3); c.fillRect(0, 0, 40, 44); c.restore(); }
        const tx = room === 'westCorner' ? 240 : 1000;
        c.fillStyle = '#2f3438'; rr(c, tx, 470, 80, 130, 6); c.fill(); c.fillStyle = '#3f464b'; c.fillRect(tx - 6, 462, 92, 14);
        lightPool(c, W, H, 640, 260, 760, 0.85);
        break;
      }
      case 'restroom': {
        R = Room({ x: 200, y: 80, w: 880, h: 460 }, W, H, 3);
        shell(c, R, PAL.rest, { floorCols: 20, floorRows: 10 });
        const bw = R.bw;
        for (let i = 0; i < 4; i++) {
          const x = bw.x + 60 + i * 200;
          c.fillStyle = '#4a5a68'; c.fillRect(x, bw.y + 70, 170, bw.h - 110);
          c.fillStyle = '#3a4854'; c.fillRect(x + 6, bw.y + 76, 158, bw.h - 122);
          c.fillStyle = '#ccc'; c.fillRect(x + 140, bw.y + 230, 12, 6);
          c.fillStyle = '#0a0a0a'; c.fillRect(x, bw.y + bw.h - 40, 170, 40);
        }
        c.fillStyle = '#2a5a8a'; c.beginPath(); c.arc(560, 120, 22, 0, 7); c.fill();
        c.fillStyle = '#8a2a3a'; c.beginPath(); c.arc(720, 120, 22, 0, 7); c.fill();
        T(c, '남', 560, 128, { size: 20, bold: true, align: 'center' }); T(c, '여', 720, 128, { size: 20, bold: true, align: 'center' });
        lightPool(c, W, H, 640, 240, 720, 0.82, 'rgba(200,230,255,0.15)');
        break;
      }
      default:
        R = Room({ x: 240, y: 110, w: 800, h: 400 }, W, H, 4);
        shell(c, R, PAL.diner);
        lightPool(c, W, H, 640, 300, 700, 0.85);
    }
    grime(c, rnd, W, H, 55);
    vignetteOn(c, W, H, 0.6);
    // CCTV 색감
    c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#b8c8c0'; c.fillRect(0, 0, W, H); c.restore();
    grain(c, W, H, 18);
  }
  const camCache = {};
  function camBase(room) {
    if (!camCache[room]) {
      const cv = mkCanvas(1280, 720);
      drawRoomArt(cv.getContext('2d'), room);
      camCache[room] = cv;
    }
    return camCache[room];
  }

  const CAM_POS = {
    default: { y: 650, s: 0.95 },
    stage: { y: 470, s: 0.72 },
    westHall: { y: 470, s: 0.5 }, eastHall: { y: 470, s: 0.5 },
    westCorner: { y: 780, s: 1.35 }, eastCorner: { y: 780, s: 1.35 },
  };
  const SLOT = { m1: 0.2, m2: 0.6, m3: 0.4, m4: 0.4 };   // 화면 가로 위치 (오른쪽 아래는 도면이 가림)
  function drawInCam(c, id, room) {
    const p = CAM_POS[room] || CAM_POS.default;
    const dark = MONSTERS[id].hidesInDark && room !== 'stage' && room !== 'hall';
    drawMonster(c, id, 1280 * SLOT[id], p.y, p.s, { dark, filter: CAM_FILTER });
  }
  function drawCove(c, stage) {
    const L = 380, R = 900, B = 580, TOP = 140, mid = 640;
    const gap = [0, 46, 190, 520][stage] || 0;
    if (stage === 1 || stage === 2) {
      c.save(); c.beginPath(); c.rect(mid - gap / 2, TOP, gap, B - TOP); c.clip();
      drawMonster(c, 'm3', mid, B + (stage === 1 ? 40 : 10), stage === 1 ? 1.1 : 1.15, { filter: stage === 1 ? 'brightness(0.45) contrast(1.2)' : CAM_FILTER });
      c.restore();
    }
    if (stage === 3) {
      c.fillStyle = '#d8d0bc'; c.fillRect(mid - 120, 330, 240, 80);
      T(c, '잠시 휴업 중', mid, 382, { size: 30, bold: true, align: 'center', color: '#222' });
    }
    const curtain = (x0, x1) => {
      if (x1 - x0 <= 0) return;
      for (let x = x0; x < x1; x += 26) {
        const g = c.createLinearGradient(x, 0, Math.min(x + 26, x1), 0);
        g.addColorStop(0, '#2c0f38'); g.addColorStop(0.5, '#5a2470'); g.addColorStop(1, '#2c0f38');
        c.fillStyle = g; c.fillRect(x, TOP, Math.min(26, x1 - x), B - TOP);
      }
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x0, B - 40, x1 - x0, 40);
    };
    if (stage === 3) { curtain(L, L + 60); curtain(R - 60, R); }
    else { curtain(L, mid - gap / 2); curtain(mid + gap / 2, R); }
  }
  function drawRunner(c, id, p) {
    const s = 0.55 + p * 1.6, y = 470 + p * 330, x = 640 + Math.sin(p * 22) * 18;
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 4;
    for (let i = 0; i < 8; i++) { const ly = y - 160 * s - i * 26 * s; c.beginPath(); c.moveTo(x - 140 * s, ly); c.lineTo(x - 240 * s, ly); c.stroke(); }
    drawMonster(c, id, x, y, s, { filter: CAM_FILTER });
  }
  function drawJump(c, id, t) {
    const g = c.createRadialGradient(640, 360, 50, 640, 360, 700);
    g.addColorStop(0, '#3a0808'); g.addColorStop(1, '#000');
    c.fillStyle = g; c.fillRect(0, 0, 1280, 720);
    const d = MONSTERS[id].sprite, img = d && Assets.get(d.file);
    const shk = 36, rx = () => (Math.random() - 0.5) * shk;
    if (img) {
      const f = d.face || { x: 0, y: 0, w: 1, h: 1 };
      const sx = f.x * img.width, sy = f.y * img.height, sw = f.w * img.width, sh = f.h * img.height;
      const Hh = 720 * (1.1 + Math.min(t, 1) * 0.7), Ww = Hh * sw / sh;
      c.filter = 'contrast(1.45) saturate(1.3) brightness(0.9)';
      c.drawImage(img, sx, sy, sw, sh, 640 - Ww / 2 + rx(), 360 - Hh * 0.42 + rx(), Ww, Hh);
      c.filter = 'none';
      c.fillStyle = 'rgba(140,0,0,0.2)'; c.fillRect(0, 0, 1280, 720);
    } else {
      const s = 2.3 + Math.min(t, 1) * 1.4;
      drawSilhouette(c, id, 640 + rx(), 360 + 300 * s + rx(), s, {});
    }
  }

  // ----- 실시간 분위기: 조명 깜빡임 + 먼지 -----
  let flick = 0, flickHold = 0;
  const dust = Array.from({ length: 50 }, () => ({ x: Math.random() * 1280, y: Math.random() * 720, s: 1 + Math.random() * 2.5, v: 4 + Math.random() * 10, p: Math.random() * 7 }));
  function ambience(c, dt, strength = 1) {
    flickHold -= dt;
    if (flickHold <= 0) {
      flick = Math.random() < 0.035 ? 0.25 + Math.random() * 0.45 : 0;
      flickHold = flick ? 0.04 + Math.random() * 0.12 : 0.05;
    }
    for (const d of dust) {
      d.y += d.v * dt; d.x += Math.sin(G.t * 0.7 + d.p) * 6 * dt;
      if (d.y > 730) { d.y = -10; d.x = Math.random() * 1280; }
      c.fillStyle = `rgba(255,240,210,${0.08 + 0.08 * Math.sin(G.t * 2 + d.p)})`;
      c.fillRect(d.x, d.y, d.s, d.s);
    }
    if (flick) { c.fillStyle = `rgba(0,0,0,${flick * strength})`; c.fillRect(0, 0, 1280, 720); }
  }

  return { tickNoise, noise, vignette, drawMonster, clearCache, ambience, officeBase, fan, litDoor, monsterAtDoor, shutter, eyes, camBase, drawInCam, drawCove, drawRunner, drawJump };
})();
