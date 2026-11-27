// =====================================================================
//  이미지 로더 + 코드로 그리는 그래픽
//  assets/img/<키>.png 파일이 있으면 그 이미지를, 없으면 코드로 그린 그림을 씁니다.
// =====================================================================

// ---------- 공용 색: 낡은 보안 단말기 느낌 (호박색 인광 + 경보 빨강) ----------
const THEME = {
  amber: '#ffb84d', amberDim: '#b98a45', amberGlow: 'rgba(255,170,60,0.55)',
  red: '#ff4a3a', phos: '#7dffa8',
  ink: 'rgba(8,9,10,0.74)', line: 'rgba(255,184,77,0.32)',
};

// ---------- 공용 그리기 헬퍼 ----------
// o: size, bold, mono, font, color, align, base, track(자간 px), glow(빛 색), glowSize
function T(c, s, x, y, o = {}) {
  const family = o.mono ? '"Consolas","Courier New","Malgun Gothic",monospace' : (o.font || CONFIG.font);
  c.font = `${o.bold ? 'bold ' : ''}${o.size || 20}px ${family}`;
  c.fillStyle = o.color || '#fff';
  c.textAlign = o.align || 'left';
  c.textBaseline = o.base || 'alphabetic';
  if (o.track) c.letterSpacing = o.track + 'px';
  const glow = o.glow && Fx.level() >= 1;   // 글자 번짐은 느린 컴퓨터에서 생략
  if (glow) { c.shadowColor = o.glow; c.shadowBlur = o.glowSize || 12; }
  c.fillText(s, x, y);
  if (glow) { c.shadowBlur = 0; c.shadowColor = 'transparent'; }
  if (o.track) c.letterSpacing = '0px';
}
function wrapText(c, s, maxW, size) {
  c.font = `${size}px ${CONFIG.font}`;
  const lines = []; let cur = '';
  for (const word of s.split(' ')) {
    const next = cur ? cur + ' ' + word : word;
    if (c.measureText(next).width <= maxW) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = '';
    // 띄어쓰기 단위로 줄을 바꾸고, 한 단어가 한 줄보다 길 때만 글자 단위로 자름
    for (const ch of word) {
      if (c.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; }
      else cur += ch;
    }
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
// 미리 그려 두는 배경용 캔버스. 화면이 크면 더 높은 해상도로 그립니다 (그리는 좌표는 그대로).
function bakeCanvas(w, h, scale) {
  const k = scale == null ? Math.min(1.5, G.scale || 1) : scale;
  const cv = mkCanvas(Math.round(w * k), Math.round(h * k)), c = cv.getContext('2d');
  c.scale(k, k);
  return { cv, c };
}
function hit(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }

// ---------- 이미지 로더 ----------
const Assets = (() => {
  const recs = {};
  let total = 0, done = 0;     // 로딩 진행률 (파일이 없어서 실패한 것도 "끝난 것"으로 셉니다)
  function track(img, rec, onOk) {
    total++;
    img.onload = () => { rec.ok = true; done++; if (onOk) onOk(); };
    img.onerror = () => { done++; };
  }
  function keyList() {
    const k = [
      'ui/title',
      'office/office', 'office/light_left', 'office/light_right',
      'office/door_left', 'office/door_right',
      'office/m1_left', 'office/m2_right', 'office/m4_right', 'office/m4_powerout',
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
      track(img, rec);
      img.src = 'assets/img/' + key + '.png';
      recs[key] = rec;
    });
  }
  // 배경 포스터 (assets/img/posters/p1.jpg ~ p4.jpg) - 로드되면 배경을 다시 그림
  const POSTER_COUNT = 4, posters = [];
  function loadPosters() {
    for (let i = 1; i <= POSTER_COUNT; i++) {
      const img = new Image(), rec = { img, ok: false };
      track(img, rec, () => PH.clearCache());
      img.src = `assets/img/posters/p${i}.jpg`;
      posters.push(rec);
    }
  }
  function poster(i) { const r = posters[((i % POSTER_COUNT) + POSTER_COUNT) % POSTER_COUNT]; return r && r.ok ? r.img : null; }
  function get(key) { const r = recs[key]; return r && r.ok ? r.img : null; }
  function loaded() { return Object.keys(recs).filter(k => recs[k].ok); }
  return {
    load: () => { load(); loadPosters(); }, get, keyList, loaded, poster,
    settled: () => total > 0 && done >= total,
    progress: () => (total ? done / total : 0),
  };
})();

// =====================================================================
//  그래픽
// =====================================================================
const PH = (() => {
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
      bw, W, H, P, zMax,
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
      // 칸마다 조금씩 다른 때와 얼룩, 그리고 줄눈
      const stain = ((i * 73 + j * 151 + cols * 17) % 11) / 11;
      c.fillStyle = `rgba(0,0,0,${stain * 0.16})`; c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.24)'; c.lineWidth = 1; c.stroke();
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
    // 벽이 만나는 구석의 그림자 (입체감의 핵심)
    c.save();
    let g = c.createLinearGradient(0, bw.y + bw.h - bw.h * 0.16, 0, bw.y + bw.h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = g; c.fillRect(bw.x, bw.y + bw.h - bw.h * 0.16, bw.w, bw.h * 0.16);
    g = c.createLinearGradient(0, bw.y, 0, bw.y + bw.h * 0.14);
    g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(bw.x, bw.y, bw.w, bw.h * 0.14);
    g = c.createLinearGradient(bw.x, 0, bw.x + bw.w * 0.1, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(bw.x, bw.y, bw.w * 0.1, bw.h);
    g = c.createLinearGradient(bw.x + bw.w, 0, bw.x + bw.w * 0.9, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(bw.x + bw.w * 0.9, bw.y, bw.w * 0.1, bw.h);
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,0.42)'; c.lineWidth = 2;
    c.strokeRect(bw.x, bw.y, bw.w, bw.h);
    // 바닥이 앞으로 올수록 살짝 어두워짐
    g = c.createLinearGradient(0, H * 0.82, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)');
    c.fillStyle = g; c.fillRect(0, H * 0.82, W, H * 0.18);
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
  // 필름 입자. 픽셀을 읽어서(getImageData) 처리하면 안 됩니다:
  // index.html 을 더블클릭해 file:// 로 열면 이미지를 그린 캔버스는 읽기가 금지되어
  // SecurityError 가 나고 게임이 멈춥니다. 대신 미리 만든 입자 무늬를 위에 덮습니다.
  let grainTile = null;
  function grain(c, W, H, amt) {
    if (!grainTile) {
      const S = 256;
      grainTile = mkCanvas(S, S);
      const x = grainTile.getContext('2d'), id = x.createImageData(S, S), d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = d[i + 1] = d[i + 2] = Math.random() < 0.5 ? 0 : 255;
        d[i + 3] = Math.random() * 255;
      }
      x.putImageData(id, 0, 0);
    }
    c.save();
    c.globalAlpha = Math.min(1, amt / 255);
    c.fillStyle = c.createPattern(grainTile, 'repeat');
    c.fillRect(0, 0, W, H);
    c.restore();
  }
  // 작은 얼룩 점 (벽의 질감)
  function speckle(c, rnd, x, y, w, h, n, a) {
    for (let i = 0; i < n; i++) {
      c.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${a * (0.5 + rnd())})` : `rgba(255,255,255,${a * 0.6 * rnd()})`;
      c.fillRect(x + rnd() * w, y + rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
    }
  }
  // 위에서 내려오는 빛 기둥. col 은 'r,g,b' 문자열
  function lightCone(c, x, y, topW, botW, len, col, a) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.filter = 'blur(9px)';
    const g = c.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.65, `rgba(${col},${a * 0.32})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(x - topW / 2, y); c.lineTo(x + topW / 2, y); c.lineTo(x + botW / 2, y + len); c.lineTo(x - botW / 2, y + len); c.closePath(); c.fill();
    c.restore();
  }
  // 전구처럼 빛나는 점
  function glowDot(c, x, y, r, col, a) {
    c.save();
    c.globalCompositeOperation = 'screen';
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.35, `rgba(${col},${a * 0.35})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  // 바닥에 비친 빛
  function floorShine(c, x, y, rx, ry, col, a) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill();
    c.restore();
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
    for (const k in shadeCache) delete shadeCache[k];
    shadeN = 0;
  }

  // ----- 노이즈 ----- (몇 장을 미리 만들어 돌려 씁니다. 첫 사용 때 생성)
  const NOISE_W = 640, NOISE_H = 360, NOISE_N = 5;
  let noiseFrames = null;
  function noiseFrame() {
    if (!noiseFrames) {
      noiseFrames = [];
      for (let n = 0; n < NOISE_N; n++) {
        const cv = mkCanvas(NOISE_W, NOISE_H), x = cv.getContext('2d'), id = x.createImageData(NOISE_W, NOISE_H), d = id.data;
        for (let i = 0; i < d.length; i += 4) { const v = (Math.random() * 255) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
        x.putImageData(id, 0, 0);
        noiseFrames.push(cv);
      }
    }
    return noiseFrames[Math.floor(G.t * 30) % NOISE_N];
  }
  function noise(c, a) {
    if (a <= 0) return;
    const f = noiseFrame(), ox = Math.random() * 60, oy = Math.random() * 40;
    c.save(); c.globalAlpha = Math.min(1, a); c.imageSmoothingEnabled = false;
    c.drawImage(f, ox, oy, NOISE_W - 60, NOISE_H - 40, 0, 0, 1280, 720); c.restore();
  }

  // =================================================================
  //  조명: 빛이 닿는 곳만 보입니다
  //
  //  장면은 일단 전부 보이게 그린 뒤 그 위에 '어둠 판'을 덮습니다.
  //  어둠 판은 검은 판에서 빛이 닿는 곳만 지워 낸 것입니다.
  //  빛은 화면에 보이는 광원(전등, 모니터, 스포트라이트)에서만 나오고, 멀어질수록 약해지다 사라집니다.
  //
  //  CONFIG.graphics.darkness: 0 = 어둠 판 없음(전부 보임) … 1 = 빛이 닿지 않는 곳은 거의 검정
  //  픽셀을 읽지 않고 그리기만 하므로 file:// 에서도 안전합니다.
  // =================================================================
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
  function shadowDepth() {
    const g = CONFIG.graphics || {};
    return clamp01(g.darkness == null ? 0.9 : g.darkness);
  }
  // 빛이 전혀 닿지 않는 곳에 남는 밝기. base = 그 장면에서 가장 어두울 때의 값
  const ambientOf = base => 1 - shadowDepth() * (1 - base);

  // ----- 빛 지도 -----
  // 투명한 판에 빛을 흰색으로 더해 그립니다(겹치면 더 밝아짐). 다 그린 뒤 어둠 판으로 바꿉니다.
  const LM_PAD = 24;   // 가장자리가 번지며 어두워지지 않도록 두는 여백(px)
  function lightMap(W, H, res) {
    const w = Math.ceil(W * res), h = Math.ceil(H * res);
    const cv = mkCanvas(w + LM_PAD * 2, h + LM_PAD * 2), c = cv.getContext('2d');
    c.translate(LM_PAD, LM_PAD); c.scale(res, res);
    c.globalCompositeOperation = 'lighter';
    const white = a => `rgba(255,255,255,${clamp01(a).toFixed(3)})`;
    const M = {
      w, h,
      // 둥근 빛. core = 가운데에서 완전히 밝은 부분의 비율(0~1)
      pool(x, y, rx, ry, a, core = 0) {
        c.save(); c.translate(x, y); c.scale(1, ry / rx);
        const g = c.createRadialGradient(0, 0, rx * core, 0, 0, rx);
        for (const [t, k] of [[0, 1], [0.25, 0.8], [0.5, 0.46], [0.75, 0.15], [1, 0]]) g.addColorStop(t, white(a * k));
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill();
        c.restore();
        return M;
      },
      // 빛줄기: (x0,y0) 에서 폭 w0, 세기 a0 → (x1,y1) 에서 폭 w1, 세기 a1
      beam(x0, y0, w0, x1, y1, w1, a0, a1) {
        const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        const g = c.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, white(a0)); g.addColorStop(1, white(a1));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); c.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2);
        c.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); c.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
        c.closePath(); c.fill();
        return M;
      },
      // 네 점으로 된 칸 하나를 밝기 a 로 칠함
      cell(pts, a) {
        if (a <= 0.004) return;
        c.fillStyle = white(a);
        c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
        c.closePath(); c.fill();
      },
      // 빛 판 (blur = 번짐, 원래 좌표 기준 px). 여백을 포함한 크기입니다.
      light(blur = 0) {
        if (!(blur > 0)) return cv;
        const b = mkCanvas(cv.width, cv.height), bx = b.getContext('2d');
        bx.filter = `blur(${Math.max(1, blur * res).toFixed(1)}px)`;
        bx.drawImage(cv, 0, 0);
        bx.filter = 'none';
        return b;
      },
      // 어둠 판. amb = 빛이 없는 곳에 남는 밝기
      dark(amb, blur = 0) {
        const d = mkCanvas(cv.width, cv.height), dx = d.getContext('2d');
        dx.fillStyle = `rgba(0,0,0,${(1 - amb).toFixed(3)})`; dx.fillRect(0, 0, d.width, d.height);
        dx.globalCompositeOperation = 'destination-out';
        dx.drawImage(M.light(blur), 0, 0);
        return { cv: d, draw(t) { t.drawImage(d, LM_PAD, LM_PAD, w, h, 0, 0, W, H); } };
      },
    };
    return M;
  }

  // ----- 방 안의 광원 -----
  // 좌표는 방 기준: x 0(왼쪽 벽)~1(오른쪽 벽), y 0(천장)~1(바닥), z 0(카메라 쪽)~1(안쪽 벽)
  // o.deep = 방의 깊이 ÷ 너비, o.tall = 높이 ÷ 너비, o.ambient = 빛이 없는 곳의 밝기
  // 광원 하나: { x, y, z, r, a, to, spread, soft }
  //   r = 빛이 닿는 거리(방 너비 = 1),  a = 세기
  //   to = [x, y, z] 를 향해 비춤(없으면 사방으로 퍼지는 전구),  spread = 퍼지는 각도(도),  soft = 가장자리 번짐(도)
  function Lights(R, o) {
    const deep = o.deep, tall = o.tall;
    const list = (o.lights || []).map(l => {
      if (!l.to) return l;
      const ax = l.to[0] - l.x, ay = (l.to[1] - l.y) * tall, az = (l.to[2] - l.z) * deep, n = Math.hypot(ax, ay, az) || 1;
      const sp = (l.spread == null ? 30 : l.spread) * Math.PI / 180, so = (l.soft == null ? 10 : l.soft) * Math.PI / 180;
      return Object.assign({}, l, { aim: [ax / n, ay / n, az / n], c0: Math.cos(Math.min(Math.PI, sp + so)), c1: Math.cos(Math.max(0, sp - so)) });
    });
    const k = 1 - 1 / R.zMax;
    // 화면에서 앞면(1)~안쪽 벽(0) 사이의 위치 p → 깊이 z
    const uOf = p => (1 / (p * k + 1 / R.zMax) - 1) / (R.zMax - 1);
    const amb = () => ambientOf(o.ambient == null ? 0.04 : o.ambient);
    // 광원에서 직접 받는 빛 (0~1)
    function at(x, y, z) {
      let dark = 1;
      for (const l of list) {
        const dx = x - l.x, dy = (y - l.y) * tall, dz = (z - l.z) * deep, d2 = dx * dx + dy * dy + dz * dz, r2 = l.r * l.r;
        if (d2 >= r2) continue;
        let v = 1 - d2 / r2; v *= v;
        if (l.aim) {
          const d = Math.sqrt(d2) || 1e-6;
          v *= smooth(((dx * l.aim[0] + dy * l.aim[1] + dz * l.aim[2]) / d - l.c0) / (l.c1 - l.c0));
        }
        dark *= 1 - Math.min(1, l.a * v);
      }
      return 1 - dark;
    }
    // 어둠 속 최소 밝기를 더한 최종 밝기
    const lit = (x, y, z) => { const a = amb(); return a + (1 - a) * at(x, y, z); };
    // 서 있는 인물의 [왼쪽, 오른쪽] 밝기. x, z = 발 위치, y = 가슴 높이
    const sprite = (x, z, y = 0.45, hw = 0.09) => [lit(x - hw, y, z), lit(x + hw, y, z)];
    // 화면의 발 위치(px) → 방 좌표 [x, z]. 화면 아래로 벗어난 발(카메라 바로 앞)도 계산됩니다.
    function floorAt(sx, sy) {
      const bw = R.bw, yb = bw.y + bw.h, p = Math.max(0.02, (sy - yb) / (R.H - yb));
      return [(sx - bw.x * (1 - p)) / (bw.w * (1 - p) + R.W * p), uOf(p)];
    }
    // 방의 다섯 면(바닥, 천장, 양쪽 벽, 안쪽 벽)을 잘게 나눠 칸마다 밝기를 칠한 어둠 판
    let darkCv = null, darkKey = -1;
    function dark() {
      const a = amb();
      if (a >= 0.999) return null;
      if (darkCv && darkKey === a) return darkCv;
      const M = lightMap(R.W, R.H, 0.5), bw = R.bw;
      const NP = 40, NA = 28, NV = 14, FRONT = 1.12;   // FRONT > 1: 화면 바깥(카메라 쪽)까지 칠해 가장자리가 자연스럽게
      for (let i = 0; i < NP; i++) {
        const u0 = uOf(FRONT - i * FRONT / NP), u1 = uOf(FRONT - (i + 1) * FRONT / NP), um = uOf(FRONT - (i + 0.5) * FRONT / NP);
        for (let j = 0; j < NA; j++) {
          const a0 = j / NA, a1 = (j + 1) / NA, am = (j + 0.5) / NA;
          M.cell(quad(R.floor, a0, a1, u0, u1), at(am, 1, um));
          M.cell(quad(R.ceil, a0, a1, u0, u1), at(am, 0, um));
        }
        for (let j = 0; j < NV; j++) {
          const v0 = j / NV, v1 = (j + 1) / NV, vm = (j + 0.5) / NV;
          M.cell(quad(R.left, v0, v1, u0, u1), at(0, vm, um));
          M.cell(quad(R.right, v0, v1, u0, u1), at(1, vm, um));
        }
      }
      for (let i = 0; i < NA; i++) for (let j = 0; j < NV; j++) {
        const x0 = bw.x + bw.w * i / NA, x1 = bw.x + bw.w * (i + 1) / NA, y0 = bw.y + bw.h * j / NV, y1 = bw.y + bw.h * (j + 1) / NV;
        M.cell([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], at((i + 0.5) / NA, (j + 0.5) / NV, 1));
      }
      darkKey = a;
      return (darkCv = M.dark(a, o.blur == null ? 14 : o.blur));
    }
    // 방 그림 위에 어둠을 덮습니다. except = 덮지 않을 사각형 (실시간으로 그리는 부분은 그릴 때 따로 덮음)
    function paint(c, except) {
      const d = dark();
      if (!d) return;
      c.save();
      if (except) { c.beginPath(); c.rect(0, 0, R.W, R.H); c.rect(except.x, except.y, except.w, except.h); c.clip('evenodd'); }
      d.draw(c);
      c.restore();
    }
    return { at, lit, sprite, floorAt, dark, paint };
  }
  // 어두운 곳에 선 인물은 눈만 빛납니다. l = [왼쪽, 오른쪽] 밝기 → 눈빛 세기(0~1)
  const eyeGlow = l => smooth((0.4 - (l[0] + l[1]) / 2) / 0.28);
  // 방 좌표의 한 점 → 화면 좌표 [x, y, 크기 비율]
  function P3(R, x, y, z) { const a = R.ceil(x, z), b = R.floor(x, z); return [a[0], lerp(a[1], b[1], y), a[2]]; }

  // ----- 광원을 그리는 도구 -----
  // 비스듬한 빛줄기(스포트라이트). 어둠 판을 덮은 뒤에 그려야 공기 중의 빛처럼 보입니다. col 은 'r,g,b'
  function lightBeam(c, x0, y0, w0, x1, y1, w1, col, a) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    c.save();
    c.globalCompositeOperation = 'screen';
    c.filter = 'blur(10px)';
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.7, `rgba(${col},${a * 0.4})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); c.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2);
    c.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); c.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
    c.closePath(); c.fill();
    c.restore();
  }
  // 천장에 매달린 갓 전등의 몸체 (어둠 판을 덮기 전에 그림). l = 광원
  function lampBody(c, R, l) {
    const top = R.ceil(l.x, l.z), p = P3(R, l.x, l.y, l.z), s = Math.max(0.25, p[2]);
    c.strokeStyle = '#0a0a0a'; c.lineWidth = Math.max(1, 2 * s);
    c.beginPath(); c.moveTo(top[0], top[1]); c.lineTo(p[0], p[1] - 14 * s); c.stroke();
    poly(c, [[p[0] - 13 * s, p[1] - 14 * s], [p[0] + 13 * s, p[1] - 14 * s], [p[0] + 32 * s, p[1] + 5 * s], [p[0] - 32 * s, p[1] + 5 * s]], '#1c1e20');
  }
  // 켜진 전등의 불빛: 전구, 아래로 퍼지는 빛, 바닥에 비친 빛 (어둠 판을 덮은 뒤에 그림)
  function lampGlow(c, R, l, col, o = {}) {
    const p = P3(R, l.x, l.y, l.z), f = R.floor(l.x, l.z), s = Math.max(0.25, p[2]);
    c.fillStyle = `rgb(${col})`; c.fillRect(p[0] - 16 * s, p[1] + 3 * s, 32 * s, Math.max(2, 3 * s));
    lightCone(c, p[0], p[1] + 5 * s, 44 * s, (o.spread || 520) * s, f[1] - p[1], col, o.cone == null ? 0.13 : o.cone);
    glowDot(c, p[0], p[1] + 6 * s, (o.glow || 100) * s + 12, col, 0.8);
    floorShine(c, f[0], f[1], (o.shine || 300) * s, (o.shine || 300) * s * 0.18, col, o.shineA == null ? 0.2 : o.shineA);
  }
  // 인물을 덮을 어둠 층: 왼쪽은 aL, 오른쪽은 aR 만큼 어둡게 (빛을 한쪽에서만 받을 때)
  const shadeCache = {};
  let shadeN = 0;
  function shadeLayer(id, aL, aR) {
    const q = v => Math.round(clamp01(v) * 16) / 16;
    aL = q(aL); aR = q(aR);
    if (aL <= 0 && aR <= 0) return null;
    const key = id + ':' + aL + ':' + aR;
    if (shadeCache[key]) return shadeCache[key];
    const dk = variant(id, 'dark');
    if (!dk) return null;
    if (shadeN >= 24) { for (const n in shadeCache) delete shadeCache[n]; shadeN = 0; }
    const sc = Math.min(1, 480 / Math.max(dk.width, dk.height));
    const w = Math.max(1, Math.round(dk.width * sc)), h = Math.max(1, Math.round(dk.height * sc));
    const cv = mkCanvas(w, h), x = cv.getContext('2d');
    x.drawImage(dk, 0, 0, w, h);
    x.globalCompositeOperation = 'destination-in';
    const g = x.createLinearGradient(w * 0.22, 0, w * 0.78, 0);
    g.addColorStop(0, `rgba(0,0,0,${aL})`); g.addColorStop(1, `rgba(0,0,0,${aR})`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    shadeCache[key] = cv; shadeN++;
    return cv;
  }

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
  // 장면별로 색을 미리 입힌 캐릭터 (매 프레임 필터를 돌리지 않아 빠르고, 배경과 잘 어울립니다)
  //   filter: 색감  /  bottom: 발쪽이 어두워지는 정도  /  top: 머리 위에서 받는 빛
  const VARIANT = {
    door: { filter: 'brightness(0.8) contrast(1.18) saturate(0.6) sepia(0.18)', bottom: 0.72, top: 'rgba(255,226,170,0.12)' },
    cam: { filter: 'brightness(0.9) contrast(1.14) saturate(0.72)', bottom: 0.5 },
    dark: { filter: 'brightness(0.06) saturate(0)' },
    jump: { filter: 'contrast(1.5) saturate(0.45) brightness(0.8)', bottom: 0.45 },
  };
  const variantCache = {};
  function variant(id, kind) {
    const key = id + ':' + kind;
    if (variantCache[key]) return variantCache[key];
    const base = spriteImg(id), v = VARIANT[kind];
    if (!base || !v) return base;
    const w = base.width, h = base.height, cv = mkCanvas(w, h), x = cv.getContext('2d');
    x.filter = v.filter; x.drawImage(base, 0, 0); x.filter = 'none';
    x.globalCompositeOperation = 'source-atop';
    if (v.bottom) {
      const g = x.createLinearGradient(0, h * 0.42, 0, h);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${v.bottom})`);
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    if (v.top) {
      const g = x.createLinearGradient(0, 0, 0, h * 0.34);
      g.addColorStop(0, v.top); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    variantCache[key] = cv;
    return cv;
  }
  // o: kind(색 입힌 종류), dark(어둠 속 실루엣 + 눈), alive(숨쉬기), body(상반신 사진 아래 몸통), filter, alpha, glow, label
  //    light([왼쪽, 오른쪽] 받는 빛 0~1: 모자란 만큼 어둠에 묻힘), eyes(눈빛 세기 0~1)
  function drawMonster(c, id, x, y, s, o = {}) {
    const kind = o.dark ? 'dark' : o.kind;
    const img = kind ? variant(id, kind) : spriteImg(id);
    if (!img) return drawSilhouette(c, id, x, y, s, o);
    const d = MONSTERS[id].sprite, h = d.h, w = h * img.width / img.height, bottom = d.bottom || 0, top = -bottom - h;
    c.save(); c.translate(x, y);
    if (o.alive) {
      // 사진이 멈춰 있지 않도록 아주 조금 숨 쉬고 흔들림
      const ph = id.charCodeAt(1), b = Math.sin(G.t * 1.5 + ph), sway = Math.sin(G.t * 0.9 + ph * 2);
      c.rotate(sway * 0.006);
      c.scale(s * (1 - b * 0.004), s * (1 + b * 0.006));
    } else c.scale(s, s);
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (!o.dark && o.kind) {
      // 바닥에 닿는 그림자
      const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.55);
      g.addColorStop(0, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.scale(1, 0.14); c.fillStyle = g; c.beginPath(); c.arc(0, 0, w * 0.55, 0, 7); c.fill(); c.restore();
    }
    if (d.bust && o.body) {
      // 상반신 사진이 공중에 떠 보이지 않도록 어둠 속 몸통을 그려 줌
      const ty = top + h * 0.7;
      const g = c.createLinearGradient(0, ty, 0, 0);
      g.addColorStop(0, '#08080a'); g.addColorStop(0.55, 'rgba(8,8,10,0.82)'); g.addColorStop(1, 'rgba(8,8,10,0.08)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-w * 0.44, ty + 26);
      c.quadraticCurveTo(-w * 0.42, ty - 6, -w * 0.18, ty - 14);
      c.lineTo(w * 0.18, ty - 14);
      c.quadraticCurveTo(w * 0.42, ty - 6, w * 0.44, ty + 26);
      c.quadraticCurveTo(w * 0.36, -bottom * 0.4, w * 0.22, 0);
      c.lineTo(-w * 0.22, 0);
      c.quadraticCurveTo(-w * 0.36, -bottom * 0.4, -w * 0.44, ty + 26);
      c.closePath(); c.fill();
    }
    if (o.filter && !kind) c.filter = o.filter;
    c.drawImage(img, -w / 2, top, w, h);
    c.filter = 'none';
    // 받는 빛만큼만 보입니다: 어둠 속 실루엣을 모자란 빛만큼 겹쳐 그림 (좌우 밝기가 다르면 한쪽만 드러남)
    if (o.light && kind && kind !== 'dark') {
      const aL = 1 - o.light[0], aR = 1 - o.light[1], base = c.globalAlpha;
      if (Math.abs(aL - aR) < 0.08) {
        const a = clamp01((aL + aR) / 2), dk = a > 0.02 && variant(id, 'dark');
        if (dk) { c.globalAlpha = base * a; c.drawImage(dk, -w / 2, top, w, h); c.globalAlpha = base; }
      } else {
        const sh = shadeLayer(id, aL, aR);
        if (sh) c.drawImage(sh, -w / 2, top, w, h);
      }
    }
    const eyes = (o.dark || o.glow) ? 1 : (o.eyes || 0);
    if (eyes > 0.03 && d.eyes) {
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.min(1, eyes);
      c.shadowColor = '#fff'; c.shadowBlur = 16; c.fillStyle = '#fff';
      for (const e of d.eyes) { c.beginPath(); c.arc(-w / 2 + e[0] / img.width * w, top + e[1] / img.height * h, 4.5, 0, 7); c.fill(); }
      c.shadowBlur = 0; c.globalAlpha = base;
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
  // 불 꺼진 문 너머: 거의 아무것도 보이지 않습니다.
  // 사무실 불빛이 닿는 문턱 바닥만 희미하게 보이고, 그 너머는 어둠입니다.
  function darkCorridor(c, D) {
    const lit = doorScene(D);
    c.save();
    c.translate(D.x, D.y);
    c.beginPath(); c.rect(0, 0, D.w, D.h); c.clip();
    c.fillStyle = '#020203'; c.fillRect(0, 0, D.w, D.h);
    // 눈이 어둠에 익으면 겨우 느껴질 정도의 윤곽
    c.globalAlpha = 0.045; c.drawImage(lit, 0, 0, D.w, D.h);
    // 문턱 바닥: 아래로 갈수록(사무실에 가까울수록) 조금 더 보임
    const y0 = D.h * 0.8, n = 10, sy = lit.height / D.h;
    for (let i = 0; i < n; i++) {
      const y = y0 + (D.h - y0) * i / n, h = (D.h - y0) / n + 0.5;
      c.globalAlpha = 0.02 + 0.2 * Math.pow((i + 1) / n, 2);
      c.drawImage(lit, 0, y * sy, lit.width, h * sy, 0, y, D.w, h);
    }
    c.restore();
  }
  function officeBase() {
    if (officeCache) return officeCache;
    const W = 1600, H = 720, { cv, c } = bakeCanvas(W, H), rnd = rng('office');
    // 벽
    let g = c.createLinearGradient(0, 0, 0, 560);
    g.addColorStop(0, '#1a1f26'); g.addColorStop(1, '#2d343c');
    c.fillStyle = g; c.fillRect(0, 0, W, 560);
    speckle(c, rnd, 0, 62, W, 352, 3400, 0.07);
    // 벽 패널 이음새
    for (let x = 0; x < W; x += 160) {
      c.fillStyle = 'rgba(0,0,0,0.32)'; c.fillRect(x, 62, 3, 352);
      c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x + 3, 62, 1, 352);
    }
    // 타일 띠
    for (let y = 424; y < 560; y += 17) for (let x = 0; x < W; x += 17) {
      c.fillStyle = ((x + y) / 17) % 2 ? '#20323c' : '#0f181d'; c.fillRect(x, y, 17, 17);
      c.fillStyle = `rgba(0,0,0,${rnd() * 0.22})`; c.fillRect(x, y, 17, 17);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x, y, 17, 1); c.fillRect(x, y, 1, 17);
    }
    c.fillStyle = '#6b1d1d'; c.fillRect(0, 414, W, 10);
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(0, 414, W, 1);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 423, W, 2);
    // 천장 + 파이프
    c.fillStyle = '#08090b'; c.fillRect(0, 0, W, 62);
    for (const [py, pr, col] of [[30, 13, '#2f3338'], [50, 8, '#3a362f']]) {
      g = c.createLinearGradient(0, py - pr, 0, py + pr);
      g.addColorStop(0, shade(col, 0.45)); g.addColorStop(0.5, col); g.addColorStop(1, '#040404');
      c.fillStyle = g; c.fillRect(0, py - pr, W, pr * 2);
      for (let x = 120; x < W; x += 260) { c.fillStyle = '#101010'; c.fillRect(x, py - pr - 3, 10, pr * 2 + 6); }
    }
    g = c.createLinearGradient(0, 62, 0, 120);
    g.addColorStop(0, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 62, W, 58);
    c.strokeStyle = '#0a0a0a'; c.lineWidth = 3;
    for (let i = 0; i < 5; i++) { const x = 300 + i * 260; c.beginPath(); c.moveTo(x, 62); c.quadraticCurveTo(x + 60, 120 + rnd() * 40, x + 130, 62); c.stroke(); }
    // 바닥 (원근 체커)
    const back = 560, vx = 800;
    for (let i = 0; i < 7; i++) {
      const p0 = i / 7, p1 = (i + 1) / 7, e0 = p0 * p0, e1 = p1 * p1;
      const y0 = lerp(back, H, e0), y1 = lerp(back, H, e1), s0 = lerp(1, 2.6, e0), s1 = lerp(1, 2.6, e1);
      for (let j = -8; j < 28; j++) {
        const xa = j * 70, xb = (j + 1) * 70;
        poly(c, [[vx + (xa - vx) * s0, y0], [vx + (xb - vx) * s0, y0], [vx + (xb - vx) * s1, y1], [vx + (xa - vx) * s1, y1]], (i + j) % 2 ? '#25231f' : '#423e38');
        c.fillStyle = `rgba(0,0,0,${rnd() * 0.16})`; c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; c.stroke();
      }
    }
    // 벽과 바닥이 만나는 그림자
    g = c.createLinearGradient(0, back - 34, 0, back + 34);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, back - 34, W, 68);
    floorShine(c, 800, 655, 620, 62, '255,214,160', 0.16);
    // 문틀
    for (const side of ['left', 'right']) {
      const D = CONFIG.doors[side];
      g = c.createLinearGradient(D.x - 26, 0, D.x + D.w + 26, 0);
      g.addColorStop(0, '#26292f'); g.addColorStop(0.08, '#50555e'); g.addColorStop(0.92, '#50555e'); g.addColorStop(1, '#26292f');
      c.fillStyle = g; c.fillRect(D.x - 26, D.y - 26, D.w + 52, D.h + 26);
      for (let y = D.y - 26; y < D.y + D.h; y += 22) {
        c.fillStyle = ((y / 22) | 0) % 2 ? '#c9a31e' : '#141414';
        c.fillRect(D.x - 22, y, 12, 22); c.fillRect(D.x + D.w + 10, y, 12, 22);
      }
      darkCorridor(c, D);
      // 문틀 안쪽 그림자
      g = c.createLinearGradient(0, D.y, 0, D.y + 46);
      g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(D.x, D.y, D.w, 46);
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(D.x - 26, D.y - 26, D.w + 52, 2);
      c.fillStyle = '#7a7a7a';
      for (const bx of [D.x - 18, D.x + D.w + 14]) for (const by of [D.y - 16, D.y + D.h / 2, D.y + D.h - 20]) { c.beginPath(); c.arc(bx + 2, by, 3, 0, 7); c.fill(); }
      // 버튼 패널
      const px = side === 'left' ? 48 : 1468;
      c.fillStyle = 'rgba(0,0,0,0.45)'; rr(c, px + 5, 286, 84, 178, 6); c.fill();
      g = c.createLinearGradient(px, 0, px + 84, 0);
      g.addColorStop(0, '#42464e'); g.addColorStop(1, '#22252a');
      c.fillStyle = g; rr(c, px, 280, 84, 178, 6); c.fill();
      c.strokeStyle = '#101010'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#8c8c8c';
      for (const [sx, sy] of [[8, 8], [76, 8], [8, 170], [76, 170]]) { c.beginPath(); c.arc(px + sx, 280 + sy, 3, 0, 7); c.fill(); }
    }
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
    // 책상 그림자
    floorShine(c, 800, 646, 330, 26, '0,0,0', 0);
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.filter = 'blur(10px)';
    c.fillRect(530, 628, 540, 26);
    c.restore();
    // 책상 앞판
    g = c.createLinearGradient(0, 458, 0, 640);
    g.addColorStop(0, '#54402d'); g.addColorStop(1, '#1f150d');
    c.fillStyle = g; c.fillRect(545, 482, 510, 158);
    for (let i = 0; i < 90; i++) {   // 나뭇결
      c.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.07})`;
      c.fillRect(548 + rnd() * 500, 492 + rnd() * 145, 30 + rnd() * 130, 1);
    }
    c.fillStyle = 'rgba(0,0,0,0.42)'; for (let x = 630; x < 1050; x += 85) c.fillRect(x, 490, 2, 148);
    c.fillStyle = '#2f2317'; rr(c, 834, 506, 196, 52, 3); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#8a8172'; rr(c, 908, 528, 48, 7, 3); c.fill();
    // 상판
    g = c.createLinearGradient(0, 452, 0, 486);
    g.addColorStop(0, '#4f3c2a'); g.addColorStop(1, '#6d5540');
    c.fillStyle = g;
    poly(c, [[505, 486], [1095, 486], [1065, 452], [535, 452]]); c.fill();
    c.fillStyle = '#2b2016'; c.fillRect(505, 486, 590, 10);
    c.fillStyle = 'rgba(255,230,190,0.18)'; c.fillRect(505, 485, 590, 1);
    // 모니터 2대 (브라운관). 화면 내용은 officeLive 에서 실시간으로 그림
    for (const [mx, mw] of CRTS) {
      const mh = mw * 0.75, my = 455 - mh;
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(mx + 4, 452, mw - 8, 5);
      g = c.createLinearGradient(mx, my, mx, my + mh);
      g.addColorStop(0, '#47473f'); g.addColorStop(1, '#1b1b18');
      c.fillStyle = g; rr(c, mx, my, mw, mh, 10); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.1)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = '#050a07'; rr(c, mx + 12, my + 10, mw - 24, mh - 26, 8); c.fill();
      c.fillStyle = '#7dffa8'; c.beginPath(); c.arc(mx + mw - 18, my + mh - 8, 2, 0, 7); c.fill();
    }
    // 키보드, 서류, 컵, 인형
    poly(c, [[640, 476], [800, 476], [790, 462], [650, 462]], '#2c2c2a');
    for (let r = 0; r < 3; r++) for (let k = 0; k < 15; k++) {
      c.fillStyle = 'rgba(255,255,255,0.11)';
      c.fillRect(655 + k * 9.2 - r * 2, 464 + r * 4, 7, 2.4);
    }
    c.save(); c.translate(560, 470); c.rotate(-0.15); c.fillStyle = '#d6cfbe'; c.fillRect(0, -12, 70, 26); c.fillStyle = '#bdb6a5'; c.fillRect(6, -8, 50, 2); c.fillRect(6, -2, 44, 2); c.restore();
    c.save(); c.translate(950, 468); c.rotate(0.1); c.fillStyle = '#e2dccb'; c.fillRect(0, -10, 60, 22); c.restore();
    c.fillStyle = '#c33'; rr(c, 1000, 418, 26, 44, 4); c.fill(); c.fillStyle = '#eee'; c.fillRect(1000, 430, 26, 10);
    c.strokeStyle = '#ddd'; c.lineWidth = 3; c.beginPath(); c.moveTo(1015, 418); c.lineTo(1022, 396); c.stroke();
    c.fillStyle = '#ddd5c5'; rr(c, 1040, 436, 22, 24, 3); c.fill();
    c.strokeStyle = '#ddd5c5'; c.beginPath(); c.arc(1064, 446, 6, -1.4, 1.4); c.stroke();
    // 선풍기 받침
    c.fillStyle = '#1f1f1f'; c.fillRect(893, 420, 14, 36); rr(c, 870, 452, 60, 8, 3); c.fill();
    lightPool(c, W, H, 800, 380, 980, 0.66, 'rgba(255,214,150,0.05)');
    grime(c, rnd, W, H, 70);
    grain(c, W, H, 9);
    officeCache = cv; return cv;
  }
  // 전등 빛: 살짝 흔들리도록 따로 그려 둡니다
  const CRTS = [[590, 170], [772, 92]];
  let lampCache = null;
  function lampLayer() {
    if (lampCache) return lampCache;
    const { cv, c } = bakeCanvas(1600, 720, 0.5);
    c.filter = 'blur(12px)';
    const g = c.createLinearGradient(0, 130, 0, 650);
    g.addColorStop(0, 'rgba(255,224,165,0.27)'); g.addColorStop(0.6, 'rgba(255,214,150,0.1)'); g.addColorStop(1, 'rgba(255,214,150,0)');
    c.fillStyle = g;
    poly(c, [[765, 130], [835, 130], [1190, 650], [410, 650]]); c.fill();
    c.filter = 'none';
    let r = c.createRadialGradient(800, 470, 20, 800, 470, 470);
    r.addColorStop(0, 'rgba(255,220,165,0.3)'); r.addColorStop(1, 'rgba(255,220,165,0)');
    c.fillStyle = r; c.fillRect(0, 0, 1600, 720);
    r = c.createRadialGradient(800, 230, 10, 800, 230, 340);
    r.addColorStop(0, 'rgba(255,228,180,0.16)'); r.addColorStop(1, 'rgba(255,228,180,0)');
    c.fillStyle = r; c.fillRect(0, 0, 1600, 720);
    lampCache = cv;
    return cv;
  }
  // 사무실에서 움직이는 것들: 전등, 모니터 화면, 모니터 불빛
  function officeLive(c, S) {
    const off = !!S.powerOut;
    const sway = Math.sin(G.t * 0.7) * 0.012 + Math.sin(G.t * 1.9) * 0.003;
    if (!off) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.62 + 0.38 * Math.min(1, Math.max(0, S.power) / 40);
      c.drawImage(lampLayer(), sway * 460, 0, 1600, 720);
      c.restore();
    }
    // 전등 갓
    c.save(); c.translate(800, 62); c.rotate(sway);
    c.strokeStyle = '#0d0d0d'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 58); c.stroke();
    poly(c, [[-30, 58], [30, 58], [46, 78], [-46, 78]], '#2a2d31');
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(-30, 58, 60, 1);
    if (!off) {
      c.fillStyle = '#fff0c4'; c.fillRect(-26, 76, 52, 4);
      glowDot(c, 0, 80, 120, '255,226,170', 0.85);
    }
    c.restore();
    // 모니터
    const pct = Math.max(0, Math.ceil(S.power)), frame = Math.floor(G.t * 8);
    CRTS.forEach(([mx, mw], n) => {
      const mh = mw * 0.75, my = 455 - mh, sx = mx + 12, sy = my + 10, sw = mw - 24, sh = mh - 26;
      if (off) return;
      c.save();
      rr(c, sx, sy, sw, sh, 8); c.clip();
      const g = c.createRadialGradient(sx + sw / 2, sy + sh / 2, 4, sx + sw / 2, sy + sh / 2, sw * 0.7);
      g.addColorStop(0, 'rgba(70,235,130,0.42)'); g.addColorStop(1, 'rgba(14,70,36,0.2)');
      c.fillStyle = g; c.fillRect(sx, sy, sw, sh);
      c.textAlign = 'left'; c.fillStyle = '#9dffbe';
      if (n === 0) {
        c.font = 'bold 12px Consolas, monospace';
        c.fillText('> CAM SYS ONLINE', sx + 10, sy + 20);
        c.fillText(`> PWR ${pct}%`, sx + 10, sy + 36);
        c.fillText(`> ${UI.clockText(S.time)}`, sx + 10, sy + 52);
        if (frame % 8 < 4) c.fillRect(sx + 10, sy + 58, 7, 11);
        // 사용량 막대
        for (let i = 0; i < S.usage; i++) c.fillRect(sx + sw - 18 - i * 9, sy + sh - 16 - i * 4, 6, 8 + i * 4);
      } else {
        // 작은 모니터: 파형
        c.strokeStyle = '#9dffbe'; c.lineWidth = 1.5; c.beginPath();
        for (let i = 0; i <= sw; i += 3) {
          const v = Math.sin(i * 0.3 + G.t * 5) * Math.sin(i * 0.07 + G.t * 1.3) * (sh * 0.3);
          if (i === 0) c.moveTo(sx + i, sy + sh / 2 + v); else c.lineTo(sx + i, sy + sh / 2 + v);
        }
        c.stroke();
      }
      c.fillStyle = 'rgba(0,0,0,0.3)';
      for (let y = sy + ((frame * 2) % 3); y < sy + sh; y += 3) c.fillRect(sx, y, sw, 1);
      c.restore();
      glowDot(c, sx + sw / 2, sy + sh / 2, mw * 1.05, '70,255,140', 0.1 + Fx.hash(n, frame) * 0.025);
    });
  }
  function fan(c, x, y, a, on = true) {
    c.save(); c.translate(x, y);
    // 벽에 드리운 그림자
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(12, 7, 34, 0, 7); c.fill();
    if (on) { c.fillStyle = 'rgba(58,58,58,0.32)'; c.beginPath(); c.arc(0, 0, 31, 0, 7); c.fill(); }
    c.fillStyle = on ? 'rgba(24,24,24,0.72)' : '#1d1d1d';
    for (let i = 0; i < 3; i++) { c.save(); c.rotate(a + i * 2.094); c.beginPath(); c.ellipse(0, -15, 8, 16, 0, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = '#3a3a3a'; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill();
    c.strokeStyle = '#555'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 32, 0, 7); c.stroke();
    c.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(t) * 32, Math.sin(t) * 32); c.stroke(); }
    c.restore();
  }
  // ----- 사무실의 빛 -----
  // 책상 위 전등(흔들림), 모니터와 버튼 램프(고정), 문 밖 조명이 사무실로 새어 든 빛을 따로 만들어 두고
  // 매 프레임 작은 판에서 합칩니다. 작은 판이라 느린 컴퓨터에서도 부담이 없습니다.
  // 사무실 양 끝의 문 쪽은 전등 빛이 닿지 않아 어둠에 잠깁니다.
  const OFFICE_RES = 0.25;
  let officeLights = null, officeDarkCv = null, officeDarkX = null;
  function officeLightMaps() {
    if (officeLights) return officeLights;
    const W = CONFIG.officeWidth, mk = () => lightMap(W, 720, OFFICE_RES);
    // 책상 위 전등: 아래로 퍼지는 빛 + 책상과 바닥 + 뒷벽에 번진 빛
    const lamp = mk();
    lamp.beam(800, 140, 90, 800, 730, 1180, 0.9, 0.4);
    lamp.pool(800, 600, 620, 205, 0.72);
    lamp.pool(800, 300, 420, 290, 0.66);
    // 모니터 불빛과 문 버튼의 램프
    const fixed = mk();
    for (const [mx, mw] of CRTS) fixed.pool(mx + mw / 2, 455 - mw * 0.4, mw, mw * 0.8, 0.5);
    for (const k in CONFIG.buttons) { const b = CONFIG.buttons[k]; fixed.pool(b.x + b.w / 2, b.y + b.h / 2, 92, 92, 0.42); }
    // 문 밖 조명을 켰을 때 사무실로 새어 드는 빛: 문틀 둘레와 문 앞 바닥
    const spill = {};
    for (const side of ['left', 'right']) {
      const D = CONFIG.doors[side], cx = D.x + D.w / 2, m = mk(), dir = side === 'left' ? 1 : -1;
      m.pool(cx, D.y + D.h * 0.52, D.w * 1.15, D.h * 0.78, 0.5);
      m.beam(cx, D.y + D.h - 6, D.w + 24, cx + dir * 120, 735, 540, 0.72, 0.28);
      spill[side] = m.light(44);
    }
    officeLights = { lamp: lamp.light(40), fixed: fixed.light(22), spill, w: lamp.w, h: lamp.h };
    return officeLights;
  }
  // 사무실 그림 위에 어둠을 덮습니다 (사무실 좌표 그대로 호출).
  // spill = { left, right }: 문 밖 조명이 새어 드는 정도(0~1)
  function officeDark(c, S, spill) {
    const amb = ambientOf(0.07);
    if (amb >= 0.999 || S.powerOut) return;     // 정전 때는 달빛 연출이 따로 있습니다
    const L = officeLightMaps(), cw = L.lamp.width, ch = L.lamp.height;
    if (!officeDarkCv || officeDarkCv.width !== cw) { officeDarkCv = mkCanvas(cw, ch); officeDarkX = officeDarkCv.getContext('2d'); }
    const x = officeDarkX;
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.clearRect(0, 0, cw, ch);
    x.fillStyle = `rgba(0,0,0,${(1 - amb).toFixed(3)})`; x.fillRect(0, 0, cw, ch);
    x.globalCompositeOperation = 'destination-out';
    // 전등은 살짝 흔들리고, 전력이 떨어지면 빛이 약해집니다
    const sway = Math.sin(G.t * 0.7) * 0.012 + Math.sin(G.t * 1.9) * 0.003;
    x.globalAlpha = 0.72 + 0.28 * Math.min(1, Math.max(0, S.power) / 40);
    x.drawImage(L.lamp, sway * 460 * OFFICE_RES, 0);
    x.globalAlpha = 1;
    x.drawImage(L.fixed, 0, 0);
    for (const side of ['left', 'right']) {
      const a = spill ? spill[side] : 0;
      if (a > 0.01) { x.globalAlpha = Math.min(1, a); x.drawImage(L.spill[side], 0, 0); }
    }
    x.globalAlpha = 1;
    c.drawImage(officeDarkCv, LM_PAD, LM_PAD, L.w, L.h, 0, 0, CONFIG.officeWidth, 720);
  }

  // ----- 문 밖 -----
  // 문은 복도의 옆면으로 나 있어서, 문 밖으로는 바로 앞의 맞은편 벽만 보입니다.
  // 조명을 켜도 '비추고 있다'는 느낌만 납니다: 민무늬 벽에 위에서 떨어지는 빛이 번질 뿐, 볼 것은 없습니다.
  // 그래서 그 빛 속에 누가 서 있으면 그것만 보입니다.
  const litCache = {};
  function doorScene(D) {
    const key = D.x;
    if (litCache[key]) return litCache[key];
    const W = D.w, H = D.h, { cv, c: x } = bakeCanvas(W, H), rnd = rng('lit' + key);
    const floorY = H * 0.9;
    // 맞은편 벽 (무늬 없음)
    let g = x.createLinearGradient(0, 0, 0, floorY);
    g.addColorStop(0, '#4a4f55'); g.addColorStop(1, '#3a3e43');
    x.fillStyle = g; x.fillRect(0, 0, W, floorY);
    speckle(x, rnd, 0, 0, W, floorY, 260, 0.05);
    // 벽 아래 걸레받이와 바닥
    x.fillStyle = '#202225'; x.fillRect(0, floorY - 8, W, 8);
    x.fillStyle = '#2c2b28'; x.fillRect(0, floorY, W, H - floorY);
    grime(x, rnd, W, H, 8);
    // 문 위의 등 하나가 위에서 비춥니다. 양옆과 아래는 빛이 닿지 않습니다.
    const M = lightMap(W, H, 0.5);
    M.beam(W / 2, -20, W * 0.2, W / 2, H * 0.92, W * 1.05, 0.7, 0.12);
    M.pool(W / 2, H * 0.24, W * 0.62, H * 0.36, 0.55);
    const d = shadowDepth() > 0 ? M.dark(ambientOf(0.03), 16) : null;
    if (d) d.draw(x);
    lightCone(x, W / 2, -14, 44, W * 1.25, H * 0.9, '255,226,170', 0.13);
    return (litCache[key] = cv);
  }
  function litDoor(c, D) {
    c.drawImage(doorScene(D), D.x, D.y, D.w, D.h);
  }
  // 문으로 새어 나오는 복도 불빛이 사무실 바닥과 문틀을 비춤
  function doorSpill(c, D, side, a) {
    if (a <= 0) return;
    const y0 = D.y + D.h;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = a;
    let g = c.createLinearGradient(0, y0, 0, 720);
    g.addColorStop(0, 'rgba(255,220,160,0.3)'); g.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(D.x, y0); c.lineTo(D.x + D.w, y0);
    c.lineTo(D.x + D.w + (side === 'left' ? 230 : 30), 720); c.lineTo(D.x - (side === 'left' ? 30 : 230), 720);
    c.closePath(); c.fill();
    const cx = D.x + D.w / 2, cy = D.y + D.h * 0.42;
    g = c.createRadialGradient(cx, cy, D.w * 0.4, cx, cy, 380);
    g.addColorStop(0, 'rgba(255,220,160,0.15)'); g.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = g; c.fillRect(cx - 380, cy - 380, 760, 760);
    c.restore();
  }
  // 문 앞 괴물의 자리. ratio = 얼마나 기다렸는지(0~1). 오래 기다릴수록 문으로 다가와 커집니다.
  function doorSpot(D, ratio) {
    return { x: D.x + D.w / 2, y: D.y + D.h + 6 + ratio * 50, s: 0.84 + 0.46 * ratio * ratio };
  }
  // 문 앞 괴물이 받는 빛 (0~1). 처음에는 빛의 가장자리에 반쯤 묻혀 있다가, 다가올수록 환하게 드러납니다.
  const doorLight = (D, ratio) => lerp(0.5, 1, smooth(ratio * 1.25));
  // 문 앞에 선 괴물. lit = 문 밖 조명을 켰는지 (끄면 어둠 속 실루엣과 눈만)
  function monsterAtDoor(c, id, D, ratio = 0, lit = true) {
    const sp = doorSpot(D, ratio);
    c.save(); c.beginPath(); c.rect(D.x, D.y, D.w, D.h); c.clip();
    const shake = ratio > 0.75 && !Save.data.reduceFlash ? (Math.random() - 0.5) * 3 : 0;
    if (lit) {
      const v = doorLight(D, ratio), l = [v, v];
      drawMonster(c, id, sp.x + shake, sp.y, sp.s, { kind: 'door', alive: true, body: true, light: l, eyes: eyeGlow(l) });
    } else drawMonster(c, id, sp.x + shake, sp.y, sp.s, { dark: true, alive: true, body: true });
    c.restore();
  }
  function shutter(c, D, off, litBehind) {
    const y = D.y + off;
    const g = c.createLinearGradient(D.x, 0, D.x + D.w, 0);
    g.addColorStop(0, '#22252a'); g.addColorStop(0.5, '#555a63'); g.addColorStop(1, '#22252a');
    c.fillStyle = g; c.fillRect(D.x, y, D.w, D.h);
    for (let i = 0, n = 0; i < D.h - 30; i += 30, n++) {
      c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(D.x, y + i, D.w, 2);
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(D.x, y + i + 24, D.w, 6);
      // 녹과 흠집
      if (Fx.hash(n, D.x) > 0.55) {
        c.fillStyle = 'rgba(96,58,30,0.28)';
        c.fillRect(D.x + Fx.hash(n + 3, D.x) * D.w * 0.8, y + i + 3, 16 + Fx.hash(n + 5, D.x) * 44, 20);
      }
    }
    for (let i = 0; i < D.w; i += 28) { c.fillStyle = (i / 28) % 2 ? '#c9a31e' : '#111'; c.fillRect(D.x + i, y + D.h - 26, 28, 26); }
    c.fillStyle = '#171717'; c.fillRect(D.x, y + D.h - 30, D.w, 4);
    // 문 아래 틈으로 새는 불빛
    if (litBehind && off === 0) {
      c.fillStyle = 'rgba(255,226,170,0.75)'; c.fillRect(D.x, D.y + D.h - 2, D.w, 2);
    }
  }

  // =================================================================
  //  CCTV 방
  // =================================================================
  // 벽과 바닥의 원래 색입니다. 어둡게 보이는 것은 색 때문이 아니라 빛이 닿지 않아서여야 하므로,
  // 색 자체는 밝게 두고 어둠은 조명(RIGS)이 만듭니다.
  const PAL = {
    diner: { ceil: '#202226', wall: '#434b5c', backWall: '#485066', tileA: '#c2bcab', tileB: '#26262a', stripe: '#9c2a2a', floorA: '#6b665c', floorB: '#262624' },
    stage: { ceil: '#19151b', wall: '#3d2d3f', backWall: '#3d2d3f', tileA: '#54405a', tileB: '#241a27', stripe: '#b08c28', floorA: '#655e54', floorB: '#201f1e' },
    back: { ceil: '#1a1b1e', wall: '#474d53', tileA: '#5a6168', tileB: '#33373b', stripe: '#555555', floorA: '#55534c', floorB: '#2d2c29' },
    hallway: { ceil: '#1e2025', wall: '#465362', tileA: '#b8b2a1', tileB: '#25262a', stripe: '#8f2828', floorA: '#6a655b', floorB: '#252523' },
    rest: { ceil: '#17191c', wall: '#7b8185', backWall: '#7b8185', tileA: '#949ca0', tileB: '#6c7478', stripe: '#3a6a8a', floorA: '#61666a', floorB: '#36393c' },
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

  // ----- 방마다의 원근과 광원 -----
  // 좌표는 방 기준: x 0(왼쪽 벽)~1(오른쪽 벽), y 0(천장)~1(바닥), z 0(카메라 쪽)~1(안쪽 벽)
  //   lights  그 방에 켜져 있는 등. 등이 닿지 않는 곳은 어둠에 잠깁니다. (r = 닿는 거리, a = 세기)
  //   spots   괴물이 서는 자리 [x, z]
  //   near    카메라 바로 앞에 설 때의 화면 위치 [x, y, 크기]
  //   up      바닥보다 높은 곳(무대 단상)에 설 때의 높이(px),  eyeY = 그때 빛을 재는 높이
  //   flicker 등이 가끔 깜빡이는 방 (숫자는 방마다 박자가 다르게 하는 값)
  const EYE = 0.8;       // 카메라에서 화면 앞면까지의 거리 (방 너비 = 1). 방의 깊이 = (zMax - 1) × EYE
  const PERSON = 1.1;    // 인물 크기
  // 갓을 쓴 전등: 아래로 넓게 퍼지고 천장은 비추지 않습니다
  const lampDown = (x, y, z, r, a) => ({ x, y, z, r, a, to: [x, 1, z], spread: 78, soft: 26 });
  // 스포트라이트: to 를 향해 좁게 비춥니다
  const spot = (x, y, z, to, r, a, spread = 14, soft = 7) => ({ x, y, z, r, a, to, spread, soft });
  const HALL_BW = { x: 548, y: 236, w: 184, h: 184 }, CORNER_BW = { x: 110, y: 40, w: 1060, h: 580 };
  const COVE_BOX = { x: 340, y: 110, w: 600, h: 524 };   // 커튼 무대의 틀 (커튼은 실시간으로 그립니다)
  const RIGS = {
    // 메인 무대: 스포트라이트 두 개가 무대만 비춥니다. 객석은 어둠.
    stage: { bw: { x: 220, y: 90, w: 840, h: 420 }, zMax: 4, ambient: 0.035, up: 110, eyeY: 0.3,
      lights: [
        spot(0.3, 0.02, 0.3, [0.34, 0.8, 0.82], 3.6, 0.95),
        spot(0.72, 0.02, 0.3, [0.67, 0.8, 0.82], 3.6, 0.9),
        { x: 0.5, y: 0.15, z: 0.98, r: 0.42, a: 0.55 },            // 간판 전구
      ],
      spots: { m1: [0.2, 0.66], m4: [0.44, 0.7], m2: [0.68, 0.66] } },
    // 식당 홀: 식탁 위 전등 셋 중 가운데 하나만 켜져 있습니다.
    hall: { bw: { x: 260, y: 130, w: 760, h: 330 }, zMax: 5, ambient: 0.035,
      lights: [
        lampDown(0.5, 0.28, 0.5, 0.72, 1.5),
        { x: 0.5, y: 0.1, z: 0.985, r: 0.32, a: 0.75 },            // 간판 위 작은 등
      ],
      spots: { m1: [0.3, 0.4], m2: [0.66, 0.56], m4: [0.5, 0.48] } },
    // 커튼 무대: 스포트라이트 하나가 커튼만 비춥니다.
    cove: { bw: { x: 200, y: 80, w: 880, h: 470 }, zMax: 3, ambient: 0.03,
      lights: [spot(0.5, 0.02, 0.15, [0.5, 0.56, 1], 3.6, 0.95, 12, 5)] },
    // 백스테이지: 줄에 매달린 알전구 하나.
    backstage: { bw: { x: 180, y: 70, w: 920, h: 470 }, zMax: 3, ambient: 0.035,
      lights: [{ x: 0.5, y: 0.22, z: 0.72, r: 0.78, a: 1.35 }],
      spots: { m1: [0.6, 0.42] } },
    // 창고: 가운데 전등 하나. 선반 양 끝과 구석은 어둠.
    storage: { bw: { x: 230, y: 100, w: 820, h: 430 }, zMax: 3.5, ambient: 0.035,
      lights: [lampDown(0.5, 0.14, 0.6, 1.1, 1.4)],
      spots: { m1: [0.24, 0.42] } },
    // 서쪽 복도: 카메라 가까운 등 하나만 켜져 있고, 그 너머는 보이지 않습니다.
    westHall: { bw: HALL_BW, zMax: 12, ambient: 0.03, flicker: 1, panels: [0.2, 0.5, 0.8],
      lights: [lampDown(0.5, 0.04, 0.2, 1.3, 1.3)],
      spots: { m1: [0.36, 0.22] } },
    // 동쪽 복도: 켜진 등이 더 멀리 있어 앞쪽이 어둡습니다.
    eastHall: { bw: HALL_BW, zMax: 12, ambient: 0.03, panels: [0.06, 0.32, 0.6, 0.86],
      lights: [lampDown(0.5, 0.04, 0.32, 1.5, 1.25)],
      spots: { m2: [0.62, 0.34], m4: [0.38, 0.3] } },
    // 복도 끝: 천장 등이 한쪽 귀퉁이에만 있어 반대쪽 벽은 어둡습니다.
    westCorner: { bw: CORNER_BW, zMax: 1.6, ambient: 0.035,
      lights: [lampDown(0.3, 0.04, 0.35, 0.7, 1.4)],
      near: { m1: [256, 780, 1.35] } },
    eastCorner: { bw: CORNER_BW, zMax: 1.6, ambient: 0.035,
      lights: [lampDown(0.7, 0.04, 0.35, 0.7, 1.4)],
      near: { m2: [768, 780, 1.35], m4: [512, 780, 1.35] } },
    // 화장실: 형광등 둘 중 오른쪽 하나만 살아 있습니다.
    restroom: { bw: { x: 200, y: 80, w: 880, h: 460 }, zMax: 3, ambient: 0.035, flicker: 2,
      lights: [lampDown(0.73, 0.03, 0.61, 0.86, 1.35)],
      spots: { m2: [0.62, 0.5], m4: [0.3, 0.34] } },
    default: { bw: { x: 240, y: 110, w: 800, h: 400 }, zMax: 4, ambient: 0.05,
      lights: [lampDown(0.5, 0.12, 0.5, 1.2, 1.3)] },
  };
  const rigCache = {};
  function roomRig(room) {
    if (!rigCache[room]) {
      const def = RIGS[room] || RIGS.default, R = Room(def.bw, 1280, 720, def.zMax);
      rigCache[room] = { R, def, LR: Lights(R, { deep: (def.zMax - 1) * EYE, tall: 720 / 1280, ambient: def.ambient, lights: def.lights }) };
    }
    return rigCache[room];
  }
  // 방의 한 점이 광원에서 받는 빛 (0~1). 테스트와 조명 조정에 씁니다.
  const roomLight = (room, x, y, z) => roomRig(room).LR.at(x, y, z);

  // 방 그리기: ① 벽과 물건을 전부 보이게 그리고 ② 어둠 판을 덮은 뒤 ③ 불빛(전구, 빛줄기)을 그 위에 그립니다
  function drawRoomArt(c, room) {
    const W = 1280, H = 720, rnd = rng(room), rig = roomRig(room), R = rig.R, def = rig.def, bw = R.bw;
    const p3 = (x, y, z) => P3(R, x, y, z);
    let glow = null, except = null;
    switch (room) {
      case 'stage': {
        shell(c, R, PAL.stage);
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
        const uF = 0.6, sh = def.up;
        const a = up(R.floor(0.04, uF), sh), b = up(R.floor(0.96, uF), sh), fa = R.floor(0.04, uF), fb = R.floor(0.96, uF);
        poly(c, [up(R.back(0.04, 1), sh), up(R.back(0.96, 1), sh), b, a], '#7a5a3a');
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2;
        for (let k = 1; k < 12; k++) { const p = up(R.floor(lerp(0.04, 0.96, k / 12), uF), sh); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(lerp(bw.x, bw.x + bw.w, lerp(0.04, 0.96, k / 12)), bw.y + bw.h - sh * bw.h / H); c.stroke(); }
        poly(c, [a, b, fb, fa], '#3a2414');
        for (let i = 0; i < 18; i++) { const x = lerp(a[0], b[0], (i + 0.5) / 18); c.fillStyle = ['#e33', '#3c3', '#36e', '#ec3'][i % 4]; c.beginPath(); c.arc(x, a[1] + 14, 5, 0, 7); c.fill(); }
        // 스피커
        for (const sx of [70, 1120]) { c.fillStyle = '#141414'; c.fillRect(sx, 300, 90, 170); c.fillStyle = '#262626'; c.beginPath(); c.arc(sx + 45, 350, 26, 0, 7); c.arc(sx + 45, 425, 34, 0, 7); c.fill(); }
        // 천장의 스포트라이트 몸체
        const spots = def.lights.slice(0, 2);
        for (const l of spots) { const p = p3(l.x, l.y, l.z); c.fillStyle = '#0b0b0d'; rr(c, p[0] - 18, p[1] - 6, 36, 22, 4); c.fill(); }
        glow = () => {
          spots.forEach((l, i) => {
            const col = i ? '196,216,255' : '255,196,150', s0 = p3(l.x, l.y, l.z), s1 = p3(l.to[0], l.to[1], l.to[2]);
            glowDot(c, s0[0], s0[1] + 12, 44, col, 0.9);
            lightBeam(c, s0[0], s0[1] + 12, 24, s1[0], s1[1] - sh * s1[2], 320 * s1[2], col, 0.2);
          });
          // 간판 전구는 스스로 빛납니다
          for (let i = 0; i < 14; i++) { const x = 482 + i * 24; glowDot(c, x, 128, 10, '255,224,150', 0.85); glowDot(c, x, 182, 10, '255,224,150', 0.85); }
        };
        break;
      }
      case 'hall': {
        shell(c, R, PAL.diner);
        photoPoster(c, 290, 150, 95, 172, Assets.poster(3), '#2a3a5a');
        photoPoster(c, 410, 150, 104, 172, Assets.poster(0), '#3a1f2f');
        framedPoster(c, 545, 160, 190, 70, '#1d3a33', (c, x, y, w, h) => T(c, 'HYUNHWA', x + w / 2, y + 46, { size: 28, bold: true, align: 'center', color: '#f2efe0' }));
        star(c, 590, 270, 16, '#d8a830'); star(c, 640, 262, 22, '#f2c84a'); star(c, 690, 270, 16, '#d8a830');
        photoPoster(c, 762, 150, 128, 172, Assets.poster(2), '#5a2a2a');
        photoPoster(c, 912, 170, 86, 92, Assets.poster(1), '#5a2a2a');
        banner(c, 0, 1280, 40, 30, ['#c33', '#fc3', '#36c', '#3a3']);
        balloons(c, rnd, [[90, 230, '#d33'], [140, 200, '#39d'], [1150, 220, '#dc3'], [1200, 250, '#3b5']]);
        tables(c, R, [[0.08, 0.3, 0.12, 0.85], [0.4, 0.6, 0.12, 0.85], [0.7, 0.92, 0.12, 0.85]], rnd);
        // 간판 위의 작은 등
        c.fillStyle = '#17181a'; c.fillRect(626, 138, 28, 9);
        // 식탁 위 전등 세 개 (가운데 것만 켜져 있음)
        for (const lx of [0.19, 0.5, 0.81]) lampBody(c, R, Object.assign({}, def.lights[0], { x: lx }));
        glow = () => {
          lampGlow(c, R, def.lights[0], '255,225,170', { spread: 600, shine: 340 });
          c.fillStyle = '#fff1c9'; c.fillRect(630, 146, 20, 3);
          glowDot(c, 640, 150, 60, '255,232,190', 0.6);
        };
        break;
      }
      case 'cove': {
        shell(c, R, { ...PAL.stage, backWall: '#1d1424' });
        for (let i = 0; i < 40; i++) star(c, 220 + rnd() * 840, 90 + rnd() * 260, 3 + rnd() * 5, 'rgba(230,200,120,0.35)');
        // 작은 무대 틀
        c.fillStyle = '#3a2416'; c.fillRect(350, 110, 580, 490);
        c.fillStyle = '#1a0e0e'; c.fillRect(380, 140, 520, 440);
        c.fillStyle = '#5a3a20'; c.fillRect(340, 580, 600, 34);
        c.fillStyle = '#2a180c'; c.fillRect(340, 614, 600, 20);
        rr(c, 520, 64, 240, 54, 8); c.fillStyle = '#20141c'; c.fill(); c.strokeStyle = '#b8902a'; c.lineWidth = 3; c.stroke();
        T(c, 'CURTAIN', 640, 101, { size: 28, bold: true, align: 'center', color: '#f4d06a' });
        star(c, 490, 91, 16, '#d8a830'); star(c, 790, 91, 16, '#d8a830');
        // 천장의 스포트라이트 몸체
        const l = def.lights[0], sp = p3(l.x, l.y, l.z);
        c.fillStyle = '#0b0b0d'; rr(c, sp[0] - 20, sp[1] - 6, 40, 22, 4); c.fill();
        except = COVE_BOX;     // 틀 안쪽은 drawCove 가 커튼을 그린 뒤에 어둠을 덮습니다
        glow = () => {
          glowDot(c, sp[0], sp[1] + 12, 48, '235,205,255', 0.9);
          lightBeam(c, sp[0], sp[1] + 12, 30, 640, 360, 430, '235,205,255', 0.16);
        };
        break;
      }
      case 'backstage': {
        shell(c, R, PAL.back);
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
        // 줄에 매달린 알전구
        const bl = def.lights[0], bp = p3(bl.x, bl.y, bl.z), bt = R.ceil(bl.x, bl.z);
        c.strokeStyle = '#111'; c.lineWidth = 2; c.beginPath(); c.moveTo(bp[0], bt[1]); c.lineTo(bp[0], bp[1] - 9); c.stroke();
        glow = () => {
          c.fillStyle = '#fff3cc'; c.beginPath(); c.arc(bp[0], bp[1], 9, 0, 7); c.fill();
          glowDot(c, bp[0], bp[1], 150, '255,232,180', 0.85);
        };
        break;
      }
      case 'storage': {
        shell(c, R, PAL.back);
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
        T(c, 'PARTY', bw.x + 210, bw.y + 22, { size: 18, bold: true, align: 'center', color: '#ccc' });
        T(c, 'CLEANING', bw.x + 610, bw.y + 22, { size: 18, bold: true, align: 'center', color: '#ccc' });
        const p = R.floor(0.8, 0.35);
        c.fillStyle = '#d8b020'; rr(c, p[0] - 40 * p[2], p[1] - 60 * p[2], 80 * p[2], 60 * p[2], 6); c.fill();
        c.strokeStyle = '#8a6a3a'; c.lineWidth = 5; c.beginPath(); c.moveTo(p[0], p[1] - 50 * p[2]); c.lineTo(p[0] + 40, p[1] - 260 * p[2]); c.stroke();
        lampBody(c, R, def.lights[0]);
        glow = () => lampGlow(c, R, def.lights[0], '255,228,175', { spread: 560, shine: 320 });
        break;
      }
      case 'westHall': case 'eastHall': {
        shell(c, R, PAL.hallway, { floorCols: 6, floorRows: 18, bandRows: 18, ceilRows: 12 });
        // 복도 끝은 불빛이 닿지 않아 보이지 않습니다
        c.fillStyle = '#040405'; c.fillRect(bw.x, bw.y, bw.w, bw.h);
        let pi = room === 'westHall' ? 0 : 2;
        for (const u of [0.14, 0.44, 0.74]) {
          sidePoster(c, R.left, 0.18, 0.56, u, u + 0.12, '#3a5070', Assets.poster(pi++), true);
          sidePoster(c, R.right, 0.18, 0.56, u + 0.06, u + 0.16, '#6a3040', Assets.poster(pi++), false);
        }
        poly(c, quad(room === 'westHall' ? R.right : R.left, 0.15, 1, 0.52, 0.62), '#050505');
        // 천장 등: 켜진 것은 하나뿐이고 나머지는 꺼져 있습니다
        const on = def.lights[0];
        for (const u of def.panels) poly(c, quad(R.ceil, 0.4, 0.6, u - 0.03, u + 0.03), '#2b2c2e');
        glow = () => {
          poly(c, quad(R.ceil, 0.4, 0.6, on.z - 0.03, on.z + 0.03), '#fff3d2');
          const lp = R.ceil(0.5, on.z), fp = R.floor(0.5, on.z);
          glowDot(c, lp[0], lp[1], 150 * lp[2] + 26, '255,236,190', 0.85);
          lightCone(c, lp[0], lp[1], 110 * lp[2], 560 * lp[2], fp[1] - lp[1], '255,236,190', 0.1);
          floorShine(c, fp[0], fp[1], 330 * fp[2] + 20, 60 * fp[2] + 6, '255,232,185', 0.22);
        };
        break;
      }
      case 'westCorner': case 'eastCorner': {
        shell(c, R, PAL.hallway, { floorRows: 3, bandRows: 2, ceilRows: 2 });
        framedPoster(c, 420, 110, 440, 270, '#2a2236', (c, x, y, w, h) => {
          T(c, 'RULES', x + w / 2, y + 50, { size: 30, bold: true, align: 'center', color: '#f2c84a' });
          ['1. DO NOT RUN', '2. DO NOT TOUCH', '3. GO HOME AT NIGHT'].forEach((l, i) => T(c, l, x + 40, y + 110 + i * 46, { size: 24, color: '#eee' }));
        });
        photoPoster(c, 200, 120, 160, 230, Assets.poster(room === 'westCorner' ? 0 : 3), '#3a1f2f');
        c.fillStyle = '#8a6a40'; c.fillRect(920, 140, 180, 140);
        for (let i = 0; i < 5; i++) { c.fillStyle = ['#ffe', '#fec', '#cef', '#efc', '#fdd'][i]; c.save(); c.translate(940 + (i % 3) * 52, 160 + Math.floor(i / 3) * 60); c.rotate((rnd() - 0.5) * 0.3); c.fillRect(0, 0, 40, 44); c.restore(); }
        const tx = room === 'westCorner' ? 240 : 1000;
        c.fillStyle = '#2f3438'; rr(c, tx, 470, 80, 130, 6); c.fill(); c.fillStyle = '#3f464b'; c.fillRect(tx - 6, 462, 92, 14);
        // 천장 등은 한쪽 귀퉁이에만 달려 있습니다
        const l = def.lights[0], lp = p3(l.x, 0.01, l.z);
        c.fillStyle = '#1b1c1e'; c.beginPath(); c.ellipse(lp[0], lp[1] + 6, 46, 12, 0, 0, 7); c.fill();
        glow = () => {
          c.fillStyle = '#fff3d2'; c.beginPath(); c.ellipse(lp[0], lp[1] + 9, 34, 8, 0, 0, 7); c.fill();
          glowDot(c, lp[0], lp[1] + 10, 130, '255,236,190', 0.8);
          lightCone(c, lp[0], lp[1] + 10, 80, 620, 640, '255,236,190', 0.09);
        };
        break;
      }
      case 'restroom': {
        shell(c, R, PAL.rest, { floorCols: 20, floorRows: 10 });
        for (let i = 0; i < 4; i++) {
          const x = bw.x + 60 + i * 200;
          c.fillStyle = '#4a5a68'; c.fillRect(x, bw.y + 70, 170, bw.h - 110);
          c.fillStyle = '#3a4854'; c.fillRect(x + 6, bw.y + 76, 158, bw.h - 122);
          c.fillStyle = '#ccc'; c.fillRect(x + 140, bw.y + 230, 12, 6);
          c.fillStyle = '#0a0a0a'; c.fillRect(x, bw.y + bw.h - 40, 170, 40);
        }
        c.fillStyle = '#2a5a8a'; c.beginPath(); c.arc(560, 120, 22, 0, 7); c.fill();
        c.fillStyle = '#8a2a3a'; c.beginPath(); c.arc(720, 120, 22, 0, 7); c.fill();
        T(c, 'M', 560, 128, { size: 20, bold: true, align: 'center' }); T(c, 'W', 720, 128, { size: 20, bold: true, align: 'center' });
        // 형광등 두 개 (왼쪽 것은 나갔습니다)
        const on = def.lights[0];
        const tube = (x, col) => { const p = p3(x, 0.02, on.z); c.fillStyle = col; c.fillRect(p[0] - 70, p[1] - 4, 140, 8); return p; };
        tube(0.27, '#33383d'); tube(on.x, '#33383d');
        glow = () => {
          const p = tube(on.x, '#eef6ff');
          glowDot(c, p[0], p[1], 170, '215,235,255', 0.75);
          lightCone(c, p[0], p[1] + 4, 130, 520, 500, '215,235,255', 0.1);
        };
        break;
      }
      default:
        shell(c, R, PAL.diner);
        lampBody(c, R, def.lights[0]);
        glow = () => lampGlow(c, R, def.lights[0], '255,228,175');
    }
    // 빛이 닿는 곳만 남기고, 그 위에 불빛을 그립니다
    rig.LR.paint(c, except);
    if (glow) glow();
    grime(c, rnd, W, H, 45);
    grain(c, W, H, 7);
    // CCTV 색감과 비네트는 Fx.gradeCctv 에서 인물까지 그린 뒤에 입힙니다
  }
  const camCache = {};
  function camBase(room) {
    if (!camCache[room]) {
      const { cv, c } = bakeCanvas(1280, 720);
      drawRoomArt(c, room);
      camCache[room] = cv;
    }
    return camCache[room];
  }

  const SLOT = { m1: 0.2, m2: 0.6, m3: 0.4, m4: 0.4 };   // 자리가 정해지지 않은 방에서의 화면 가로 위치
  // 괴물이 그 방에서 서는 자리: 화면 위치(x, y, s)와 방 좌표(rx, rz)
  function camSpot(id, room) {
    const rig = roomRig(room), def = rig.def;
    if (def.spots && def.spots[id]) {
      const [rx, rz] = def.spots[id], f = rig.R.floor(rx, rz);
      return { x: f[0], y: f[1] - (def.up || 0) * f[2], s: f[2] * PERSON, rx, rz };
    }
    const n = (def.near && def.near[id]) || [1280 * SLOT[id], 650, 0.95];
    const q = rig.LR.floorAt(n[0], n[1]);
    return { x: n[0], y: n[1], s: n[2], rx: q[0], rz: q[1] };
  }
  function drawInCam(c, id, room) {
    const sp = camSpot(id, room), rig = roomRig(room);
    // 그 자리에 닿는 빛만큼만 보이고, 어두우면 눈이 빛납니다
    const l = rig.LR.sprite(sp.rx, sp.rz, rig.def.eyeY || 0.45);
    drawMonster(c, id, sp.x, sp.y, sp.s, { kind: 'cam', body: true, alive: true, light: l, eyes: eyeGlow(l) });
  }
  // 방 화면의 아무 위치(x, y)에 선 괴물을 그 자리에 닿는 빛으로 그림 (타이틀의 복도 화면처럼 자리가 정해지지 않은 곳)
  function drawLitAt(c, id, room, x, y, s) {
    const { LR } = roomRig(room), q = LR.floorAt(x, y), l = LR.sprite(q[0], q[1]);
    drawMonster(c, id, x, y, s, { kind: 'cam', body: true, alive: true, light: l, eyes: eyeGlow(l) });
  }
  // 그 방의 등이 비추는 곳 [x, y, 반지름] (화면 좌표). 먼지를 빛 속에만 보이게 할 때 씁니다.
  function roomSpot(room) {
    const rig = roomRig(room), l = rig.def.lights[0], p = P3(rig.R, l.to ? l.to[0] : l.x, Math.min(1, l.y + 0.4), l.to ? (l.z + l.to[2]) / 2 : l.z);
    return [p[0], p[1], 140 + 300 * p[2]];
  }
  // 일부 방의 등은 가끔 깜빡입니다 (그 순간 화면 전체가 어두워짐)
  function roomFlicker(c, room) {
    const k = roomRig(room).def.flicker;
    if (!k || Save.data.reduceFlash) return;
    const t = G.t + k * 3.7, cyc = Math.floor(t / 4.3), ph = (t / 4.3) % 1, n = Math.floor(t / 0.08);
    if (ph > 0.11 || Fx.hash(n, cyc) < 0.45) return;      // 4.3초마다 잠깐, 그 안에서도 듬성듬성
    c.fillStyle = `rgba(0,0,0,${(0.3 + Fx.hash(n + 5, cyc) * 0.4).toFixed(2)})`;
    c.fillRect(0, 0, 1280, 720);
  }
  function drawCove(c, stage) {
    const L = 380, R = 900, B = 580, TOP = 140, mid = 640;
    const gap = [0, 46, 190, 520][stage] || 0;
    if (stage === 1 || stage === 2) {
      c.save(); c.beginPath(); c.rect(mid - gap / 2, TOP, gap, B - TOP); c.clip();
      drawMonster(c, 'm3', mid, B + (stage === 1 ? 40 : 10), stage === 1 ? 1.1 : 1.15, { kind: 'cam', alive: true });
      if (stage === 1) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(mid - gap / 2, TOP, gap, B - TOP); }
      c.restore();
    }
    if (stage === 3) {
      c.save(); c.translate(mid, 370); c.rotate(-0.03);
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(-114, -34, 240, 80);
      c.fillStyle = '#d8d0bc'; c.fillRect(-120, -40, 240, 80);
      T(c, 'CLOSED', 0, 12, { size: 30, bold: true, align: 'center', color: '#222' });
      c.restore();
    }
    const curtain = (x0, x1) => {
      if (x1 - x0 <= 0) return;
      const fold = 26;
      for (let x = x0, n = 0; x < x1; x += fold, n++) {
        const w = Math.min(fold, x1 - x), g = c.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, '#2b0f38'); g.addColorStop(0.45, n % 2 ? '#8a3aa8' : '#7a3296'); g.addColorStop(1, '#2b0f38');
        c.fillStyle = g; c.fillRect(x, TOP, w, B - TOP);
      }
      // 위쪽 그림자와 바닥 그림자
      let g = c.createLinearGradient(0, TOP, 0, TOP + 80);
      g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x0, TOP, x1 - x0, 80);
      g = c.createLinearGradient(0, B - 90, 0, B);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.65)');
      c.fillStyle = g; c.fillRect(x0, B - 90, x1 - x0, 90);
      c.fillStyle = '#a5832a'; c.fillRect(x0, B - 8, x1 - x0, 3);
    };
    if (stage === 3) { curtain(L, L + 60); curtain(R - 60, R); }
    else { curtain(L, mid - gap / 2); curtain(mid + gap / 2, R); }
    // 스포트라이트가 닿는 곳만 보이게 합니다 (틀 안쪽은 방을 미리 그릴 때 어둠을 덮지 않았음)
    const dk = roomRig('cove').LR.dark();
    if (dk) {
      c.save(); c.beginPath(); c.rect(COVE_BOX.x, COVE_BOX.y, COVE_BOX.w, COVE_BOX.h); c.clip();
      dk.draw(c);
      c.restore();
      glowDot(c, mid, 330, 300, '235,205,255', 0.14);
    }
  }
  function drawRunner(c, id, p) {
    const LR = roomRig(MONSTERS[id].runRoom || 'westHall').LR;
    // 지나는 자리의 빛만큼만 보입니다: 등 아래에서는 얼굴이 드러나고, 어둠 속에서는 눈만 빛남
    const lightAt = (x, y) => { const q = LR.floorAt(x, y); return LR.sprite(q[0], q[1]); };
    const s = 0.55 + p * 1.6, y = 470 + p * 330, x = 640 + Math.sin(p * 22) * 18;
    // 빠르게 달려오는 잔상
    for (let i = 3; i >= 1; i--) {
      const q = Math.max(0, p - i * 0.045), gs = 0.55 + q * 1.6, gx = 640 + Math.sin(q * 22) * 18, gy = 470 + q * 330;
      drawMonster(c, id, gx, gy, gs, { kind: 'cam', alpha: 0.13, light: lightAt(gx, gy) });
    }
    const l = lightAt(x, y);
    drawMonster(c, id, x, y, s, { kind: 'cam', light: l, eyes: eyeGlow(l) });
  }
  // ----- 점프스케어 -----
  // 괴물이 화면으로 달려드는 시각(초). 처음엔 작게 보이다가 순식간에 화면을 덮고,
  // 그 뒤 이 시각마다 한 번씩 더 가까이 튀어나옵니다. 그때마다 쾅 소리(game.js)와 번쩍임(ui.js)이 같이 나옵니다.
  const JUMP_HITS = [0, 0.48, 0.92];
  const LUNGE = 0.085;          // 한 번 달려드는 데 걸리는 시간(초)
  // 0 → 1 로 확 튀어나오며 살짝 넘쳤다가 돌아옴
  function lunge(t, at) {
    const k = Math.min(1, Math.max(0, (t - at) / LUNGE)) - 1, o = 2.4;
    return 1 + (o + 1) * k * k * k + o * k * k;
  }
  // 얼굴이 화면 높이의 몇 배로 보이는지
  function jumpZoom(t) {
    return 0.3 + 1.22 * lunge(t, JUMP_HITS[0]) + 0.4 * lunge(t, JUMP_HITS[1]) + 0.62 * lunge(t, JUMP_HITS[2]) + Math.min(t, 1.3) * 0.08;
  }
  // 가장 최근에 달려든 뒤 지난 시간(초)
  function sinceHit(t) {
    let s = t;
    for (const h of JUMP_HITS) if (t >= h) s = t - h;
    return s;
  }
  function drawJump(c, id, t) {
    const calm = Save.data.reduceFlash, pulse = calm ? 0.4 : 0.5 + 0.5 * Math.sin(t * 34);
    const since = sinceHit(t), hit = calm ? 0 : Math.max(0, 1 - since / 0.28);   // 막 달려든 직후일수록 1
    const g = c.createRadialGradient(640, 360, 30, 640, 360, 760);
    g.addColorStop(0, `rgb(${Math.round(60 + pulse * 70 + hit * 110)},${Math.round(6 + hit * 18)},5)`); g.addColorStop(1, '#040000');
    c.fillStyle = g; c.fillRect(0, 0, 1280, 720);
    const d = MONSTERS[id].sprite, img = d && variant(id, 'jump');
    const shk = calm ? 8 : 22 + hit * 80, rx = () => (Math.random() - 0.5) * shk;
    c.save();
    // 화면 전체가 크게 흔들리고 기울어짐 (달려든 직후가 가장 심함)
    c.translate(640 + rx(), 360 + rx());
    if (!calm) c.rotate((Math.random() - 0.5) * (0.03 + hit * 0.09));
    c.translate(-640, -360);
    if (img) {
      const f = d.face || { x: 0, y: 0, w: 1, h: 1 };
      const sx = f.x * img.width, sy = f.y * img.height, sw = f.w * img.width, sh = f.h * img.height;
      const Hh = 720 * jumpZoom(t), Ww = Hh * sw / sh, x0 = 640 - Ww / 2, y0 = 360 - Hh * 0.44;
      c.drawImage(img, sx, sy, sw, sh, x0, y0, Ww, Hh);
      // 달려드는 동안 앞으로 쏠리는 잔상
      if (!calm && Fx.level() >= 1 && since < 0.16) {
        const a = 1 - since / 0.16;
        [[1.12, 0.3], [1.27, 0.15]].forEach(([k, al]) => {
          c.globalAlpha = al * a;
          c.drawImage(img, sx, sy, sw, sh, 640 - Ww * k / 2, 360 - Hh * k * 0.44, Ww * k, Hh * k);
        });
        c.globalAlpha = 1;
      }
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = `rgb(255,${Math.round(130 + (1 - pulse) * 60)},${Math.round(120 + (1 - pulse) * 60)})`;
      c.fillRect(-200, -200, 1680, 1120);
      // 눈에서 붉은 빛이 새어 나옴
      if (d.eyes) {
        c.globalCompositeOperation = 'lighter';
        const r = Ww * 0.05 * (1 + 0.3 * pulse);
        for (const e of d.eyes) {
          const ex = x0 + (e[0] - sx) / sw * Ww, ey = y0 + (e[1] - sy) / sh * Hh;
          const eg = c.createRadialGradient(ex, ey, 0, ex, ey, r);
          eg.addColorStop(0, 'rgba(255,236,210,0.95)'); eg.addColorStop(0.2, 'rgba(255,50,24,0.8)'); eg.addColorStop(1, 'rgba(120,0,0,0)');
          c.fillStyle = eg; c.fillRect(ex - r, ey - r, r * 2, r * 2);
        }
      }
    } else {
      const s = 0.8 + jumpZoom(t) * 1.5;
      drawSilhouette(c, id, 640, 360 + 300 * s, s, {});
    }
    c.restore();
  }

  // ----- 실시간 분위기: 조명 깜빡임 + 먼지 -----
  let flick = 0, flickHold = 0;
  const dust = Array.from({ length: 50 }, () => ({ x: Math.random() * 1280, y: Math.random() * 720, s: 1 + Math.random() * 2.5, v: 4 + Math.random() * 10, p: Math.random() * 7 }));
  // spot = [x, y, 반지름]: 먼지는 이 빛 속에 있을 때만 보입니다 (어둠 속에서는 보이지 않음)
  function ambience(c, dt, strength = 1, spot = null) {
    flickHold -= dt;
    if (flickHold <= 0) {
      // 전력이 부족하면 조명이 더 자주 깜빡임
      const low = G.S && !G.S.powerOut && G.S.power <= CONFIG.power.lowWarning;
      const chance = Save.data.reduceFlash ? 0 : low ? 0.11 : 0.035;
      flick = Math.random() < chance ? 0.25 + Math.random() * 0.45 : 0;
      flickHold = flick ? 0.04 + Math.random() * 0.12 : 0.05;
    }
    for (const d of dust) {
      d.y += d.v * dt; d.x += Math.sin(G.t * 0.7 + d.p) * 6 * dt;
      if (d.y > 730) { d.y = -10; d.x = Math.random() * 1280; }
      const k = spot ? 1 - Math.hypot(d.x - spot[0], d.y - spot[1]) / spot[2] : 1;
      if (k <= 0.02) continue;
      c.fillStyle = `rgba(255,240,210,${((0.1 + 0.1 * Math.sin(G.t * 2 + d.p)) * Math.min(1, k * 1.6)).toFixed(3)})`;
      c.fillRect(d.x, d.y, d.s, d.s);
    }
    if (flick) { c.fillStyle = `rgba(0,0,0,${flick * strength})`; c.fillRect(0, 0, 1280, 720); }
  }

  // 로딩 화면에서 하나씩 실행할 미리 그리기 목록 (게임 중 첫 사용 때 끊기는 것을 방지)
  let bakeJobs = null;
  function bakeList() {
    if (bakeJobs) return bakeJobs;
    const dummy = mkCanvas(1, 1).getContext('2d');
    bakeJobs = [
      () => officeBase(),
      () => lampLayer(),
      () => officeLightMaps(),
      () => litDoor(dummy, CONFIG.doors.left),
      () => litDoor(dummy, CONFIG.doors.right),
      ...Object.keys(ROOMS).filter(r => !ROOMS[r].audioOnly).map(r => () => camBase(r)),
      ...Object.keys(MONSTERS).map(id => () => Object.keys(VARIANT).forEach(k => variant(id, k))),
      () => noiseFrame(),
      () => UI.logo(),
      () => UI.rays(),
    ];
    return bakeJobs;
  }

  return {
    noise, noiseFrame, drawMonster, clearCache, ambience, officeBase, officeLive, lampLayer, officeDark, fan,
    litDoor, doorSpill, doorSpot, monsterAtDoor, shutter, camBase, camSpot, drawInCam, drawLitAt, drawCove, drawRunner, drawJump, roomFlicker, roomSpot,
    jumpHits: JUMP_HITS, jumpZoom, sinceHit,
    roomLight, doorLight, shadowDepth, bakeList,
  };
})();
