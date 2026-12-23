(function () {
  'use strict';

  var GRID = 9;
  var tCanvas = document.getElementById('teacherCanvas');
  var tCtx = tCanvas.getContext('2d');
  var TW = tCanvas.width;
  var TH = tCanvas.height;

  var bCanvas = document.getElementById('lecBoard');
  var bCtx = bCanvas.getContext('2d');
  var BSIZE = bCanvas.width;
  var PAD = 58;
  var CELL = (BSIZE - PAD * 2) / (GRID - 1);

  var speakBadge = document.getElementById('speakBadge');
  var stepPill = document.getElementById('stepPill');
  var subtitleText = document.getElementById('subtitleText');
  var quizBanner = document.getElementById('quizBanner');
  var btnPlay = document.getElementById('btnPlay');
  var btnVoice = document.getElementById('btnVoice');
  var sceneTabs = document.getElementById('sceneTabs');

  // Preload teacher pose images
  var poseImgs = {};
  ['explain', 'praise'].forEach(function (k) {
    var im = new Image();
    im.src = 'images/teacher_' + k + '.jpg';
    poseImgs[k] = im;
  });

  // Exact face landmark coordinates (fraction of 16:9 image) measured on teacher_explain.jpg
  var FACE = {
    leftEye:  { x: 0.353, y: 0.260, rx: 0.022, ry: 0.024 },
    rightEye: { x: 0.413, y: 0.256, rx: 0.022, ry: 0.024 },
    mouth:    { x: 0.384, y: 0.341, rx: 0.021, ry: 0.017 },
  };

  var SCENES = [
    {
      label: '1. 인사',
      pose: 'explain',
      audio: 'audio/scene_01.mp3',
      text: '안녕하세요! JH 바둑스쿨 선생님이에요. 오늘은 한 수로 두 곳을 동시에 공격하는 멋진 기술, <strong>양단수</strong>를 배워볼 거예요!',
      cam: { x: 4, y: 4, zoom: 1.0 },
      stones: [
        { x: 3, y: 3, c: 'W' }, { x: 5, y: 3, c: 'W' },
        { x: 2, y: 3, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 6, y: 3, c: 'B' }, { x: 5, y: 2, c: 'B' },
      ],
      marks: [],
      arrows: [],
      duration: 6000,
    },
    {
      label: '2. 활로 확인',
      pose: 'explain',
      audio: 'audio/scene_02.mp3',
      text: '바둑판을 가까이 볼까요? 왼쪽 백돌과 오른쪽 백돌 모두 <strong>활로가 딱 두 개씩</strong> 남아 있고, 가운데 자리가 서로 겹쳐 있어요!',
      cam: { x: 4, y: 3.2, zoom: 1.32 },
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
      arrows: [],
      duration: 6200,
    },
    {
      label: '3. 양단수 공격!',
      pose: 'explain',
      audio: 'audio/scene_03.mp3',
      text: '이때 흑이 가운데 별표 자리에 딱 두면, <strong>왼쪽 백돌도 단수, 오른쪽 백돌도 단수!</strong> 이게 바로 양단수예요!',
      cam: { x: 4, y: 3.2, zoom: 1.35 },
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
      arrows: [
        { from: [4, 3], to: [3.2, 3] },
        { from: [4, 3], to: [4.8, 3] },
      ],
      playStoneSfx: true,
      duration: 6400,
    },
    {
      label: '4. 백의 선택과 따내기',
      pose: 'explain',
      audio: 'audio/scene_04.mp3',
      text: '백이 왼쪽 돌을 살리려고 도망치면, 흑은 바로 <strong>오른쪽 백돌을 쏙 따낼 수 있어요!</strong> 둘 다 살릴 수는 없답니다.',
      cam: { x: 4, y: 3.3, zoom: 1.30 },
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
      arrows: [],
      burstAt: { x: 5, y: 3 },
      playStoneSfx: true,
      duration: 6200,
    },
    {
      label: '5. 핵심 정리',
      pose: 'praise',
      audio: 'audio/scene_05.mp3',
      text: '기억하세요! 상대의 두 돌이 <strong>활로를 공유하는 급소</strong>를 찾으면, 한 수로 양쪽을 동시에 단수 치는 양단수가 완성돼요!',
      cam: { x: 4, y: 3.4, zoom: 1.18 },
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
      arrows: [
        { from: [4, 3], to: [3.2, 3] },
        { from: [4, 3], to: [4.8, 3] },
      ],
      duration: 6000,
    },
    {
      label: '6. 실전 퀴즈',
      pose: 'explain',
      audio: 'audio/scene_06.mp3',
      text: '자, 이제 직접 해볼까요? 위와 아래 백돌 두 개를 동시에 <strong>양단수 치는 자리</strong>를 바둑판에서 눌러 보세요!',
      cam: { x: 4, y: 3.2, zoom: 1.18 },
      quiz: { answerX: 4, answerY: 3 },
      stones: [
        { x: 4, y: 2, c: 'W' }, { x: 4, y: 4, c: 'W' },
        { x: 4, y: 1, c: 'B' }, { x: 3, y: 2, c: 'B' },
        { x: 4, y: 5, c: 'B' }, { x: 3, y: 4, c: 'B' },
      ],
      marks: [],
      arrows: [],
      duration: 0,
    },
  ];

  // Audio player + Web Audio analyser for real-time lip-sync
  var audioEl = new Audio();
  audioEl.crossOrigin = 'anonymous';
  var audioCtx = null;
  var analyser = null;
  var freqBuf = null;
  var mediaConnected = false;

  function ensureAudioGraph() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!mediaConnected) {
      try {
        var src = audioCtx.createMediaElementSource(audioEl);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        freqBuf = new Uint8Array(analyser.frequencyBinCount);
        src.connect(analyser);
        analyser.connect(audioCtx.destination);
        mediaConnected = true;
      } catch (e) {}
    }
  }

  function playStoneSound() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var now = audioCtx.currentTime;
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.055);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  function playChime() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    [523, 659, 784].forEach(function (f, i) {
      var now = audioCtx.currentTime + i * 0.1;
      var osc = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    });
  }

  var state = {
    idx: 0,
    playing: false,
    voiceOn: true,
    isSpeaking: false,
    timerId: null,
    quizSolved: false,
    wrongMark: null,
    sceneStartMs: performance.now(),
    poseKey: 'explain',
    prevPoseKey: 'explain',
    poseBlend: 1,
    // Camera smooth state
    camX: 4,
    camY: 4,
    camZoom: 1,
    // Teacher animation state
    mouthOpen: 0,
    nextBlinkMs: performance.now() + 2600,
    blinkStartMs: -1,
    // Capture burst particles
    particles: [],
  };

  function spawnBurst(gx, gy) {
    state.particles = [];
    var cx = PAD + gx * CELL;
    var cy = PAD + gy * CELL;
    for (var i = 0; i < 20; i++) {
      var ang = (Math.PI * 2 * i) / 20 + Math.random() * 0.2;
      var spd = 2.2 + Math.random() * 3.8;
      state.particles.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 4 + Math.random() * 5,
        life: 1.0,
        color: i % 3 === 0 ? '#fde047' : '#ffffff',
      });
    }
  }

  function stopAudio() {
    clearTimeout(state.timerId);
    audioEl.pause();
    audioEl.onended = null;
    state.isSpeaking = false;
    speakBadge.hidden = true;
  }

  function playVoiceFile(url, onDone) {
    if (!state.voiceOn || !url) {
      if (onDone) onDone(false);
      return;
    }
    ensureAudioGraph();
    audioEl.pause();
    audioEl.src = url;
    audioEl.currentTime = 0;
    state.isSpeaking = true;
    speakBadge.hidden = false;
    audioEl.onended = function () {
      state.isSpeaking = false;
      speakBadge.hidden = true;
      if (onDone) onDone(true);
    };
    audioEl.onerror = function () {
      state.isSpeaking = false;
      speakBadge.hidden = true;
      if (onDone) onDone(false);
    };
    var pr = audioEl.play();
    if (pr && pr.catch) {
      pr.catch(function () {
        state.isSpeaking = false;
        speakBadge.hidden = true;
        if (onDone) onDone(false);
      });
    }
  }

  function setPose(newPose) {
    if (state.poseKey !== newPose) {
      state.prevPoseKey = state.poseKey;
      state.poseKey = newPose;
      state.poseBlend = 0;
    }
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

  function goToScene(index, autoContinue) {
    stopAudio();
    state.idx = Math.max(0, Math.min(SCENES.length - 1, index));
    state.quizSolved = false;
    state.wrongMark = null;
    state.sceneStartMs = performance.now();

    var sc = SCENES[state.idx];
    setPose(sc.pose);
    stepPill.textContent = '장면 ' + (state.idx + 1) + ' / ' + SCENES.length + ' · ' + sc.label;
    subtitleText.innerHTML = sc.text;
    quizBanner.hidden = !sc.quiz;
    bCanvas.classList.toggle('quiz-active', !!sc.quiz);

    if (sc.playStoneSfx) setTimeout(playStoneSound, 220);
    if (sc.burstAt) setTimeout(function () { spawnBurst(sc.burstAt.x, sc.burstAt.y); }, 320);

    buildTabs();

    if (autoContinue) {
      state.playing = true;
      btnPlay.textContent = '⏸ 일시정지';
      var advance = function () {
        if (!state.playing) return;
        if (state.idx < SCENES.length - 1) {
          state.timerId = setTimeout(function () {
            goToScene(state.idx + 1, true);
          }, 700);
        } else {
          state.playing = false;
          btnPlay.textContent = '▶ 다시 재생';
        }
      };

      if (state.voiceOn && sc.audio) {
        playVoiceFile(sc.audio, function (ok) {
          if (ok) {
            if (!sc.quiz) advance();
          } else if (!sc.quiz && sc.duration > 0) {
            state.isSpeaking = true;
            speakBadge.hidden = false;
            state.timerId = setTimeout(function () {
              state.isSpeaking = false;
              speakBadge.hidden = true;
              advance();
            }, sc.duration);
          }
        });
      } else if (!sc.quiz && sc.duration > 0) {
        state.isSpeaking = true;
        speakBadge.hidden = false;
        state.timerId = setTimeout(function () {
          state.isSpeaking = false;
          speakBadge.hidden = true;
          advance();
        }, sc.duration);
      }
    }
  }

  // Real-time lip-sync + natural eye-blink rendering on Teacher Canvas (60fps)
  function renderTeacher(now) {
    tCtx.clearRect(0, 0, TW, TH);

    // Pose crossfade
    if (state.poseBlend < 1) {
      state.poseBlend = Math.min(1, state.poseBlend + 0.08);
    }
    var prevIm = poseImgs[state.prevPoseKey];
    var currIm = poseImgs[state.poseKey];

    if (prevIm && prevIm.complete && state.poseBlend < 1) {
      tCtx.globalAlpha = 1;
      tCtx.drawImage(prevIm, 0, 0, TW, TH);
      tCtx.globalAlpha = state.poseBlend;
    } else {
      tCtx.globalAlpha = 1;
    }
    if (currIm && currIm.complete) {
      tCtx.drawImage(currIm, 0, 0, TW, TH);
    }
    tCtx.globalAlpha = 1;

    // 1. Compute live mouth openness from Web Audio analyser (or smooth speech cadence fallback)
    var targetOpen = 0;
    if (state.isSpeaking) {
      if (analyser && freqBuf && !audioEl.paused) {
        analyser.getByteTimeDomainData(freqBuf);
        var sum = 0;
        for (var i = 0; i < freqBuf.length; i++) {
          var v = (freqBuf[i] - 128) / 128;
          sum += v * v;
        }
        var rms = Math.sqrt(sum / freqBuf.length);
        targetOpen = Math.min(1, Math.max(0, (rms - 0.015) * 7.5));
      } else {
        targetOpen = Math.max(0, Math.sin(now * 0.018) * 0.5 + 0.45);
      }
    }
    state.mouthOpen += (targetOpen - state.mouthOpen) * 0.38;

    // Draw animated mouth (only when pose is stable)
    if (state.poseBlend >= 0.95) {
      var mx = FACE.mouth.x * TW;
      var my = FACE.mouth.y * TH;
      var mrx = FACE.mouth.rx * TW;
      var mry = FACE.mouth.ry * TH;

      // Soft skin cover over static original mouth
      var skinGrad = tCtx.createRadialGradient(mx, my, 2, mx, my, mrx * 1.45);
      skinGrad.addColorStop(0, '#f3c6a7');
      skinGrad.addColorStop(0.7, '#f1c3a3');
      skinGrad.addColorStop(1, 'rgba(241, 195, 163, 0)');
      tCtx.fillStyle = skinGrad;
      tCtx.beginPath();
      tCtx.ellipse(mx, my + 1, mrx * 1.45, mry * 1.45, 0, 0, Math.PI * 2);
      tCtx.fill();

      var openH = mry * (0.12 + state.mouthOpen * 0.95);
      if (state.mouthOpen < 0.09) {
        // Gentle closed smiling lips
        tCtx.strokeStyle = '#c46c5c';
        tCtx.lineWidth = 2.6;
        tCtx.lineCap = 'round';
        tCtx.beginPath();
        tCtx.moveTo(mx - mrx * 0.82, my - 1);
        tCtx.quadraticCurveTo(mx, my + 5, mx + mrx * 0.82, my - 1);
        tCtx.stroke();
      } else {
        // Open talking mouth synced to audio volume
        tCtx.save();
        tCtx.beginPath();
        tCtx.moveTo(mx - mrx * 0.85, my - 2);
        tCtx.quadraticCurveTo(mx, my - 4, mx + mrx * 0.85, my - 2);
        tCtx.quadraticCurveTo(mx, my + openH * 1.45, mx - mrx * 0.85, my - 2);
        tCtx.closePath();
        tCtx.fillStyle = '#5c1e1a';
        tCtx.fill();

        // Subtle tongue when wider open
        if (state.mouthOpen > 0.35) {
          tCtx.clip();
          tCtx.fillStyle = '#c96256';
          tCtx.beginPath();
          tCtx.ellipse(mx, my + openH * 0.85, mrx * 0.55, openH * 0.55, 0, 0, Math.PI * 2);
          tCtx.fill();
        }
        tCtx.restore();

        // Lip outline
        tCtx.strokeStyle = '#d17868';
        tCtx.lineWidth = 2.2;
        tCtx.beginPath();
        tCtx.moveTo(mx - mrx * 0.85, my - 2);
        tCtx.quadraticCurveTo(mx, my - 4, mx + mrx * 0.85, my - 2);
        tCtx.quadraticCurveTo(mx, my + openH * 1.45, mx - mrx * 0.85, my - 2);
        tCtx.stroke();
      }
    }

    // 2. Natural periodic eye blink (every 2.6s ~ 4.8s, 150ms duration)
    if (now >= state.nextBlinkMs && state.blinkStartMs < 0) {
      state.blinkStartMs = now;
    }
    var blinkAmt = 0;
    if (state.blinkStartMs >= 0) {
      var bt = (now - state.blinkStartMs) / 150;
      if (bt >= 1) {
        state.blinkStartMs = -1;
        state.nextBlinkMs = now + 2600 + Math.random() * 2400;
      } else {
        blinkAmt = Math.sin(bt * Math.PI);
      }
    }

    if (blinkAmt > 0.05 && state.poseBlend >= 0.95) {
      [FACE.leftEye, FACE.rightEye].forEach(function (eye) {
        var ex = eye.x * TW;
        var ey = eye.y * TH;
        var erx = eye.rx * TW;
        var ery = eye.ry * TH;
        var lidBottom = (ey - ery) + (ery * 2.05) * blinkAmt;

        tCtx.save();
        tCtx.beginPath();
        tCtx.ellipse(ex, ey, erx * 1.15, ery * 1.08, 0, 0, Math.PI * 2);
        tCtx.clip();

        // Upper eyelid descending smoothly in matching skin tone
        var lidGrad = tCtx.createLinearGradient(ex, ey - ery, ex, lidBottom);
        lidGrad.addColorStop(0, '#f0c3a4');
        lidGrad.addColorStop(1, '#e8b493');
        tCtx.fillStyle = lidGrad;
        tCtx.fillRect(ex - erx * 1.3, ey - ery * 1.2, erx * 2.6, lidBottom - (ey - ery * 1.2));

        // Eyelash curve along closing lid edge
        tCtx.strokeStyle = '#3b2016';
        tCtx.lineWidth = 3;
        tCtx.lineCap = 'round';
        tCtx.beginPath();
        tCtx.moveTo(ex - erx, lidBottom - 2);
        tCtx.quadraticCurveTo(ex, lidBottom + 3 * blinkAmt, ex + erx, lidBottom - 2);
        tCtx.stroke();
        tCtx.restore();
      });
    }
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function drawArrow(ctx, x1, y1, x2, y2, progress) {
    var px = x1 + (x2 - x1) * progress;
    var py = y1 + (y2 - y1) * progress;
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.fillStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(px, py);
    ctx.stroke();

    if (progress > 0.3) {
      var ang = Math.atan2(y2 - y1, x2 - x1);
      var hl = 15;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - hl * Math.cos(ang - 0.5), py - hl * Math.sin(ang - 0.5));
      ctx.lineTo(px - hl * Math.cos(ang + 0.5), py - hl * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 60fps Cinematic Go Board Motion Graphics
  function renderBoard(now) {
    var sc = SCENES[state.idx];
    var elapsed = (now - state.sceneStartMs) / 1000;

    // Smooth camera lerp
    var targetCam = sc.cam || { x: 4, y: 4, zoom: 1 };
    state.camX += (targetCam.x - state.camX) * 0.08;
    state.camY += (targetCam.y - state.camY) * 0.08;
    state.camZoom += (targetCam.zoom - state.camZoom) * 0.08;

    bCtx.clearRect(0, 0, BSIZE, BSIZE);
    bCtx.save();

    // Apply camera transform
    var focusPx = PAD + state.camX * CELL;
    var focusPy = PAD + state.camY * CELL;
    bCtx.translate(BSIZE / 2, BSIZE / 2);
    bCtx.scale(state.camZoom, state.camZoom);
    bCtx.translate(-focusPx, -focusPy);

    // Warm wood board background
    bCtx.fillStyle = '#e7bd73';
    bCtx.fillRect(-200, -200, BSIZE + 400, BSIZE + 400);

    // Grid lines
    bCtx.strokeStyle = '#5c3c14';
    bCtx.lineWidth = 2;
    for (var i = 0; i < GRID; i++) {
      var p = PAD + i * CELL;
      bCtx.beginPath(); bCtx.moveTo(PAD, p); bCtx.lineTo(BSIZE - PAD, p); bCtx.stroke();
      bCtx.beginPath(); bCtx.moveTo(p, PAD); bCtx.lineTo(p, BSIZE - PAD); bCtx.stroke();
    }
    [[2,2],[6,2],[4,4],[2,6],[6,6]].forEach(function (pt) {
      bCtx.beginPath();
      bCtx.arc(PAD + pt[0] * CELL, PAD + pt[1] * CELL, 5.5, 0, Math.PI * 2);
      bCtx.fillStyle = '#5c3c14';
      bCtx.fill();
    });

    // Stones
    var stones = sc.stones.slice();
    if (sc.quiz && state.quizSolved) {
      stones.push({ x: sc.quiz.answerX, y: sc.quiz.answerY, c: 'B', isNew: true });
    }

    var r = CELL * 0.44;
    var atariSet = {};
    sc.marks.forEach(function (m) { if (m.kind === 'atari') atariSet[m.x + ',' + m.y] = true; });
    if (sc.quiz && state.quizSolved) { atariSet['4,2'] = true; atariSet['4,4'] = true; }

    stones.forEach(function (s) {
      var cx = PAD + s.x * CELL;
      var cy = PAD + s.y * CELL;
      var scale = 1;
      var dropY = 0;

      if (s.isNew) {
        var t = Math.min(1, Math.max(0, (elapsed - 0.15) / 0.35));
        if (t <= 0) return;
        scale = easeOutBack(t);
        dropY = (1 - t) * -28;

        // Expanding golden ripple wave upon landing
        if (elapsed > 0.32 && elapsed < 1.2) {
          var rt = (elapsed - 0.32) / 0.88;
          bCtx.save();
          bCtx.strokeStyle = 'rgba(253, 224, 71, ' + (1 - rt).toFixed(2) + ')';
          bCtx.lineWidth = 4 * (1 - rt) + 1;
          bCtx.beginPath();
          bCtx.arc(cx, cy, r + rt * CELL * 0.9, 0, Math.PI * 2);
          bCtx.stroke();
          bCtx.restore();
        }
      }

      // Subtle warning shake for stones in Atari
      var shakeX = 0;
      if (atariSet[s.x + ',' + s.y]) {
        shakeX = Math.sin(now * 0.025) * 1.8;
      }

      bCtx.save();
      bCtx.translate(cx + shakeX, cy + dropY);
      bCtx.scale(scale, scale);
      bCtx.shadowColor = 'rgba(0,0,0,0.36)';
      bCtx.shadowBlur = 9;
      bCtx.shadowOffsetY = 3;
      var grad = bCtx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      if (s.c === 'B') {
        grad.addColorStop(0, '#555');
        grad.addColorStop(0.5, '#1e1e1e');
        grad.addColorStop(1, '#050505');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.7, '#eef2f6');
        grad.addColorStop(1, '#cbd5e1');
      }
      bCtx.beginPath();
      bCtx.arc(0, 0, r, 0, Math.PI * 2);
      bCtx.fillStyle = grad;
      bCtx.fill();

      if (s.isNew) {
        bCtx.strokeStyle = '#fde047';
        bCtx.lineWidth = 3.5;
        bCtx.beginPath();
        bCtx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        bCtx.stroke();
      }
      bCtx.restore();
    });

    // Animated arrows
    var arrowProg = Math.min(1, Math.max(0, (elapsed - 0.55) / 0.45));
    (sc.arrows || []).forEach(function (ar) {
      if (arrowProg > 0) {
        drawArrow(bCtx, PAD + ar.from[0] * CELL, PAD + ar.from[1] * CELL, PAD + ar.to[0] * CELL, PAD + ar.to[1] * CELL, arrowProg);
      }
    });

    // Marks
    var marks = sc.marks.slice();
    if (sc.quiz && state.quizSolved) {
      marks.push({ x: 4, y: 2, kind: 'atari', label: '단수!' });
      marks.push({ x: 4, y: 4, kind: 'atari', label: '단수!' });
    }

    var pulse = 1 + Math.sin(now * 0.008) * 0.12;
    marks.forEach(function (m) {
      var mx = PAD + m.x * CELL;
      var my = PAD + m.y * CELL;
      if (m.kind === 'lib') {
        bCtx.fillStyle = 'rgba(16, 185, 129, 0.88)';
        bCtx.beginPath();
        bCtx.arc(mx, my, 11 * pulse, 0, Math.PI * 2);
        bCtx.fill();
      } else if (m.kind === 'target') {
        bCtx.fillStyle = '#ef4444';
        bCtx.beginPath();
        bCtx.arc(mx, my, 19 * pulse, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.fillStyle = '#fff';
        bCtx.font = 'bold 22px Malgun Gothic, sans-serif';
        bCtx.textAlign = 'center';
        bCtx.textBaseline = 'middle';
        bCtx.fillText(m.label || '★', mx, my + 1);
      } else if (m.kind === 'atari') {
        bCtx.strokeStyle = '#ef4444';
        bCtx.lineWidth = 4;
        bCtx.beginPath();
        bCtx.arc(mx, my, (r + 5) * (1 + Math.sin(now * 0.01) * 0.04), 0, Math.PI * 2);
        bCtx.stroke();
        bCtx.fillStyle = '#dc2626';
        bCtx.fillRect(mx - 26, my - r - 28, 52, 22);
        bCtx.fillStyle = '#fff';
        bCtx.font = 'bold 13px Malgun Gothic, sans-serif';
        bCtx.textAlign = 'center';
        bCtx.textBaseline = 'middle';
        bCtx.fillText(m.label || '단수', mx, my - r - 17);
      } else if (m.kind === 'captured') {
        bCtx.strokeStyle = '#ef4444';
        bCtx.lineWidth = 4;
        bCtx.beginPath();
        bCtx.moveTo(mx - 15, my - 15); bCtx.lineTo(mx + 15, my + 15);
        bCtx.moveTo(mx + 15, my - 15); bCtx.lineTo(mx - 15, my + 15);
        bCtx.stroke();
        bCtx.fillStyle = '#133c2e';
        bCtx.fillRect(mx - 26, my + 18, 52, 22);
        bCtx.fillStyle = '#fde047';
        bCtx.font = 'bold 13px Malgun Gothic, sans-serif';
        bCtx.textAlign = 'center';
        bCtx.textBaseline = 'middle';
        bCtx.fillText(m.label || '따냄!', mx, my + 29);
      }
    });

    // Capture burst particles
    for (var pi = state.particles.length - 1; pi >= 0; pi--) {
      var pt = state.particles[pi];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.life -= 0.025;
      if (pt.life <= 0) {
        state.particles.splice(pi, 1);
        continue;
      }
      bCtx.save();
      bCtx.globalAlpha = pt.life;
      bCtx.fillStyle = pt.color;
      bCtx.beginPath();
      bCtx.arc(pt.x, pt.y, pt.r * pt.life, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }

    if (state.wrongMark) {
      var wx = PAD + state.wrongMark.x * CELL;
      var wy = PAD + state.wrongMark.y * CELL;
      bCtx.strokeStyle = '#f97316';
      bCtx.lineWidth = 4;
      bCtx.beginPath();
      bCtx.moveTo(wx - 12, wy - 12); bCtx.lineTo(wx + 12, wy + 12);
      bCtx.moveTo(wx + 12, wy - 12); bCtx.lineTo(wx - 12, wy + 12);
      bCtx.stroke();
    }

    bCtx.restore();
  }

  function tick(now) {
    renderTeacher(now);
    renderBoard(now);
    requestAnimationFrame(tick);
  }

  // Interactive Quiz click (accounting for active camera zoom/pan!)
  bCanvas.addEventListener('click', function (e) {
    var sc = SCENES[state.idx];
    if (!sc.quiz || state.quizSolved) return;
    var r = bCanvas.getBoundingClientRect();
    var sx = (e.clientX - r.left) * (BSIZE / r.width);
    var sy = (e.clientY - r.top) * (BSIZE / r.height);
    var focusPx = PAD + state.camX * CELL;
    var focusPy = PAD + state.camY * CELL;
    var bx = (sx - BSIZE / 2) / state.camZoom + focusPx;
    var by = (sy - BSIZE / 2) / state.camZoom + focusPy;
    var gx = Math.round((bx - PAD) / CELL);
    var gy = Math.round((by - PAD) / CELL);
    if (gx < 0 || gx >= GRID || gy < 0 || gy >= GRID) return;

    if (gx === sc.quiz.answerX && gy === sc.quiz.answerY) {
      state.quizSolved = true;
      state.wrongMark = null;
      state.sceneStartMs = performance.now();
      setPose('praise');
      quizBanner.hidden = true;
      subtitleText.innerHTML = '<strong>정답이에요! 정말 잘했어요!</strong> 위와 아래 백돌이 동시에 단수가 되는 완벽한 양단수예요!';
      playChime();
      playVoiceFile('audio/quiz_ok.mp3');
    } else {
      state.wrongMark = { x: gx, y: gy };
      subtitleText.innerHTML = '아쉬워요! 위쪽 백돌과 아래쪽 백돌 사이의 <strong>겹치는 활로</strong>를 눌러 보세요!';
      playStoneSound();
    }
  });

  btnPlay.addEventListener('click', function () {
    if (state.playing) {
      state.playing = false;
      stopAudio();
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
    btnVoice.textContent = state.voiceOn ? '🔊 성우 음성 ON' : '🔇 음성 OFF';
    if (!state.voiceOn) stopAudio();
  });

  goToScene(0, false);
  requestAnimationFrame(tick);
})();
