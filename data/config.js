// =====================================================================
//  Five Nights at 현화 - 게임 데이터
//  코드를 몰라도 여기 숫자/이름만 바꾸면 밸런스와 맵을 조정할 수 있어요.
//  (JSON 대신 .js 를 쓰는 이유: index.html 을 더블클릭으로 열어도 동작하게)
// =====================================================================

window.CONFIG = {
  title: 'Five Nights at 현화',
  version: 'V1.26',         // 타이틀 화면 오른쪽 아래에 나오는 버전. 새로 고칠 때마다 올려 주세요.
  width: 1280,
  height: 720,
  officeWidth: 1600,        // 사무실 배경 가로 길이 (좌우 스크롤)
  // 전시 모드: true 이면 1일차만 반복 (클리어/게임오버 → 타이틀 → 다시 1일차)
  //            false 로 바꾸면 1~6일차 + 커스텀 나이트가 열리는 여러 밤 모드 (아래 NIGHTS)
  //            (전시 모드 타이틀의 "일반 모드"/"이지 모드" 버튼은 난이도 선택입니다: EXHIBITION_NIGHT / EASY_NIGHT)
  exhibition: true,

  hourSeconds: 30,          // 게임 속 1시간 = 실제 30초 → 한 판 약 3분 (전체 길이 = hourSeconds × 6)
  // 화면에 보이는 각 시각(12시, 1시, … 5시)이 머무는 상대 길이. 전체 길이는 그대로입니다.
  // 4시와 5시를 조금 길게 해서 끝이 가까울수록 시간이 더디게 가는 느낌을 줍니다.
  // (괴물이 시간마다 빨라지는 시점은 이 값과 상관없이 hourSeconds 마다입니다)
  hourLength: [1, 1, 1, 1, 1.25, 1.25],

  power: {
    start: 100,
    perUsage: 0.18,         // 사용량 1칸당 초당 감소량(%)  (한 판이 짧아서 크게)
                            //   전력 0% 면 반드시 잡히므로, 잘 아껴 쓰면 6시까지 버틸 수 있게 맞춘 값입니다 (0.235 → 0.18)
    // 밤마다 추가로 새는 전력(초당 %)
    nightExtra: { 1: 0.04, 2: 0.05, 3: 0.08, 4: 0.11, 5: 0.14, 6: 0.15, 7: 0.15 },
    // 남은 전력 구간마다 닳는 속도 (speed 1 = 기본). 위에서부터 차례로 봅니다.
    //   처음에는 빨리 닳아 금방 불안해지고, 바닥에 가까워질수록 천천히 닳아 아슬아슬하게 버팁니다.
    //   전부 닳는 데 걸리는 시간은 예전과 거의 같습니다 (약 4% 짧아짐).
    //   값을 바꾼 뒤에는 `npm test` 로 "문만 닫고 버티기"가 통하지 않는지 확인하세요.
    zones: [
      { above: 60, speed: 1.3 },    // 100 ~ 60%
      { above: 30, speed: 1.1 },    //  60 ~ 30%
      { above: 10, speed: 0.85 },   //  30 ~ 10%
      { above: 0,  speed: 0.7 },    //  10 ~  0%
    ],
    lowWarning: 20,         // 이 % 아래로 떨어지면 경고음 + 표시가 빨개짐
    // 정전 연출 (0: 암흑 대기 / 1: 괴물4 + 오르골 / 2: 완전 암흑 → 습격)
    //   전력이 0% 가 되면 무조건 잡힙니다. 정전 중에 6시가 되어도 살아남지 못합니다.
    //   단계마다 step 초에 한 번 chance 확률로 다음 단계로, 늦어도 max 초에는 넘어감
    //   hourSeconds 30 기준 값이고, 한 판 길이에 비례해 자동으로 늘어납니다
    blackout: { step: [3, 3, 1.5], chance: 0.25, max: [12, 12, 6] },
  },

  foxKnockBase: 1,          // 괴물3이 닫힌 문을 두드릴 때 깎이는 전력(첫 번째)
  foxKnockStep: 5,          // 두드릴 때마다 추가로 늘어나는 양

  // 문을 닫아 두면 문 앞의 괴물이 이 시간(초) 동안만 버티다 물러납니다. [최소, 최대] 사이에서 랜덤.
  //   문 앞에서 오래 서 있지 않게 하는 값입니다. 짧을수록 문을 잠깐만 닫아도 되지만, 그만큼 빨리 다시 옵니다.
  doorGiveUp: [2, 3.5],

  // 배경음악과 승리 소리. 파일을 바꾸려면 file 경로만 고치세요.
  //   volume: 음량(0~1).  duck: 발소리 같은 중요한 소리가 날 때 잠깐 줄이는 비율(0.5 = 절반으로)
  //   재생 음량은 1 을 넘길 수 없어서, 파일이 너무 작으면 tools/mp3-gain.js 로 파일을 키웁니다.
  //   yeah-loud.mp3 는 yeah.mp3 를 15 dB 키운 사본입니다.
  music: {
    bgm: { file: '임시-소리/bgm.mp3', volume: 0.3, duck: 0.5 },   // 밤이 시작되면 반복 재생
    yeah: { file: '임시-소리/yeah-loud.mp3', volume: 1 },          // 6시 도달 성공 시 한 번 재생

    // ----- 효과음 파일 -----  (줄을 지우면 코드로 만든 임시 소리로 돌아갑니다)
    //   start: 파일 앞의 무음을 건너뛰는 시간(초). 버튼을 누르자마자 소리가 나게 합니다.
    //   length: 앞에서부터 이 초만큼만 들려주고 끊습니다 (끝은 살짝 줄이며 끊음). 지우면 파일 끝까지 재생.
    door:   { file: '임시-소리/SFX_door_open_and_closing.mp3', volume: 0.8, start: 0.38 },   // 문 여닫기
    // 점프스케어 비명. 원본을 7.5 dB 키운 사본이고, 앞 4초만 씁니다.
    // (더 키우면 소리가 찢어집니다. 9 dB 부터 눈에 띄게 깨짐)
    scream: { file: '임시-소리/SFX_the_jumpscare-louder.mp3', volume: 1, start: 0.32, length: 4 },
    static: { file: '임시-소리/SFX_noise.mp3', volume: 0.18, start: 0.2 },                   // 카메라를 보는 동안의 지직거림
    // 문 앞의 괴물을 조명으로 확인했을 때. 어느 쪽 문인지 들리도록 왼쪽용/오른쪽용 파일이 따로 있습니다.
    // (SFX_monster_at_door.mp3 를 tools/sfx-wav.js 로 변환한 것)
    atdoor_L: { file: '임시-소리/monster_at_door-left.wav', volume: 0.9 },
    atdoor_R: { file: '임시-소리/monster_at_door-right.wav', volume: 0.9 },
  },
  winSeconds: 10.5,         // 6시 화면 유지 시간(초). yeah 소리 길이에 맞춤

  // 그래픽 품질. 'auto' 는 컴퓨터가 느리면 효과를 자동으로 줄입니다.
  // 전시 PC 가 버벅이면 'medium' 이나 'low' 로 고정하세요. ('high' / 'medium' / 'low')
  //   darkness: 빛이 닿지 않는 곳이 얼마나 어두운지 (0 = 전부 보임, 1 = 거의 검정).
  //             전등·모니터·스포트라이트가 비추는 곳은 그대로 보이고, 그 빛이 닿지 않는 곳만 어둠에 잠깁니다.
  //             (어느 방에 어떤 등이 켜져 있는지는 src/assets.js 의 RIGS 에 있습니다)
  graphics: { quality: 'auto', darkness: 0.9 },

  // 발소리가 나는 쪽 화면 가장자리를 붉게 번쩍여 알려 주는 경고.
  //   전시장에서 이어폰을 쓰므로 일반 모드에서는 꺼 둡니다. 소리를 못 듣는 환경이면 true 로 바꾸세요.
  //   이지 모드는 아래 EASY_NIGHT 의 visualCues 를 따릅니다 (켜 둠).
  visualCues: false,
  caution: '주의: 갑작스러운 큰 소리와 화면 깜빡임이 있습니다',

  // 타이틀의 "크레딧" 메뉴에 나오는 내용. 묶음마다 제목(title)과 이름들(names)을 적습니다.
  // 묶음을 더 넣으려면 { title: '만든 사람', names: ['이름'] } 같은 줄을 추가하세요.
  credits: [
    { title: 'Special Thanks', names: ['허여완', '여완이 어머니', '스콧 코슨', '치즈', '박재훈', '칸예 웨스트', '로니 콜먼', '정승현'] },
  ],

  // 타이틀의 "게임 방법" 메뉴에 나오는 내용.
  // 게임 중에는 설명 글자가 나오지 않으므로, 알려 줄 내용은 여기에 모아 둡니다.
  // (괴물별 설명은 아래 MONSTERS 의 tip 에 있습니다)
  help: {
    goal: '오전 6시까지 경비실에서 버티기',
    // [누르는 것, 하는 일]
    controls: [
      ['마우스를 좌우 끝으로', '사무실 둘러보기'],
      ['빨간 버튼 클릭', '그쪽 문 닫기·열기'],
      ['흰 버튼 클릭', '그쪽 문 밖 조명'],
      ['아래 바에 마우스 올리기', '카메라 올리기·내리기'],
      ['도면 클릭', '카메라 전환'],
    ],
    // 한 줄이 길면 자동으로 줄을 바꿉니다. 화면이 넘치지 않게 4개 정도까지만 두세요.
    rules: [
      '발소리가 들린 쪽 조명을 켜 보고, 괴물이 서 있으면 바로 그쪽 문을 닫으세요.',
      '문이 열린 채 카메라를 보고 있으면 괴물이 몰래 들어와, 카메라를 내리는 순간 잡혀요.',
      '문·조명·카메라를 쓸수록 전력이 빨리 닳고, 0%가 되면 반드시 잡혀요.',
      '가까이서 숨소리가 들리면 곧 들이닥쳐요.',
    ],
    // 이지 모드 버튼 옆에 나오는 짧은 설명
    easyHint: '발소리 쪽이 붉게 보이고, 전력이 조금 넉넉해요',
  },

  // 사무실 문 위치 (사무실 이미지 1600x720 기준)
  doors: {
    left:  { x: 140,  y: 150, w: 220, h: 450 },
    right: { x: 1240, y: 150, w: 220, h: 450 },
  },
  // 문/조명 버튼 위치 (사무실 이미지 기준)
  buttons: {
    leftDoor:   { x: 62,   y: 300, w: 56, h: 56, side: 'left',  kind: 'door' },
    leftLight:  { x: 62,   y: 376, w: 56, h: 56, side: 'left',  kind: 'light' },
    rightDoor:  { x: 1482, y: 300, w: 56, h: 56, side: 'right', kind: 'door' },
    rightLight: { x: 1482, y: 376, w: 56, h: 56, side: 'right', kind: 'light' },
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
//  type: door   = 복도를 따라 문 앞까지 오는 타입 (같은 문을 쓰는 괴물은 한 번에 하나만 문 앞에 섬)
//        runner = 커튼 무대에서 단계가 오르다 달려오는 타입
//  interval = 이동 판정 주기(초).  판정 때 1~20 중 랜덤 <= AI레벨 이면 이동
//  sprite = 캐릭터 이미지 (assets/img/<file>.png, 배경 투명 PNG)
//     h      : 화면에 그릴 높이 (전신 기준 430)
//     bust   : 상반신 사진이면 true → 아래쪽이 어둠 속으로 흐려짐
//     bottom : 상반신일 때 바닥에서 띄울 높이
//     face   : 점프스케어 때 확대할 영역 (이미지 비율 0~1)
//  tip = 이 괴물에게 잡혔을 때 게임 오버 화면에 보여 줄 공략
//  patienceMul = 문 앞에서 기다려 주는 시간 배수 (아래 NIGHTS 의 patience 기준)
// ---------------------------------------------------------------------
window.MONSTERS = {
  m1: {
    name: '마산', color: '#7a5cff', type: 'door', side: 'left',
    sprite: { file: 'monsters/m1', h: 440, face: { x: 0.2, y: 0.02, w: 0.6, h: 0.36 } },
    tip: '왼쪽 문으로 와요. 왼쪽에서 발소리가 들리면 왼쪽 조명 버튼으로 확인하고, 보이면 바로 왼쪽 문을 닫으세요.',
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
    sprite: { file: 'monsters/m2', h: 440, face: { x: 0.12, y: 0, w: 0.76, h: 0.34 } },
    tip: '오른쪽 문으로 와요. 오른쪽에서 발소리가 들리면 오른쪽 조명 버튼으로 확인하고, 보이면 바로 오른쪽 문을 닫으세요.',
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
    sprite: { file: 'monsters/m3', bust: true, h: 260, bottom: 150, face: { x: 0, y: 0, w: 1, h: 0.85 } },
    tip: '커튼 무대(CAM 1C)가 비어 있으면, 서쪽 복도(CAM 2A)를 보는 순간 달려와요. 보이면 카메라를 내리고 바로 왼쪽 문! 문을 닫고 보면 오지 않아요.',
    start: 'cove', interval: 5.01, runRoom: 'westHall',
    runDur: 2.8,               // CAM 2A 에 달려오는 모습이 보인 뒤 사무실에 도착하기까지의 시간(초). 이 안에 왼쪽 문을 닫아야 합니다.
    camRooms: [],
  },
  // 마빡유빈도 마유빈(SSR)처럼 동쪽 복도를 따라 오른쪽 문으로 옵니다. 오른쪽 문 앞에는 한 번에 한 명만 섭니다.
  // 정전이 되면 오르골 소리와 함께 왼쪽 문에 나타나는 것도 이 괴물입니다.
  m4: {
    name: '마빡유빈', color: '#9a6a3a', type: 'door', side: 'right',
    sprite: { file: 'monsters/m4', bust: true, h: 270, bottom: 150, face: { x: 0, y: 0, w: 1, h: 0.85 } },
    tip: '마유빈(SSR)처럼 오른쪽 문으로 와요. 오른쪽에서 발소리가 들리면 오른쪽 조명 버튼으로 확인하고, 보이면 바로 오른쪽 문을 닫으세요.',
    start: 'stage', interval: 5.03, doorRoom: 'rightDoor', retreat: 'restroom',
    path: {
      stage: ['hall'],
      hall: ['restroom', 'eastHall'],
      restroom: ['kitchen', 'eastHall'],
      kitchen: ['eastHall'],
      eastHall: ['eastCorner', 'restroom'],
      eastCorner: ['rightDoor', 'eastHall'],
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

// 전시 모드에서 쓰는 밤 (타이틀의 "일반 모드"): 3분 안에 긴장감이 오르도록 처음부터 움직이고 시간이 갈수록 빨라짐
//   (2026-11 난이도 상향. 지금 값: AI m1 13, m2 12, m3 6, m4 10 / patience 3.5 / 위의 power.perUsage 0.18
//    "전력 0% 면 반드시 잡힘"이라 perUsage 를 0.235 에서 0.18 로 낮춰, 잘 아껴 쓰면 전력이 남게 했습니다.
//    봇 생존율 초보 약 9%, 보통 약 21%, 숙련 약 92% (숙련 봇이 전력이 바닥나 잡히는 판은 약 5%)
//    초보·보통은 대부분 전력이 아니라 괴물에게 잡힙니다.
//    카메라 없이 조명만 쓰는 방법으로도 깰 수 있는 것은 알고 둔 것입니다)
window.EXHIBITION_NIGHT = {
  ai: { m1: 13, m2: 12, m3: 6, m4: 10 },
  hourBoost: { 1: { m1: 1, m2: 1 }, 2: { m1: 1, m2: 2, m3: 1, m4: 1 }, 3: { m1: 2, m2: 1, m3: 1 },
               4: { m1: 1, m2: 1, m3: 2, m4: 1 }, 5: { m1: 2, m2: 2, m3: 1, m4: 1 } },
  patience: 3.5,
};

// 이지 모드: 전시 모드 타이틀의 "이지 모드" 버튼으로 시작하는 밤
//   괴물 움직임(ai, hourBoost)과 문 앞 대기 시간(patience)은 위의 일반 모드(EXHIBITION_NIGHT)와 똑같습니다.
//   다른 점은 전력이 천천히 닳는 것과, 발소리 쪽 화면 가장자리가 희미하게 붉어지는 것뿐입니다.
//   (ai, hourBoost, patience 를 여기에 적으면 이지 모드만 그 값으로 바뀝니다)
//   이지 모드 판은 타이틀의 도전 기록(몇 판, 몇 번 생존, 최고 기록)에 넣지 않습니다.
//   봇 생존율 초보 약 10%, 보통 약 21%, 숙련 약 98%, 전력이 바닥나 잡히는 판 0%
//   (봇은 붉은 빛을 보지 않아서 일반 모드와 비슷하게 나옵니다. 사람에게는 붉은 빛만큼 쉬워집니다)
window.EASY_NIGHT = {
  powerMul: 0.95,                          // 전력이 닳는 속도 배수 (1 = 일반 모드와 같음, 작을수록 천천히)
                                           //   0.92 아래로 내리면 양쪽 문을 닫고 가만히 있기만 해도 6시까지 버텨 버립니다
  visualCues: true,                        // 발소리 나는 쪽 화면 가장자리를 붉게 번쩍임
  cueStrength: 0.5,                        // 그 붉은 빛의 진하기 (1 = 진하게, 0.5 = 절반으로 희미하게)
};

// 여러 밤 모드 (exhibition: false 일 때의 1~6번째 밤)
window.NIGHTS = {
  1: { ai: { m1: 1,  m2: 1,  m3: 1, m4: 0 }, hourBoost: DEFAULT_BOOST, patience: 10 },
  2: { ai: { m1: 3,  m2: 1,  m3: 1, m4: 0 }, hourBoost: DEFAULT_BOOST, patience: 9 },
  3: { ai: { m1: 0,  m2: 5,  m3: 2, m4: 1 }, hourBoost: DEFAULT_BOOST, patience: 8 },
  4: { ai: { m1: 2,  m2: 4,  m3: 6, m4: 2 }, hourBoost: DEFAULT_BOOST, patience: 7 },
  5: { ai: { m1: 5,  m2: 7,  m3: 5, m4: 3 }, hourBoost: DEFAULT_BOOST, patience: 6 },
  6: { ai: { m1: 10, m2: 12, m3: 6, m4: 4 }, hourBoost: DEFAULT_BOOST, patience: 5 },
};
