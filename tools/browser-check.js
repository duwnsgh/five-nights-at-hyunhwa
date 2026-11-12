#!/usr/bin/env node
// =====================================================================
//  실제 브라우저 점검:  npm run test:browser
//  설치된 Edge 또는 Chrome 을 화면 없이 띄워, index.html 을 더블클릭한 것과 같은
//  file:// 경로로 게임을 실시간으로 한 판 돌려 봅니다. (설치할 것 없음)
//
//  npm test 는 가짜 화면으로 돌기 때문에 브라우저 보안 규칙에서 생기는 문제를 잡지 못합니다.
//  실제로 file:// 에서는 캔버스 픽셀 읽기가 금지되어 게임이 통째로 멈춘 적이 있습니다.
//  시작 방식이나 이미지 처리 코드를 고쳤다면 꼭 돌려 보세요.
// =====================================================================
const { launch, waitFor, sleep, gameUrl } = require('./cdp');

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log(`${ok ? '  OK ' : 'FAIL '} ${name}${detail !== undefined ? `  (${JSON.stringify(detail)})` : ''}`);
}

async function main() {
  const b = await launch({ gpu: true });   // 실제 사용자처럼 GPU 를 켜고 점검
  try {
    const { send, js, click, key } = b;
    const url = gameUrl();
    await send('Page.navigate', { url });
    console.log(`file:// 로 실행: ${url}\n`);

    check('타이틀까지 로딩됨', await waitFor(js, `G.screen === 'title'`, 15000));
    check('캐릭터 이미지 4장 로드', await js(`['m1','m2','m3','m4'].every(id => !!Assets.get('monsters/' + id))`));
    check('포스터 이미지 로드', await js(`[0,1,2,3].every(i => !!Assets.poster(i))`));

    await click(640, 300);
    check('클릭하면 시작', await js(`G.screen === 'intro'`));
    check('첫 밤 진입 (원본은 여기서 멈췄음)', await waitFor(js, `G.screen === 'play' && G.S.time > 0.5`, 8000));

    const a = await js(`G.t`);
    await sleep(1000);
    const c = await js(`G.t`);
    check('게임 시계가 계속 흐름', c > a, { from: +a.toFixed(2), to: +c.toFixed(2) });
    const fps = await js(`new Promise(res=>{let n=0;const t0=performance.now();const f=()=>{n++;if(performance.now()-t0>1500)res(n/1.5);else requestAnimationFrame(f)};requestAnimationFrame(f)})`);
    check('프레임 속도 30fps 이상', fps >= 30, Math.round(fps));

    check('배경음악이 실제로 재생됨', await waitFor(js, `(() => { const l = Sfx.debugNodes().loops.bgm; return l && !l.el.paused && l.el.currentTime > 0.1; })()`, 5000));

    // 게임은 마우스만으로 합니다
    await key('KeyA', 'a', 65);
    await key('Space', ' ', 32);
    await sleep(100);
    check('키보드로는 문과 카메라가 움직이지 않음', await js(`G.S.doorL === false && G.S.camUp === false`));
    await js(`G.S.scrollX = 0`);
    // 게임 좌표 → 창 좌표 (창 크기에 따라 캔버스가 줄어들어 있을 수 있음)
    const toPage = expr => js(`(() => { const p = ${expr}, r = G.canvas.getBoundingClientRect(); return { x: r.left + p.x * r.width / G.W, y: r.top + p.y * r.height / G.H }; })()`);
    const btn = await toPage(`({ x: CONFIG.buttons.leftDoor.x + 28, y: CONFIG.buttons.leftDoor.y + 28 })`);
    await click(btn.x, btn.y);
    check('빨간 버튼을 누르면 문이 닫힘', await js(`G.S.doorL === true`));
    await click(btn.x, btn.y);
    const bar = await toPage(`({ x: UI.CAM_BAR.x + UI.CAM_BAR.w / 2, y: UI.CAM_BAR.y + UI.CAM_BAR.h - 6 })`);
    const mid = await toPage(`({ x: 640, y: 300 })`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bar.x, y: bar.y });
    check('아래 바에 마우스를 올리면 카메라가 올라감', await waitFor(js, `G.S.camUp && G.S.camAnim >= 1`, 2000));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mid.x, y: mid.y });
    await sleep(100);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bar.x, y: bar.y });
    check('다시 올리면 카메라가 내려감', await waitFor(js, `!G.S.camUp && G.S.camAnim <= 0`, 2000));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mid.x, y: mid.y });

    await key('Escape', 'Escape', 27);
    const t1 = await js(`G.S.time`);
    await sleep(400);
    check('Esc 로 일시정지되고 시간이 멈춤', await js(`G.paused && G.S.time === ${t1}`));
    await key('Escape', 'Escape', 27);

    // 문 앞 괴물을 방치하면 들이닥치는지 실제 시간으로 확인 (시간을 줄이려고 기다림 시간만 앞당김)
    const patience = await js(`(() => { const S = G.S; for (const id in S.monsters) S.monsters[id].ai = 0; S.monsters.m1.room = 'leftDoor'; S.monsters.m1.doorT = S.patience - 1.5; return S.patience; })()`);
    check('문 앞 괴물이 시간 초과 전에는 공격하지 않음', await js(`G.S.jumpscare === null`), { patience });
    const burst = await waitFor(js, `G.S.jumpscare && G.S.jumpscare.who === 'm1'`, 4000);
    check('방치하면 들이닥침', burst, burst ? undefined : await js(`({ paused: G.paused, hidden: document.hidden, camUp: G.S.camUp, doorL: G.S.doorL, room: G.S.monsters.m1.room, doorT: G.S.monsters.m1.doorT, by: G.S.jumpscare && G.S.jumpscare.who })`));
    // 점프스케어는 1.3초입니다. 많이 넘기면 그 순간 화면이 끊긴다는 뜻입니다 (예전에 초당 1장까지 떨어졌음)
    check('게임 오버 화면으로 제때 넘어감', await waitFor(js, `G.screen === 'dead'`, 2500));
    // 게임 오버 후 2초 동안은 실수 클릭을 무시하므로 그 시간이 지나길 기다림
    await waitFor(js, `G.deadT > 2.1`, 5000);
    const beforeClick = await js(`({ screen: G.screen, deadT: +G.deadT.toFixed(2), mouse: G.mouse, paused: G.paused })`);
    await click(640, 300);
    const retried = await waitFor(js, `G.screen === 'intro' || G.screen === 'play'`, 1500);
    check('클릭하면 다시 도전', retried, retried ? undefined : { beforeClick, after: await js(`({ screen: G.screen, deadT: +G.deadT.toFixed(2), mouse: G.mouse })`) });

    // 6시 도달: 배경음악이 멈추고 yeah 가 나옴
    await waitFor(js, `G.screen === 'play' && G.S.time > 0.1`, 6000);
    await js(`(() => { const S = G.S; for (const id in S.monsters) S.monsters[id].ai = 0; S.time = CONFIG.hourSeconds * 6 - 0.2; })()`);
    check('6시에 도달하면 승리 화면', await waitFor(js, `G.screen === 'win'`, 3000));
    check('승리 소리가 실제로 재생됨', await waitFor(js, `(() => { const a = [...Sfx.debugNodes().live].find(x => decodeURI(x.src).includes('yeah')); return a && !a.paused && a.currentTime > 0.1; })()`, 4000));
    check('배경음악은 멈춤', await js(`!Sfx.debugNodes().loops.bgm`));

    // 전체 효과를 켠 상태로 모든 주요 화면을 그려도 file:// 보안 오류가 나지 않는지
    const errorsBefore = b.errors.length;
    await js(`(() => { Fx.watch = () => {}; Fx.setLevel(2); G.screen = 'title'; })()`);
    await sleep(600);
    await js(`(() => { Game.startNight(1); G.introT = 99; Game._update(1 / 60); const S = G.S; for (const id in S.monsters) S.monsters[id].ai = 0; S.camUp = true; S.camAnim = 1; S.curCam = 'hall'; })()`);
    await sleep(600);
    await js(`Game.jumpscare('m2')`);
    await sleep(600);
    check('전체 효과에서도 보안 오류 없음', b.errors.length === errorsBefore, b.errors.slice(errorsBefore));

    check('자바스크립트 오류 없음', b.errors.length === 0, b.errors.length ? [...new Set(b.errors)] : undefined);
  } finally {
    await b.close();
  }
  const failed = results.filter(ok => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} 통과`);
  process.exit(failed ? 1 : 0);
}

main().catch(e => { console.error('점검 실패:', e.message); process.exit(1); });
