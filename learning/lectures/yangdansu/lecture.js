(function () {
  'use strict';

  var VER = '4';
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

  var boardPill = document.getElementById('boardPill');
  var conceptLabel = document.getElementById('conceptLabel');
  var conceptTitle = document.getElementById('conceptTitle');
  var speakBadge = document.getElementById('speakBadge');
  var subtitleText = document.getElementById('subtitleText');
  var quizBanner = document.getElementById('quizBanner');
  var btnPlay = document.getElementById('btnPlay');
  var btnVoice = document.getElementById('btnVoice');
  var sceneTabs = document.getElementById('sceneTabs');

  // 4 pixel-locked 3D classroom poses + 3 feathered real-3D face patches
  var POSES = {};
  ['greet', 'point', 'keypoint', 'praise'].forEach(function (k) {
    var im = new Image();
    im.src = 'images/pose_' + k + '.jpg?v=' + VER;
    POSES[k] = im;
  });

  var PATCHES = {};
  ['mouth_mid', 'mouth_wide', 'eyes_blink'].forEach(function (k) {
    var im = new Image();
    im.src = 'images/patch_' + k + '.png?v=' + VER;
    PATCHES[k] = im;
  });

  var FACE_RECT = {
    mouth: { x: 364, y: 186, w: 162, h: 110 },
    eyes:  { x: 362, y: 113, w: 157, h: 100 },
  };

  // Precomputed 30fps MP3 amplitude envelopes for 100%-reliable lip-sync on every syllable
  var envData = null;
  fetch('audio/envelopes.json?v=' + VER)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && d.clips) envData = d; })
    .catch(function () {});

  var SCENES = [
    {
      label: '1. 인사',
      pose: 'greet',
      poseCues: [
        { atSec: 0, pose: 'greet' },
        { atSec: 3.3, pose: 'point' },
      ],
      pill: '오늘의 주제 · 양단수',
      conceptLabel: '핵심 원리',
      conceptTitle: '한 수로 두 곳을 단수 = 양단수',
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
      pose: 'point',
      pill: '백돌 활로 각 2곳 · 공통 급소',
      conceptLabel: '관찰 포인트',
      conceptTitle: '활로가 겹치는 가운데 급소 찾기',
      audio: 'audio/scene_02.mp3',
      text: '바둑판을 가까이 볼까요? 왼쪽 백돌과 오른쪽 백돌 모두 <strong>활로가 딱 두 개씩</strong> 남아 있고, 가운데 자리가 서로 겹쳐 있어요!',
      cam: { x: 4, y: 3.2, zoom: 1.30 },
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
      pose: 'point',
      poseCues: [
        { atSec: 0, pose: 'point' },
        { atSec: 6.2, pose: 'keypoint' },
      ],
      pill: '남은 활로 1곳 × 2 · 양단수!',
      conceptLabel: '핵심 원리',
      conceptTitle: '한 수로 두 곳 동시 단수!',
      audio: 'audio/scene_03.mp3',
      text: '이때 흑이 가운데 별표 자리에 딱 두면, <strong>왼쪽 백돌도 단수, 오른쪽 백돌도 단수!</strong> 이게 바로 양단수예요!',
      cam: { x: 4, y: 3.2, zoom: 1.34 },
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
      pose: 'point',
      pill: '한쪽 도망 → 반대쪽 따냄!',
      conceptLabel: '양단수의 위력',
      conceptTitle: '두 돌을 모두 살릴 수는 없어요',
      audio: 'audio/scene_04.mp3',
      text: '백이 왼쪽 돌을 살리려고 도망치면, 흑은 바로 <strong>오른쪽 백돌을 쏙 따낼 수 있어요!</strong> 둘 다 살릴 수는 없답니다.',
      cam: { x: 4, y: 3.3, zoom: 1.28 },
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
      pose: 'keypoint',
      pill: '핵심 정리 · 양단수 완성',
      conceptLabel: '오늘 배운 공식',
      conceptTitle: '공유 활로 급소 = 양단수',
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
      pose: 'point',
      pill: '실전 확인 · 직접 눌러 보기',
      conceptLabel: '미니 퀴즈',
      conceptTitle: '어디에 두면 양단수가 될까요?',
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

  // Audio player + optional Web Audio analyser fallback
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
    currentAudioKey: '',
    timerId: null,
    quizSolved: false,
    wrongMark: null,
    sceneStartMs: performance.now(),
    poseKey: 'greet',
    prevPoseKey: 'greet',
    poseBlend: 1,
    camX: 4,
    camY: 4,
    camZoom: 1,
    mouthLevel: 0,
    nextBlinkMs: performance.now() + 2600,
    blinkStartMs: -1,
    particles: [],
  };

  function setPose(nextPose) {
    if (!POSES[nextPose] || nextPose === state.poseKey) return;
    state.prevPoseKey = state.poseKey;
    state.poseKey = nextPose;
    state.poseBlend = 0;
  }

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
    audioEl.onerror = null;
    state.isSpeaking = false;
    state.currentAudioKey = '';
    speakBadge.hidden = true;
  }

  function playVoiceFile(url, onDone) {
    if (!state.voiceOn || !url) {
      if (onDone) onDone(false);
      return;
    }
    ensureAudioGraph();
    audioEl.pause();
    audioEl.src = url + '?v=' + VER;
    audioEl.currentTime = 0;
    state.currentAudioKey = url;
    state.isSpeaking = true;
    speakBadge.hidden = false;
    audioEl.onended = function () {
      state.isSpeaking = false;
      state.currentAudioKey = '';
      speakBadge.hidden = true;
      if (onDone) onDone(true);
    };
    audioEl.onerror = function () {
      state.isSpeaking = false;
      state.currentAudioKey = '';
      speakBadge.hidden = true;
      if (onDone) onDone(false);
    };
    var pr = audioEl.play();
    if (pr && pr.catch) {
      pr.catch(function () {
        state.isSpeaking = false;
        state.currentAudioKey = '';
        speakBadge.hidden = true;
        if (onDone) onDone(false);
      });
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
    boardPill.textContent = sc.pill;
    conceptLabel.textContent = sc.conceptLabel;
    conceptTitle.textContent = sc.conceptTitle;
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

  function sampleSpeechLevel(now) {
    if (!state.isSpeaking) return 0;

    // 1. Primary: precomputed 30fps MP3 waveform envelope synced to audioEl.currentTime
    if (envData && state.currentAudioKey && envData.clips[state.currentAudioKey] && !audioEl.paused && !audioEl.ended) {
      var arr = envData.clips[state.currentAudioKey];
      var fpos = audioEl.currentTime * (envData.fps || 30);
      var i0 = Math.floor(fpos);
      if (i0 >= 0 && i0 < arr.length) {
        var i1 = Math.min(arr.length - 1, i0 + 1);
        var frac = fpos - i0;
        return arr[i0] * (1 - frac) + arr[i1] * frac;
      }
    }

    // 2. Fallback: real-time Web Audio RMS
    if (analyser && freqBuf && !audioEl.paused && !audioEl.ended) {
      analyser.getByteTimeDomainData(freqBuf);
      var sum = 0;
      for (var i = 0; i < freqBuf.length; i++) {
        var v = (freqBuf[i] - 128) / 128;
        sum += v * v;
      }
      var rms = Math.sqrt(sum / freqBuf.length);
      return Math.min(1, Math.max(0, (rms - 0.006) * 11.5));
    }

    // 3. Fallback when voice is off (simulated speech cadence)
    var s1 = Math.sin(now * 0.019) * 0.5 + 0.5;
    var s2 = Math.sin(now * 0.011 + 1.3) * 0.5 + 0.5;
    return s1 * s2 * 0.92;
  }

  // Pixel-locked 4-pose crossfade + continuous real-3D lip-sync & blinking on ALL poses
  function renderTeacher(now) {
    tCtx.clearRect(0, 0, TW, TH);

    // 1. Timed mid-scene pose cues (e.g., wave hello -> point at Go board)
    var sc = SCENES[state.idx];
    if (sc && sc.poseCues && !state.quizSolved && state.isSpeaking) {
      var tSec = (!audioEl.paused && state.currentAudioKey)
        ? audioEl.currentTime
        : (now - state.sceneStartMs) / 1000;
      var desiredPose = sc.pose;
      for (var ci = 0; ci < sc.poseCues.length; ci++) {
        if (tSec >= sc.poseCues[ci].atSec) {
          desiredPose = sc.poseCues[ci].pose;
        }
      }
      setPose(desiredPose);
    }

    // 2. Smooth hand-pose crossfade (face & background stay 100% locked!)
    if (state.poseBlend < 1) {
      state.poseBlend = Math.min(1, state.poseBlend + 0.09);
    }

    var prevImg = POSES[state.prevPoseKey] || POSES.point;
    var currImg = POSES[state.poseKey] || POSES.point;

    if (state.poseBlend < 0.99 && prevImg && prevImg.complete) {
      tCtx.globalAlpha = 1;
      tCtx.drawImage(prevImg, 0, 0, TW, TH);
    }
    if (currImg && currImg.complete) {
      tCtx.globalAlpha = state.poseBlend < 0.99 ? state.poseBlend : 1;
      tCtx.drawImage(currImg, 0, 0, TW, TH);
    }
    tCtx.globalAlpha = 1;

    // 3. Continuous 3D lip-sync overlay on TOP of whichever pose is active!
    var targetLevel = sampleSpeechLevel(now);
    var ease = targetLevel > state.mouthLevel ? 0.52 : 0.36;
    state.mouthLevel += (targetLevel - state.mouthLevel) * ease;
    if (state.mouthLevel < 0.01) state.mouthLevel = 0;

    var mr = FACE_RECT.mouth;
    if (state.mouthLevel > 0.06 && PATCHES.mouth_mid && PATCHES.mouth_mid.complete) {
      var midAlpha = Math.min(1, (state.mouthLevel - 0.06) / 0.34);
      tCtx.globalAlpha = midAlpha;
      tCtx.drawImage(PATCHES.mouth_mid, mr.x, mr.y, mr.w, mr.h);
    }
    if (state.mouthLevel > 0.44 && PATCHES.mouth_wide && PATCHES.mouth_wide.complete) {
      var wideAlpha = Math.min(1, (state.mouthLevel - 0.44) / 0.42);
      tCtx.globalAlpha = wideAlpha;
      tCtx.drawImage(PATCHES.mouth_wide, mr.x, mr.y, mr.w, mr.h);
    }
    tCtx.globalAlpha = 1;

    // 4. Natural periodic eye blink overlay on TOP of ALL poses
    if (now >= state.nextBlinkMs && state.blinkStartMs < 0) {
      state.blinkStartMs = now;
    }
    if (state.blinkStartMs >= 0) {
      var dt = now - state.blinkStartMs;
      var BLINK_DUR = 165;
      if (dt >= BLINK_DUR) {
        state.blinkStartMs = -1;
        state.nextBlinkMs = now + 2600 + Math.random() * 2600;
      } else if (PATCHES.eyes_blink && PATCHES.eyes_blink.complete) {
        var blinkAlpha = Math.sin((dt / BLINK_DUR) * Math.PI);
        var er = FACE_RECT.eyes;
        tCtx.globalAlpha = Math.min(1, blinkAlpha * 1.25);
        tCtx.drawImage(PATCHES.eyes_blink, er.x, er.y, er.w, er.h);
        tCtx.globalAlpha = 1;
      }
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

  function renderBoard(now) {
    var sc = SCENES[state.idx];
    var elapsed = (now - state.sceneStartMs) / 1000;

    var targetCam = sc.cam || { x: 4, y: 4, zoom: 1 };
    state.camX += (targetCam.x - state.camX) * 0.08;
    state.camY += (targetCam.y - state.camY) * 0.08;
    state.camZoom += (targetCam.zoom - state.camZoom) * 0.08;

    bCtx.clearRect(0, 0, BSIZE, BSIZE);
    bCtx.save();

    var focusPx = PAD + state.camX * CELL;
    var focusPy = PAD + state.camY * CELL;
    bCtx.translate(BSIZE / 2, BSIZE / 2);
    bCtx.scale(state.camZoom, state.camZoom);
    bCtx.translate(-focusPx, -focusPy);

    // Subtle wood-grain board background
    bCtx.fillStyle = '#e8c582';
    bCtx.fillRect(-200, -200, BSIZE + 400, BSIZE + 400);
    bCtx.strokeStyle = 'rgba(130, 84, 30, 0.07)';
    bCtx.lineWidth = 2;
    for (var gx = -180; gx < BSIZE + 200; gx += 12) {
      bCtx.beginPath();
      bCtx.moveTo(gx, -200);
      bCtx.lineTo(gx, BSIZE + 200);
      bCtx.stroke();
    }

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

      var shakeX = atariSet[s.x + ',' + s.y] ? Math.sin(now * 0.025) * 1.8 : 0;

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

    var arrowProg = Math.min(1, Math.max(0, (elapsed - 0.55) / 0.45));
    (sc.arrows || []).forEach(function (ar) {
      if (arrowProg > 0) {
        drawArrow(bCtx, PAD + ar.from[0] * CELL, PAD + ar.from[1] * CELL, PAD + ar.to[0] * CELL, PAD + ar.to[1] * CELL, arrowProg);
      }
    });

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
        bCtx.fillStyle = '#134a39';
        bCtx.fillRect(mx - 26, my + 18, 52, 22);
        bCtx.fillStyle = '#fde047';
        bCtx.font = 'bold 13px Malgun Gothic, sans-serif';
        bCtx.textAlign = 'center';
        bCtx.textBaseline = 'middle';
        bCtx.fillText(m.label || '따냄!', mx, my + 29);
      }
    });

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
      boardPill.textContent = '정답! 완벽한 양단수!';
      conceptLabel.textContent = '참 잘했어요!';
      conceptTitle.textContent = '양단수 마스터 완료 🎉';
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
