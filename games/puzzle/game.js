(function () {
  'use strict';

  var PUZZLES = [
    { id: 0, title: '1. 햇살 마루 바둑', src: 'images/puzzle_01.jpg' },
    { id: 1, title: '2. 벚꽃 정자 바둑', src: 'images/puzzle_02.jpg' },
    { id: 2, title: '3. 네 친구 교실 대국', src: 'images/puzzle_03.jpg' },
    { id: 3, title: '4. 우주선 바둑 모험', src: 'images/puzzle_04.jpg' },
    { id: 4, title: '5. 바닷가 모래성 바둑', src: 'images/puzzle_05.jpg' },
    { id: 5, title: '6. 단풍 숲 캠핑 바둑', src: 'images/puzzle_06.jpg' },
    { id: 6, title: '7. 눈 내리는 방 바둑', src: 'images/puzzle_07.jpg' },
    { id: 7, title: '8. 햇살 도서관 바둑', src: 'images/puzzle_08.jpg' },
  ];

  var JIGSAW_W = 1280;
  var JIGSAW_H = 740;
  var BOARD_X = 32;
  var BOARD_Y = 80;
  var BOARD_SIZE = 580;
  var TRAY_X = BOARD_X + BOARD_SIZE + 28; // 640
  var SQUARE_SIZE = 800;
  var RENDER_SCALE = 2; // Render at 2x resolution for crispness on wide/HiDPI monitors

  var canvas = document.getElementById('puzzleCanvas');
  var ctx = canvas.getContext('2d');

  var thumbGrid = document.getElementById('thumbGrid');
  var refImage = document.getElementById('refImage');
  var refTitle = document.getElementById('refTitle');
  var progressText = document.getElementById('progressText');
  var timerBadge = document.getElementById('timerBadge');
  var moveBadge = document.getElementById('moveBadge');
  var statusMsg = document.getElementById('statusMsg');
  var btnPreview = document.getElementById('btnPreview');
  var btnSound = document.getElementById('btnSound');
  var winCard = document.getElementById('winCard');
  var boardCard = document.getElementById('boardCard');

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
    osc.stop(now + dur);
  }

  var state = {
    puzzleIdx: 0,
    mode: 'jigsaw', // 'jigsaw' | 'swap'
    gridSize: 3,
    tiles: [],
    jigsawPieces: [], // { id, r, c, x, y, targetX, targetY, top, right, bottom, left, locked }
    dragPiece: null,
    dragOffsetX: 0,
    dragOffsetY: 0,
    selected: -1,
    moves: 0,
    seconds: 0,
    timerId: null,
    previewOn: false,
    solved: false,
    img: null,
  };

  function buildThumbnails() {
    thumbGrid.innerHTML = '';
    PUZZLES.forEach(function (pz) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-btn' + (pz.id === state.puzzleIdx ? ' active' : '');
      btn.innerHTML = '<img src="' + pz.src + '" alt="' + pz.title + '"><span>' + pz.title + '</span>';
      btn.addEventListener('click', function () {
        selectPuzzle(pz.id);
      });
      thumbGrid.appendChild(btn);
    });
  }

  function selectPuzzle(idx) {
    state.puzzleIdx = idx;
    var pz = PUZZLES[idx];
    refImage.src = pz.src;
    refTitle.textContent = pz.title;
    document.querySelectorAll('.thumb-btn').forEach(function (b, i) {
      b.classList.toggle('active', i === idx);
    });
    loadCurrentImage();
  }

  function loadCurrentImage() {
    var img = new Image();
    img.onload = function () {
      state.img = img;
      startPuzzle();
    };
    img.src = PUZZLES[state.puzzleIdx].src;
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.seconds = 0;
    updateTimerText();
    state.timerId = setInterval(function () {
      state.seconds += 1;
      updateTimerText();
    }, 1000);
  }

  function updateTimerText() {
    var m = String(Math.floor(state.seconds / 60)).padStart(2, '0');
    var s = String(state.seconds % 60).padStart(2, '0');
    timerBadge.textContent = '⏱️ ' + m + ':' + s;
  }

  function configureCanvasForMode() {
    if (state.mode === 'jigsaw') {
      canvas.width = JIGSAW_W * RENDER_SCALE;
      canvas.height = JIGSAW_H * RENDER_SCALE;
      canvas.classList.remove('square-mode');
    } else {
      canvas.width = SQUARE_SIZE * RENDER_SCALE;
      canvas.height = SQUARE_SIZE * RENDER_SCALE;
      canvas.classList.add('square-mode');
    }
    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }

  function initJigsawPieces() {
    var n = state.gridSize;
    var cell = BOARD_SIZE / n;

    // Random horizontal & vertical interlocking tabs (+1 out, -1 in)
    var hTabs = []; // (n - 1) rows x n cols
    for (var r = 0; r < n - 1; r++) {
      var row = [];
      for (var c = 0; c < n; c++) row.push(Math.random() < 0.5 ? 1 : -1);
      hTabs.push(row);
    }
    var vTabs = []; // n rows x (n - 1) cols
    for (var r2 = 0; r2 < n; r2++) {
      var row2 = [];
      for (var c2 = 0; c2 < n - 1; c2++) row2.push(Math.random() < 0.5 ? 1 : -1);
      vTabs.push(row2);
    }

    var pieces = [];
    for (var pr = 0; pr < n; pr++) {
      for (var pc = 0; pc < n; pc++) {
        pieces.push({
          id: pr * n + pc,
          r: pr,
          c: pc,
          targetX: BOARD_X + pc * cell,
          targetY: BOARD_Y + pr * cell,
          x: 0,
          y: 0,
          top: pr === 0 ? 0 : -hTabs[pr - 1][pc],
          bottom: pr === n - 1 ? 0 : hTabs[pr][pc],
          left: pc === 0 ? 0 : -vTabs[pr][pc - 1],
          right: pc === n - 1 ? 0 : vTabs[pr][pc],
          locked: false,
        });
      }
    }

    // Scatter pieces into the right-side tray area with slight jitter
    var order = pieces.slice();
    for (var k = order.length - 1; k > 0; k--) {
      var rnd = Math.floor(Math.random() * (k + 1));
      var tmp = order[k];
      order[k] = order[rnd];
      order[rnd] = tmp;
    }

    var trayX0 = TRAY_X + 10;
    var trayW = JIGSAW_W - trayX0 - 18;
    var trayY = 24;
    var trayH = JIGSAW_H - 48;
    var cols = n;
    var rows = n;
    var slotW = trayW / cols;
    var slotH = trayH / rows;
    var trayScale = n === 3 ? 0.70 : (n === 4 ? 0.64 : (n === 5 ? 0.61 : (n === 6 ? 0.56 : 0.54)));
    var drawCell = cell * trayScale;
    var tabExt = drawCell * 0.22;
    var gapPad = 8;

    function getPieceBox(px, py, piece) {
      return {
        l: px - (piece.left === 1 ? tabExt : 0) - gapPad,
        r: px + drawCell + (piece.right === 1 ? tabExt : 0) + gapPad,
        t: py - (piece.top === 1 ? tabExt : 0) - gapPad,
        b: py + drawCell + (piece.bottom === 1 ? tabExt : 0) + gapPad,
      };
    }

    function hitsAny(box, boxes) {
      for (var j = 0; j < boxes.length; j++) {
        var o = boxes[j];
        if (box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t) return true;
      }
      return false;
    }

    // Build shuffled grid slots so every piece has a guaranteed non-overlapping home,
    // then perturb each piece randomly while strictly checking AABB overlap (including tabs)
    var slotIndices = [];
    for (var si = 0; si < order.length; si++) slotIndices.push(si);
    for (var sk = slotIndices.length - 1; sk > 0; sk--) {
      var srnd = Math.floor(Math.random() * (sk + 1));
      var stmp = slotIndices[sk];
      slotIndices[sk] = slotIndices[srnd];
      slotIndices[srnd] = stmp;
    }

    order.forEach(function (p, idx) {
      var slot = slotIndices[idx];
      var sc = slot % cols;
      var sr = Math.floor(slot / cols);
      var slotLeft = trayX0 + sc * slotW;
      var slotTop = trayY + sr * slotH;

      var leftBound = slotLeft + (p.left === 1 ? tabExt : 0) + 4;
      var rightBound = slotLeft + slotW - drawCell - (p.right === 1 ? tabExt : 0) - 4;
      var topBound = slotTop + (p.top === 1 ? tabExt : 0) + 4;
      var bottomBound = slotTop + slotH - drawCell - (p.bottom === 1 ? tabExt : 0) - 4;

      var rx = rightBound > leftBound
        ? leftBound + Math.random() * (rightBound - leftBound)
        : (leftBound + rightBound) * 0.5;
      var ry = bottomBound > topBound
        ? topBound + Math.random() * (bottomBound - topBound)
        : (topBound + bottomBound) * 0.5;

      p.x = rx;
      p.y = ry;
      p.inTray = true;
      p.trayScale = trayScale;
      p.angle = (Math.random() - 0.5) * 0.36; // natural tilt (-10° ~ +10°)
    });

    state.jigsawPieces = order;
  }

  function startPuzzle() {
    configureCanvasForMode();
    winCard.hidden = true;
    boardCard.classList.remove('solved');
    state.solved = false;
    state.selected = -1;
    state.dragPiece = null;
    state.moves = 0;
    moveBadge.textContent = '🎯 0회';

    if (state.mode === 'jigsaw') {
      initJigsawPieces();
      statusMsg.textContent = '흩어진 조각을 마우스로 끌어 빈 판의 제자리에 맞춰 보세요!';
      startTimer();
      updateProgress();
      draw();
      return;
    }

    var n = state.gridSize;
    var total = n * n;
    state.tiles = [];
    for (var i = 0; i < total; i++) state.tiles.push(i);

    for (var k = total - 1; k > 0; k--) {
      var r = Math.floor(Math.random() * (k + 1));
      var tmp = state.tiles[k];
      state.tiles[k] = state.tiles[r];
      state.tiles[r] = tmp;
    }
    if (isAllSolved()) {
      var t0 = state.tiles[0]; state.tiles[0] = state.tiles[1]; state.tiles[1] = t0;
    }
    statusMsg.textContent = '바꿀 두 조각을 차례로 클릭해 제자리에 맞춰 보세요!';

    startTimer();
    updateProgress();
    draw();
  }

  function isAllSolved() {
    if (state.mode === 'jigsaw') {
      return state.jigsawPieces.length > 0 && state.jigsawPieces.every(function (p) { return p.locked; });
    }
    var total = state.gridSize * state.gridSize;
    for (var i = 0; i < total; i++) {
      if (state.tiles[i] !== i) return false;
    }
    return true;
  }

  function updateProgress() {
    var total = state.gridSize * state.gridSize;
    var ok = 0;
    if (state.mode === 'jigsaw') {
      ok = state.jigsawPieces.filter(function (p) { return p.locked; }).length;
    } else {
      for (var i = 0; i < total; i++) {
        if (state.tiles[i] === i) ok++;
      }
    }
    progressText.textContent = '맞춘 조각: ' + ok + ' / ' + total;
  }

  function checkWin() {
    if (!isAllSolved()) return;
    state.solved = true;
    clearInterval(state.timerId);
    boardCard.classList.add('solved');
    draw();
    playTone(523, 0.12, 'sine');
    setTimeout(function () { playTone(659, 0.12, 'sine'); }, 110);
    setTimeout(function () { playTone(784, 0.24, 'sine'); }, 220);

    var pz = PUZZLES[state.puzzleIdx];
    var timeStr = timerBadge.textContent.replace('⏱️ ', '');
    statusMsg.textContent = '🎉 "' + pz.title + '" 완성! (' + timeStr + ' · ' + state.moves + '회)';
    document.getElementById('winDesc').textContent = pz.title + ' 완성!';
    document.getElementById('winStats').innerHTML =
      '걸린 시간: <strong>' + timeStr + '</strong><br>' +
      '이동 횟수: <strong>' + state.moves + '회</strong>';
    winCard.hidden = false;
  }

  // Classic jigsaw edge path along a segment from (x1, y1) to (x2, y2)
  function drawJigsawEdge(c, x1, y1, x2, y2, dir) {
    if (dir === 0) {
      c.lineTo(x2, y2);
      return;
    }
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    var ux = dx / len;
    var uy = dy / len;
    // Outward normal (for clockwise perimeter: right-hand outward is (uy, -ux))
    var nx = uy * dir;
    var ny = -ux * dir;

    var tabH = len * 0.21;
    function pt(t, n) {
      return [x1 + ux * (len * t) + nx * (tabH * n), y1 + uy * (len * t) + ny * (tabH * n)];
    }

    var p1 = pt(0.36, 0);
    var p2 = pt(0.39, 0.18);
    var p3 = pt(0.30, 0.55);
    var p4 = pt(0.35, 0.85);
    var p5 = pt(0.50, 1.0);
    var p6 = pt(0.65, 0.85);
    var p7 = pt(0.70, 0.55);
    var p8 = pt(0.61, 0.18);
    var p9 = pt(0.64, 0);

    c.lineTo(p1[0], p1[1]);
    c.bezierCurveTo(p2[0], p2[1], p3[0], p3[1], p4[0], p4[1]);
    c.bezierCurveTo(p4[0], p4[1], p5[0] - ux * len * 0.04, p5[1], p5[0], p5[1]);
    c.bezierCurveTo(p5[0] + ux * len * 0.04, p5[1], p6[0], p6[1], p6[0], p6[1]);
    c.bezierCurveTo(p7[0], p7[1], p8[0], p8[1], p9[0], p9[1]);
    c.lineTo(x2, y2);
  }

  function traceJigsawPiece(c, x, y, cell, p) {
    c.beginPath();
    c.moveTo(x, y);
    drawJigsawEdge(c, x, y, x + cell, y, p.top);
    drawJigsawEdge(c, x + cell, y, x + cell, y + cell, p.right);
    drawJigsawEdge(c, x + cell, y + cell, x, y + cell, p.bottom);
    drawJigsawEdge(c, x, y + cell, x, y, p.left);
    c.closePath();
  }

  function drawJigsawBoard() {
    ctx.clearRect(0, 0, JIGSAW_W, JIGSAW_H);

    // Subtle workbench background
    ctx.fillStyle = '#f3e5c8';
    ctx.fillRect(0, 0, JIGSAW_W, JIGSAW_H);

    // Tray area on the right
    ctx.fillStyle = '#ead5ac';
    ctx.fillRect(TRAY_X - 8, 16, JIGSAW_W - TRAY_X - 8, JIGSAW_H - 32);
    ctx.strokeStyle = 'rgba(154, 107, 53, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(TRAY_X - 8, 16, JIGSAW_W - TRAY_X - 8, JIGSAW_H - 32);

    // Empty puzzle board recess
    ctx.fillStyle = '#e2c590';
    ctx.fillRect(BOARD_X, BOARD_Y, BOARD_SIZE, BOARD_SIZE);
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 3;
    ctx.strokeRect(BOARD_X, BOARD_Y, BOARD_SIZE, BOARD_SIZE);

    if (state.solved) {
      ctx.drawImage(state.img, BOARD_X, BOARD_Y, BOARD_SIZE, BOARD_SIZE);
      return;
    }

    // Optional preview image inside the empty board
    if (state.previewOn) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.drawImage(state.img, BOARD_X, BOARD_Y, BOARD_SIZE, BOARD_SIZE);
      ctx.restore();
    }

    // Faint jigsaw slot outlines on the board so kids see where shapes fit
    var n = state.gridSize;
    var cell = BOARD_SIZE / n;
    ctx.save();
    ctx.strokeStyle = state.previewOn ? 'rgba(19, 60, 46, 0.24)' : 'rgba(139, 90, 43, 0.28)';
    ctx.lineWidth = 1.4;
    state.jigsawPieces.forEach(function (p) {
      traceJigsawPiece(ctx, p.targetX, p.targetY, cell, p);
      ctx.stroke();
    });
    ctx.restore();

    // Draw pieces (locked pieces first, then loose pieces, then dragged piece on top)
    var srcCell = state.img.width / n;

    state.jigsawPieces.forEach(function (p) {
      var pScale = (p.inTray && p !== state.dragPiece) ? (p.trayScale || 0.74) : 1;
      var drawCell = cell * pScale;
      var imgScale = drawCell / srcCell;
      var rot = (p.inTray && p !== state.dragPiece) ? (p.angle || 0) : 0;
      var cx = p.x + drawCell * 0.5;
      var cy = p.y + drawCell * 0.5;

      ctx.save();
      if (rot) {
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.translate(-cx, -cy);
      }
      if (p === state.dragPiece) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
      } else if (!p.locked) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
      }

      traceJigsawPiece(ctx, p.x, p.y, drawCell, p);
      ctx.clip();

      var imgOriginX = p.x - p.c * drawCell;
      var imgOriginY = p.y - p.r * drawCell;
      ctx.drawImage(state.img, imgOriginX, imgOriginY, state.img.width * imgScale, state.img.height * imgScale);
      ctx.restore();

      // Piece outline
      ctx.save();
      if (rot) {
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.translate(-cx, -cy);
      }
      traceJigsawPiece(ctx, p.x, p.y, drawCell, p);
      if (p === state.dragPiece) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.5;
      } else if (p.locked) {
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.65)';
        ctx.lineWidth = 1.6;
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 2.2;
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  function draw() {
    if (!state.img) return;
    if (state.mode === 'jigsaw') {
      drawJigsawBoard();
      return;
    }

    var SIZE = SQUARE_SIZE;
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (state.solved) {
      ctx.drawImage(state.img, 0, 0, SIZE, SIZE);
      return;
    }

    var n = state.gridSize;
    var cell = SIZE / n;
    var srcCell = state.img.width / n;

    if (state.previewOn) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.drawImage(state.img, 0, 0, SIZE, SIZE);
      ctx.restore();
    }

    for (var i = 0; i < n * n; i++) {
      var pieceIdx = state.tiles[i];
      var dx = (i % n) * cell;
      var dy = Math.floor(i / n) * cell;

      if (pieceIdx === -1) {
        ctx.fillStyle = state.previewOn ? 'rgba(235, 208, 154, 0.35)' : '#d6b47a';
        ctx.fillRect(dx + 1, dy + 1, cell - 2, cell - 2);
        continue;
      }

      var sx = (pieceIdx % n) * srcCell;
      var sy = Math.floor(pieceIdx / n) * srcCell;

      ctx.save();
      if (state.previewOn && pieceIdx !== i) ctx.globalAlpha = 0.86;
      ctx.drawImage(state.img, sx, sy, srcCell, srcCell, dx, dy, cell, cell);
      ctx.restore();

      var isCorrect = (pieceIdx === i);
      ctx.strokeStyle = isCorrect ? 'rgba(16, 185, 129, 0.7)' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = isCorrect ? 2 : 3;
      ctx.strokeRect(dx + 1, dy + 1, cell - 2, cell - 2);

      if (state.selected === i) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 5;
        ctx.strokeRect(dx + 3, dy + 3, cell - 6, cell - 6);
      }
    }
  }

  function getCanvasCoords(e) {
    var r = canvas.getBoundingClientRect();
    var logicalW = state.mode === 'jigsaw' ? JIGSAW_W : SQUARE_SIZE;
    var logicalH = state.mode === 'jigsaw' ? JIGSAW_H : SQUARE_SIZE;
    return {
      x: (e.clientX - r.left) * (logicalW / r.width),
      y: (e.clientY - r.top) * (logicalH / r.height),
    };
  }

  // Jigsaw pointer drag & magnetic snap
  canvas.addEventListener('pointerdown', function (e) {
    if (state.solved || !state.img || state.mode !== 'jigsaw') return;
    var pt = getCanvasCoords(e);
    var cell = BOARD_SIZE / state.gridSize;
    var pad = cell * 0.15;

    for (var i = state.jigsawPieces.length - 1; i >= 0; i--) {
      var p = state.jigsawPieces[i];
      if (p.locked) continue;
      var hitScale = p.inTray ? (p.trayScale || 0.74) : 1;
      var hitCell = cell * hitScale;
      if (pt.x >= p.x - pad && pt.x <= p.x + hitCell + pad && pt.y >= p.y - pad && pt.y <= p.y + hitCell + pad) {
        if (p.inTray) {
          // Smoothly expand to full size & straighten centered around pointer
          p.x = pt.x - (pt.x - p.x) / hitScale;
          p.y = pt.y - (pt.y - p.y) / hitScale;
          p.inTray = false;
          p.angle = 0;
        }
        state.dragPiece = p;
        state.dragOffsetX = pt.x - p.x;
        state.dragOffsetY = pt.y - p.y;
        // Bring dragged piece to top
        state.jigsawPieces.splice(i, 1);
        state.jigsawPieces.push(p);
        canvas.setPointerCapture(e.pointerId);
        playTone(500, 0.04, 'sine');
        draw();
        return;
      }
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!state.dragPiece || state.mode !== 'jigsaw') return;
    var pt = getCanvasCoords(e);
    var cell = BOARD_SIZE / state.gridSize;
    state.dragPiece.x = Math.max(8, Math.min(JIGSAW_W - cell - 8, pt.x - state.dragOffsetX));
    state.dragPiece.y = Math.max(8, Math.min(JIGSAW_H - cell - 8, pt.y - state.dragOffsetY));
    draw();
  });

  function releaseDrag() {
    if (!state.dragPiece) return;
    var p = state.dragPiece;
    state.dragPiece = null;
    state.moves += 1;
    moveBadge.textContent = '🎯 ' + state.moves + '회';

    var cell = BOARD_SIZE / state.gridSize;
    var dist = Math.hypot(p.x - p.targetX, p.y - p.targetY);
    if (dist <= cell * 0.36) {
      p.x = p.targetX;
      p.y = p.targetY;
      p.locked = true;
      // Move locked piece to bottom of z-order so loose pieces stay visible above it
      var idx = state.jigsawPieces.indexOf(p);
      if (idx > -1) {
        state.jigsawPieces.splice(idx, 1);
        state.jigsawPieces.unshift(p);
      }
      playTone(680, 0.09, 'triangle');
      updateProgress();
      draw();
      checkWin();
    } else {
      playTone(340, 0.05, 'sine');
      draw();
    }
  }

  canvas.addEventListener('pointerup', releaseDrag);
  canvas.addEventListener('pointercancel', releaseDrag);

  // Click handler for swap mode
  canvas.addEventListener('click', function (e) {
    if (state.solved || !state.img || state.mode === 'jigsaw') return;
    var r = canvas.getBoundingClientRect();
    var n = state.gridSize;
    var gx = Math.floor(((e.clientX - r.left) * (SQUARE_SIZE / r.width)) / (SQUARE_SIZE / n));
    var gy = Math.floor(((e.clientY - r.top) * (SQUARE_SIZE / r.height)) / (SQUARE_SIZE / n));
    if (gx < 0 || gx >= n || gy < 0 || gy >= n) return;
    var idx = gy * n + gx;

    if (state.selected === -1) {
      state.selected = idx;
      playTone(520, 0.04, 'sine');
      draw();
    } else if (state.selected === idx) {
      state.selected = -1;
      draw();
    } else {
      var tmp = state.tiles[state.selected];
      state.tiles[state.selected] = state.tiles[idx];
      state.tiles[idx] = tmp;
      var matched = (state.tiles[state.selected] === state.selected) || (state.tiles[idx] === idx);
      state.selected = -1;
      state.moves += 1;
      moveBadge.textContent = '🎯 ' + state.moves + '회';
      playTone(matched ? 660 : 380, 0.08, 'triangle');
      updateProgress();
      draw();
      checkWin();
    }
  });

  document.querySelectorAll('#modeGroup .seg').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#modeGroup .seg').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.mode = btn.getAttribute('data-mode');
      startPuzzle();
    });
  });

  document.querySelectorAll('#sizeGroup .seg').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#sizeGroup .seg').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.gridSize = parseInt(btn.getAttribute('data-size'), 10) || 3;
      startPuzzle();
    });
  });

  btnPreview.addEventListener('click', function () {
    state.previewOn = !state.previewOn;
    btnPreview.classList.toggle('active', state.previewOn);
    draw();
  });

  btnSound.addEventListener('click', function () {
    soundOn = !soundOn;
    btnSound.textContent = soundOn ? '🔊 소리' : '🔇 음소거';
  });

  document.getElementById('btnShuffle').addEventListener('click', startPuzzle);
  document.getElementById('btnNextPuzzle').addEventListener('click', function () {
    selectPuzzle((state.puzzleIdx + 1) % PUZZLES.length);
  });

  buildThumbnails();
  loadCurrentImage();
})();
