// 렌주룰 판정: 승리(흑은 정확히 5, 백은 5 이상)와 흑의 금수(33, 44, 장목)
(function (root) {
  const O = root.Omok;
  const { N, BLACK, WHITE, DIRS } = O;
  const MAX_DEPTH = 2; // 33 판정 때 재귀로 금수를 확인하는 깊이

  // (x,y)에 c 돌이 있다고 보고 한 방향으로 이어진 개수
  function runLength(b, x, y, dx, dy, c) {
    let n = 1;
    let i = x + dx, j = y + dy;
    while (O.inside(i, j) && b[j * N + i] === c) { n++; i += dx; j += dy; }
    i = x - dx; j = y - dy;
    while (O.inside(i, j) && b[j * N + i] === c) { n++; i -= dx; j -= dy; }
    return n;
  }

  // 방금 놓인 돌 (x,y)로 c가 이겼는지
  function isWin(b, x, y, c) {
    for (const [dx, dy] of DIRS) {
      const n = runLength(b, x, y, dx, dy, c);
      if (c === WHITE ? n >= 5 : n === 5) return true;
    }
    return false;
  }

  function hasOverline(b, x, y) {
    for (const [dx, dy] of DIRS) if (runLength(b, x, y, dx, dy, BLACK) >= 6) return true;
    return false;
  }

  // 흑 돌 p(x,y)가 놓인 상태에서, 이 방향으로 흑을 하나 더 두면 p를 포함한 정확한 5가 되는 빈 자리들
  function fivePoints(b, x, y, dx, dy) {
    const pts = [];
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const ex = x + k * dx, ey = y + k * dy;
      if (!O.inside(ex, ey)) continue;
      const e = ey * N + ex;
      if (b[e] !== 0) continue;
      // e와 p 사이가 모두 흑이어야 같은 줄
      let connected = true;
      const s = k > 0 ? 1 : -1;
      for (let t = s; t !== k; t += s) {
        if (b[(y + t * dy) * N + (x + t * dx)] !== BLACK) { connected = false; break; }
      }
      if (!connected) continue;
      b[e] = BLACK;
      if (runLength(b, ex, ey, dx, dy, BLACK) === 5) pts.push(k);
      b[e] = 0;
    }
    return pts;
  }

  // 이 방향의 4 개수 (열린 4는 1개, 한 줄에 4가 둘이면 2개)
  function foursInDir(b, x, y, dx, dy) {
    const pts = fivePoints(b, x, y, dx, dy);
    if (pts.length === 0) return 0;
    if (pts.length === 2 && Math.abs(pts[0] - pts[1]) === 5) return 1;
    return Math.min(pts.length, 2);
  }

  function isStraightFour(b, x, y, dx, dy) {
    const pts = fivePoints(b, x, y, dx, dy);
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++)
        if (Math.abs(pts[i] - pts[j]) === 5) return true;
    return false;
  }

  // 이 방향이 '열린 3'인지: 금수가 아닌 한 수로 열린 4가 될 수 있어야 함
  function isThreeInDir(b, x, y, dx, dy, depth) {
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const ex = x + k * dx, ey = y + k * dy;
      if (!O.inside(ex, ey)) continue;
      const e = ey * N + ex;
      if (b[e] !== 0) continue;
      b[e] = BLACK;
      const straight = !hasOverline(b, ex, ey) && isStraightFour(b, x, y, dx, dy);
      b[e] = 0;
      if (straight && !isForbidden(b, ex, ey, depth + 1)) return true;
    }
    return false;
  }

  // 빈 자리 (x,y)가 흑에게 금수인지
  function isForbidden(b, x, y, depth = 0) {
    const p = y * N + x;
    if (b[p] !== 0) return false;
    b[p] = BLACK;
    let result = false;
    if (isWin(b, x, y, BLACK)) {
      result = false; // 정확한 5는 금수보다 우선
    } else if (hasOverline(b, x, y)) {
      result = true;
    } else {
      let fours = 0;
      const fourDir = [];
      for (const [dx, dy] of DIRS) {
        const f = foursInDir(b, x, y, dx, dy);
        fours += f;
        fourDir.push(f > 0);
      }
      if (fours >= 2) {
        result = true;
      } else if (depth <= MAX_DEPTH) {
        let threes = 0;
        for (let d = 0; d < 4 && threes < 2; d++) {
          if (fourDir[d]) continue;
          if (isThreeInDir(b, x, y, DIRS[d][0], DIRS[d][1], depth)) threes++;
        }
        result = threes >= 2;
      }
    }
    b[p] = 0;
    return result;
  }

  // 돌을 둘 수 있는지 검사 (첫 수는 천원)
  function checkMove(b, p, color, moveCount) {
    if (b[p] !== 0) return { ok: false, reason: '이미 돌이 있어요' };
    if (moveCount === 0 && p !== O.CENTER) return { ok: false, reason: '렌주룰: 첫 수는 가운데(천원)에 둬요' };
    if (color === BLACK && isForbidden(b, O.xOf(p), O.yOf(p))) return { ok: false, reason: '흑의 금수 자리예요 (33·44·장목)' };
    return { ok: true };
  }

  O.Rules = { runLength, isWin, isForbidden, checkMove };
})(typeof self !== 'undefined' ? self : globalThis);
