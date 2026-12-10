// ===================================================
// 정밀 바둑 규칙 코어 엔진 (BFS 기반 활로, 따냄, 착수금지)
// ===================================================

class BadukEngine {
  constructor(size = 9) {
    this.size = size;
    this.reset();
  }

  setSize(newSize) {
    this.size = newSize;
    this.initialStones = [];
    this.reset();
  }

  setInitialStones(stones = []) {
    this.initialStones = stones ? stones.map(s => ({ x: s.x, y: s.y, color: s.color })) : [];
    this.reset();
  }

  reset() {
    this.board = Array(this.size).fill(null).map(() => Array(this.size).fill(0));
    this.moves = []; // [{x, y, color, step}] 전체 착수 수순
    this.currentStep = 0; // 현재 수순 포인터
    this.koPoint = null;
    this.blackCaptures = 0;
    this.whiteCaptures = 0;

    // 초기 배치 돌 복원 (문제 풀이 및 놓아보기 시 초기 돌 유지)
    if (this.initialStones && this.initialStones.length > 0) {
      for (const s of this.initialStones) {
        if (s.x >= 0 && s.x < this.size && s.y >= 0 && s.y < this.size) {
          this.board[s.y][s.x] = s.color;
        }
      }
    }
  }

  // 특정 수순(targetStep)으로 판 상태를 정확하게 재구성
  goToStep(targetStep) {
    if (targetStep < 0) targetStep = 0;
    if (targetStep > this.moves.length) targetStep = this.moves.length;

    // 0수부터 targetStep까지 순차 시뮬레이션
    this.board = Array(this.size).fill(null).map(() => Array(this.size).fill(0));
    this.blackCaptures = 0;
    this.whiteCaptures = 0;
    this.koPoint = null;

    if (this.initialStones && this.initialStones.length > 0) {
      for (const s of this.initialStones) {
        if (s.x >= 0 && s.x < this.size && s.y >= 0 && s.y < this.size) {
          this.board[s.y][s.x] = s.color;
        }
      }
    }

    for (let i = 0; i < targetStep; i++) {
      const m = this.moves[i];
      this._applyMove(m.x, m.y, m.color);
    }

    this.currentStep = targetStep;
  }

  // 🌟 특정 좌표의 돌 제거 (놓아보기 / 수순 편집 지원) 🌟
  removeStone(x, y) {
    if (x < 0 || x >= this.size || y < 0 || y >= this.size) return false;
    if (this.board[y][x] === 0) return false;

    // 1. 해당 착수가 moves 수순 기록에 존재하는 경우
    const moveIdx = this.moves.findIndex(m => m.x === x && m.y === y);
    if (moveIdx !== -1) {
      this.moves.splice(moveIdx, 1);
      this.moves.forEach((m, idx) => { m.step = idx + 1; });
      this.goToStep(this.moves.length);
      return true;
    }

    // 2. 초기 배치 돌(initialStones)에 있는 경우
    const initIdx = this.initialStones.findIndex(s => s.x === x && s.y === y);
    if (initIdx !== -1) {
      this.initialStones.splice(initIdx, 1);
    }
    this.board[y][x] = 0;
    return true;
  }

  // 내부 착수 실행 (기록 추가 없이 보드 상태만 변경)
  _applyMove(x, y, color) {
    if (x < 0 || y < 0) return; // 패스(Pass)는 착수 없이 통과
    const oppColor = color === 1 ? 2 : 1;
    this.board[y][x] = color;

    let captured = [];
    const checked = new Set();
    for (const n of this.getNeighbors(x, y)) {
      if (this.board[n.y][n.x] === oppColor) {
        const key = `${n.x},${n.y}`;
        if (!checked.has(key)) {
          const { stones, liberties } = this.getGroupAndLiberties(n.x, n.y);
          stones.forEach(s => checked.add(`${s.x},${s.y}`));
          if (liberties.size === 0) {
            captured = captured.concat(stones);
          }
        }
      }
    }

    for (const s of captured) {
      this.board[s.y][s.x] = 0;
    }

    if (color === 1) this.blackCaptures += captured.length;
    else this.whiteCaptures += captured.length;
  }

  // 상하좌우 인접 좌표
  getNeighbors(x, y) {
    const list = [];
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < this.size && ny >= 0 && ny < this.size) {
        list.push({ x: nx, y: ny });
      }
    }
    return list;
  }

  // 연결된 돌 그룹(Chain)과 활로(Liberties) 계산 (BFS)
  getGroupAndLiberties(startX, startY) {
    const color = this.board[startY][startX];
    if (color === 0) return { stones: [], liberties: new Set() };

    const stones = [];
    const liberties = new Set();
    const visited = Array(this.size).fill(null).map(() => Array(this.size).fill(false));
    const queue = [{ x: startX, y: startY }];
    visited[startY][startX] = true;

    while (queue.length > 0) {
      const curr = queue.shift();
      stones.push(curr);

      for (const n of this.getNeighbors(curr.x, curr.y)) {
        const nColor = this.board[n.y][n.x];
        if (nColor === 0) {
          liberties.add(`${n.x},${n.y}`);
        } else if (nColor === color && !visited[n.y][n.x]) {
          visited[n.y][n.x] = true;
          queue.push(n);
        }
      }
    }

    return { stones, liberties };
  }

  // 착수 유효성 검사 및 실행
  playMove(x, y, color) {
    // 1. 이미 돌이 놓여있는 곳
    if (this.board[y][x] !== 0) {
      return { success: false, reason: 'OCCUPIED' };
    }

    // 2. 패(Ko) 착수 금지
    if (this.koPoint && this.koPoint.x === x && this.koPoint.y === y) {
      return { success: false, reason: 'KO' };
    }

    const oppColor = color === 1 ? 2 : 1;

    // 가상으로 돌을 놓아봄
    this.board[y][x] = color;

    // 3. 인접한 상대 돌 그룹의 활로 검사 -> 0이면 따내기 대상
    let capturedStones = [];
    const checkedGroups = new Set();

    for (const n of this.getNeighbors(x, y)) {
      if (this.board[n.y][n.x] === oppColor) {
        const key = `${n.x},${n.y}`;
        if (!checkedGroups.has(key)) {
          const { stones, liberties } = this.getGroupAndLiberties(n.x, n.y);
          stones.forEach(s => checkedGroups.add(`${s.x},${s.y}`));

          if (liberties.size === 0) {
            capturedStones = capturedStones.concat(stones);
          }
        }
      }
    }

    // 4. 착수 금지점(자충수) 검사
    // 상대 돌을 따내지도 못했는데, 내 돌 그룹의 활로가 0이면 자충수!
    if (capturedStones.length === 0) {
      const { liberties } = this.getGroupAndLiberties(x, y);
      if (liberties.size === 0) {
        this.board[y][x] = 0; // 롤백
        return { success: false, reason: 'SUICIDE' };
      }
    }

    // 5. 실제 따내기 처리
    for (const s of capturedStones) {
      this.board[s.y][s.x] = 0;
    }

    if (color === 1) {
      this.blackCaptures += capturedStones.length;
    } else {
      this.whiteCaptures += capturedStones.length;
    }

    // 패(Ko) 상태 갱신
    if (capturedStones.length === 1) {
      const { stones, liberties } = this.getGroupAndLiberties(x, y);
      if (stones.length === 1 && liberties.size === 1) {
        this.koPoint = { x: capturedStones[0].x, y: capturedStones[0].y };
      } else {
        this.koPoint = null;
      }
    } else {
      this.koPoint = null;
    }

    // 만약 과거 수순으로 돌아간 상태에서 새로운 수를 두면, 그 뒤 수순들은 잘라냄 (새로운 분기)
    if (this.currentStep < this.moves.length) {
      this.moves = this.moves.slice(0, this.currentStep);
    }

    const stepNum = this.moves.length + 1;
    this.moves.push({ x, y, color, step: stepNum, captures: capturedStones });
    this.currentStep = this.moves.length;

    return {
      success: true,
      x, y, color,
      step: stepNum,
      captures: capturedStones
    };
  }

  // 🌟 한 수 쉬기 (Pass) 🌟
  pass(color) {
    if (this.currentStep < this.moves.length) {
      this.moves = this.moves.slice(0, this.currentStep);
    }
    const stepNum = this.moves.length + 1;
    this.moves.push({ x: -1, y: -1, color, step: stepNum, isPass: true, captures: [] });
    this.currentStep = this.moves.length;
    this.koPoint = null;
    return { success: true, isPass: true, color, step: stepNum, captures: [] };
  }

  // 현재 판 위의 모든 단수(Atari) 그룹 탐색
  getAtariGroups() {
    const ataris = [];
    const visited = Array(this.size).fill(null).map(() => Array(this.size).fill(false));

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        if (this.board[y][x] !== 0 && !visited[y][x]) {
          const { stones, liberties } = this.getGroupAndLiberties(x, y);
          stones.forEach(s => visited[s.y][s.x] = true);

          if (liberties.size === 1) {
            const lastLibStr = Array.from(liberties)[0];
            const [lx, ly] = lastLibStr.split(',').map(Number);
            ataris.push({
              color: this.board[y][x],
              stones,
              lastLiberty: { x: lx, y: ly }
            });
          }
        }
      }
    }

    return ataris;
  }
}


// ===================================================
// 계가 (한국 규칙: 집 + 잡은 돌(사석 포함), 빅은 집계산에서 제외)
// ownership: 카타고가 보는 각 점의 주인 (+1 흑 ~ -1 백, 길이 size*size). 없어도 계산은 된다.
// ===================================================

// 판 위의 돌 덩어리 중 죽은 것이 분명한 돌들 ("x,y" 집합)
// AI가 잡힐 것으로 보더라도, 살아 있는 자기편으로 나갈 길이 있거나 넓은 곳에 있는 큰 말이면
// 아직 죽은 돌이 아니다. 그런 돌의 개수는 this.unsettledStones에 남긴다.
BadukEngine.prototype.findDeadStones = function(ownership) {
  const dead = new Set();
  this.unsettledStones = 0;
  if (!ownership) return dead;
  const seen = new Set();
  const alive = new Set(); // 뚜렷이 산 돌
  const doomed = [];       // AI가 죽을 것으로 보는 덩어리
  for (let y = 0; y < this.size; y++) {
    for (let x = 0; x < this.size; x++) {
      if (this.board[y][x] === 0 || seen.has(x + ',' + y)) continue;
      const { stones } = this.getGroupAndLiberties(x, y);
      const sign = this.board[y][x] === 1 ? 1 : -1;
      let sum = 0;
      for (const s of stones) {
        seen.add(s.x + ',' + s.y);
        sum += ownership[s.y * this.size + s.x] * sign;
      }
      // 덩어리 전체가 확실히 상대 땅으로 보일 때만 후보 (빅·애매한 돌은 산 돌)
      if (sum / stones.length < -0.5) doomed.push(stones);
      else if (sum / stones.length > 0.5) stones.forEach(s => alive.add(s.x + ',' + s.y));
    }
  }

  // 빈 점과 자기편 돌을 따라 갈 수 있는 곳 전체를 본다 (상대 돌 두 개 이상에 닿은 빈 점은 막힌 길)
  const judged = new Set();
  for (const first of doomed) {
    if (judged.has(first[0].x + ',' + first[0].y)) continue;
    const color = this.board[first[0].y][first[0].x];
    const visited = new Set(first.map(s => s.x + ',' + s.y));
    const queue = first.slice();
    let space = 0;
    let escapes = false;
    for (let i = 0; i < queue.length; i++) {
      for (const n of this.getNeighbors(queue[i].x, queue[i].y)) {
        const key = n.x + ',' + n.y;
        const v = this.board[n.y][n.x];
        if (visited.has(key) || (v !== 0 && v !== color)) continue;
        if (v === 0) {
          if (this.getNeighbors(n.x, n.y).filter(m => this.board[m.y][m.x] === 3 - color).length >= 2) continue;
          space++;
        } else if (alive.has(key)) {
          escapes = true;
        }
        visited.add(key);
        queue.push(n);
      }
    }
    const group = doomed.filter(stones => visited.has(stones[0].x + ',' + stones[0].y));
    group.forEach(stones => stones.forEach(s => judged.add(s.x + ',' + s.y)));
    const count = group.reduce((sum, stones) => sum + stones.length, 0);
    // 작은 침입 돌들은 넓은 상대 집 안에서도 죽은 돌이다
    const bigAndRoomy = group.some(stones => stones.length > 6) && space > count * 1.5;
    if (escapes || bigAndRoomy) this.unsettledStones += count;
    else group.forEach(stones => stones.forEach(s => dead.add(s.x + ',' + s.y)));
  }
  return dead;
};

BadukEngine.prototype.calculateScore = function(komi = 6.5, options = {}) {
  const size = this.size;
  const dead = options.dead || new Set();
  const own = options.ownership || null;

  // 1. 사석을 들어낸 판
  let deadBlack = 0;
  let deadWhite = 0;
  const board = this.board.map((row, y) => row.map((v, x) => {
    if (v !== 0 && dead.has(x + ',' + y)) {
      if (v === 1) deadBlack++; else deadWhite++;
      return 0;
    }
    return v;
  }));

  const touches = (x, y) => {
    let black = false, white = false;
    for (const n of this.getNeighbors(x, y)) {
      if (board[n.y][n.x] === 1) black = true;
      else if (board[n.y][n.x] === 2) white = true;
    }
    return { black, white };
  };

  // start에서 이어지는, ok(x,y)인 빈 점 묶음과 그 둘레의 돌
  const floodEmpty = (x, y, visited, ok) => {
    const region = [];
    const border = [];
    const queue = [{ x, y }];
    visited[y][x] = true;
    while (queue.length > 0) {
      const c = queue.shift();
      region.push(c);
      for (const n of this.getNeighbors(c.x, c.y)) {
        if (board[n.y][n.x] !== 0) border.push(n);
        else if (!visited[n.y][n.x] && ok(n.x, n.y)) {
          visited[n.y][n.x] = true;
          queue.push(n);
        }
      }
    }
    return { region, border };
  };
  const grid = () => Array(size).fill(null).map(() => Array(size).fill(false));

  // 2. 공배 찾기: 흑돌과 백돌에 함께 닿은 점 + (경계가 덜 막힌 곳에서) 주인이 불분명한 점
  const dame = grid();
  const seenAll = grid();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (board[y][x] !== 0) continue;
      const t = touches(x, y);
      if (t.black && t.white) dame[y][x] = true;
      if (!own || seenAll[y][x]) continue;
      const { region, border } = floodEmpty(x, y, seenAll, () => true);
      const colors = new Set(border.map(s => board[s.y][s.x]));
      if (colors.size < 2) continue; // 한 색으로만 둘러싼 곳은 규칙 그대로 집
      region.forEach(p => {
        if (Math.abs(own[p.y * size + p.x]) < 0.5) dame[p.y][p.x] = true;
      });
    }
  }

  // 3. 빅 찾기: 흑이 메워도 백이 메워도 단수가 되는 공배에 닿은 돌은 빅
  const original = this.board;
  const seki = new Set();
  this.board = board;
  try {
    const selfAtari = (x, y, color) => {
      board[y][x] = color;
      const captures = this.getNeighbors(x, y).some(n =>
        board[n.y][n.x] === 3 - color && this.getGroupAndLiberties(n.x, n.y).liberties.size === 0);
      const bad = !captures && this.getGroupAndLiberties(x, y).liberties.size <= 1;
      board[y][x] = 0;
      return bad;
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (board[y][x] !== 0) continue;
        const t = touches(x, y);
        if (!t.black || !t.white) continue;
        if (own && Math.abs(own[y * size + x]) >= 0.6) continue;
        if (!selfAtari(x, y, 1) || !selfAtari(x, y, 2)) continue;
        for (const n of this.getNeighbors(x, y)) {
          if (board[n.y][n.x] === 0) continue;
          this.getGroupAndLiberties(n.x, n.y).stones.forEach(s => seki.add(s.x + ',' + s.y));
        }
      }
    }
  } finally {
    this.board = original;
  }

  // 4. 집 세기
  let blackTerritory = 0;
  let whiteTerritory = 0;
  const territoryMap = Array(size).fill(null).map(() => Array(size).fill(0));
  const visited = grid();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (board[y][x] !== 0 || dame[y][x] || visited[y][x]) continue;
      const { region, border } = floodEmpty(x, y, visited, (nx, ny) => !dame[ny][nx]);
      const colors = new Set(border.map(s => board[s.y][s.x]));
      if (colors.size !== 1 || border.some(s => seki.has(s.x + ',' + s.y))) continue;
      const color = colors.values().next().value;
      region.forEach(p => { territoryMap[p.y][p.x] = color; });
      if (color === 1) blackTerritory += region.length;
      else whiteTerritory += region.length;
    }
  }
  let neutralPoints = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (board[y][x] === 0 && territoryMap[y][x] === 0) neutralPoints++;
    }
  }

  const blackTotal = blackTerritory + this.blackCaptures + deadWhite;
  const whiteTotal = whiteTerritory + this.whiteCaptures + deadBlack + komi;
  const diff = Math.abs(blackTotal - whiteTotal);
  const winner = blackTotal > whiteTotal ? 'black' : 'white';
  const winnerText = winner === 'black' ? ('흑 ' + diff.toFixed(1) + '집 승') : ('백 ' + diff.toFixed(1) + '집 승');

  return {
    blackTerritory,
    whiteTerritory,
    neutralPoints,
    blackCaptures: this.blackCaptures,
    whiteCaptures: this.whiteCaptures,
    deadBlack,
    deadWhite,
    blackTotal,
    whiteTotal,
    komi,
    diff,
    winner,
    winnerText,
    territoryMap
  };
};

if (typeof window !== 'undefined') {
  window.BadukEngine = BadukEngine;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BadukEngine };
}

  
