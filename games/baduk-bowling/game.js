(function () {
  'use strict';

  var canvas = document.getElementById('bowlingCanvas');
  var ctx = canvas.getContext('2d');
  var W = canvas.width;
  var H = canvas.height;

  var LANE_X = 46;
  var LANE_W = W - LANE_X * 2;
  var FOUL_Y = 582;
  var BALL_START_Y = 615;
  var BALL_R = 17;
  var PIN_R = 11;

  var statusBanner = document.getElementById('statusBanner');
  var frameBadge = document.getElementById('frameBadge');
  var fxToast = document.getElementById('fxToast');
  var powerFill = document.getElementById('powerFill');
  var powerText = document.getElementById('powerText');
  var spinSlider = document.getElementById('spinSlider');
  var spinLabel = document.getElementById('spinLabel');
  var guardToggle = document.getElementById('guardToggle');
  var btnSound = document.getElementById('btnSound');
  var resultModal = document.getElementById('resultModal');

  var audioCtx = null;
  var soundOn = true;

  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playHitSound(strength) {
    var ac = ensureAudio();
    if (!ac) return;
    var now = ac.currentTime;
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260 + strength * 140, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.09);
    gain.gain.setValueAtTime(Math.min(0.25, 0.06 + strength * 0.14), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  function playStrikeSound() {
    var ac = ensureAudio();
    if (!ac) return;
    [523.25, 659.25, 783.99, 1046.5].forEach(function (freq, idx) {
      var now = ac.currentTime + idx * 0.07;
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  // Game state
  var state = {
    mode: 'solo', // 'solo' | 'versus' | 'challenge'
    stoneColor: 'black',
    spin: 0,
    guard: false,
    currentPlayer: 0,
    frame: 0, // 0..9
    rollInFrame: 0,
    players: [
      { name: '흑돌', color: 'black', rolls: [] },
      { name: '백돌', color: 'white', rolls: [] },
    ],
    challengeStage: 0,
    phase: 'aim', // 'aim' | 'rolling' | 'settling' | 'over'
    ball: { x: W / 2, y: BALL_START_Y, vx: 0, vy: 0, active: false },
    pins: [],
    obstacles: [],
    drag: { active: false, startX: 0, startY: 0, curX: 0, curY: 0 },
    settleTimer: 0,
    standingBeforeRoll: 10,
  };

  var CHALLENGE_STAGES = [
    { name: '1단계: 갈라진 문', obstacles: [{ x: W / 2, y: 380, r: 22 }] },
    { name: '2단계: 쌍문 통과', obstacles: [{ x: W / 2 - 68, y: 360, r: 20 }, { x: W / 2 + 68, y: 360, r: 20 }] },
    { name: '3단계: 지그재그', obstacles: [{ x: W / 2 - 48, y: 420, r: 20 }, { x: W / 2 + 52, y: 310, r: 20 }] },
    { name: '4단계: 중앙 요새', obstacles: [{ x: W / 2, y: 430, r: 24 }, { x: W / 2 - 80, y: 290, r: 18 }, { x: W / 2 + 80, y: 290, r: 18 }] },
    { name: '5단계: 바둑 고수', obstacles: [{ x: W / 2 - 58, y: 440, r: 19 }, { x: W / 2 + 58, y: 440, r: 19 }, { x: W / 2, y: 320, r: 22 }] },
  ];

  function setupPins() {
    state.pins = [];
    var topY = 175;
    var rowGap = 32;
    var colGap = 36;
    // Standard 10-pin triangle pointing down toward player (1 at front, 4 at back)
    var rows = [
      { y: topY + rowGap * 3, count: 1 },
      { y: topY + rowGap * 2, count: 2 },
      { y: topY + rowGap * 1, count: 3 },
      { y: topY, count: 4 },
    ];
    rows.forEach(function (row) {
      var startX = W / 2 - ((row.count - 1) * colGap) / 2;
      for (var i = 0; i < row.count; i++) {
        state.pins.push({
          x: startX + i * colGap,
          y: row.y,
          vx: 0,
          vy: 0,
          down: false,
          angle: 0,
          angVel: 0,
        });
      }
    });
    state.obstacles = [];
    if (state.mode === 'challenge') {
      var st = CHALLENGE_STAGES[state.challengeStage % CHALLENGE_STAGES.length];
      state.obstacles = st.obstacles.map(function (o) { return { x: o.x, y: o.y, r: o.r }; });
    }
  }

  function resetBall() {
    state.ball.x = W / 2;
    state.ball.y = BALL_START_Y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.active = false;
    powerFill.style.width = '0%';
    powerText.textContent = '0%';
  }

  function startNewGame() {
    resultModal.hidden = true;
    state.frame = 0;
    state.rollInFrame = 0;
    state.currentPlayer = 0;
    state.challengeStage = 0;
    state.players = [
      { name: state.mode === 'versus' ? '1P 흑돌' : (state.stoneColor === 'black' ? '흑돌' : '백돌'), color: state.mode === 'versus' ? 'black' : state.stoneColor, rolls: [] },
      { name: '2P 백돌', color: 'white', rolls: [] },
    ];
    document.getElementById('p1Name').textContent = state.players[0].name;
    document.getElementById('p2ScoreRow').hidden = state.mode !== 'versus';
    document.getElementById('stoneCard').hidden = state.mode === 'versus';
    setupPins();
    resetBall();
    state.phase = 'aim';
    state.standingBeforeRoll = 10;
    updateUI();
  }

  function computePlayerScores(rolls) {
    var frameTotals = new Array(10).fill(null);
    var frameDisplays = [];
    var idx = 0;
    var running = 0;

    for (var f = 0; f < 10; f++) {
      if (f < 9) {
        if (idx >= rolls.length) {
          frameDisplays.push(['', '']);
          continue;
        }
        var r1 = rolls[idx];
        if (r1 === 10) {
          frameDisplays.push(['X', '']);
          if (idx + 2 < rolls.length) {
            running += 10 + rolls[idx + 1] + rolls[idx + 2];
            frameTotals[f] = running;
          }
          idx += 1;
        } else if (idx + 1 < rolls.length) {
          var r2 = rolls[idx + 1];
          if (r1 + r2 === 10) {
            frameDisplays.push([r1 === 0 ? '-' : String(r1), '/']);
            if (idx + 2 < rolls.length) {
              running += 10 + rolls[idx + 2];
              frameTotals[f] = running;
            }
          } else {
            frameDisplays.push([r1 === 0 ? '-' : String(r1), r2 === 0 ? '-' : String(r2)]);
            running += r1 + r2;
            frameTotals[f] = running;
          }
          idx += 2;
        } else {
          frameDisplays.push([r1 === 0 ? '-' : String(r1), '']);
          idx += 1;
        }
      } else {
        // 10th frame
        var f10 = [];
        for (var k = 0; k < 3; k++) {
          if (idx + k < rolls.length) {
            var v = rolls[idx + k];
            if (v === 10) f10.push('X');
            else if (k === 1 && rolls[idx] < 10 && rolls[idx] + v === 10) f10.push('/');
            else if (k === 2 && rolls[idx + 1] < 10 && rolls[idx + 1] + v === 10 && rolls[idx] === 10) f10.push('/');
            else f10.push(v === 0 ? '-' : String(v));
          }
        }
        frameDisplays.push(f10);
        var rem = rolls.slice(idx);
        var done10 = false;
        if (rem.length === 3) done10 = true;
        else if (rem.length === 2 && rem[0] + rem[1] < 10) done10 = true;
        if (done10) {
          running += rem.reduce(function (a, b) { return a + b; }, 0);
          frameTotals[f] = running;
        }
      }
    }
    return { frameTotals: frameTotals, frameDisplays: frameDisplays, total: running };
  }

  function renderScoreRow(rowId, totalId, player, isActivePlayer) {
    var grid = document.getElementById(rowId);
    var res = computePlayerScores(player.rolls);
    document.getElementById(totalId).textContent = res.total;
    grid.innerHTML = '';
    for (var f = 0; f < 10; f++) {
      var box = document.createElement('div');
      box.className = 'frame-box' + (isActivePlayer && state.frame === f && state.phase !== 'over' ? ' active' : '');
      var disp = res.frameDisplays[f] || [];
      var rollsHtml = disp.map(function (c) { return '<span>' + (c || '&nbsp;') + '</span>'; }).join('');
      var tot = res.frameTotals[f] !== null ? res.frameTotals[f] : '&nbsp;';
      box.innerHTML = '<div class="frame-num">' + (f + 1) + '</div>' +
        '<div class="frame-rolls">' + rollsHtml + '</div>' +
        '<div class="frame-cum">' + tot + '</div>';
      grid.appendChild(box);
    }
  }

  function updateUI() {
    renderScoreRow('p1Frames', 'p1Total', state.players[0], state.currentPlayer === 0);
    if (state.mode === 'versus') {
      renderScoreRow('p2Frames', 'p2Total', state.players[1], state.currentPlayer === 1);
    }
    var curP = state.players[state.currentPlayer];
    if (state.mode === 'challenge') {
      var st = CHALLENGE_STAGES[state.challengeStage % CHALLENGE_STAGES.length];
      frameBadge.textContent = st.name + ' · ' + (state.rollInFrame + 1) + '구';
    } else {
      frameBadge.textContent = (state.frame + 1) + ' 프레임 · ' + (state.rollInFrame + 1) + '구';
    }
    if (state.phase === 'aim') {
      statusBanner.textContent = (state.mode === 'versus' ? curP.name + ' 차례! ' : '') + '바둑알을 뒤로 당겨서 핀을 향해 굴려 보세요!';
    }
  }

  function showToast(text) {
    fxToast.textContent = text;
    fxToast.hidden = false;
    setTimeout(function () { fxToast.hidden = true; }, 1100);
  }

  function finishRoll() {
    var downNow = state.pins.filter(function (p) { return p.down; }).length;
    var knocked = downNow - (10 - state.standingBeforeRoll);
    if (knocked < 0) knocked = 0;

    var curP = state.players[state.currentPlayer];
    curP.rolls.push(knocked);

    var isStrike = (state.rollInFrame === 0 && knocked === 10) ||
      (state.frame === 9 && knocked === 10 && state.standingBeforeRoll === 10);
    var isSpare = !isStrike && downNow === 10;

    if (isStrike) {
      playStrikeSound();
      showToast('STRIKE! ⚡');
    } else if (isSpare) {
      playStrikeSound();
      showToast('SPARE! ✨');
    } else if (knocked === 0) {
      showToast('아쉽네요!');
    } else {
      showToast(knocked + '핀 쓰러짐!');
    }

    var turnFinished = false;
    var gameFinished = false;

    if (state.frame < 9) {
      if (state.rollInFrame === 0 && knocked === 10) {
        turnFinished = true;
      } else if (state.rollInFrame === 1) {
        turnFinished = true;
      } else {
        state.rollInFrame = 1;
        state.standingBeforeRoll = 10 - downNow;
      }
    } else {
      // 10th frame logic
      var f10Start = 0;
      var i = 0;
      for (var f = 0; f < 9; f++) {
        if (curP.rolls[i] === 10) i += 1;
        else i += 2;
      }
      var f10Rolls = curP.rolls.slice(i);
      if (f10Rolls.length === 1) {
        state.rollInFrame = 1;
        if (knocked === 10) {
          setupPins();
          state.standingBeforeRoll = 10;
        } else {
          state.standingBeforeRoll = 10 - downNow;
        }
      } else if (f10Rolls.length === 2) {
        if (f10Rolls[0] + f10Rolls[1] >= 10) {
          state.rollInFrame = 2;
          if (downNow === 10) {
            setupPins();
            state.standingBeforeRoll = 10;
          } else {
            state.standingBeforeRoll = 10 - downNow;
          }
        } else {
          turnFinished = true;
        }
      } else {
        turnFinished = true;
      }
    }

    if (turnFinished) {
      if (state.mode === 'versus') {
        if (state.currentPlayer === 0) {
          state.currentPlayer = 1;
        } else {
          state.currentPlayer = 0;
          state.frame += 1;
        }
      } else {
        state.frame += 1;
        if (state.mode === 'challenge') state.challengeStage += 1;
      }

      if (state.frame >= 10 || (state.mode === 'challenge' && state.frame >= CHALLENGE_STAGES.length)) {
        gameFinished = true;
      } else {
        state.rollInFrame = 0;
        setupPins();
        state.standingBeforeRoll = 10;
      }
    } else {
      // Remove fallen pins before next roll in same frame
      state.pins = state.pins.filter(function (p) { return !p.down; });
    }

    if (gameFinished) {
      state.phase = 'over';
      updateUI();
      showEndModal();
    } else {
      resetBall();
      state.phase = 'aim';
      updateUI();
    }
  }

  function showEndModal() {
    var s1 = computePlayerScores(state.players[0].rolls).total;
    var statsHtml = state.players[0].name + ': <strong>' + s1 + '점</strong>';
    if (state.mode === 'versus') {
      var s2 = computePlayerScores(state.players[1].rolls).total;
      statsHtml += '<br>' + state.players[1].name + ': <strong>' + s2 + '점</strong>';
      document.getElementById('modalTitle').textContent = s1 > s2 ? '1P 흑돌 승리!' : (s2 > s1 ? '2P 백돌 승리!' : '무승부!');
    } else {
      document.getElementById('modalTitle').textContent = state.mode === 'challenge' ? '챌린지 완주!' : '10프레임 완료!';
    }
    document.getElementById('modalStats').innerHTML = statsHtml;
    resultModal.hidden = false;
  }

  function stepPhysics() {
    if (state.phase === 'rolling') {
      var b = state.ball;
      // Spin curve force while moving forward
      var speed = Math.hypot(b.vx, b.vy);
      if (speed > 0.5) {
        b.vx += state.spin * 0.013 * (Math.abs(b.vy) / 14);
      }
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.993;
      b.vy *= 0.993;

      // Lane borders / Gutter
      if (state.guard) {
        if (b.x - BALL_R < LANE_X) { b.x = LANE_X + BALL_R; b.vx = Math.abs(b.vx) * 0.8; playHitSound(0.4); }
        if (b.x + BALL_R > W - LANE_X) { b.x = W - LANE_X - BALL_R; b.vx = -Math.abs(b.vx) * 0.8; playHitSound(0.4); }
      } else {
        if (b.x < LANE_X + 4 || b.x > W - LANE_X - 4) {
          // Gutter ball slides straight down gutter
          b.vx = 0;
          b.x = b.x < W / 2 ? LANE_X - 14 : W - LANE_X + 14;
        }
      }

      // Obstacles collision
      state.obstacles.forEach(function (ob) {
        var dx = b.x - ob.x;
        var dy = b.y - ob.y;
        var dist = Math.hypot(dx, dy);
        var minD = BALL_R + ob.r;
        if (dist > 0 && dist < minD) {
          var nx = dx / dist, ny = dy / dist;
          b.x = ob.x + nx * minD;
          b.y = ob.y + ny * minD;
          var dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 1.85 * dot * nx;
            b.vy -= 1.85 * dot * ny;
            playHitSound(0.8);
          }
        }
      });

      // Ball -> Pins collision
      state.pins.forEach(function (pin) {
        var dx = pin.x - b.x;
        var dy = pin.y - b.y;
        var dist = Math.hypot(dx, dy);
        var minD = BALL_R + PIN_R;
        if (dist > 0 && dist < minD) {
          var nx = dx / dist, ny = dy / dist;
          var overlap = minD - dist;
          pin.x += nx * overlap * 0.8;
          pin.y += ny * overlap * 0.8;
          var relVx = b.vx - pin.vx;
          var relVy = b.vy - pin.vy;
          var impact = relVx * nx + relVy * ny;
          if (impact > 0) {
            pin.vx += nx * impact * 1.25;
            pin.vy += ny * impact * 1.25;
            b.vx -= nx * impact * 0.22;
            b.vy -= ny * impact * 0.22;
            if (!pin.down) {
              pin.down = true;
              pin.angVel = (Math.random() - 0.5) * 0.35 + nx * 0.2;
              playHitSound(Math.min(1, impact / 12));
            }
          }
        }
      });

      if (b.y < 60 || speed < 0.25) {
        state.phase = 'settling';
        state.settleTimer = 45;
      }
    }

    // Pins motion & Pin -> Pin collisions
    for (var i = 0; i < state.pins.length; i++) {
      var p1 = state.pins[i];
      p1.x += p1.vx;
      p1.y += p1.vy;
      p1.vx *= 0.93;
      p1.vy *= 0.93;
      if (p1.down) p1.angle += p1.angVel;

      for (var j = i + 1; j < state.pins.length; j++) {
        var p2 = state.pins[j];
        var dx = p2.x - p1.x;
        var dy = p2.y - p1.y;
        var dist = Math.hypot(dx, dy);
        var minD = PIN_R * 2;
        if (dist > 0 && dist < minD) {
          var nx = dx / dist, ny = dy / dist;
          var ov = (minD - dist) * 0.5;
          p1.x -= nx * ov; p1.y -= ny * ov;
          p2.x += nx * ov; p2.y += ny * ov;
          var dvx = p1.vx - p2.vx;
          var dvy = p1.vy - p2.vy;
          var imp = dvx * nx + dvy * ny;
          if (imp > 0.2) {
            p1.vx -= nx * imp * 0.75; p1.vy -= ny * imp * 0.75;
            p2.vx += nx * imp * 0.75; p2.vy += ny * imp * 0.75;
            if (!p1.down) { p1.down = true; p1.angVel = 0.2; }
            if (!p2.down) { p2.down = true; p2.angVel = -0.2; }
            playHitSound(0.45);
          }
        }
      }
    }

    if (state.phase === 'settling') {
      state.settleTimer -= 1;
      if (state.settleTimer <= 0) {
        finishRoll();
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Gutters
    ctx.fillStyle = '#3e2a17';
    ctx.fillRect(0, 0, LANE_X, H);
    ctx.fillRect(W - LANE_X, 0, LANE_X, H);

    // Wooden Baduk Lane
    var grad = ctx.createLinearGradient(LANE_X, 0, W - LANE_X, 0);
    grad.addColorStop(0, '#dfb572');
    grad.addColorStop(0.5, '#ebd09a');
    grad.addColorStop(1, '#dfb572');
    ctx.fillStyle = grad;
    ctx.fillRect(LANE_X, 0, LANE_W, H);

    // Baduk grid lines on lane
    ctx.strokeStyle = 'rgba(92, 58, 22, 0.28)';
    ctx.lineWidth = 1;
    var cols = 9;
    var colW = LANE_W / (cols + 1);
    for (var c = 1; c <= cols; c++) {
      var lx = LANE_X + c * colW;
      ctx.beginPath(); ctx.moveTo(lx, 40); ctx.lineTo(lx, H - 20); ctx.stroke();
    }
    for (var ry = 80; ry < H - 20; ry += 36) {
      ctx.beginPath(); ctx.moveTo(LANE_X + 10, ry); ctx.lineTo(W - LANE_X - 10, ry); ctx.stroke();
    }

    // Guide arrows on lane
    ctx.fillStyle = 'rgba(19, 60, 46, 0.35)';
    [-2, -1, 0, 1, 2].forEach(function (k) {
      var ax = W / 2 + k * 42;
      var ay = 470 - Math.abs(k) * 14;
      ctx.beginPath();
      ctx.moveTo(ax, ay - 10);
      ctx.lineTo(ax - 6, ay + 6);
      ctx.lineTo(ax + 6, ay + 6);
      ctx.closePath();
      ctx.fill();
    });

    // Foul line
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(LANE_X, FOUL_Y); ctx.lineTo(W - LANE_X, FOUL_Y); ctx.stroke();

    // Guard rails if enabled
    if (state.guard) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(LANE_X - 6, 40, 6, FOUL_Y - 40);
      ctx.fillRect(W - LANE_X, 40, 6, FOUL_Y - 40);
    }

    // Obstacles (challenge mode)
    state.obstacles.forEach(function (ob) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
      ctx.fillStyle = '#475569';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#f59e0b';
      ctx.stroke();
      ctx.restore();
    });

    // Aim guide when dragging
    if (state.drag.active && state.phase === 'aim') {
      var dx = state.drag.startX - state.drag.curX;
      var dy = state.drag.startY - state.drag.curY;
      var pull = Math.min(180, Math.hypot(dx, dy));
      if (dy < -10) {
        var ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(state.ball.x, state.ball.y);
        ctx.lineTo(state.ball.x + Math.cos(ang) * (120 + pull * 1.4), state.ball.y + Math.sin(ang) * (120 + pull * 1.4));
        ctx.stroke();
        ctx.restore();
      }
    }

    // Pins
    state.pins.forEach(function (pin) {
      ctx.save();
      ctx.translate(pin.x, pin.y);
      if (pin.down) ctx.rotate(pin.angle);
      // Shadow
      ctx.beginPath(); ctx.ellipse(2, 4, PIN_R, PIN_R * 0.7, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
      // Pin body
      ctx.beginPath(); ctx.arc(0, 0, PIN_R, 0, Math.PI * 2);
      ctx.fillStyle = pin.down ? '#e2e8f0' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = pin.down ? '#94a3b8' : '#ef4444';
      ctx.stroke();
      // Center dot
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = pin.down ? '#94a3b8' : '#dc2626';
      ctx.fill();
      ctx.restore();
    });

    // Baduk stone ball
    var b = state.ball;
    var curColor = state.players[state.currentPlayer].color;
    ctx.save();
    ctx.beginPath(); ctx.arc(b.x + 3, b.y + 4, BALL_R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
    var sg = ctx.createRadialGradient(b.x - 5, b.y - 5, 2, b.x, b.y, BALL_R);
    if (curColor === 'black') {
      sg.addColorStop(0, '#64748b');
      sg.addColorStop(0.35, '#1e293b');
      sg.addColorStop(1, '#020617');
    } else {
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.7, '#f1f5f9');
      sg.addColorStop(1, '#cbd5e1');
    }
    ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
    ctx.fillStyle = sg; ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = curColor === 'black' ? '#0f172a' : '#94a3b8';
    ctx.stroke();
    ctx.restore();
  }

  function loop() {
    stepPhysics();
    draw();
    requestAnimationFrame(loop);
  }

  // Pointer controls (drag back to shoot)
  function getPos(e) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (W / r.width),
      y: (e.clientY - r.top) * (H / r.height),
    };
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (state.phase !== 'aim') return;
    ensureAudio();
    var p = getPos(e);
    state.drag.active = true;
    state.drag.startX = state.ball.x;
    state.drag.startY = state.ball.y;
    state.drag.curX = p.x;
    state.drag.curY = p.y;
    canvas.setPointerCapture(e.pointerId);
  });

  window.addEventListener('pointermove', function (e) {
    if (!state.drag.active) return;
    var p = getPos(e);
    state.drag.curX = p.x;
    state.drag.curY = p.y;
    var dy = state.drag.startY - p.y;
    var dx = state.drag.startX - p.x;
    var pct = dy < -8 ? Math.min(100, Math.round((Math.hypot(dx, dy) / 160) * 100)) : 0;
    powerFill.style.width = pct + '%';
    powerText.textContent = pct + '%';
  });

  window.addEventListener('pointerup', function () {
    if (!state.drag.active) return;
    state.drag.active = false;
    var dx = state.drag.startX - state.drag.curX;
    var dy = state.drag.startY - state.drag.curY;
    if (dy < -14) {
      var dist = Math.min(180, Math.hypot(dx, dy));
      var speed = 7 + (dist / 180) * 12;
      var ang = Math.atan2(dy, dx);
      state.ball.vx = Math.cos(ang) * speed;
      state.ball.vy = Math.sin(ang) * speed;
      state.phase = 'rolling';
      statusBanner.textContent = '굴러갑니다! 🎳';
    } else {
      powerFill.style.width = '0%';
      powerText.textContent = '0%';
    }
  });

  // UI Listeners
  document.getElementById('btnLeft').addEventListener('click', function () {
    if (state.phase === 'aim') state.ball.x = Math.max(LANE_X + BALL_R + 6, state.ball.x - 16);
  });
  document.getElementById('btnRight').addEventListener('click', function () {
    if (state.phase === 'aim') state.ball.x = Math.min(W - LANE_X - BALL_R - 6, state.ball.x + 16);
  });

  spinSlider.addEventListener('input', function () {
    state.spin = parseInt(spinSlider.value, 10) || 0;
    spinLabel.textContent = state.spin === 0 ? '직진 (0)' : (state.spin < 0 ? '왼쪽 ' + Math.abs(state.spin) : '오른쪽 ' + state.spin);
  });

  guardToggle.addEventListener('change', function () {
    state.guard = guardToggle.checked;
  });

  btnSound.addEventListener('click', function () {
    soundOn = !soundOn;
    btnSound.textContent = soundOn ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
  });

  document.querySelectorAll('#modeGroup .seg-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#modeGroup .seg-btn').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.mode = btn.getAttribute('data-mode');
      startNewGame();
    });
  });

  document.querySelectorAll('#stoneGroup .seg-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#stoneGroup .seg-btn').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.stoneColor = btn.getAttribute('data-stone');
      startNewGame();
    });
  });

  document.getElementById('btnRestart').addEventListener('click', startNewGame);
  document.getElementById('btnModalRestart').addEventListener('click', startNewGame);

  startNewGame();
  loop();
})();
