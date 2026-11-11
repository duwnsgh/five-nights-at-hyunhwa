// =====================================================================
//  Five Nights at 현화 - 게임 데이터
//  코드를 몰라도 여기 숫자/이름만 바꾸면 밸런스와 맵을 조정할 수 있어요.
//  (JSON 대신 .js 를 쓰는 이유: index.html 을 더블클릭으로 열어도 동작하게)
// =====================================================================

window.CONFIG = {
  title: 'Five Nights at 현화',
  width: 1280,
  height: 720,
  officeWidth: 1600,        // 사무실 배경 가로 길이 (좌우 스크롤)
  // 전시 모드: true 이면 1일차만 반복 (클리어/게임오버 → 타이틀 → 다시 1일차)
  //            false 로 바꾸면 1~6일차 + 커스텀 나이트 일반 모드
  exhibition: true,

  hourSeconds: 30,          // 게임 속 1시간 = 실제 30초 → 한 판 약 3분
  phoneLineSec: 4,          // 전화 자막 한 줄 표시 시간

  power: {
    start: 100,
    perUsage: 0.22,         // 사용량 1칸당 초당 감소량(%)  (한 판이 짧아서 크게)
    // 밤마다 추가로 새는 전력(초당 %)
    nightExtra: { 1: 0.04, 2: 0.05, 3: 0.08, 4: 0.11, 5: 0.14, 6: 0.15, 7: 0.15 },
    lowWarning: 20,         // 이 % 아래로 떨어지면 경고음 + 표시가 빨개짐
    // 정전 연출 (0: 암흑 대기 / 1: 괴물4 + 오르골 / 2: 완전 암흑 → 습격)
    //   단계마다 step 초에 한 번 chance 확률로 다음 단계로, 늦어도 max 초에는 넘어감
    //   hourSeconds 30 기준 값이고, 한 판 길이에 비례해 자동으로 늘어납니다
    blackout: { step: [3, 3, 1.5], chance: 0.25, max: [12, 12, 6] },
  },

  foxKnockBase: 1,          // 괴물3이 닫힌 문을 두드릴 때 깎이는 전력(첫 번째)
  foxKnockStep: 5,          // 두드릴 때마다 추가로 늘어나는 양

  // 배경음악과 승리 소리. 파일을 바꾸려면 file 경로만 고치세요.
  //   volume: 음량(0~1).  duck: 발소리 같은 중요한 소리가 날 때 잠깐 줄이는 비율(0.5 = 절반으로)
  //   재생 음량은 1 을 넘길 수 없어서, 파일이 너무 작으면 tools/mp3-gain.js 로 파일을 키웁니다.
  //   yeah-loud.mp3 는 yeah.mp3 를 15 dB 키운 사본입니다.
  music: {
    bgm: { file: '임시-소리/bgm.mp3', volume: 0.3, duck: 0.5 },   // 밤이 시작되면 반복 재생
    yeah: { file: '임시-소리/yeah-loud.mp3', volume: 1 },          // 6시 도달 성공 시 한 번 재생

    // ----- 효과음 파일 -----  (줄을 지우면 코드로 만든 임시 소리로 돌아갑니다)
    //   start: 파일 앞의 무음을 건너뛰는 시간(초). 버튼을 누르자마자 소리가 나게 합니다.
    door:   { file: '임시-소리/SFX_door_open_and_closing.mp3', volume: 0.8, start: 0.38 },   // 문 여닫기
    scream: { file: '임시-소리/SFX_the_jumpscare-loud.mp3', volume: 1, start: 0.32 },        // 점프스케어 (원본을 3 dB 키운 사본)
    static: { file: '임시-소리/SFX_noise.mp3', volume: 0.18, start: 0.2 },                   // 카메라를 보는 동안의 지직거림
    // 문 앞의 괴물을 조명으로 확인했을 때. 어느 쪽 문인지 들리도록 왼쪽용/오른쪽용 파일이 따로 있습니다.
    // (SFX_monster_at_door.mp3 를 tools/sfx-wav.js 로 변환한 것)
    atdoor_L: { file: '임시-소리/monster_at_door-left.wav', volume: 0.9 },
    atdoor_R: { file: '임시-소리/monster_at_door-right.wav', volume: 0.9 },
  },
  winSeconds: 10.5,         // 6시 화면 유지 시간(초). yeah 소리 길이에 맞춤

  // 그래픽 품질. 'auto' 는 컴퓨터가 느리면 효과를 자동으로 줄입니다.
  // 전시 PC 가 버벅이면 'medium' 이나 'low' 로 고정하세요. ('high' / 'medium' / 'low')
  //   darkness: 화면 전체를 어둡게 하는 정도 (0 = 그대로, 1 = 매우 어둡게). 글자와 계기판은 어두워지지 않습니다.
  //   noise:    화면 노이즈의 세기 (0 = 없음, 1 = 강하게)
  graphics: { quality: 'auto', darkness: 0.3, noise: 0.5 },

  // 소리를 못 듣는 환경(시끄러운 전시장 등)을 위해 발소리를 화면 가장자리 빛으로도 표시
  visualCues: true,
  caution: '주의: 갑작스러운 큰 소리와 화면 깜빡임이 있습니다',
  blackoutTip: '전력이 바닥나면 막을 방법이 없어요. 문과 조명은 꼭 필요할 때만 쓰세요.',

  // 사무실 문 위치 (사무실 이미지 1600x720 기준)
  doors: {
    left:  { x: 140,  y: 150, w: 220, h: 450 },
    right: { x: 1240, y: 150, w: 220, h: 450 },
  },
  // 문/조명 버튼 위치 (사무실 이미지 기준)
  buttons: {
    leftDoor:   { x: 62,   y: 300, w: 56, h: 56, side: 'left',  kind: 'door',  key: 'A' },
    leftLight:  { x: 62,   y: 376, w: 56, h: 56, side: 'left',  kind: 'light', key: 'Q' },
    rightDoor:  { x: 1482, y: 300, w: 56, h: 56, side: 'right', kind: 'door',  key: 'D' },
    rightLight: { x: 1482, y: 376, w: 56, h: 56, side: 'right', kind: 'light', key: 'E' },
  },

  officeMap: { x: 166, y: 250, w: 68, h: 52 },   // 도면에서 사무실 위치
  font: '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif',
};

// ---------------------------------------------------------------------
//  방 목록 (CCTV)  map = 도면에서의 위치 (도면 크기 400x310)
// ---------------------------------------------------------------------
window.ROOMS = {
  stage:      { cam: '1A', name: '메인 무대',     map: { x: 150, y: 8,   w: 100, h: 42 } },
  hall:       { cam: '1B', name: '식당 홀',       map: { x: 120, y: 60,  w: 160, h: 100 } },
  cove:       { cam: '1C', name: '커튼 무대',     map: { x: 62,  y: 92,  w: 50,  h: 42 } },
  backstage:  { cam: '5',  name: '백스테이지',    map: { x: 8,   y: 20,  w: 62,  h: 50 } },
  storage:    { cam: '3',  name: '창고',          map: { x: 40,  y: 190, w: 64,  h: 42 } },
  westHall:   { cam: '2A', name: '서쪽 복도',     map: { x: 120, y: 170, w: 38,  h: 68 } },
  westCorner: { cam: '2B', name: '서쪽 복도 끝',  map: { x: 120, y: 246, w: 38,  h: 56 } },
  restroom:   { cam: '7',  name: '화장실',        map: { x: 322, y: 60,  w: 70,  h: 52 } },
  kitchen:    { cam: '6',  name: '주방',          map: { x: 300, y: 126, w: 72,  h: 50 }, audioOnly: true },
  eastHall:   { cam: '4A', name: '동쪽 복도',     map: { x: 242, y: 170, w: 38,  h: 68 } },
  eastCorner: { cam: '4B', name: '동쪽 복도 끝',  map: { x: 242, y: 246, w: 38,  h: 56 } },
};

// ---------------------------------------------------------------------
//  괴물 (이름은 나중에 바꾸세요)
//  type: door   = 복도를 따라 문 앞까지 오는 타입
//        runner = 커튼 무대에서 단계가 오르다 달려오는 타입
//        boss   = 다른 둘이 무대를 떠난 뒤 움직이고, 어둠에 숨는 타입
//  interval = 이동 판정 주기(초).  판정 때 1~20 중 랜덤 <= AI레벨 이면 이동
//  sprite = 캐릭터 이미지 (assets/img/<file>.png, 배경 투명 PNG)
//     h      : 화면에 그릴 높이 (전신 기준 430)
//     bust   : 상반신 사진이면 true → 아래쪽이 어둠 속으로 흐려짐
//     bottom : 상반신일 때 바닥에서 띄울 높이
//     eyes   : 어둠 속에서 빛나는 눈 위치 (원본 이미지 픽셀 좌표)
//     face   : 점프스케어 때 확대할 영역 (이미지 비율 0~1)
//  tip = 이 괴물에게 잡혔을 때 게임 오버 화면에 보여 줄 공략
//  patienceMul = 문 앞에서 기다려 주는 시간 배수 (아래 NIGHTS 의 patience 기준)
// ---------------------------------------------------------------------
window.MONSTERS = {
  m1: {
    name: '마산', color: '#7a5cff', type: 'door', side: 'left',
    sprite: { file: 'monsters/m1', h: 440, eyes: [[188, 92], [222, 96]], face: { x: 0.2, y: 0.02, w: 0.6, h: 0.36 } },
    tip: '발소리가 크게 들리면 왼쪽 조명(Q)으로 확인하고, 있으면 바로 왼쪽 문(A)을 닫으세요.',
    start: 'stage', interval: 4.97, doorRoom: 'leftDoor', retreat: 'hall',
    path: {
      stage: ['hall'],
      hall: ['backstage', 'westHall'],
      backstage: ['hall', 'westHall'],
      westHall: ['storage', 'westCorner'],
      storage: ['westHall', 'westCorner'],
      westCorner: ['leftDoor', 'westHall'],
    },
    camRooms: ['stage', 'hall', 'backstage', 'westHall', 'storage', 'westCorner'],
  },
  m2: {
    name: '마유빈(SSR)', color: '#e8c33a', type: 'door', side: 'right',
    sprite: { file: 'monsters/m2', h: 440, eyes: [[160, 62], [190, 62]], face: { x: 0.12, y: 0, w: 0.76, h: 0.34 } },
    tip: '발소리가 크게 들리면 오른쪽 조명(E)으로 확인하고, 있으면 바로 오른쪽 문(D)을 닫으세요.',
    start: 'stage', interval: 4.98, doorRoom: 'rightDoor', retreat: 'hall',
    path: {
      stage: ['hall'],
      hall: ['restroom', 'kitchen'],
      restroom: ['kitchen', 'eastHall', 'hall'],
      kitchen: ['restroom', 'eastHall'],
      eastHall: ['eastCorner', 'kitchen'],
      eastCorner: ['rightDoor', 'eastHall'],
    },
    camRooms: ['stage', 'hall', 'restroom', 'eastHall', 'eastCorner'],
  },
  m3: {
    name: '외계인 마유빈', color: '#e04848', type: 'runner', side: 'left',
    sprite: { file: 'monsters/m3', bust: true, h: 260, bottom: 150, eyes: [[150, 200], [290, 215]], face: { x: 0, y: 0, w: 1, h: 0.85 } },
    tip: '커튼 무대(CAM 1C)가 비어 있으면, 서쪽 복도(CAM 2A)를 보는 순간 달려와요. 달려오는 게 보이면 카메라를 내리고 바로 왼쪽 문(A)! 문을 닫고 보면 오지 않아요.',
    start: 'cove', interval: 5.01, runRoom: 'westHall',
    runDur: 2.8,               // CAM 2A 에 달려오는 모습이 보인 뒤 사무실에 도착하기까지의 시간(초). 이 안에 왼쪽 문을 닫아야 합니다.
    camRooms: [],
  },
  m4: {
    name: '마빡유빈', color: '#9a6a3a', type: 'boss', side: 'right',
    sprite: { file: 'monsters/m4', bust: true, h: 270, bottom: 150, eyes: [[213, 218], [318, 228]], face: { x: 0, y: 0, w: 1, h: 0.85 } },
    tip: '조명으로는 안 보여요. 웃음소리가 나면 동쪽 복도 끝(CAM 4B)을 확인하고 오른쪽 문(D)을 닫으세요.',
    start: 'stage', interval: 3.02, attackFrom: 'eastCorner', retreat: 'eastHall', patienceMul: 1.5,
    waitFor: ['m1', 'm2'],      // 이 괴물들이 무대를 떠나야 움직이기 시작
    hidesInDark: true,
    path: {
      stage: ['hall'],
      hall: ['restroom'],
      restroom: ['kitchen'],
      kitchen: ['eastHall'],
      eastHall: ['eastCorner'],
    },
    camRooms: ['stage', 'hall', 'restroom', 'eastHall', 'eastCorner'],
  },
};

// ---------------------------------------------------------------------
//  밤별 AI 레벨 (0 = 안 움직임, 20 = 최대)
//  hourBoost: 해당 시각(시)에 AI 레벨이 오르는 양
//  patience: 문 앞에 온 괴물이 문이 열린 채로 (카메라를 내린 상태에서) 기다려 주는 시간(초).
//            이 시간이 지나면 들이닥칩니다. 숫자가 작을수록 어려워요.
//  값을 바꾼 뒤에는 `npm run sim` 으로 생존율이 어떻게 변하는지 확인할 수 있습니다.
// ---------------------------------------------------------------------
const DEFAULT_BOOST = { 2: { m1: 1 }, 3: { m1: 1, m2: 1, m3: 1 }, 4: { m1: 1, m2: 1, m3: 1 } };

// 전시 모드에서 쓰는 밤: 3분 안에 긴장감이 오르도록 처음부터 움직이고 시간이 갈수록 빨라짐
window.EXHIBITION_NIGHT = {
  ai: { m1: 6, m2: 5, m3: 3, m4: 2 },
  hourBoost: { 1: { m1: 1, m2: 1 }, 2: { m1: 1, m2: 2, m3: 1, m4: 1 }, 3: { m1: 2, m2: 1, m3: 1 },
               4: { m1: 1, m2: 1, m3: 2, m4: 1 }, 5: { m1: 2, m2: 2, m3: 1, m4: 1 } },
  patience: 8,
};

// 일반 모드
window.NIGHTS = {
  1: { ai: { m1: 1,  m2: 1,  m3: 1, m4: 0 }, hourBoost: DEFAULT_BOOST, patience: 10 },
  2: { ai: { m1: 3,  m2: 1,  m3: 1, m4: 0 }, hourBoost: DEFAULT_BOOST, patience: 9 },
  3: { ai: { m1: 0,  m2: 5,  m3: 2, m4: 1 }, hourBoost: DEFAULT_BOOST, patience: 8 },
  4: { ai: { m1: 2,  m2: 4,  m3: 6, m4: 2 }, hourBoost: DEFAULT_BOOST, patience: 7 },
  5: { ai: { m1: 5,  m2: 7,  m3: 5, m4: 3 }, hourBoost: DEFAULT_BOOST, patience: 6 },
  6: { ai: { m1: 10, m2: 12, m3: 6, m4: 4 }, hourBoost: DEFAULT_BOOST, patience: 5 },
};

// ---------------------------------------------------------------------
//  전화 메시지 (자막) - 음성 파일은 나중에
//  {m1} ~ {m4} 는 위 MONSTERS 의 이름으로 바뀝니다
// ---------------------------------------------------------------------
window.PHONE = {
  1: [
    '여보세요? 새로 온 야간 경비죠? 시간 없으니까 빨리 말할게요.',
    '밤이 되면 녀석들이 돌아다녀요. 사무실에 들어오게 두면 끝이에요.',
    '발소리가 크게 나면 조명(Q/E)으로 문 앞을 비춰 봐요. 누가 있으면 바로 문(A/D)을 닫아요!',
    '아래 바에 마우스를 올리면(Space) 카메라. 커튼 무대(1C)와 동쪽 복도 끝(4B)을 자주 확인해요.',
    '전력은 한정돼 있어요. 아끼면서 6시까지만 버텨요. 행운을 빌어요.',
  ],
  2: [
    '어, 첫날 버텼네요! 다행이다.',
    '오늘부터는 좀 더 활발해질 거예요.',
    '커튼 무대(CAM 1C)도 가끔 확인해요. 거기 녀석은 안 볼수록 조급해지거든요.',
    '카메라로 지켜보는 동안엔 잘 안 움직이는 것 같아요. 너무 오래 내버려 두지 마요.',
  ],
  3: [
    '사흘째네요. 솔직히 저는 여기서 더 못 버텼어요.',
    '{m4} 말인데요, 거의 안 움직이다가 한번 움직이기 시작하면 어둠 속에 숨어요.',
    '동쪽 복도 끝(CAM 4B)을 특히 신경 써요. 그럼 내일 또 통화해요.',
  ],
  4: [
    '(지직…) 여보세요? 지금… 누가 문을 두드려요…',
    '혹시 내일 이 전화가 안 오면… 무대 뒤를 한번 확인해 줄래요?',
    '(쿵… 쿵…)',
    '(통화가 끊겼습니다)',
  ],
};
