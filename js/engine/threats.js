// 위협 읽기: VCF(4를 연달아 두어 이기는 수순) 탐색
(function (root) {
  const O = root.Omok;
  const { BLACK } = O;
  const { WINDOWS, CELL_WINDOWS, WINDOW_DIR } = O.EvalTables;

  // 구간 w에서 p가 아닌 빈칸 하나
  function otherEmpty(ev, w, p) {
    for (const q of WINDOWS[w]) if (q !== p && !ev.b[q]) return q;
    return -1;
  }

  // c가 지금 '4'를 만들 수 있는 빈 자리들
  function fourMoves(ev, c) {
    const cc = ev.cnt[c], oc = ev.cnt[3 - c];
    const seen = new Set();
    for (let w = 0; w < WINDOWS.length; w++) {
      if (cc[w] !== 3 || oc[w]) continue;
      for (const q of WINDOWS[w]) if (!ev.b[q]) seen.add(q);
    }
    return [...seen];
  }

  // 방금 둔 p로 c가 갖게 된 5 완성 자리들
  function fivePointsAround(ev, p, c) {
    const cc = ev.cnt[c], oc = ev.cnt[3 - c];
    const out = [];
    for (const w of CELL_WINDOWS[p]) {
      if (cc[w] !== 4 || oc[w]) continue;
      const q = otherEmpty(ev, w, -1);
      if (q >= 0 && !out.includes(q)) out.push(q);
    }
    return out;
  }

  // VCF: c가 4를 연달아 두어 이기는 수순이 있으면 첫 수, 없으면 -1
  // search: O.Search (금수·정확한 5 판정에 사용), maxDepth: 최대 4 횟수, budget: 최대 탐색 노드
  function findVCF(search, c, maxDepth = 12, budget = 4000) {
    const ev = search.ev, o = 3 - c;
    const failed = new Map();
    let nodes = 0;

    function valid5(q) { return c !== BLACK || search._isExactFive(q); }

    function inner(depth) {
      if (ev.fourWins[o] > 0) return -1; // 상대가 먼저 5를 만들 수 있으면 실패
      if (++nodes > budget || depth <= 0) return -1;
      const key = ev.key;
      if ((failed.get(key) || 0) >= depth) return -1;
      for (const p of fourMoves(ev, c)) {
        if (c === BLACK && search.isForbidden(p)) continue;
        ev.place(p, c);
        const fives = fivePointsAround(ev, p, c).filter(valid5);
        let ok = false;
        if (fives.length >= 2) ok = true;
        else if (fives.length === 1) {
          const q = fives[0];
          if (o === BLACK && search.isForbidden(q)) ok = true; // 흑이 금수라 막을 수 없음
          else {
            ev.place(q, o);
            const oppFive = fivePointsAround(ev, q, o).length > 0;
            if (!oppFive && inner(depth - 1) >= 0) ok = true;
            ev.remove(q);
          }
        }
        ev.remove(p);
        if (ok) return p;
        if (nodes > budget) return -1;
      }
      failed.set(key, depth);
      return -1;
    }

    return inner(maxDepth);
  }

  O.Threats = { findVCF, fourMoves };
})(typeof self !== 'undefined' ? self : globalThis);
