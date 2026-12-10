(function () {
  'use strict';

  var N = 12;
  var canvas = document.getElementById('landCanvas');
  var ctx = canvas.getContext('2d');
  var SIZE = canvas.width; // 528 -> 44px per cell
  var CELL = SIZE / N;

  var turnBadge = document.getElementById('turnBadge');
  var statusMsg = document.getElementById('statusMsg');
  var p1ScoreEl = document.getElementById('p1Score');
  var p2ScoreEl = document.getElementById('p2Score');
  var p1LeftEl = document.getElementById('p1Left');
  var p2LeftEl = document.getElementById('p2Left');
  var meterP1 = document.getElementById('meterP1');
  var meterP2 = document.getElementById('meterP2');
  var pieceGrid = document.getElementById('pieceGrid');
  var trayTitle = document.getElementById('trayTitle');
  var btnSound = document.getElementById('btnSound');
  var bonusToggle = document.getElementById('bonusToggle');
  var resultModal = document.getElementById('resultModal');

  // 14 fun polyomino shapes (1..5 cells)
  var BASE_SHAPES = [
    [[0, 0]],
    [[0, 0], [1, 0]],
    [[0, 0], [1, 0], [2, 0]],
    [[0, 0], [1, 0], [0, 1]],
    [[0, 0], [1, 0], [1, 1], [0, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 0], [1, 0], [2, 0], [0, 1]],
    [[0, 0], [1, 0], [2, 0], [1, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
    [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]],
    [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]],
  ];

  // 4 golden star bonus cells (3 points each)
  var STAR_CELLS = [
    [3, 3], [8, 3], [3, 8], [8, 8],
  ];

  var audioCtx = null;
  var soundOn = true;

  function playTone(freq, dur, type) {
    if (!soundOn) return;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var now = audioCtx.currentTime;
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function normalizeShape(cells) {
    var minX = Math.min.apply(null, cells.map(function (c) { return c[0]; }));
    var minY = Math.min.apply(null, cells.map(function (c) { return c[1]; }));
    return cells.map(function (c) { return [c[0] - minX, c[1] - minY]; });
  }

  function rotateShape(cells) {
    return normalizeShape(cells.map(function (c) { return [-c[1], c[0]]; }));
  }

  function flipShape(cells) {
    return normalizeShape(cells.map(function (c) { return [-c[0], c[1]]; }));
  }

  var state = {
    mode: 'ai-easy', // 'ai-easy' | 'ai-hard' | 'pvp'
    bonusOn: true,
    board: [], // 0 empty, 1 black, 2 white
    turn: 1, // 1 or 2
    used: [[], []],
    hasMoved: [false, false],
    passed: [false, false],
    selectedIdx: 2,
    curShape: null,
    hover: null, // {x, y}
    showHint: false,
    hintMoves: [],
    over: false,
  };

  function isStar(x, y) {
    if (!state.bonusOn) return false;
    return STAR_CELLS.some(function (s) { return s[0] === x && s[1] === y; });
  }

  function startNewGame() {
    resultModal.hidden = true;
    state.board = [];
    for (var y = 0; y < N; y++) {
      var row = [];
      for (var x = 0; x < N; x++) row.push(0);
      state.board.push(row);
    }
    state.turn = 1;
    state.used = [new Array(BASE_SHAPES.length).fill(false), new Array(BASE_SHAPES.length).fill(false)];
    state.hasMoved = [false, false];
    state.passed = [false, false];
    state.selectedIdx = 3;
    state.curShape = normalizeShape(BASE_SHAPES[state.selectedIdx]);
    state.hover = null;
    state.showHint = false;
    state.hintMoves = [];
    state.over = false;

    document.getElementById('p2Label').textContent = state.mode === 'pvp' ? '친구 (백돌)' : 'AI (백돌)';
    updateScores();
    renderTray();
    updateTurnUI();
    draw();
  }

  function canPlace(player, shape, gx, gy) {
    var cornerTouch = false;
    var startAnchor = player === 1 ? [0, 0] : [N - 1, N - 1];
    var anchorHit = false;

    for (var i = 0; i < shape.length; i++) {
      var x = gx + shape[i][0];
      var y = gy + shape[i][1];
      if (x < 0 || x >= N || y < 0 || y >= N) return false;
      if (state.board[y][x] !== 0) return false;

      if (x === startAnchor[0] && y === startAnchor[1]) anchorHit = true;

      // Orthogonal neighbors must NOT belong to same player
      var orth = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var k = 0; k < 4; k++) {
        var nx = x + orth[k][0], ny = y + orth[k][1];
        if (nx >= 0 && nx < N && ny >= 0 && ny < N && state.board[ny][nx] === player) {
          return false;
        }
      }

      // Diagonal neighbors
      var diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (var d = 0; d < 4; d++) {
        var dx = x + diag[d][0], dy = y + diag[d][1];
        if (dx >= 0 && dx < N && dy >= 0 && dy < N && state.board[dy][dx] === player) {
          cornerTouch = true;
        }
      }
    }

    if (!state.hasMoved[player - 1]) return anchorHit;
    return cornerTouch;
  }

  function getAllLegalMoves(player) {
    var moves = [];
    var used = state.used[player - 1];
    for (var idx = 0; idx < BASE_SHAPES.length; idx++) {
      if (used[idx]) continue;
      var variants = getShapeVariants(BASE_SHAPES[idx]);
      for (var v = 0; v < variants.length; v++) {
        var sh = variants[v];
        for (var y = 0; y < N; y++) {
          for (var x = 0; x < N; x++) {
            if (canPlace(player, sh, x, y)) {
              moves.push({ idx: idx, shape: sh, x: x, y: y });
            }
          }
        }
      }
    }
    return moves;
  }

  function getShapeVariants(base) {
    var seen = {};
    var out = [];
    var cur = normalizeShape(base);
    for (var f = 0; f < 2; f++) {
      for (var r = 0; r < 4; r++) {
        var key = cur.map(function (c) { return c[0] + ',' + c[1]; }).sort().join(';');
        if (!seen[key]) {
          seen[key] = true;
          out.push(cur);
        }
        cur = rotateShape(cur);
      }
      cur = flipShape(cur);
    }
    return out;
  }

  function placePiece(player, idx, shape, gx, gy) {
    for (var i = 0; i < shape.length; i++) {
      var x = gx + shape[i][0];
      var y = gy + shape[i][1];
      state.board[y][x] = player;
    }
    state.used[player - 1][idx] = true;
    state.hasMoved[player - 1] = true;
    state.passed[player - 1] = false;
    state.showHint = false;
    state.hintMoves = [];

    playTone(player === 1 ? 330 : 420, 0.1, 'triangle');
    updateScores();
    advanceTurn();
  }

  function calcScore(player) {
    var s = 0;
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        if (state.board[y][x] === player) {
          s += isStar(x, y) ? 4 : 1;
        }
      }
    }
    return s;
  }

  function updateScores() {
    var s1 = calcScore(1);
    var s2 = calcScore(2);
    var rem1 = state.used[0].filter(function (u) { return !u; }).length;
    var rem2 = state.used[1].filter(function (u) { return !u; }).length;
    p1ScoreEl.textContent = s1 + '집';
    p2ScoreEl.textContent = s2 + '집';
    p1LeftEl.textContent = '(남은 블록 ' + rem1 + ')';
    p2LeftEl.textContent = '(남은 블록 ' + rem2 + ')';
    var tot = s1 + s2;
    if (tot === 0) {
      meterP1.style.width = '50%';
      meterP2.style.width = '50%';
    } else {
      var p1p = Math.round((s1 / tot) * 100);
      meterP1.style.width = p1p + '%';
      meterP2.style.width = (100 - p1p) + '%';
    }
  }

  function selectFirstAvailable(player) {
    var used = state.used[player - 1];
    for (var i = 0; i < used.length; i++) {
      if (!used[i]) {
        state.selectedIdx = i;
        state.curShape = normalizeShape(BASE_SHAPES[i]);
        return;
      }
    }
  }

  function advanceTurn() {
    state.turn = state.turn === 1 ? 2 : 1;
    var legal = getAllLegalMoves(state.turn);
    if (legal.length === 0) {
      state.passed[state.turn - 1] = true;
      if (state.passed[0] && state.passed[1]) {
        endGame();
        return;
      }
      statusMsg.textContent = (state.turn === 1 ? '흑돌' : '백돌') + '이 둘 곳이 없어 자동 패스합니다!';
      state.turn = state.turn === 1 ? 2 : 1;
      if (getAllLegalMoves(state.turn).length === 0) {
        endGame();
        return;
      }
    }

    selectFirstAvailable(state.turn);
    renderTray();
    updateTurnUI();
    draw();

    if (state.turn === 2 && state.mode !== 'pvp' && !state.over) {
      setTimeout(runAITurn, 420);
    }
  }

  function runAITurn() {
    var moves = getAllLegalMoves(2);
    if (moves.length === 0) {
      state.passed[1] = true;
      advanceTurn();
      return;
    }
    var chosen;
    if (state.mode === 'ai-easy') {
      // Pick randomly among larger/medium pieces
      moves.sort(function (a, b) { return b.shape.length - a.shape.length; });
      var pool = moves.slice(0, Math.min(moves.length, 15));
      chosen = pool[Math.floor(Math.random() * pool.length)];
    } else {
      // Hard AI: prefer big pieces, star bonus cells, and advancing toward center/opponent
      var bestScore = -9999;
      moves.forEach(function (m) {
        var sc = m.shape.length * 10;
        m.shape.forEach(function (c) {
          var x = m.x + c[0], y = m.y + c[1];
          if (isStar(x, y)) sc += 25;
          var centerDist = Math.abs(x - 5.5) + Math.abs(y - 5.5);
          sc += (12 - centerDist) * 1.4;
        });
        sc += Math.random() * 2;
        if (sc > bestScore) { bestScore = sc; chosen = m; }
      });
    }
    placePiece(2, chosen.idx, chosen.shape, chosen.x, chosen.y);
  }

  function endGame() {
    state.over = true;
    var s1 = calcScore(1);
    var s2 = calcScore(2);
    var title = s1 > s2 ? '⚫ 흑돌 승리!' : (s2 > s1 ? '⚪ 백돌 승리!' : '🤝 무승부!');
    document.getElementById('resTitle').textContent = title;
    document.getElementById('resEmoji').textContent = s1 >= s2 ? '🏆' : '👏';
    document.getElementById('resStats').innerHTML =
      '⚫ 흑돌: <strong>' + s1 + '집</strong><br>⚪ 백돌: <strong>' + s2 + '집</strong>';
    playTone(523, 0.14, 'sine');
    setTimeout(function () { playTone(659, 0.14, 'sine'); }, 110);
    setTimeout(function () { playTone(784, 0.25, 'sine'); }, 220);
    resultModal.hidden = false;
  }

  function updateTurnUI() {
    turnBadge.textContent = state.turn === 1 ? '⚫ 흑돌 차례' : '⚪ 백돌 차례';
    trayTitle.textContent = state.turn === 1 ? '⚫ 흑돌 블록 선택' : '⚪ 백돌 블록 선택';
    if (!state.hasMoved[state.turn - 1]) {
      statusMsg.textContent = state.turn === 1
        ? '블록을 고르고 왼쪽 위 구석(★)에 첫 수를 두세요!'
        : '오른쪽 아래 구석(★)에 첫 수를 두세요!';
    } else {
      statusMsg.textContent = (state.turn === 1 ? '흑돌' : '백돌') + ' 차례 — 내 블록의 대각선 모서리에 이어서 땅을 넓히세요!';
    }
  }

  function renderTray() {
    pieceGrid.innerHTML = '';
    var pIdx = state.turn - 1;
    var color = state.turn === 1 ? '#1e293b' : '#f1f5f9';
    var stroke = state.turn === 1 ? '#0f172a' : '#64748b';

    BASE_SHAPES.forEach(function (base, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'piece-btn' + (state.used[pIdx][idx] ? ' used' : '') + (state.selectedIdx === idx ? ' selected' : '');

      var sh = (state.selectedIdx === idx && state.curShape) ? state.curShape : normalizeShape(base);
      var maxX = Math.max.apply(null, sh.map(function (c) { return c[0]; })) + 1;
      var maxY = Math.max.apply(null, sh.map(function (c) { return c[1]; })) + 1;
      var cellSz = Math.min(12, Math.floor(54 / Math.max(maxX, maxY)));

      var mini = document.createElement('canvas');
      mini.width = maxX * cellSz + 4;
      mini.height = maxY * cellSz + 4;
      var mctx = mini.getContext('2d');
      sh.forEach(function (c) {
        var cx = 2 + c[0] * cellSz + cellSz / 2;
        var cy = 2 + c[1] * cellSz + cellSz / 2;
        mctx.beginPath();
        mctx.arc(cx, cy, cellSz * 0.44, 0, Math.PI * 2);
        mctx.fillStyle = color;
        mctx.fill();
        mctx.lineWidth = 1.2;
        mctx.strokeStyle = stroke;
        mctx.stroke();
      });
      btn.appendChild(mini);

      btn.addEventListener('click', function () {
        if (state.turn === 2 && state.mode !== 'pvp') return;
        state.selectedIdx = idx;
        state.curShape = normalizeShape(BASE_SHAPES[idx]);
        renderTray();
        draw();
      });
      pieceGrid.appendChild(btn);
    });
  }

  function drawStoneCell(x, y, player, alpha) {
    var cx = x * CELL + CELL / 2;
    var cy = y * CELL + CELL / 2;
    var r = CELL * 0.41;
    ctx.save();
    ctx.globalAlpha = alpha || 1;
    // Territory tint background
    ctx.fillStyle = player === 1 ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);

    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 2, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();

    var sg = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, r);
    if (player === 1) {
      sg.addColorStop(0, '#64748b');
      sg.addColorStop(0.4, '#1e293b');
      sg.addColorStop(1, '#020617');
    } else {
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.75, '#f1f5f9');
      sg.addColorStop(1, '#cbd5e1');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = player === 1 ? '#0f172a' : '#94a3b8';
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Wood board background
    ctx.fillStyle = '#e6c07f';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Subtle wood stripes
    ctx.fillStyle = 'rgba(160, 110, 48, 0.08)';
    for (var y = 0; y < SIZE; y += 8) ctx.fillRect(0, y, SIZE, 3);

    // Grid lines
    ctx.strokeStyle = 'rgba(72, 46, 18, 0.42)';
    ctx.lineWidth = 1;
    for (var i = 0; i <= N; i++) {
      var p = i * CELL;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, SIZE); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(SIZE, p); ctx.stroke();
    }

    // Start corners
    ctx.font = 'bold ' + Math.round(CELL * 0.44) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (state.board[0][0] === 0) {
      ctx.fillStyle = '#0f172a';
      ctx.fillText('★', CELL * 0.5, CELL * 0.5);
    }
    if (state.board[N - 1][N - 1] === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText('★', (N - 0.5) * CELL, (N - 0.5) * CELL);
    }

    // Golden bonus stars
    if (state.bonusOn) {
      STAR_CELLS.forEach(function (s) {
        if (state.board[s[1]][s[0]] === 0) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
          ctx.fillRect(s[0] * CELL + 2, s[1] * CELL + 2, CELL - 4, CELL - 4);
          ctx.fillStyle = '#d97706';
          ctx.fillText('⭐', (s[0] + 0.5) * CELL, (s[1] + 0.5) * CELL);
        }
      });
    }

    // Placed stones
    for (var by = 0; by < N; by++) {
      for (var bx = 0; bx < N; bx++) {
        if (state.board[by][bx] !== 0) {
          drawStoneCell(bx, by, state.board[by][bx], 1);
        }
      }
    }

    // Hint overlay
    if (state.showHint && state.hintMoves.length > 0) {
      var hm = state.hintMoves[0];
      hm.shape.forEach(function (c) {
        var hx = hm.x + c[0], hy = hm.y + c[1];
        ctx.fillStyle = 'rgba(16, 185, 129, 0.38)';
        ctx.fillRect(hx * CELL + 3, hy * CELL + 3, CELL - 6, CELL - 6);
      });
    }

    // Hover preview
    if (state.hover && state.curShape && !state.over && (state.mode === 'pvp' || state.turn === 1)) {
      var ok = canPlace(state.turn, state.curShape, state.hover.x, state.hover.y);
      state.curShape.forEach(function (c) {
        var px = state.hover.x + c[0];
        var py = state.hover.y + c[1];
        if (px >= 0 && px < N && py >= 0 && py < N) {
          if (ok) {
            drawStoneCell(px, py, state.turn, 0.55);
          } else {
            ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
            ctx.fillRect(px * CELL + 2, py * CELL + 2, CELL - 4, CELL - 4);
          }
        }
      });
    }
  }

  function getCell(e) {
    var r = canvas.getBoundingClientRect();
    var gx = Math.floor(((e.clientX - r.left) * (SIZE / r.width)) / CELL);
    var gy = Math.floor(((e.clientY - r.top) * (SIZE / r.height)) / CELL);
    if (gx < 0 || gx >= N || gy < 0 || gy >= N) return null;
    return { x: gx, y: gy };
  }

  canvas.addEventListener('pointermove', function (e) {
    state.hover = getCell(e);
    draw();
  });

  canvas.addEventListener('pointerleave', function () {
    state.hover = null;
    draw();
  });

  canvas.addEventListener('click', function (e) {
    if (state.over) return;
    if (state.turn === 2 && state.mode !== 'pvp') return;
    var cell = getCell(e);
    if (!cell || !state.curShape) return;
    if (canPlace(state.turn, state.curShape, cell.x, cell.y)) {
      placePiece(state.turn, state.selectedIdx, state.curShape, cell.x, cell.y);
    } else {
      playTone(150, 0.08, 'sawtooth');
      statusMsg.textContent = '거기엔 놓을 수 없어요! 내 블록의 대각선 모서리에만 닿아야 해요.';
    }
  });

  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    if (state.curShape) {
      state.curShape = rotateShape(state.curShape);
      playTone(520, 0.04, 'sine');
      renderTray();
      draw();
    }
  });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') {
      if (state.curShape) {
        state.curShape = rotateShape(state.curShape);
        playTone(520, 0.04, 'sine');
        renderTray();
        draw();
      }
    } else if (e.key === 'f' || e.key === 'F') {
      if (state.curShape) {
        state.curShape = flipShape(state.curShape);
        playTone(460, 0.04, 'sine');
        renderTray();
        draw();
      }
    }
  });

  document.getElementById('btnRotate').addEventListener('click', function () {
    if (state.curShape) {
      state.curShape = rotateShape(state.curShape);
      playTone(520, 0.04, 'sine');
      renderTray();
      draw();
    }
  });

  document.getElementById('btnFlip').addEventListener('click', function () {
    if (state.curShape) {
      state.curShape = flipShape(state.curShape);
      playTone(460, 0.04, 'sine');
      renderTray();
      draw();
    }
  });

  document.getElementById('btnPass').addEventListener('click', function () {
    if (state.over || (state.turn === 2 && state.mode !== 'pvp')) return;
    state.passed[state.turn - 1] = true;
    advanceTurn();
  });

  document.getElementById('btnHint').addEventListener('click', function () {
    if (state.over) return;
    var moves = getAllLegalMoves(state.turn);
    if (moves.length > 0) {
      state.hintMoves = [moves[0]];
      state.showHint = true;
      state.selectedIdx = moves[0].idx;
      state.curShape = moves[0].shape;
      renderTray();
      draw();
    } else {
      statusMsg.textContent = '놓을 수 있는 자리가 없습니다. 턴 넘기기를 눌러 주세요!';
    }
  });

  btnSound.addEventListener('click', function () {
    soundOn = !soundOn;
    btnSound.textContent = soundOn ? '🔊 소리' : '🔇 음소거';
  });

  bonusToggle.addEventListener('change', function () {
    state.bonusOn = bonusToggle.checked;
    startNewGame();
  });

  document.querySelectorAll('#modeGroup .seg').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#modeGroup .seg').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.mode = btn.getAttribute('data-mode');
      startNewGame();
    });
  });

  document.getElementById('btnRestart').addEventListener('click', startNewGame);
  document.getElementById('btnModalRestart').addEventListener('click', startNewGame);

  startNewGame();
})();
