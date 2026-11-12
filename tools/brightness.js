// =====================================================================
//  화면이 얼마나 어두운지 숫자로 재기
//
//  node tools/brightness.js <스크린샷 폴더>              각 화면의 밝기
//  node tools/brightness.js <이전 폴더> <이후 폴더>      바꾸기 전과 후 비교
//
//  스크린샷 폴더는 `npm run shots -- <폴더>` 로 만듭니다.
//    평균   화면 전체의 평균 밝기 (0~100%)
//    어둠   거의 보이지 않는 부분의 넓이 (밝기 10% 미만)
//    밝음   또렷이 보이는 부분의 넓이 (밝기 40% 이상)
//  "빛이 닿지 않는 곳"이 있는 화면은 어둠이 넓으면서도 밝음이 남아 있어야 합니다.
//  어둠만 넓고 밝음이 0 에 가까우면 그냥 안 보이는 화면입니다.
//  설치할 것은 없습니다 (PNG 를 직접 풉니다).
// =====================================================================
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// 8비트 RGB / RGBA PNG 풀기 (브라우저가 저장한 스크린샷 형식)
function decodePng(buf) {
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG 파일이 아닙니다');
  let pos = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos), name = buf.toString('ascii', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (name === 'IDAT') idat.push(data);
    else if (name === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8 || (type !== 2 && type !== 6) || interlace) throw new Error('지원하지 않는 PNG 형식입니다');
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[dst + x - stride] : 0, c = x >= bpp && y ? out[dst + x - stride - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[dst + x] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}

const DARK = 0.10, BRIGHT = 0.40;
// 한 장의 밝기: { mean, dark, bright } (모두 0~1)
function measure(buf) {
  const { w, h, bpp, data } = decodePng(buf);
  let sum = 0, dark = 0, bright = 0;
  const n = w * h;
  for (let i = 0; i < n; i++) {
    const o = i * bpp, l = (0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255;
    sum += l;
    if (l < DARK) dark++; else if (l >= BRIGHT) bright++;
  }
  return { mean: sum / n, dark: dark / n, bright: bright / n };
}
function measureDir(dir) {
  const out = {};
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith('.png') || f.startsWith('sheet-')) continue;
    out[f.replace(/\.png$/, '')] = measure(fs.readFileSync(path.join(dir, f)));
  }
  return out;
}

if (require.main === module) {
  const [a, b] = process.argv.slice(2);
  if (!a) { console.log('사용법: node tools/brightness.js <스크린샷 폴더> [비교할 폴더]'); process.exit(1); }
  const pct = v => (v * 100).toFixed(0).padStart(3) + '%';
  const A = measureDir(a), B = b ? measureDir(b) : null;
  const names = Object.keys(B || A);
  const pad = Math.max(8, ...names.map(n => n.length));
  if (!B) {
    console.log('화면'.padEnd(pad) + '   평균  어둠  밝음');
    for (const n of names) console.log(n.padEnd(pad + 2) + pct(A[n].mean) + '  ' + pct(A[n].dark) + '  ' + pct(A[n].bright));
  } else {
    console.log('화면'.padEnd(pad) + '   평균(전→후)   어둠(전→후)   밝음(전→후)');
    for (const n of names) {
      if (!A[n]) { console.log(n.padEnd(pad + 2) + '(이전 폴더에 없음)'); continue; }
      const row = k => pct(A[n][k]) + ' →' + pct(B[n][k]);
      console.log(n.padEnd(pad + 2) + row('mean') + '    ' + row('dark') + '    ' + row('bright'));
    }
  }
}

module.exports = { decodePng, measure, measureDir };
