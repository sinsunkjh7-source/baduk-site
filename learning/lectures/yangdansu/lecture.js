(function () {
  'use strict';

  var GRID = 9;
  var canvas = document.getElementById('lecBoard');
  var ctx = canvas.getContext('2d');
  var SIZE = canvas.width;
  var PAD = 58;
  var CELL = (SIZE - PAD * 2) / (GRID - 1);

  var teacherImg = document.getElementById('teacherImg');
  var teacherFrame = document.getElementById('teacherFrame');
  var speakBadge = document.getElementById('speakBadge');
  var stepPill = document.getElementById('stepPill');
  var subtitleText = document.getElementById('subtitleText');
  var quizBanner = document.getElementById('quizBanner');
  var btnPlay = document.getElementById('btnPlay');
  var btnVoice = document.getElementById('btnVoice');
  var sceneTabs = document.getElementById('sceneTabs');

  var POSES = {
    intro: 'images/teacher_explain.jpg',
    explain: 'images/teacher_explain.jpg',
    praise: 'images/teacher_praise.jpg',
  };

  // Classic verified Yangdansu (Double Atari) lesson scenes on 9x9 board (0-indexed col, row)
  var SCENES = [
    {
      label: '1. 인사',
      pose: 'intro',
      text: '안녕하세요! JH 바둑스쿨 선생님이에요. 오늘은 한 수로 두 곳을 동시에 공격하는 멋진 기술, 양단수를 배워볼 거예요!',
      stones: [
        { x: 3, y: 3, c: 'W' }, { x: 5, y: 3, c: 'W' },
        { x: 2, y: 3, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 6, y: 3, c: 'B' }, { x: 5, y: 2, c: 'B' },
      ],
      marks: [],
      duration: 5500,
    },
    {
      label: '2. 활로 확인',
      pose: 'explain',
      text: '바둑판을 보세요. 왼쪽 백돌과 오른쪽 백돌 모두 활로가 딱 두 개씩 남아 있고, 가운데 자리가 서로 겹쳐 있어요!',
      stones: [
        { x: 3, y: 3, c: 'W' }, { x: 5, y: 3, c: 'W' },
        { x: 2, y: 3, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 6, y: 3, c: 'B' }, { x: 5, y: 2, c: 'B' },
      ],
      marks: [
        { x: 3, y: 4, kind: 'lib' },
        { x: 5, y: 4, kind: 'lib' },
        { x: 4, y: 3, kind: 'target', label: '★' },
      ],
      duration: 6200,
    },
    {
      label: '3. 양단수 공격!',
      pose: 'explain',
      text: '이때 흑이 가운데 별표 자리에 딱 두면 어떻게 될까요? 왼쪽 백돌도 단수, 오른쪽 백돌도 단수! 이게 바로 양단수예요!',
      stones: [
        { x: 3, y: 3, c: 'W' }, { x: 5, y: 3, c: 'W' },
        { x: 2, y: 3, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 6, y: 3, c: 'B' }, { x: 5, y: 2, c: 'B' },
        { x: 4, y: 3, c: 'B', isNew: true },
      ],
      marks: [
        { x: 3, y: 3, kind: 'atari', label: '단수!' },
        { x: 5, y: 3, kind: 'atari', label: '단수!' },
      ],
      playStoneSfx: true,
      duration: 6800,
    },
    {
      label: '4. 백의 선택과 따내기',
      pose: 'explain',
      text: '백이 왼쪽 돌을 살리려고 도망치면, 흑은 바로 오른쪽 백돌을 쏙 따낼 수 있어요! 둘 다 살릴 수는 없답니다.',
      stones: [
        { x: 3, y: 3, c: 'W' }, { x: 3, y: 4, c: 'W' },
        { x: 2, y: 3, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 6, y: 3, c: 'B' }, { x: 5, y: 2, c: 'B' },
        { x: 4, y: 3, c: 'B' },
        { x: 5, y: 4, c: 'B', isNew: true },
      ],
      marks: [
        { x: 5, y: 3, kind: 'captured', label: '따냄!' },
      ],
      playStoneSfx: true,
      duration: 6500,
    },
    {
      label: '5. 핵심 정리',
      pose: 'praise',
      text: '기억하세요! 상대의 두 돌이 활로를 공유하는 급소를 찾으면, 한 수로 양쪽을 동시에 단수 치는 양단수가 완성돼요!',
      stones: [
        { x: 3, y: 3, c: 'W' }, { x: 5, y: 3, c: 'W' },
        { x: 2, y: 3, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 6, y: 3, c: 'B' }, { x: 5, y: 2, c: 'B' },
        { x: 4, y: 3, c: 'B', isNew: true },
      ],
      marks: [
        { x: 3, y: 3, kind: 'atari', label: '단수' },
        { x: 5, y: 3, kind: 'atari', label: '단수' },
      ],
      duration: 6000,
    },
    {
      label: '6. 실전 퀴즈',
      pose: 'explain',
      text: '자, 이제 직접 해볼까요? 위·아래 백돌 두 개를 동시에 양단수 치는 자리를 바둑판에서 눌러 보세요!',
      quiz: { answerX: 4, answerY: 3 },
      stones: [
        { x: 4, y: 2, c: 'W' }, { x: 4, y: 4, c: 'W' },
        { x: 4, y: 1, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 4, y: 5, c: 'B' }, { x: 3, y: 4, c: 'B' },
      ],
      marks: [],
      duration: 0,
    },
  ];

  var state = {
    idx: 0,
    playing: false,
    voiceOn: true,
    timerId: null,
    quizSolved: false,
    wrongMark: null,
  };

  var audioCtx = null;
  function playTone(freq, dur, type) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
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

  function speakText(text, onDone) {
    if (!state.voiceOn || !('speechSynthesis' in window)) {
      if (onDone) onDone(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      u.rate = 1.0;
      u.pitch = 1.06;
      var voices = window.speechSynthesis.getVoices() || [];
      var ko = voices.find(function (v) { return /ko/i.test(v.lang); });
      if (ko) u.voice = ko;
      teacherFrame.classList.add('speaking');
      speakBadge.hidden = false;
      u.onend = function () {
        teacherFrame.classList.remove('speaking');
        speakBadge.hidden = true;
        if (onDone) onDone(true);
      };
      u.onerror = function () {
        teacherFrame.classList.remove('speaking');
        speakBadge.hidden = true;
        if (onDone) onDone(false);
      };
      window.speechSynthesis.speak(u);
    } catch (e) {
      if (onDone) onDone(false);
    }
  }

  function stopSpeech() {
    clearTimeout(state.timerId);
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    teacherFrame.classList.remove('speaking');
    speakBadge.hidden = true;
  }

  function buildTabs() {
    sceneTabs.innerHTML = '';
    SCENES.forEach(function (sc, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'scene-tab' + (i === state.idx ? ' active' : '');
      b.textContent = sc.label;
      b.addEventListener('click', function () {
        goToScene(i, state.playing);
      });
      sceneTabs.appendChild(b);
    });
  }

  function setPose(poseKey) {
    var src = POSES[poseKey] || POSES.intro;
    if (teacherImg.getAttribute('src') !== src) {
      teacherImg.setAttribute('src', src);
    }
  }

  function drawBoard() {
    var sc = SCENES[state.idx];
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Warm wood Go board
    ctx.fillStyle = '#e7bd73';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Grid lines
    ctx.strokeStyle = '#5c3c14';
    ctx.lineWidth = 2;
    for (var i = 0; i < GRID; i++) {
      var p = PAD + i * CELL;
      ctx.beginPath(); ctx.moveTo(PAD, p); ctx.lineTo(SIZE - PAD, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, PAD); ctx.lineTo(p, SIZE - PAD); ctx.stroke();
    }

    // Star points (9x9)
    [[2,2],[6,2],[4,4],[2,6],[6,6]].forEach(function (pt) {
      ctx.beginPath();
      ctx.arc(PAD + pt[0] * CELL, PAD + pt[1] * CELL, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#5c3c14';
      ctx.fill();
    });

    // Stones
    var stones = sc.stones.slice();
    if (sc.quiz && state.quizSolved) {
      stones.push({ x: sc.quiz.answerX, y: sc.quiz.answerY, c: 'B', isNew: true });
    }

    var r = CELL * 0.44;
    stones.forEach(function (s) {
      var cx = PAD + s.x * CELL;
      var cy = PAD + s.y * CELL;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      var grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      if (s.c === 'B') {
        grad.addColorStop(0, '#555');
        grad.addColorStop(0.5, '#1e1e1e');
        grad.addColorStop(1, '#050505');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.7, '#eef2f6');
        grad.addColorStop(1, '#cbd5e1');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      if (s.isNew) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // Marks
    var marks = sc.marks.slice();
    if (sc.quiz && state.quizSolved) {
      marks.push({ x: 4, y: 2, kind: 'atari', label: '단수!' });
      marks.push({ x: 4, y: 4, kind: 'atari', label: '단수!' });
    }

    marks.forEach(function (m) {
      var mx = PAD + m.x * CELL;
      var my = PAD + m.y * CELL;
      if (m.kind === 'lib') {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.85)';
        ctx.beginPath();
        ctx.arc(mx, my, 12, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'target') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(mx, my, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 24px Malgun Gothic, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.label || '★', mx, my + 1);
      } else if (m.kind === 'atari') {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(mx, my, r + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(mx - 26, my - r - 28, 52, 22);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px Malgun Gothic, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.label || '단수', mx, my - r - 17);
      } else if (m.kind === 'captured') {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(mx - 16, my - 16); ctx.lineTo(mx + 16, my + 16);
        ctx.moveTo(mx + 16, my - 16); ctx.lineTo(mx - 16, my + 16);
        ctx.stroke();
        ctx.fillStyle = '#133c2e';
        ctx.fillRect(mx - 26, my + 18, 52, 22);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 13px Malgun Gothic, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.label || '따냄!', mx, my + 29);
      }
    });

    if (state.wrongMark) {
      var wx = PAD + state.wrongMark.x * CELL;
      var wy = PAD + state.wrongMark.y * CELL;
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(wx - 12, wy - 12); ctx.lineTo(wx + 12, wy + 12);
      ctx.moveTo(wx + 12, wy - 12); ctx.lineTo(wx - 12, wy + 12);
      ctx.stroke();
    }
  }

  function goToScene(index, autoContinue) {
    stopSpeech();
    state.idx = Math.max(0, Math.min(SCENES.length - 1, index));
    state.quizSolved = false;
    state.wrongMark = null;

    var sc = SCENES[state.idx];
    setPose(sc.pose);
    stepPill.textContent = '장면 ' + (state.idx + 1) + ' / ' + SCENES.length + ' · ' + sc.label;
    subtitleText.textContent = sc.text;
    quizBanner.hidden = !sc.quiz;
    canvas.classList.toggle('quiz-active', !!sc.quiz);

    if (sc.playStoneSfx) playTone(320, 0.08, 'triangle');
    buildTabs();
    drawBoard();

    if (autoContinue) {
      state.playing = true;
      btnPlay.textContent = '⏸ 일시정지';
      var advance = function () {
        if (!state.playing) return;
        if (state.idx < SCENES.length - 1) {
          state.timerId = setTimeout(function () {
            goToScene(state.idx + 1, true);
          }, 900);
        } else {
          state.playing = false;
          btnPlay.textContent = '▶ 다시 재생';
        }
      };

      if (state.voiceOn && 'speechSynthesis' in window) {
        speakText(sc.text, function (spoke) {
          if (spoke) {
            if (!sc.quiz) advance();
          } else if (!sc.quiz && sc.duration > 0) {
            state.timerId = setTimeout(advance, sc.duration);
          }
        });
      } else if (!sc.quiz && sc.duration > 0) {
        teacherFrame.classList.add('speaking');
        speakBadge.hidden = false;
        state.timerId = setTimeout(function () {
          teacherFrame.classList.remove('speaking');
          speakBadge.hidden = true;
          advance();
        }, sc.duration);
      }
    }
  }

  // Interactive Quiz click on board
  canvas.addEventListener('click', function (e) {
    var sc = SCENES[state.idx];
    if (!sc.quiz || state.quizSolved) return;
    var r = canvas.getBoundingClientRect();
    var px = (e.clientX - r.left) * (SIZE / r.width);
    var py = (e.clientY - r.top) * (SIZE / r.height);
    var gx = Math.round((px - PAD) / CELL);
    var gy = Math.round((py - PAD) / CELL);
    if (gx < 0 || gx >= GRID || gy < 0 || gy >= GRID) return;

    if (gx === sc.quiz.answerX && gy === sc.quiz.answerY) {
      state.quizSolved = true;
      state.wrongMark = null;
      setPose('praise');
      quizBanner.hidden = true;
      subtitleText.textContent = '정답이에요! 정말 잘했어요! 위·아래 백돌이 동시에 단수가 되는 완벽한 양단수예요!';
      playTone(523, 0.12, 'sine');
      setTimeout(function () { playTone(659, 0.12, 'sine'); }, 110);
      setTimeout(function () { playTone(784, 0.24, 'sine'); }, 220);
      drawBoard();
      speakText(subtitleText.textContent);
    } else {
      state.wrongMark = { x: gx, y: gy };
      subtitleText.textContent = '아쉬워요! 위쪽 백돌과 아래쪽 백돌 사이의 겹치는 활로를 눌러 보세요!';
      playTone(220, 0.12, 'sawtooth');
      drawBoard();
    }
  });

  btnPlay.addEventListener('click', function () {
    if (state.playing) {
      state.playing = false;
      stopSpeech();
      btnPlay.textContent = '▶ 이어서 재생';
    } else {
      var startIdx = (state.idx === SCENES.length - 1 && state.quizSolved) ? 0 : state.idx;
      goToScene(startIdx, true);
    }
  });

  document.getElementById('btnPrev').addEventListener('click', function () {
    goToScene(state.idx - 1, false);
    state.playing = false;
    btnPlay.textContent = '▶ 강의 재생';
  });

  document.getElementById('btnNext').addEventListener('click', function () {
    goToScene(state.idx + 1, false);
    state.playing = false;
    btnPlay.textContent = '▶ 강의 재생';
  });

  btnVoice.addEventListener('click', function () {
    state.voiceOn = !state.voiceOn;
    btnVoice.textContent = state.voiceOn ? '🔊 음성 ON' : '🔇 음성 OFF';
    if (!state.voiceOn) stopSpeech();
  });

  goToScene(0, false);
})();
