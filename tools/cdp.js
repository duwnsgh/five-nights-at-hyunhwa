// =====================================================================
//  브라우저 자동 조작 공용 코드 (browser-check.js, screenshots.js 가 사용)
//  설치된 Edge / Chrome 을 화면 없이 띄워 Chrome DevTools 프로토콜로 조종합니다.
//  Node 만 있으면 동작하며 추가 설치가 필요 없습니다.
// =====================================================================
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// index.html 을 더블클릭해 연 것과 같은 주소
const gameUrl = (search = '') => 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/') + search;
const fileUrl = p => 'file:///' + path.resolve(p).replace(/\\/g, '/');

async function launch(o = {}) {
  const exe = BROWSERS.find(fs.existsSync);
  if (!exe) throw new Error('Edge 또는 Chrome 을 찾지 못했습니다.');
  const port = o.port || 9335;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fnah-browser-'));
  const { width = 1280, height = 720 } = o;
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, '--no-first-run', ...(o.gpu ? [] : ['--disable-gpu']),
    '--autoplay-policy=no-user-gesture-required',
    // 화면 없는 창이 '가려짐'으로 판정되면 게임이 자동 일시정지되어 점검 결과가 흔들립니다
    '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
    'about:blank',
  ], { stdio: 'ignore' });

  let target;
  for (let i = 0; i < 75 && !target; i++) {
    await sleep(200);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch (e) { /* 아직 시작 중 */ }
  }
  if (!target) { proc.kill(); throw new Error('브라우저에 연결하지 못했습니다.'); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map(), errors = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Page.screencastFrame') { send('Page.screencastFrameAck', { sessionId: m.params.sessionId }); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      const where = d.url ? ` @ ${String(d.url).split('/').pop()}:${d.lineNumber}` : '';
      errors.push(((d.exception && d.exception.description) || d.text || '').split('\n')[0] + where);
    }
  };
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description);
    return r.result.result.value;
  };
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const key = async (code, keyName, vk) => {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key: keyName, windowsVirtualKeyCode: vk });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: vk });
  };
  const screenshot = async file => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  };
  const close = async () => {
    try { ws.close(); } catch (e) { /* 이미 닫힘 */ }
    // 띄운 프로세스는 곧 실제 브라우저에 자리를 넘기므로, 그것만 끄면 프로세스가 실행할 때마다 쌓입니다.
    // 브라우저에 직접 종료 명령을 보내 전체를 닫습니다.
    await new Promise(res => {
      const done = setTimeout(res, 3000);
      fetch(`http://127.0.0.1:${port}/json/version`).then(r => r.json()).then(v => {
        const bw = new WebSocket(v.webSocketDebuggerUrl);
        bw.onopen = () => bw.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
        bw.onclose = () => { clearTimeout(done); res(); };
        bw.onerror = () => { clearTimeout(done); res(); };
      }).catch(() => { clearTimeout(done); res(); });
    });
    await sleep(700);
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    else proc.kill();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* 브라우저가 파일을 잡고 있으면 무시 */ }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  // 화면 없는 창은 포커스를 잃을 수 있고, 그러면 게임이 자동 일시정지되어 점검 결과가 흔들립니다
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // 아무도 보지 않는 창은 몇 초 뒤 화면 갱신이 멈춥니다 (게임 없는 빈 페이지도 똑같이 0프레임이 됨).
  // 화면을 계속 요청해 두면 실제로 보고 있는 창처럼 프레임이 나옵니다.
  await send('Page.startScreencast', { format: 'jpeg', quality: 1, maxWidth: 64, maxHeight: 36, everyNthFrame: 30 });
  return { send, js, click, key, screenshot, close, errors };
}

async function waitFor(js, expr, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { if (await js(expr)) return true; } catch (e) { /* 페이지가 아직 로딩 중 */ }
    await sleep(100);
  }
  return false;
}

module.exports = { launch, waitFor, sleep, gameUrl, fileUrl, ROOT };
