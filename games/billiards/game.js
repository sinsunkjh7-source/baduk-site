/* 당구 — 바둑스쿨 Fun
   모드: 3구 / 4구 / 포켓볼 (한 페이지에서 선택) */
(function () {
  'use strict';

  var cv = document.getElementById('table');
  var ctx = cv.getContext('2d');
  var RS = 1;   /* 렌더 배율: 화면 폭에 맞춰 1~2.5배로 그린다 */

  var W = 960, H = 516, RAIL = 36;
  var MINX = RAIL, MAXX = W - RAIL, MINY = RAIL, MAXY = H - RAIL;
  var FL = W - RAIL * 2;
  var R = 9.5, POCKET_R = 0;

  /* 공식 규격 (플레이필드 2:1 고정) */
  /* 물리 상수 — 단위는 1/60초에 움직이는 px */
  var SLIDE_A = 0.115;            /* 미끄러질 때 마찰 감속 */
  var ROLL_A = 0.022, ROLL_K = 0.004;   /* 구를 때 감속: 일정분 + 속도 비례분 */
  var BALL_E = 0.95;             /* 공끼리 반발 */
  var CUSHION = 0.86, CUSHION_T = 0.97;  /* 쿠션 수직·접선 반발 */
  var SPIN_W = 1.6;             /* 당점 위·아래 → 회전량 */
  var SIDE_K = 0.55;             /* 옆 회전 → 쿠션에서 꺾이는 정도 */
  var THROW_K = 0.04;            /* 옆 회전 → 맞은 공이 살짝 밀림 */
  var MASSE_K = 0.9;             /* 큐를 세웠을 때 휘는 정도 */
  var SIDE_DECAY = 0.993;
  var BALL_SCALE = 1.3;   /* 보기용 배율: 규격 1/46.2 → 1/35.6 (화면에서 작아 보여 보정) */
  var bs = /[?&]ballscale=(\d+(?:\.\d+)?)/.exec(location.search);
  if (bs) BALL_SCALE = Math.max(1, parseFloat(bs[1]));

  var SPEC = {
    carom: { rail: 135 / 2840, ball: 61.5 / 2840 },   /* UMB 캐럼 2840×1420, 공 61.5mm, 레일 135mm */
    pool:  { rail: 150 / 2540, ball: 57.15 / 2540 }   /* 9ft 풀 2540×1270, 공 57.15mm, 레일 150mm */
  };

  /* 모드에 맞춰 레일 폭·판 높이·공 크기를 규격 비율로 재계산 */
  function applySpec() {
    var sp = (mode === 'pocket') ? SPEC.pool : SPEC.carom;
    RAIL = +(W * sp.rail / (1 + 2 * sp.rail)).toFixed(2);   /* 레일/필드 비율 유지 */
    FL = +(W - RAIL * 2).toFixed(2);
    H = +(FL / 2 + RAIL * 2).toFixed(1);                    /* 필드 2:1 유지 */
    MINX = RAIL; MAXX = W - RAIL; MINY = RAIL; MAXY = H - RAIL;
    R = +(FL * sp.ball / 2 * BALL_SCALE).toFixed(2);
    POCKET_R = (mode === 'pocket') ? +(FL * sp.ball * 2.1).toFixed(2) : 0;
  }
  var STOP = 0.06, MAX_POWER = 38;

  var POCKET_COLORS = ['#f2c53d', '#2e6fb7', '#c0392b', '#7d3fa8', '#e07b2a', '#2f8f5b', '#8e2418', '#1d1d1d', '#e6d34a'];

  var mode = 'three';
  var balls = [], pockets = [], cue = null, whiteBall = null, yellowBall = null;
  var aim = { x: 1, y: 0 }, moving = false;
  var setPower = 0.5;            /* 세기 막대 값 */
  var pull = null, aimDrag = false;   /* 방향 조절만 하고 발사는 치기 버튼으로 분리 */
  var striking = null, shotToken = 0; /* 큐가 앞으로 나가는 순간 */
  var aiAiming = false, aiPower = 0;
  var soundOn = localStorage.getItem('bkBillSound') !== '0';
  var touches = {};
  var score = 0, shots = 0;
  /* 2인 교대 · 목표 점수 */
  var p1Score = 0, p2Score = 0, turnP = 0, TARGET = 5;
  var mt = /[?&]target=(\d+)/.exec(location.search); if (mt) TARGET = Math.max(1, parseInt(mt[1], 10));
  var cushionCount = 0, hitList = [], pottedThisShot = 0, foulThisShot = false, lastCushion = 0;
  var spin = { x: 0, y: 0 };
  var elevDeg = 0, elevEl = document.getElementById('elevRange'), elevVal = document.getElementById('elevVal');   /* 당점: x=-1(좌)~1(우), y=-1(하)~1(상) */
  if (/[?&]spin=top/.test(location.search)) spin.y = 1;
  if (/[?&]spin=bottom/.test(location.search)) spin.y = -1;
  if (/[?&]spin=left/.test(location.search)) spin.x = -1;
  if (/[?&]spin=right/.test(location.search)) spin.x = 1;
  var best = +(localStorage.getItem('bkBillBest') || 0);
  var over = false;
  /* 대전 상대: ai(1P=나, 2P=AI) / pvp(2인 교대) */
  var vsAI = (localStorage.getItem('bkBillOpp') || 'ai') === 'ai';
  var aiLevel = localStorage.getItem('bkBillLvl') || 'mid';
  var aiToken = 0, aiBusy = false, simulating = false;

  var el = {
    score: document.getElementById('score'),
    p1: document.getElementById('p1'),
    p2: document.getElementById('p2'),
    target: document.getElementById('target'),
    panel: document.getElementById('resultPanel'),
    rTitle: document.getElementById('resultTitle'),
    rDesc: document.getElementById('resultDesc'),
    shots: document.getElementById('shots'),
    best: document.getElementById('best'),
    turn: document.getElementById('turnBar'),
    power: document.getElementById('powerFill'),
    range: document.getElementById('powerRange'),
    powerVal: document.getElementById('powerVal'),
    msg: document.getElementById('msg'),
    title: document.getElementById('modeTitle'),
    desc: document.getElementById('modeDesc'),
    leftWrap: document.getElementById('leftWrap'),
    left: document.getElementById('left')
  };

  function mkBall(x, y, color, kind, num) {
    return { x: x, y: y, vx: 0, vy: 0, wx: 0, wy: 0, color: color, kind: kind, num: num || 0, r: R, alive: true, spinS: 0 };
  }

  function buildPockets() {
    var off = 2;
    pockets = [
      { x: MINX + off, y: MINY + off },
      { x: W / 2, y: MINY + off * 0.35 },
      { x: MAXX - off, y: MINY + off },
      { x: MINX + off, y: MAXY - off },
      { x: W / 2, y: MAXY - off * 0.35 },
      { x: MAXX - off, y: MAXY - off }
    ];
  }

  function setup() {
    applySpec();
    balls = []; pockets = []; over = false;
    cue = mkBall(230, H / 2, '#f6f5ef', 'cue', 0);
    cue.skin = 'white';
    balls.push(cue);
    whiteBall = cue; yellowBall = null;

    /* 3구·4구: 1P는 흰 공, 2P(AI)는 노란 공이 수구. 상대 수구는 kind 'opp' */
    if (mode === 'three') {
      yellowBall = mkBall(660, 320, '#e8c33a', 'opp');
      balls.push(mkBall(660, 180, '#c0392b', 'red'));
      balls.push(yellowBall);
    } else if (mode === 'four') {
      yellowBall = mkBall(430, 120, '#e8c33a', 'opp');
      balls.push(yellowBall);
      balls.push(mkBall(680, 200, '#c0392b', 'red'));
      balls.push(mkBall(680, 340, '#c0392b', 'red2'));
    } else {
      buildPockets();
      var cx = 640, cy = H / 2, gap = R * 2.16, idx = 0;
      for (var row = 0; row < 4 && idx < 9; row++) {
        for (var col = 0; col <= row && idx < 9; col++) {
          balls.push(mkBall(cx + row * gap * 0.87, cy - row * gap / 2 + col * gap,
            POCKET_COLORS[idx], 'object', idx + 1));
          idx++;
        }
      }
    }

    if (yellowBall) yellowBall.skin = 'yellow';
    setActiveCue();
    touches = {};
    moving = false;
    shotToken++; striking = null; cancelAim(); aiAiming = false;
    resetSpin();
    aimAtTarget();
    syncPowerUI();
    syncText();
    updateStats();
    draw();
  }

  /* 차례에 맞는 수구를 정한다 */
  function setActiveCue() {
    if (!yellowBall) { cue = whiteBall; return; }
    cue = turnP === 0 ? whiteBall : yellowBall;
    cue.kind = 'cue';
    (turnP === 0 ? yellowBall : whiteBall).kind = 'opp';
  }

  function newGame() {
    aiToken++; aiBusy = false;
    score = 0; shots = 0; p1Score = 0; p2Score = 0; turnP = 0; over = false;
    if (el.panel) el.panel.hidden = true;
    msg('');
    setup();
  }

  function syncPowerUI() {
    var pct = Math.round((pull ? pull.power : setPower) * 100);
    if (el.power) el.power.style.width = pct + '%';
    if (el.range && +el.range.value !== pct) el.range.value = String(pct);
    if (el.powerVal) el.powerVal.textContent = pct + '%';
    document.querySelectorAll('[data-power]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(Math.abs(+button.dataset.power - setPower) < 0.005));
    });
  }

  function fitCanvas() {
    var dw = cv.clientWidth || W;
    RS = Math.max(1, Math.min(2.5, dw / W));
    cv.width = Math.round(W * RS);
    cv.height = Math.round(H * RS);
    draw();
  }

  function addPoint(n) {
    if (turnP === 0) p1Score = Math.max(0, p1Score + n);
    else p2Score = Math.max(0, p2Score + n);
    score = turnP === 0 ? p1Score : p2Score;
  }

  function beginShot() {
    cushionCount = 0; hitList = []; pottedThisShot = 0; foulThisShot = false; touches = {};
  }

  function msg(t) { el.msg.hidden = !t; el.msg.textContent = t || ''; }

  function syncText() {
    var t = mode === 'three' ? '당구 3구' : mode === 'four' ? '당구 4구' : '포켓볼';
    if (el.title) el.title.textContent = t;
    if (el.desc) {
      el.desc.innerHTML = mode === 'three'
        ? '<b>3쿠션</b> · 내 공(1P 흰색, 2P 노란색)으로 빨간 공과 상대 공을 모두 맞히고, <b>두 번째 공에 닿기 전 쿠션 3회 이상</b>이면 1점.'
        : mode === 'four'
          ? '<b>4구</b> · 내 공(1P 흰색, 2P 노란색)으로 <b>빨간 공 2개</b>를 모두 맞히면 1점. 상대 공을 맞히거나 아무 공도 못 맞히면 1점 감점입니다.'
          : '<b>포켓</b> · 색공을 넣으면 1점(계속 칩니다). <b>흰 공을 넣으면 –1점</b>이고 차례가 넘어갑니다.';
    }
    if (el.leftWrap) el.leftWrap.hidden = mode !== 'pocket';
  }

  function objectLeft() {
    return balls.filter(function (b) { return b.kind === 'object' && b.alive; }).length;
  }

  function updateStats() {
    syncActionUI();
    score = turnP === 0 ? p1Score : p2Score;
    if (el.p1) el.p1.textContent = p1Score;
    if (el.p2) el.p2.textContent = p2Score;
    if (el.target) el.target.textContent = TARGET;
    if (el.shots) el.shots.textContent = shots;
    if (el.left) el.left.textContent = String(objectLeft());
    if (el.turn) {
      el.turn.textContent = moving ? '공이 움직이는 중…'
        : over ? '게임 종료'
        : (vsAI ? (turnP === 0 ? '내 차례' : (aiBusy ? 'AI가 생각 중…' : 'AI 차례'))
                : (turnP === 0 ? '1P 차례' : '2P 차례'))
          + (mode === 'pocket' ? '' : turnP === 0 ? ' · 흰 공' : ' · 노란 공');
    }
    var l1 = document.querySelector('.b-score.p1 span'), l2 = document.querySelector('.b-score.p2 span');
    if (l1) l1.textContent = vsAI ? '나' : '1P';
    if (l2) l2.textContent = vsAI ? 'AI' : '2P';
    var pc = document.querySelectorAll('.b-score');
    for (var i = 0; i < pc.length; i++) {
      pc[i].classList.toggle('active-turn',
        (pc[i].classList.contains('p1') && turnP === 0 && !over) ||
        (pc[i].classList.contains('p2') && turnP === 1 && !over));
    }
  }

  /* ---------- 물리 ---------- */
  var SUB = 4;

  /* 큐로 공을 친다. sx,sy = 당점(-1~1), elev = 큐 기울기(도) */
  function strikeBall(b, ax, ay, power, sx, sy, elev) {
    var e = elev * Math.PI / 180;
    var v = MAX_POWER * Math.pow(power, 1.2) * Math.cos(e);
    b.vx = ax * v; b.vy = ay * v;
    /* (wx,wy) = 지금 회전대로 굴렀을 때의 속도. v와 다르면 마찰이 생긴다 */
    b.wx = b.vx * sy * SPIN_W; b.wy = b.vy * sy * SPIN_W;
    if (e > 0 && sx) {
      var k = sx * Math.sin(e) * v * MASSE_K;
      b.wx += -ay * k; b.wy += ax * k;
    }
    b.spinS = sx;
  }

  function rollBall(b, dt) {
    var sx = b.vx - b.wx, sy = b.vy - b.wy, slip = Math.hypot(sx, sy);
    if (slip > 0.001) {
      var dv = SLIDE_A * dt;
      if (dv * 3.5 >= slip) {
        b.vx -= sx * 2 / 7; b.vy -= sy * 2 / 7;
        b.wx = b.vx; b.wy = b.vy;
      } else {
        b.vx -= sx / slip * dv; b.vy -= sy / slip * dv;
        b.wx += sx / slip * dv * 2.5; b.wy += sy / slip * dv * 2.5;
      }
    } else {
      var sp = Math.hypot(b.vx, b.vy);
      if (sp > 0) {
        var f = Math.max(0, sp - (ROLL_A + ROLL_K * sp) * dt) / sp;
        b.vx *= f; b.vy *= f;
      }
      b.wx = b.vx; b.wy = b.vy;
    }
    if (Math.abs(b.vx) + Math.abs(b.vy) < STOP && Math.hypot(b.vx - b.wx, b.vy - b.wy) < 0.08) {
      b.vx = b.vy = b.wx = b.wy = 0; b.spinS = 0;
    }
  }

  /* 쿠션 (nx,ny = 판 안쪽 방향) */
  function bounce(b, nx, ny) {
    var vin = -(b.vx * nx + b.vy * ny);
    if (vin <= 0) return false;
    var tx = ny, ty = -nx;          /* 쿠션을 향해 갈 때의 오른쪽 */
    var vt = (b.vx * tx + b.vy * ty) * CUSHION_T + b.spinS * SIDE_K * vin;
    var vn = vin * CUSHION;
    var wt = (b.wx * tx + b.wy * ty) * 0.8;
    b.vx = nx * vn + tx * vt; b.vy = ny * vn + ty * vt;
    b.wx = nx * vn * 0.6 + tx * wt; b.wy = ny * vn * 0.6 + ty * wt;
    b.spinS *= 0.6;
    sfx('cushion', vin);
    return true;
  }

  function step() {
    var any = false;
    for (var sub = 0; sub < SUB; sub++) { if (stepOnce()) any = true; }
    return any;
  }

  function stepOnce() {
    var active = false;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b.alive) continue;

      b.x += b.vx / SUB; b.y += b.vy / SUB;
      if (b.vx || b.vy || b.wx || b.wy) rollBall(b, 1 / SUB);
      if (b.spinS) { b.spinS *= Math.pow(SIDE_DECAY, 1 / SUB); if (Math.abs(b.spinS) < 0.02) b.spinS = 0; }

      var bounced = false;
      if (b.x - b.r < MINX) { b.x = MINX + b.r; bounced = bounce(b, 1, 0) || bounced; }
      if (b.x + b.r > MAXX) { b.x = MAXX - b.r; bounced = bounce(b, -1, 0) || bounced; }
      if (b.y - b.r < MINY) { b.y = MINY + b.r; bounced = bounce(b, 0, 1) || bounced; }
      if (b.y + b.r > MAXY) { b.y = MAXY - b.r; bounced = bounce(b, 0, -1) || bounced; }
      if (bounced && b.kind === 'cue' && Object.keys(touches).length < 2) cushionCount++;

      if (b.vx || b.vy || b.wx || b.wy) active = true;
    }

    for (var a = 0; a < balls.length; a++) {
      for (var c = a + 1; c < balls.length; c++) {
        var A = balls[a], B = balls[c];
        if (!A.alive || !B.alive) continue;

        var dx = B.x - A.x, dy = B.y - A.y;
        var d = Math.hypot(dx, dy);
        if (d === 0 || d >= A.r + B.r) continue;

        var nx = dx / d, ny = dy / d;
        var overlap = (A.r + B.r) - d;
        A.x -= nx * overlap / 2; A.y -= ny * overlap / 2;
        B.x += nx * overlap / 2; B.y += ny * overlap / 2;

        var rvx = B.vx - A.vx, rvy = B.vy - A.vy;
        var vn = rvx * nx + rvy * ny;
        if (vn > 0) continue;

        /* 회전(w)은 그대로 남는다 → 맞힌 뒤 따라가기·끌려오기가 저절로 생김 */
        var imp = vn * (1 + BALL_E) / 2;
        A.vx += imp * nx; A.vy += imp * ny;
        B.vx -= imp * nx; B.vy -= imp * ny;
        sfx('ball', -vn);

        if (A.kind === 'cue' && A.spinS) {
          B.vx += ny * A.spinS * THROW_K * -vn; B.vy -= nx * A.spinS * THROW_K * -vn; A.spinS *= 0.8;
        }
        if (B.kind === 'cue' && B.spinS) {
          A.vx -= ny * B.spinS * THROW_K * -vn; A.vy += nx * B.spinS * THROW_K * -vn; B.spinS *= 0.8;
        }

        if (A.kind === 'cue' && B.kind !== 'cue') { touches[B.kind] = true; if (B.kind !== 'object') hitList.push(B.kind); }
        if (B.kind === 'cue' && A.kind !== 'cue') { touches[A.kind] = true; if (A.kind !== 'object') hitList.push(A.kind); }
      }
    }

    if (mode === 'pocket') {
      for (var k = 0; k < balls.length; k++) {
        var bb = balls[k];
        if (!bb.alive) continue;
        for (var pi = 0; pi < pockets.length; pi++) {
          if (Math.hypot(bb.x - pockets[pi].x, bb.y - pockets[pi].y) < POCKET_R * 0.8) {
            bb.alive = false; bb.vx = bb.vy = bb.wx = bb.wy = bb.spinS = 0;
            sfx('pocket', 4);
            if (simulating) {
              if (bb.kind === 'cue') foulThisShot = true; else pottedThisShot++;
              break;
            }
            if (bb.kind === 'cue') {
              addPoint(-1);
              foulThisShot = true;
              msg('파울! 흰 공을 넣었습니다 (–1점)');
              setTimeout(function () {
                cue.x = 230; cue.y = H / 2; cue.vx = cue.vy = cue.wx = cue.wy = 0; cue.alive = true;
                aimAtTarget();
              }, 450);
            } else {
              addPoint(1);
              pottedThisShot++;
              msg('득점! (' + score + '점)');
            }
            updateStats();
            break;
          }
        }
      }
    }

    if (moving && !active) endShot();
    return active;
  }

  /* 순수 규칙 판정 — 합성 입력으로 검증 가능 */
  function judgeShot(m, touches, cushions) {
    if (m === 'pocket') return { scored: touches.potted > 0 && !touches.foul };
    if (m === 'three') return { scored: !!(touches.red && touches.opp) && cushions >= 3 };
    /* 4구: 상대 수구를 맞히거나 아무 공도 못 맞히면 감점 */
    var foul = !!touches.opp || !(touches.red || touches.red2);
    return { scored: !foul && !!(touches.red && touches.red2), foul: foul };
  }


  /* ================= AI 상대 ================= */
  function aiTurnNow() { return vsAI && turnP === 1 && !over; }

  function snapBalls() {
    return balls.map(function (b) { return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, alive: b.alive, spinS: b.spinS }; });
  }
  function restoreBalls(sn) {
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i], o = sn[i];
      b.x = o.x; b.y = o.y; b.vx = o.vx; b.vy = o.vy; b.wx = o.wx; b.wy = o.wy; b.alive = o.alive; b.spinS = o.spinS;
    }
  }

  /* 후보 샷을 복사된 판에서 끝까지 굴려 점수를 매긴다 */
  function simulate(ax, ay, power) {
    var sn = snapBalls();
    var sv = { t: touches, h: hitList, c: cushionCount, p: pottedThisShot, f: foulThisShot, m: moving };
    simulating = true; moving = false;
    touches = {}; hitList = []; cushionCount = 0; pottedThisShot = 0; foulThisShot = false;
    strikeBall(cue, ax, ay, power, 0, 0, 0);
    for (var i = 0; i < 900; i++) { if (!step()) break; }
    var res = { touches: touches, cushions: cushionCount, potted: pottedThisShot, foul: foulThisShot };
    simulating = false;
    touches = sv.t; hitList = sv.h; cushionCount = sv.c; pottedThisShot = sv.p; foulThisShot = sv.f; moving = sv.m;
    restoreBalls(sn);
    return res;
  }

  function scoreResult(r) {
    if (mode === 'pocket') {
      if (r.foul) return -50;
      return r.potted > 0 ? 100 + r.potted * 10 : (r.touches.object ? 8 : 0);
    }
    var t = r.touches;
    if (mode === 'four') {
      if (t.opp || !(t.red || t.red2)) return -30;
      return t.red && t.red2 ? 100 : 10;
    }
    if (t.red && t.opp) return r.cushions >= 3 ? 100 : 30 + r.cushions * 6;
    return (t.red || t.opp) ? 10 : 0;
  }

  function aiCandidates() {
    var list = [], cx = cue.x, cy = cue.y, DEG = Math.PI / 180;
    var tg = balls.filter(function (b) { return b !== cue && b.alive && !(mode === 'four' && b.kind === 'opp'); });
    tg.forEach(function (b) {
      var a = Math.atan2(b.y - cy, b.x - cx);
      for (var d = -6; d <= 6; d += 1.5) { [0.45, 0.65, 0.9].forEach(function (p) { list.push([a + d * DEG, p]); }); }
      if (mode === 'pocket') {
        pockets.forEach(function (pk) {
          var ux = pk.x - b.x, uy = pk.y - b.y, ul = Math.hypot(ux, uy) || 1;
          var gx = b.x - ux / ul * R * 2, gy = b.y - uy / ul * R * 2;
          var ga = Math.atan2(gy - cy, gx - cx);
          [0.4, 0.55, 0.8].forEach(function (p) { list.push([ga, p]); });
        });
      }
    });
    var n = aiLevel === 'low' ? 40 : aiLevel === 'mid' ? 110 : 260;
    for (var i = 0; i < n; i++) {
      list.push([Math.random() * Math.PI * 2, [0.5, 0.65, 0.8, 1][Math.floor(Math.random() * 4)]]);
    }
    for (var j = list.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1)), t = list[j]; list[j] = list[k]; list[k] = t;
    }
    var cap = aiLevel === 'low' ? 70 : aiLevel === 'mid' ? 220 : 520;
    return list.slice(0, cap);
  }

  function randn() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

  function maybeAI() {
    if (!aiTurnNow() || moving || aiBusy) return;
    var tok = ++aiToken;
    aiBusy = true;
    updateStats();
    setTimeout(function () {
      if (tok !== aiToken) return;
      if (!cue.alive) { aiBusy = false; setTimeout(maybeAI, 300); return; }
      var cands = aiCandidates(), idx = 0, best = null, bestScore = -1e9;
      function chunk() {
        if (tok !== aiToken) return;
        var t0 = Date.now();
        while (idx < cands.length && Date.now() - t0 < 14) {
          var c = cands[idx++], ax = Math.cos(c[0]), ay = Math.sin(c[0]);
          var sc = scoreResult(simulate(ax, ay, c[1])) + Math.random() * 0.5;
          if (sc > bestScore) { bestScore = sc; best = c; }
        }
        if (idx < cands.length) { setTimeout(chunk, 0); return; }
        aiAimAndFire(tok, best);
      }
      chunk();
    }, 800);
  }

  function aiAimAndFire(tok, best) {
    if (tok !== aiToken) return;
    var sg = aiLevel === 'low' ? 0.10 : aiLevel === 'mid' ? 0.035 : 0.008;
    var pn = aiLevel === 'low' ? 0.12 : aiLevel === 'mid' ? 0.05 : 0.015;
    var ang = best ? best[0] : Math.atan2(H / 2 - cue.y, W / 2 - cue.x);
    var pw = best ? best[1] : 0.6;
    ang += randn() * sg;
    pw = Math.max(0.15, Math.min(1, pw + randn() * pn));
    var ax = Math.cos(ang), ay = Math.sin(ang);
    /* 조준선과 큐를 잠깐 보여 준 뒤 친다 */
    resetSpin();
    aim.x = ax; aim.y = ay; aiPower = pw; aiAiming = true;
    syncPowerUI(); draw();
    setTimeout(function () {
      if (tok !== aiToken) return;
      aiBusy = false; aiAiming = false;
      fire(ax, ay, pw);
    }, 900);
  }

  function setOpponent(ai) {
    vsAI = ai;
    try { localStorage.setItem('bkBillOpp', ai ? 'ai' : 'pvp'); } catch (e) {}
    var seg = document.getElementById('oppSeg');
    if (seg) Array.prototype.forEach.call(seg.children, function (x) { x.classList.toggle('active', (x.dataset.opp === 'ai') === ai); });
    var lw = document.getElementById('lvlWrap'); if (lw) lw.hidden = !ai;
    newGame();
  }

  function finishGame(winner) {
    over = true;
    if (el.rTitle) {
      el.rTitle.textContent = winner === 'draw' ? '무승부'
        : vsAI ? (winner === 0 ? '내가 이겼어요! 🎉' : 'AI 승리!')
        : (winner === 0 ? '1P 승리!' : '2P 승리!');
    }
    if (el.rDesc) {
      el.rDesc.textContent = (vsAI ? '나 ' : '1P ') + p1Score + ' : ' + p2Score + (vsAI ? ' AI' : ' 2P') + ' · 목표 ' + TARGET + '점';
    }
    if (el.panel) el.panel.hidden = false;
    updateStats();
  }

  function checkWin() {
    if (over) return true;
    if (p1Score >= TARGET) { finishGame(0); return true; }
    if (p2Score >= TARGET) { finishGame(1); return true; }
    if (mode === 'pocket' && objectLeft() === 0) {
      finishGame(p1Score === p2Score ? 'draw' : (p1Score > p2Score ? 0 : 1));
      return true;
    }
    return false;
  }

  function endShot() {
    moving = false;
    lastCushion = cushionCount;
    var scored = false, note = '';

    if (mode === 'pocket') {
      scored = pottedThisShot > 0 && !foulThisShot;
      if (foulThisShot) note = '파울 — 차례가 넘어갑니다';
      else if (pottedThisShot > 0) note = '득점! (' + pottedThisShot + '개) · 계속 칩니다';
      else note = '실패 — 차례가 넘어갑니다';
    } else {
      var res = judgeShot(mode, touches, cushionCount);
      scored = res.scored;
      if (mode === 'three') {
        note = !(touches.red && touches.opp) ? '실패 — 빨간 공과 상대 공을 모두 맞혀야 합니다'
          : (scored ? '득점! (3쿠션 성공) · 계속 칩니다'
                    : '쿠션 부족 (' + cushionCount + '/3) — 무득점');
      } else if (res.foul) {
        note = touches.opp ? '상대 공을 맞혔습니다 — 1점 감점' : '아무 공도 못 맞혔습니다 — 1점 감점';
        addPoint(-1);
      } else {
        note = scored ? '득점! (빨간 공 2개) · 계속 칩니다'
                      : '실패 — 빨간 공 2개를 모두 맞혀야 합니다';
      }
      if (scored) addPoint(1);
    }

    msg(note);
    updateStats();
    if (checkWin()) return;

    if (!scored) {
      turnP = 1 - turnP;
      setActiveCue();
      updateStats();
    }

    touches = {}; hitList = []; cushionCount = 0;
    pottedThisShot = 0; foulThisShot = false;
    resetSpin();
    aimAtTarget();
    syncPowerUI();
    maybeAI();
  }

  function drawSpinDot() {
    if (!cue || !cue.alive) return;
    var ox = spin.x * cue.r * 0.52, oy = -spin.y * cue.r * 0.52;
    ctx.beginPath();
    ctx.arc(cue.x + ox, cue.y + oy, Math.max(1.4, cue.r * 0.16), 0, 6.283);
    ctx.fillStyle = 'rgba(40,52,34,.55)';
    ctx.fill();
  }

  /* ---------- 그리기 ---------- */
  function draw() {
    ctx.setTransform(RS, 0, 0, RS, 0, 0);
    ctx.clearRect(0, 0, W, H);

    /* 외곽 그림자 */
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, 0, 0, W, H, 20);
    ctx.fillStyle = '#3a2413';
    ctx.fill();
    ctx.restore();

    /* 나무 레일 — 결이 보이도록 다중 그라디언트 */
    var wood = ctx.createLinearGradient(0, 0, 0, H);
    wood.addColorStop(0, '#a9744a');
    wood.addColorStop(0.18, '#8b5a34');
    wood.addColorStop(0.5, '#71452a');
    wood.addColorStop(0.82, '#5e3a22');
    wood.addColorStop(1, '#7b4d2c');
    roundRect(ctx, 0, 0, W, H, 20);
    ctx.fillStyle = wood;
    ctx.fill();

    /* 나무 결 */
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 20); ctx.clip();
    for (var gw = 0; gw < 26; gw++) {
      var gy = (gw / 26) * H + Math.sin(gw) * 2;
      ctx.strokeStyle = 'rgba(60,32,14,' + (0.05 + (gw % 3) * 0.02) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = 0; gx <= W; gx += 24) {
        var yy = gy + Math.sin((gx / W) * 6 + gw) * 2.5;
        if (gx === 0) ctx.moveTo(gx, yy); else ctx.lineTo(gx, yy);
      }
      ctx.stroke();
    }
    /* 상단 하이라이트 */
    var sheen = ctx.createLinearGradient(0, 0, 0, RAIL * 1.1);
    sheen.addColorStop(0, 'rgba(255,225,180,.30)');
    sheen.addColorStop(1, 'rgba(255,225,180,0)');
    roundRect(ctx, 0, 0, W, RAIL + 4, 18);
    ctx.fillStyle = sheen; ctx.fill();
    ctx.restore();

    /* 펠트 바닥 */
    var felt = ctx.createRadialGradient(W * 0.42, H * 0.34, 30, W / 2, H / 2, Math.max(W, H) * 0.78);
    felt.addColorStop(0, '#3aa066');
    felt.addColorStop(0.55, '#2c8152');
    felt.addColorStop(1, '#1b5334');
    roundRect(ctx, RAIL, RAIL, W - RAIL * 2, H - RAIL * 2, 8);
    ctx.fillStyle = felt;
    ctx.fill();

    /* 펠트 안쪽 그림자(레일이 눌린 느낌) */
    ctx.save();
    roundRect(ctx, RAIL, RAIL, W - RAIL * 2, H - RAIL * 2, 8);
    ctx.clip();
    ctx.lineWidth = 16;
    ctx.strokeStyle = 'rgba(0,0,0,.20)';
    roundRect(ctx, RAIL, RAIL, W - RAIL * 2, H - RAIL * 2, 8);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,.12)';
    ctx.stroke();
    ctx.restore();

    /* 레일 안쪽 베벨 */
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    roundRect(ctx, RAIL - 1.5, RAIL - 1.5, W - RAIL * 2 + 3, H - RAIL * 2 + 3, 9);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    roundRect(ctx, RAIL + 1, RAIL + 1, W - RAIL * 2 - 2, H - RAIL * 2 - 2, 8);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,.42)';
    for (var i = 1; i <= 7; i++) {
      var x = RAIL + (W - RAIL * 2) * (i / 8);
      diamond(x, RAIL / 2); diamond(x, H - RAIL / 2);
    }
    for (var j = 1; j <= 3; j++) {
      var y = RAIL + (H - RAIL * 2) * (j / 4);
      diamond(RAIL / 2, y); diamond(W - RAIL / 2, y);
    }

    if (mode === 'pocket') {
      pockets.forEach(function (p) {
        var pg = ctx.createRadialGradient(p.x, p.y - POCKET_R * 0.28, POCKET_R * 0.1, p.x, p.y, POCKET_R * 1.05);
        pg.addColorStop(0, '#000000');
        pg.addColorStop(0.62, '#0a0f0b');
        pg.addColorStop(1, '#1b2a1e');
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R * 0.9, 0, 6.283);
        ctx.fillStyle = pg;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,.10)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y - POCKET_R * 0.28, POCKET_R * 0.72, Math.PI * 1.08, Math.PI * 1.92);
        ctx.strokeStyle = 'rgba(255,255,255,.18)';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }

    drawGuide();

    balls.forEach(function (b) {
      if (!b.alive) return;

      /* 바닥 접촉 그림자 */
      var sh = ctx.createRadialGradient(b.x + b.r * 0.12, b.y + b.r * 0.42, b.r * 0.15, b.x + b.r * 0.12, b.y + b.r * 0.42, b.r * 1.25);
      sh.addColorStop(0, 'rgba(0,0,0,.40)');
      sh.addColorStop(0.55, 'rgba(0,0,0,.16)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.beginPath();
      ctx.ellipse(b.x + b.r * 0.12, b.y + b.r * 0.42, b.r * 1.18, b.r * 0.92, 0, 0, 6.283);
      ctx.fillStyle = sh;
      ctx.fill();

      /* 구 본체 */
      var g = ctx.createRadialGradient(b.x - b.r * 0.38, b.y - b.r * 0.45, b.r * 0.06, b.x, b.y, b.r * 1.02);
      var skin = b.skin || (b.kind === 'red' || b.kind === 'red2' ? 'red' : b.kind);
      if (skin === 'white') {
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#f7f5ec');
        g.addColorStop(0.82, '#ddd9cc'); g.addColorStop(1, '#b9b4a4');
      } else if (skin === 'red') {
        g.addColorStop(0, '#ff8f78'); g.addColorStop(0.42, '#e0452f');
        g.addColorStop(0.82, '#a8271a'); g.addColorStop(1, '#6d150c');
      } else if (skin === 'yellow') {
        g.addColorStop(0, '#fff3b0'); g.addColorStop(0.42, '#f0cd45');
        g.addColorStop(0.82, '#bf9518'); g.addColorStop(1, '#8a6a0c');
      } else {
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.34, b.color);
        g.addColorStop(0.85, 'rgba(0,0,0,.35)');
        g.addColorStop(1, 'rgba(0,0,0,.55)');
      }

      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, 6.283);
      ctx.fillStyle = g;
      ctx.fill();

      /* 지금 칠 수구 표시 */
      if (b === cue && yellowBall && !moving && !over) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 5, 0, 6.283);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.stroke();
      }

      /* 아래쪽 반사광 */
      var bl = ctx.createRadialGradient(b.x + b.r * 0.22, b.y + b.r * 0.55, b.r * 0.05, b.x + b.r * 0.22, b.y + b.r * 0.55, b.r * 0.85);
      bl.addColorStop(0, 'rgba(255,255,255,.22)');
      bl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, 6.283);
      ctx.fillStyle = bl;
      ctx.fill();

      /* 하이라이트(반사) */
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.96, 0, 6.283);
      ctx.clip();
      var hl = ctx.createRadialGradient(b.x - b.r * 0.36, b.y - b.r * 0.44, 0, b.x - b.r * 0.36, b.y - b.r * 0.44, b.r * 0.42);
      hl.addColorStop(0, 'rgba(255,255,255,.95)');
      hl.addColorStop(0.55, 'rgba(255,255,255,.35)');
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath();
      ctx.ellipse(b.x - b.r * 0.34, b.y - b.r * 0.42, b.r * 0.30, b.r * 0.22, -0.6, 0, 6.283);
      ctx.fillStyle = hl;
      ctx.fill();
      ctx.restore();

      /* 스펙큘러 하이라이트 (작고 밝은 반사점) */
      var sp = ctx.createRadialGradient(
        b.x - b.r * 0.42, b.y - b.r * 0.46, 0,
        b.x - b.r * 0.42, b.y - b.r * 0.46, b.r * 0.34
      );
      sp.addColorStop(0, 'rgba(255,255,255,1)');
      sp.addColorStop(0.42, 'rgba(255,255,255,.72)');
      sp.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath();
      ctx.ellipse(b.x - b.r * 0.40, b.y - b.r * 0.44, b.r * 0.30, b.r * 0.24, -0.5, 0, 6.283);
      ctx.fillStyle = sp;
      ctx.fill();



      if (b.kind === 'object') {
        /* 흰 숫자 원 */
        var nc = ctx.createRadialGradient(b.x - b.r * 0.15, b.y - b.r * 0.2, 1, b.x, b.y, b.r * 0.56);
        nc.addColorStop(0, '#ffffff');
        nc.addColorStop(0.8, '#f7f3e6');
        nc.addColorStop(1, '#ded7c4');
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.52, 0, 6.283);
        ctx.fillStyle = nc;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = 'rgba(0,0,0,.15)';
        ctx.stroke();
        ctx.fillStyle = '#1d2a14';
        ctx.font = '800 ' + Math.round(b.r * 0.92) + 'px "Pretendard","Malgun Gothic",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.num), b.x, b.y + 0.5);
      }
    });
      drawSpinDot();
  }

  function arrow(x1, y1, x2, y2, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    var a = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - Math.cos(a - 0.4) * 10, y2 - Math.sin(a - 0.4) * 10);
    ctx.lineTo(x2 - Math.cos(a + 0.4) * 10, y2 - Math.sin(a + 0.4) * 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ---------- 조준 안내: 실제 물리를 앞부분만 미리 굴려 본다 ---------- */
  var predKey = '', pred = null;

  function predict(ax, ay, power) {
    var key = [ax.toFixed(4), ay.toFixed(4), power.toFixed(3), spin.x, spin.y, elevDeg,
      balls.map(function (b) { return b.alive ? Math.round(b.x) + ',' + Math.round(b.y) : '-'; }).join(';'), turnP, mode].join('|');
    if (key === predKey && pred) return pred;
    var sn = snapBalls();
    var sv = { t: touches, h: hitList, c: cushionCount, p: pottedThisShot, f: foulThisShot, m: moving };
    simulating = true; moving = false;
    touches = {}; hitList = []; cushionCount = 0; pottedThisShot = 0; foulThisShot = false;
    var out = { cue: [[cue.x, cue.y]], obj: [], hit: null, at: 0 };
    strikeBall(cue, ax, ay, power, spin.x, spin.y, elevDeg);
    var target = null, after = 0, objLen = 0, bounces = 0, lx = cue.x, ly = cue.y, total = 0;
    var others = balls.filter(function (b) { return b !== cue && b.alive; });
    var prev = others.map(function (b) { return { x: b.x, y: b.y }; });
    var pvx = cue.vx, pvy = cue.vy;
    for (var i = 0; i < 1600 && cue.alive; i++) {
      var had = target !== null;
      var act = stepOnce();
      if ((pvx * cue.vx < 0 && Math.abs(cue.vx) > 0.5) || (pvy * cue.vy < 0 && Math.abs(cue.vy) > 0.5)) bounces++;
      pvx = cue.vx; pvy = cue.vy;
      var moved = Math.hypot(cue.x - lx, cue.y - ly);
      total += moved; if (had) after += moved;
      lx = cue.x; ly = cue.y;
      out.cue.push([cue.x, cue.y]);
      if (!target) {
        for (var k = 0; k < others.length; k++) {
          if (others[k].vx || others[k].vy) {
            target = others[k];
            out.hit = { x: cue.x, y: cue.y };
            out.at = out.cue.length - 1;
            out.obj.push([prev[k].x, prev[k].y]);
            break;
          }
        }
      } else {
        var last = out.obj[out.obj.length - 1];
        var om = Math.hypot(target.x - last[0], target.y - last[1]);
        if (objLen < 120) { out.obj.push([target.x, target.y]); objLen += om; }
      }
      if (!act || after > 230 || total > 1100 || (!target && bounces >= 2)) break;
    }
    simulating = false;
    touches = sv.t; hitList = sv.h; cushionCount = sv.c; pottedThisShot = sv.p; foulThisShot = sv.f; moving = sv.m;
    restoreBalls(sn);
    predKey = key; pred = out;
    return out;
  }

  function dotted(pts, color, width, dash) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.setLineDash(dash); ctx.lineWidth = width; ctx.strokeStyle = color;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.restore();
  }

  function cueStick(back) {
    var dx = aim.x, dy = aim.y;
    var eCos = Math.cos(elevDeg * Math.PI / 180);
    var lift = Math.sin(elevDeg * Math.PI / 180) * 34;
    var sx = cue.x - dx * back, sy = cue.y - dy * back;
    var ex = sx - dx * 250 * eCos, ey = sy - dy * 250 * eCos - lift;
    var cg = ctx.createLinearGradient(sx, sy, ex, ey);
    cg.addColorStop(0, '#f3e2c0'); cg.addColorStop(0.12, '#d8b678');
    cg.addColorStop(0.6, '#a97a44'); cg.addColorStop(1, '#4e3319');
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 5;
    ctx.lineWidth = 8; ctx.strokeStyle = cg;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 8; ctx.strokeStyle = '#2f6fb7';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - dx * 7, sy - dy * 7); ctx.stroke();
    ctx.restore();
  }

  function drawGuide() {
    if (!cue || !cue.alive || over || moving) return;
    if (striking) {
      var k = Math.min(1, (performance.now() - striking.t0) / 110);
      cueStick(cue.r + 2 + (striking.from - cue.r - 2) * (1 - k * k));
      return;
    }
    if (aiTurnNow() && !aiAiming) return;
    var power = aiAiming ? aiPower : pull ? pull.power : setPower;
    var p = predict(aim.x, aim.y, Math.max(0.3, power));
    /* 맞기 전은 흰 점선, 맞은 뒤 내 공은 하늘색 (당점에 따라 달라짐) */
    dotted(p.hit ? p.cue.slice(0, p.at + 1) : p.cue, 'rgba(255,255,255,.8)', 2, [3, 7]);
    if (p.hit) dotted(p.cue.slice(p.at), 'rgba(120,225,255,.95)', 3, [7, 6]);
    if (p.hit) {
      ctx.save();
      ctx.beginPath(); ctx.arc(p.hit.x, p.hit.y, cue.r, 0, 6.283);
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke();
      ctx.restore();
      dotted(p.obj, 'rgba(255,232,140,.95)', 2.4, []);
      if (p.obj.length > 6) {
        var e = p.obj[p.obj.length - 1], f = p.obj[p.obj.length - 6];
        if (Math.hypot(e[0] - f[0], e[1] - f[1]) > 1) arrow(f[0], f[1], e[0], e[1], 'rgba(255,232,140,.95)');
      }
    }
    cueStick(cue.r + 8 + power * 60);
    if (pull) {
      var tx = Math.max(60, Math.min(W - 60, cue.x)), ty = cue.y < 80 ? cue.y + 40 : cue.y - 30;
      var label = pull.power > 0.04 ? '세기 ' + Math.round(pull.power * 100) + '%' : '뒤로 당기세요';
      ctx.save();
      ctx.font = '800 15px "Pretendard","Malgun Gothic",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.strokeText(label, tx, ty); ctx.fillStyle = '#fff'; ctx.fillText(label, tx, ty);
      ctx.restore();
    }
  }

  function diamond(x, y) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8); ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* 화면 주사율과 상관없이 1초에 60번 계산 */
  var STEP_MS = 1000 / 60, acc = 0, lastT = 0;
  function loop(t) {
    t = t || 0;
    if (moving) {
      acc += Math.min(100, t - lastT);
      while (acc >= STEP_MS && moving) { step(); acc -= STEP_MS; }
    } else acc = 0;
    lastT = t;
    draw();
    requestAnimationFrame(loop);
  }

  /* ---------- 입력 ---------- */
  function toWorld(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }

  function canAct() { return !moving && !striking && !over && cue && cue.alive && !aiTurnNow(); }

  function syncActionUI() {
    var disabled = !canAct();
    document.querySelectorAll('.b-shot-controls button, #powerRange, #elevRange, #spinBtns button').forEach(function (control) {
      control.disabled = disabled;
    });
    var shoot = document.getElementById('btnShoot');
    if (shoot) shoot.textContent = over ? '게임 종료' : (moving || striking) ? '공 이동 중…' : aiTurnNow() ? '상대 차례' : '치기 ▶';
    cv.setAttribute('aria-disabled', String(disabled));
  }

  function turnAim(degrees) {
    if (!canAct()) return;
    var angle = Math.atan2(aim.y, aim.x) + degrees * Math.PI / 180;
    aim.x = Math.cos(angle); aim.y = Math.sin(angle);
    draw();
  }

  function cancelAim() {
    var gesture = aimDrag;
    aimDrag = false; pull = null;
    if (gesture && cv.hasPointerCapture && cv.hasPointerCapture(gesture.pointerId)) {
      cv.releasePointerCapture(gesture.pointerId);
    }
  }

  function onCueShaft(p) {
    var dx = p.x - cue.x, dy = p.y - cue.y;
    var back = -(dx * aim.x + dy * aim.y);
    var side = Math.abs(dx * aim.y - dy * aim.x);
    var gap = cue.r + 8 + setPower * 60;
    var hitWidth = Math.max(12, 14 * W / cv.getBoundingClientRect().width);
    return back >= gap - 8 && back <= gap + 250 * Math.cos(elevDeg * Math.PI / 180) + 8 && side <= hitWidth;
  }

  function aimAt(x, y) {
    var dx = x - cue.x, dy = y - cue.y, d = Math.hypot(dx, dy);
    if (d < 2) return;
    aim.x = dx / d; aim.y = dy / d;
  }

  /* 차례가 바뀌면 빨간 공 쪽을 겨눈 상태로 시작 */
  function aimAtTarget() {
    var t = balls.filter(function (b) { return b !== cue && b.alive && b.kind !== 'opp'; })[0];
    if (t && cue) aimAt(t.x, t.y);
  }

  function fire(ax, ay, power) {
    if (moving || striking || over || !cue.alive) return;
    var tok = ++shotToken;
    cancelAim();
    aim.x = ax; aim.y = ay;
    striking = { t0: performance.now(), from: cue.r + 8 + power * 60 };
    syncActionUI();
    setTimeout(function () {
      if (tok !== shotToken) return;
      striking = null;
      shots++;
      beginShot();
      strikeBall(cue, ax, ay, power, spin.x, spin.y, elevDeg);
      sfx('cue', 4 + power * 8);
      moving = true;
      updateStats();
    }, 110);
  }

  function shootNow() {
    if (!canAct()) return;
    fire(aim.x, aim.y, Math.max(0.06, setPower));
  }

  /* 탭/드래그는 방향만 조절합니다. 손을 떼어도 발사하지 않습니다. */
  cv.addEventListener('pointerdown', function (e) {
    unlockSound();
    if (!canAct() || aimDrag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    cv.focus({ preventScroll: true });
    var p = toWorld(e);
    var grab = Math.max(cue.r * 3, 36, 30 * W / cv.getBoundingClientRect().width);
    var near = Math.hypot(p.x - cue.x, p.y - cue.y) <= grab;
    var shaft = !near && onCueShaft(p);
    aimDrag = { pointerId: e.pointerId, mode: shaft ? 'shaft' : near ? 'ball' : 'target',
      x: p.x, y: p.y, baseAngle: Math.atan2(aim.y, aim.x),
      pointerAngle: Math.atan2(p.y - cue.y, p.x - cue.x) };
    if (aimDrag.mode === 'target') aimAt(p.x, p.y);
    if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId);
    draw();
    e.preventDefault();
  });

  window.addEventListener('pointermove', function (e) {
    if (!aimDrag || e.pointerId !== aimDrag.pointerId) return;
    if (!canAct()) { cancelAim(); return; }
    var p = toWorld(e);
    if (aimDrag.mode === 'shaft') {
      var angle = Math.atan2(p.y - cue.y, p.x - cue.x);
      var delta = Math.atan2(Math.sin(angle - aimDrag.pointerAngle), Math.cos(angle - aimDrag.pointerAngle));
      aim.x = Math.cos(aimDrag.baseAngle + delta); aim.y = Math.sin(aimDrag.baseAngle + delta);
    } else if (aimDrag.mode !== 'ball' || Math.hypot(p.x - aimDrag.x, p.y - aimDrag.y) > 5 * W / cv.getBoundingClientRect().width) {
      aimAt(p.x, p.y);
    }
    draw();
  });

  window.addEventListener('pointerup', function (e) {
    if (aimDrag && e.pointerId === aimDrag.pointerId) { cancelAim(); draw(); }
  });

  window.addEventListener('pointercancel', function (e) {
    if (aimDrag && e.pointerId === aimDrag.pointerId) cancelAim();
  });
  cv.addEventListener('lostpointercapture', function (e) {
    if (aimDrag && e.pointerId === aimDrag.pointerId) cancelAim();
  });
  window.addEventListener('blur', cancelAim);

  document.querySelectorAll('[data-aim-step]').forEach(function (button) {
    button.addEventListener('click', function () {
      turnAim(+button.dataset.aimStep);
      cv.focus({ preventScroll: true });
    });
  });
  document.querySelectorAll('[data-power]').forEach(function (button) {
    button.addEventListener('click', function () {
      if (!canAct()) return;
      setPower = +button.dataset.power;
      syncPowerUI(); draw();
      cv.focus({ preventScroll: true });
    });
  });

  /* ---------- 소리 (짧게, 겹치지 않게) ---------- */
  var actx = null, lastSound = {};
  function unlockSound() {
    if (!soundOn) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!actx && AC) actx = new AC();
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function sfx(type, strength) {
    if (!soundOn || simulating || !actx || strength < 0.6) return;
    var now = actx.currentTime;
    if (now - (lastSound[type] || -1) < 0.05) return;
    lastSound[type] = now;
    var cfg = {
      ball:    { wave: 'sine',     f0: 2300, f1: 1800, len: 0.05, max: 0.18 },
      cushion: { wave: 'triangle', f0: 190,  f1: 110,  len: 0.08, max: 0.14 },
      cue:     { wave: 'triangle', f0: 900,  f1: 420,  len: 0.06, max: 0.2 },
      pocket:  { wave: 'sine',     f0: 240,  f1: 80,   len: 0.18, max: 0.18 }
    }[type];
    var o = actx.createOscillator(), g = actx.createGain();
    var vol = cfg.max * Math.min(1, 0.2 + strength / 14);
    o.type = cfg.wave;
    o.frequency.setValueAtTime(cfg.f0, now);
    o.frequency.exponentialRampToValueAtTime(cfg.f1, now + cfg.len);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + cfg.len);
    o.connect(g); g.connect(actx.destination);
    o.start(now); o.stop(now + cfg.len + 0.01);
  }

  /* ---------- 당점 (공 그림 위 클릭/드래그) ---------- */
  var spinCv = document.getElementById('spinBall');
  var spinHint = document.getElementById('spinHint');
  var SCOPE = 0.82;   /* 공 반지름 대비 유효 범위 */

  function paintSpinBall() {
    if (!spinCv) return;
    var c = spinCv.getContext('2d');
    var S = spinCv.width, R2 = S / 2 - 6;
    c.clearRect(0, 0, S, S);

    var g = c.createRadialGradient(S * 0.38, S * 0.34, R2 * 0.15, S * 0.5, S * 0.5, R2 * 1.05);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, '#f4f6ef');
    g.addColorStop(1, '#cfd8c6');
    c.beginPath(); c.arc(S / 2, S / 2, R2, 0, 6.283); c.fillStyle = g; c.fill();

    c.strokeStyle = 'rgba(90,110,80,.28)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(S / 2, S / 2 - R2 * 0.88); c.lineTo(S / 2, S / 2 + R2 * 0.88);
    c.moveTo(S / 2 - R2 * 0.88, S / 2); c.lineTo(S / 2 + R2 * 0.88, S / 2);
    c.stroke();

    c.beginPath(); c.arc(S / 2, S / 2, R2 * SCOPE, 0, 6.283);
    c.strokeStyle = 'rgba(74,138,58,.22)'; c.lineWidth = 1.5; c.stroke();

    var px = S / 2 + spin.x * R2 * SCOPE;
    var py = S / 2 - spin.y * R2 * SCOPE;
    c.beginPath(); c.arc(px, py, R2 * 0.17, 0, 6.283);
    c.fillStyle = '#d9472f'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3; c.stroke();
  }

  function spinText() {
    if (!spinHint) return;
    var up = spin.y > 0.25, down = spin.y < -0.25;
    var t = up ? '<b>밀어치기</b> · 맞힌 뒤 내 공이 앞으로 따라갑니다'
      : down ? '<b>끌어치기</b> · 맞힌 뒤 내 공이 뒤로 돌아옵니다'
        : '<b>가운데</b> · 보통 치기';
    if (Math.abs(spin.x) > 0.25) {
      var side = spin.x > 0 ? '오른쪽' : '왼쪽';
      t += '<br><b>' + side + ' 회전</b> · 쿠션에 맞으면 ' + side + '으로 더 꺾입니다';
    }
    spinHint.innerHTML = t;
  }

  function setSpin(x, y) {
    var len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    spin.x = +x.toFixed(3); spin.y = +y.toFixed(3);
    if (spinCv) spinCv.setAttribute('aria-valuetext', spin.x + ',' + spin.y);
    paintSpinBall(); spinText(); draw();
  }

  /* 한 번 치면 당점은 가운데로 돌아온다 */
  function resetSpin() {
    spin.x = 0; spin.y = 0; elevDeg = 0;
    if (elevEl) elevEl.value = '0';
    if (elevVal) elevVal.textContent = '0°';
    paintSpinBall(); spinText();
  }

  function setSpinFromEvent(ev) {
    var r = spinCv.getBoundingClientRect();
    var R2 = r.width / 2 - (6 / spinCv.width) * r.width;
    setSpin((ev.clientX - r.left - r.width / 2) / (R2 * SCOPE), -(ev.clientY - r.top - r.height / 2) / (R2 * SCOPE));
  }

  if (elevEl) {
    elevEl.addEventListener('input', function () {
      elevDeg = parseFloat(elevEl.value) || 0;
      if (elevVal) elevVal.textContent = elevDeg + '°';
      draw();
    });
  }

  if (spinCv) {
    var spinDrag = false;
    spinCv.addEventListener('pointerdown', function (ev) {
      if (!canAct()) return;
      spinDrag = true; spinCv.setPointerCapture(ev.pointerId); setSpinFromEvent(ev);
    });
    spinCv.addEventListener('pointermove', function (ev) { if (spinDrag) setSpinFromEvent(ev); });
    spinCv.addEventListener('pointerup', function () { spinDrag = false; });
    spinCv.addEventListener('pointercancel', function () { spinDrag = false; });
  }

  var spinBtns = document.getElementById('spinBtns');
  if (spinBtns) {
    spinBtns.addEventListener('click', function (e) {
      var b = e.target.closest('[data-spin]');
      if (!b || !canAct()) return;
      var v = b.dataset.spin.split(',');
      setSpin(+v[0], +v[1]);
    });
  }

  var btnShoot = document.getElementById('btnShoot');
  if (btnShoot) btnShoot.addEventListener('click', function () { unlockSound(); shootNow(); });

  var btnSound = document.getElementById('btnSound');
  function soundLabel() { if (btnSound) btnSound.textContent = soundOn ? '🔊 소리 켬' : '🔇 소리 끔'; }
  if (btnSound) {
    soundLabel();
    btnSound.addEventListener('click', function () {
      soundOn = !soundOn;
      try { localStorage.setItem('bkBillSound', soundOn ? '1' : '0'); } catch (e) {}
      soundLabel(); unlockSound();
    });
  }

  var btnAgain = document.getElementById('btnAgain');
  var btnCloseResult = document.getElementById('btnCloseResult');
  if (btnAgain) btnAgain.addEventListener('click', function () { newGame(); });
  if (btnCloseResult) btnCloseResult.addEventListener('click', function () {
    if (el.panel) el.panel.hidden = true;
  });

  var modeSeg = document.getElementById('modeSeg');
  if (modeSeg) {
    modeSeg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (!b || moving || striking) return;
      aiToken++; aiBusy = false;
      mode = b.dataset.mode;
      applySpec();
      if (typeof fitCanvas === 'function') fitCanvas();
      Array.prototype.forEach.call(modeSeg.children, function (x) {
        x.classList.toggle('active', x === b);
      });
      newGame();
      msg(mode === 'three' ? '3구: 빨간 공과 상대 공을 맞히고 쿠션 3회 이상'
        : mode === 'four' ? '4구: 빨간 공 2개를 모두 맞히면 득점'
          : '포켓볼: 색공을 넣으세요 (흰 공은 파울)');
    });
  }

  document.getElementById('btnNew').addEventListener('click', newGame);
  var oppSeg = document.getElementById('oppSeg');
  if (oppSeg) {
    Array.prototype.forEach.call(oppSeg.children, function (x) { x.classList.toggle('active', (x.dataset.opp === 'ai') === vsAI); });
    oppSeg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-opp]');
      if (!b || moving || striking) return;
      setOpponent(b.dataset.opp === 'ai');
    });
  }
  var lvlSel = document.getElementById('aiLevel'), lvlWrap = document.getElementById('lvlWrap');
  if (lvlWrap) lvlWrap.hidden = !vsAI;
  if (lvlSel) {
    lvlSel.value = aiLevel;
    lvlSel.addEventListener('change', function () {
      aiLevel = lvlSel.value;
      try { localStorage.setItem('bkBillLvl', aiLevel); } catch (e) {}
    });
  }
  document.getElementById('btnReset').addEventListener('click', function () {
    if (moving || striking || aiTurnNow()) return;
    setup(); msg('공 위치를 초기화했습니다');
  });

  window.addEventListener('resize', fitCanvas);

  /* 세기 막대 */
  if (el.range) {
    el.range.addEventListener('input', function () {
      if (!canAct()) { syncPowerUI(); return; }
      setPower = Math.max(0, Math.min(1, (+el.range.value) / 100));
      syncPowerUI();
      draw();
    });
  }

  /* 키보드: ←→ 방향, ↑↓ 세기, 스페이스 치기 */
  window.addEventListener('keydown', function (e) {
    if (!canAct() || e.target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.target.tagName === 'BUTTON' && !e.target.closest('.b-wrap')) return;
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      var a = Math.atan2(aim.y, aim.x) + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 0.5) * Math.PI / 180;
      aim.x = Math.cos(a); aim.y = Math.sin(a);
    } else if (k === 'ArrowUp' || k === 'ArrowDown') {
      setPower = Math.max(0.06, Math.min(1, setPower + (k === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 0.1 : 0.02)));
      syncPowerUI();
    } else if (k === ' ' || k === 'Enter') {
      if (e.repeat || /^(BUTTON|SUMMARY|A)$/.test(e.target.tagName)) return;
      shootNow();
    } else return;
    e.preventDefault();
    draw();
  });

  var um = /[?&]mode=(three|four|pocket)/.exec(location.search);
  if (um) {
    mode = um[1];
    if (modeSeg) Array.prototype.forEach.call(modeSeg.children, function (x) {
      x.classList.toggle('active', x.dataset.mode === mode);
    });
  }

  newGame();
  fitCanvas();
  requestAnimationFrame(loop);

  if (/[?&]rulecheck=1/.test(location.search)) {
    var cases = [
      ['three', { red: 1, opp: 1 }, 3, true],
      ['three', { red: 1, opp: 1 }, 2, false],
      ['three', { red: 1 }, 3, false],
      ['four', { red: 1, red2: 1 }, 0, true],
      ['four', { red: 1, red2: 1, opp: 1 }, 0, false],
      ['four', { red: 1 }, 0, false],
      ['pocket', { potted: 1, foul: false }, 0, true],
      ['pocket', { potted: 1, foul: true }, 0, false],
      ['pocket', { potted: 0, foul: false }, 0, false]
    ];
    var okAll = true, log = [];
    for (var ci = 0; ci < cases.length; ci++) {
      var c = cases[ci];
      var got = judgeShot(c[0], c[1], c[2]).scored;
      if (got !== c[3]) okAll = false;
      log.push(c[0] + ':' + (got ? 'O' : 'X'));
    }
    document.body.setAttribute('data-rulecheck', (okAll ? 'PASS' : 'FAIL') + '|' + log.join(','));
  }

  if (/[?&]spec=1/.test(location.search)) {
    setTimeout(function () {
      var fh = H - RAIL * 2;
      document.body.setAttribute('data-spec',
        'mode=' + mode +
        '|canvas=' + W + 'x' + H.toFixed(1) +
        '|felt=' + FL.toFixed(1) + 'x' + fh.toFixed(1) +
        '|feltRatio=' + (FL / fh).toFixed(3) +
        '|railPct=' + (RAIL / FL * 100).toFixed(2) +
        '|ballD=' + (R * 2).toFixed(2) +
        '|ballRatio=1/' + (FL / (R * 2)).toFixed(1) +
        '|pocket=' + POCKET_R);
    }, 900);
  }

})();
