// =====================================================================
//  효과음 다듬기: 앞의 무음을 잘라 내고, 왼쪽/오른쪽에서 들리는 사본을 만듭니다.
//
//  node tools/sfx-wav.js <입력.mp3> <출력.wav> [--pan=-0.8] [--peak=0.85]
//    --pan   -1(완전히 왼쪽) ~ 0(가운데) ~ 1(완전히 오른쪽). 주면 한 채널로 합친 뒤 방향을 줍니다.
//    --peak  가장 큰 순간의 크기(0~1). 기본 0.85
//
//  파일로 넣은 효과음은 게임이 좌우 방향을 줄 수 없어서(file:// 제한),
//  방향이 단서인 소리는 이 도구로 왼쪽용과 오른쪽용 파일을 따로 만들어 둡니다.
//  디코딩은 Edge/Chrome 이 하므로 설치할 것은 없습니다.
// =====================================================================
const fs = require('fs');
const { launch, sleep } = require('./cdp');

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = (name, def) => { const a = process.argv.find(x => x.startsWith(`--${name}=`)); return a ? parseFloat(a.split('=')[1]) : def; };
if (args.length < 2) { console.log('사용법: node tools/sfx-wav.js <입력> <출력.wav> [--pan=-0.8] [--peak=0.85]'); process.exit(1); }
const [input, output] = args, pan = opt('pan', null), peakTo = opt('peak', 0.85);

(async () => {
  const b = await launch({ port: 9392, gpu: true });
  await b.send('Page.navigate', { url: 'about:blank' });
  await sleep(400);
  const b64 = fs.readFileSync(input).toString('base64');
  const r = await b.js(`(async () => {
    const bin = atob(${JSON.stringify(b64)}), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const buf = await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(u.buffer);
    const n = buf.length, sr = buf.sampleRate;
    let L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
    const pan = ${pan === null ? 'null' : pan};
    if (pan !== null) {
      // 한 채널로 합친 뒤 방향을 줌. 반대쪽 귀에도 조금은 들려야 자연스럽습니다.
      const m = new Float32Array(n);
      for (let i = 0; i < n; i++) m[i] = (L[i] + R[i]) / 2;
      const a = Math.abs(pan), near = 1, far = 1 - a * 0.8;
      L = m.map(v => v * (pan <= 0 ? near : far)); R = m.map(v => v * (pan >= 0 ? near : far));
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    // 앞뒤 무음 자르기 (가장 큰 소리의 2% 보다 작은 구간)
    const th = peak * 0.02;
    let s = 0, e = n - 1;
    while (s < n && Math.abs(L[s]) < th && Math.abs(R[s]) < th) s++;
    while (e > s && Math.abs(L[e]) < th && Math.abs(R[e]) < th) e--;
    s = Math.max(0, s - Math.round(sr * 0.005)); e = Math.min(n - 1, e + Math.round(sr * 0.15));
    const len = e - s + 1, gain = ${peakTo} / (peak || 1), fade = Math.round(sr * 0.003);
    const out = new Uint8Array(44 + len * 4), dv = new DataView(out.buffer);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) out[o + i] = t.charCodeAt(i); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + len * 4, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 4, true);
    dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, len * 4, true);
    for (let i = 0; i < len; i++) {
      const f = Math.min(1, i / fade, (len - 1 - i) / fade) * gain;   // 딱 소리가 나지 않게 양끝을 살짝 줄임
      dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[s + i] * f)) * 32767, true);
      dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[s + i] * f)) * 32767, true);
    }
    let t = ''; for (let i = 0; i < out.length; i += 32768) t += String.fromCharCode.apply(null, out.subarray(i, i + 32768));
    return { b64: btoa(t), cut: s / sr, dur: len / sr, peak };
  })()`);
  await b.close();
  if (!r || !r.b64) { console.log('실패: 파일을 디코딩하지 못했습니다'); process.exit(1); }
  fs.writeFileSync(output, Buffer.from(r.b64, 'base64'));
  console.log(`${output}: ${r.dur.toFixed(2)}초 (앞의 무음 ${r.cut.toFixed(2)}초 제거, 원래 최대 크기 ${r.peak.toFixed(2)} → ${peakTo})`);
  process.exit(0);
})().catch(e => { console.log('실패:', e.message); process.exit(1); });
