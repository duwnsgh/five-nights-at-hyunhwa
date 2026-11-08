#!/usr/bin/env node
// =====================================================================
//  MP3 음량 키우기:  node tools/mp3-gain.js <원본.mp3> <저장할.mp3> <dB>
//  예) node tools/mp3-gain.js 임시-소리/yeah.mp3 임시-소리/yeah-loud.mp3 15
//
//  재생 음량은 1 을 넘길 수 없고, file:// 에서는 Web Audio 로 증폭할 수도 없어서
//  너무 작게 녹음된 소리는 파일 자체를 키워야 합니다.
//  다시 인코딩하지 않고 각 프레임의 global_gain 값만 바꾸므로 음질이 나빠지지 않습니다.
//  1.5 dB 단위로 적용됩니다. 원본 파일은 건드리지 않습니다.
// =====================================================================
const fs = require('fs');

const BITRATE = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],   // MPEG-1 Layer III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],       // MPEG-2 / 2.5 Layer III
};
const RATE = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

function readBits(buf, pos, n) {
  let v = 0;
  for (let i = 0; i < n; i++) {
    const bit = pos + i;
    v = (v << 1) | ((buf[bit >> 3] >> (7 - (bit & 7))) & 1);
  }
  return v;
}
function writeBits(buf, pos, n, v) {
  for (let i = 0; i < n; i++) {
    const bit = pos + i, mask = 1 << (7 - (bit & 7));
    if ((v >> (n - 1 - i)) & 1) buf[bit >> 3] |= mask; else buf[bit >> 3] &= ~mask;
  }
}

// 파일 맨 앞의 ID3 태그 길이
function id3Size(buf) {
  if (buf.toString('latin1', 0, 3) !== 'ID3') return 0;
  return 10 + ((buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9]);
}

/** 버퍼를 직접 수정합니다. 수정한 프레임 수와 잘린(clip) 값 수를 돌려줍니다. */
function applyGain(buf, steps) {
  let i = id3Size(buf), frames = 0, clipped = 0;
  while (i + 4 < buf.length) {
    const ver = (buf[i + 1] >> 3) & 3, layer = (buf[i + 1] >> 1) & 3;
    const noCrc = buf[i + 1] & 1, bi = buf[i + 2] >> 4, si = (buf[i + 2] >> 2) & 3, pad = (buf[i + 2] >> 1) & 1;
    const valid = buf[i] === 0xFF && (buf[i + 1] & 0xE0) === 0xE0 && ver !== 1 && layer === 1 && bi !== 0 && bi !== 15 && si !== 3;
    if (!valid) { i++; continue; }
    const mpeg1 = ver === 3, br = BITRATE[mpeg1 ? 1 : 2][bi] * 1000, sr = RATE[ver][si];
    const size = Math.floor((mpeg1 ? 144 : 72) * br / sr) + pad;
    if (!noCrc) throw new Error('CRC 가 있는 MP3 는 지원하지 않습니다.');
    const mono = (buf[i + 3] >> 6) === 3, channels = mono ? 1 : 2, granules = mpeg1 ? 2 : 1;
    const base = (i + 4) * 8;
    // 부가 정보(side info)에서 global_gain 위치 계산
    const head = mpeg1 ? 9 + (mono ? 5 : 3) + channels * 4 : 8 + (mono ? 1 : 2);
    const entry = mpeg1 ? 59 : 63;
    for (let g = 0; g < granules; g++) {
      for (let c = 0; c < channels; c++) {
        const pos = base + head + (g * channels + c) * entry + 12 + 9;
        const old = readBits(buf, pos, 8);
        const next = old + steps;
        if (next > 255) clipped++;
        writeBits(buf, pos, 8, Math.min(255, Math.max(0, next)));
      }
    }
    frames++;
    i += size;
  }
  return { frames, clipped };
}

if (require.main === module) {
  const [input, output, db] = process.argv.slice(2);
  if (!input || !output || !db) {
    console.log('사용법: node tools/mp3-gain.js <원본.mp3> <저장할.mp3> <dB>');
    process.exit(1);
  }
  const buf = fs.readFileSync(input);
  const steps = Math.round(Number(db) / 1.5);
  const { frames, clipped } = applyGain(buf, steps);
  if (!frames) { console.error('MP3 프레임을 찾지 못했습니다.'); process.exit(1); }
  fs.writeFileSync(output, buf);
  console.log(`${frames}프레임에 ${(steps * 1.5).toFixed(1)} dB 적용 → ${output}${clipped ? ` (값 ${clipped}개가 상한에 걸림)` : ''}`);
}

module.exports = { applyGain, readBits };
