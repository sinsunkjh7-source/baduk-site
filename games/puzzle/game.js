(function () {
  'use strict';

  var PUZZLES = [
    { id: 0, title: '1. 햇살 마루 바둑', src: 'images/puzzle_01.jpg' },
    { id: 1, title: '2. 벚꽃 정자 바둑', src: 'images/puzzle_02.jpg' },
    { id: 2, title: '3. 네 친구 교실 대국', src: 'images/puzzle_03.jpg' },
    { id: 3, title: '4. 우주선 바둑 모험', src: 'images/puzzle_04.jpg' },
  ];

  var canvas = document.getElementById('puzzleCanvas');
  var ctx = canvas.getContext('2d');
  var SIZE = canvas.width;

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
    osc.stop(now + dur + 0.02);
  }

  var state = {
    puzzleIdx: 0,
    mode: 'swap', // 'swap' | 'slide'
    gridSize: 3,
    tiles: [], // array of length N*N, value is original piece index (or -1 for blank in slide mode)
    selected: -1,
    moves: 0,
    seconds: 0,
    timerId: null,
    previewOn: false,
    img: null,
    solved: false,
  };

  function buildThumbs() {
    thumbGrid.innerHTML = '';
    PUZZLES.forEach(function (pz, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-btn' + (state.puzzleIdx === idx ? ' active' : '');
      btn.innerHTML = '<img src="' + pz.src + '" alt="' + pz.title + '"><span>' + pz.title + '</span>';
      btn.addEventListener('click', function () {
        state.puzzleIdx = idx;
        buildThumbs();
        loadPuzzleImage();
      });
      thumbGrid.appendChild(btn);
    });
  }

  function loadPuzzleImage() {
    var pz = PUZZLES[state.puzzleIdx];
    refImage.src = pz.src;
    refTitle.textContent = pz.title;
    var img = new Image();
    img.onload = function () {
      state.img = img;
      startPuzzle();
    };
    img.src = pz.src;
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.seconds = 0;
    updateTimerUI();
    state.timerId = setInterval(function () {
      if (!state.solved) {
        state.seconds += 1;
        updateTimerUI();
      }
    }, 1000);
  }

  function updateTimerUI() {
    var m = String(Math.floor(state.seconds / 60)).padStart(2, '0');
    var s = String(state.seconds % 60).padStart(2, '0');
    timerBadge.textContent = '⏱️ ' + m + ':' + s;
  }

  function startPuzzle() {
    winCard.hidden = true;
    boardCard.classList.remove('solved');
    state.solved = false;
    state.selected = -1;
    state.moves = 0;
    moveBadge.textContent = '🎯 0회';

    var n = state.gridSize;
    var total = n * n;
    state.tiles = [];
    for (var i = 0; i < total; i++) state.tiles.push(i);

    if (state.mode === 'slide') {
      state.tiles[total - 1] = -1; // bottom-right blank
      // Perform valid random moves from solved state so it's 100% solvable
      var blank = total - 1;
      var prev = -1;
      for (var step = 0; step < n * n * 16; step++) {
        var bx = blank % n, by = Math.floor(blank / n);
        var nbrs = [];
        if (bx > 0) nbrs.push(blank - 1);
        if (bx < n - 1) nbrs.push(blank + 1);
        if (by > 0) nbrs.push(blank - n);
        if (by < n - 1) nbrs.push(blank + n);
        nbrs = nbrs.filter(function (x) { return x !== prev; });
        var pick = nbrs[Math.floor(Math.random() * nbrs.length)];
        state.tiles[blank] = state.tiles[pick];
        state.tiles[pick] = -1;
        prev = blank;
        blank = pick;
      }
      statusMsg.textContent = '빈칸 옆 조각을 눌러 그림을 완성해 보세요!';
    } else {
      // Fisher-Yates shuffle ensuring not already solved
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
    }

    startTimer();
    updateProgress();
    draw();
  }

  function isAllSolved() {
    var total = state.gridSize * state.gridSize;
    for (var i = 0; i < total; i++) {
      if (state.mode === 'slide' && i === total - 1) {
        if (state.tiles[i] !== -1) return false;
      } else if (state.tiles[i] !== i) {
        return false;
      }
    }
    return true;
  }

  function updateProgress() {
    var total = state.gridSize * state.gridSize;
    var ok = 0;
    var targetTotal = state.mode === 'slide' ? total - 1 : total;
    for (var i = 0; i < total; i++) {
      if (state.tiles[i] === i) ok++;
    }
    progressText.textContent = '맞춘 조각: ' + ok + ' / ' + targetTotal;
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

  function draw() {
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (!state.img) return;
    if (state.solved) {
      ctx.drawImage(state.img, 0, 0, SIZE, SIZE);
      return;
    }
    var n = state.gridSize;
    var cell = SIZE / n;
    var srcCell = state.img.width / n;

    // Background guide if preview is on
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

      // Tile border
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

  canvas.addEventListener('click', function (e) {
    if (state.solved || !state.img) return;
    var r = canvas.getBoundingClientRect();
    var n = state.gridSize;
    var gx = Math.floor(((e.clientX - r.left) * (SIZE / r.width)) / (SIZE / n));
    var gy = Math.floor(((e.clientY - r.top) * (SIZE / r.height)) / (SIZE / n));
    if (gx < 0 || gx >= n || gy < 0 || gy >= n) return;
    var idx = gy * n + gx;

    if (state.mode === 'slide') {
      var blank = state.tiles.indexOf(-1);
      var bx = blank % n, by = Math.floor(blank / n);
      if (Math.abs(gx - bx) + Math.abs(gy - by) === 1) {
        state.tiles[blank] = state.tiles[idx];
        state.tiles[idx] = -1;
        state.moves += 1;
        moveBadge.textContent = '🎯 ' + state.moves + '회';
        playTone(460, 0.06, 'triangle');
        updateProgress();
        draw();
        checkWin();
      }
      return;
    }

    // Swap mode (lock already-correct pieces? allow swapping any or highlight!)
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
    state.puzzleIdx = (state.puzzleIdx + 1) % PUZZLES.length;
    buildThumbs();
    loadPuzzleImage();
  });

  buildThumbs();
  loadPuzzleImage();
})();
