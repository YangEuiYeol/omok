// AI 추천 기억: 같은 국면(돌리거나 뒤집은 모양 포함)에서 한 번 고른 AI 추천 자리를 기억해
// 대국의 자리별 승률과 주형 목록의 AI 추천이 같은 국면에서 서로 다른 자리를 말하지 않게 함
// (AI는 생각 시간 안에서 읽기 때문에, 비슷한 자리끼리는 계산할 때마다 고르는 자리가 바뀔 수 있음)
(function (root) {
  const O = root.Omok;
  const { N } = O;

  const TF = [
    (x, y) => [x, y], (x, y) => [-x, y], (x, y) => [x, -y], (x, y) => [-x, -y],
    (x, y) => [y, x], (x, y) => [-y, x], (x, y) => [y, -x], (x, y) => [-y, -x],
  ];
  const INV = [0, 1, 2, 3, 4, 6, 5, 7];
  const tp = (t, p) => {
    const [a, b] = TF[t](O.xOf(p) - 7, O.yOf(p) - 7);
    return O.idx(7 + a, 7 + b);
  };

  const MAX = 2000; // 이보다 많아지면 오래된 것부터 지움
  const memo = new Map();

  // 국면의 대표 열쇠: 8가지 대칭 중 문자열이 가장 작은 것과 그 대칭 번호
  function canon(board) {
    let best = null, bestT = 0;
    for (let t = 0; t < 8; t++) {
      const bs = [], ws = [];
      for (let p = 0; p < N * N; p++) {
        if (!board[p]) continue;
        (board[p] === O.BLACK ? bs : ws).push(tp(t, p));
      }
      const k = bs.sort((a, z) => a - z).join(',') + '|' + ws.sort((a, z) => a - z).join(',');
      if (best === null || k < best) { best = k; bestT = t; }
    }
    return { key: best, t: bestT };
  }

  // 기억해 둔 추천 자리 (이 판 방향 좌표, 없으면 -1). 이미 돌이 있으면 -1
  function get(board) {
    const { key, t } = canon(board);
    const q = memo.get(key);
    if (q === undefined) return -1;
    const p = tp(INV[t], q);
    return board[p] ? -1 : p;
  }

  // 추천 자리 기억 (먼저 기억한 것을 유지, force면 바꿈)
  function put(board, p, force) {
    if (p < 0 || board[p]) return;
    const { key, t } = canon(board);
    if (memo.has(key) && !force) return;
    memo.delete(key);
    if (memo.size >= MAX) memo.delete(memo.keys().next().value);
    memo.set(key, tp(t, p));
  }

  // 자리별 승률 결과를 기억과 맞춤: 기억한 자리를 1위로 올림
  // 이기는 수·무적수 자료 수가 1위이거나, 기억한 자리가 이번 계산에서 지는 수로 나오면 이번 1위를 새로 기억
  function align(board, results) {
    if (!results || !results.length) return results;
    const top = results[0];
    if (top.book || top.rate >= 100) { put(board, top.p, true); return results; }
    const m = get(board);
    if (m < 0 || m === top.p) { put(board, top.p); return results; }
    const k = results.findIndex((r) => r.p === m);
    if (k >= 0 && results[k].rate <= 0) { put(board, top.p, true); return results; }
    const mine = k >= 0 ? results[k] : { p: m, v: top.v, depth: top.depth };
    const rest = results.filter((r) => r.p !== m).map((r) => ({ ...r, pick: false }));
    return [{ ...mine, rate: Math.max(mine.rate || 0, top.rate), pick: true }, ...rest];
  }

  O.AIMemo = { get, put, align };
})(self);
