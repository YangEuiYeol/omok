// VCT 읽기: 4와 열린 3을 이어 두어(상대가 계속 막아야 하게 만들어) 이기는 수순 찾기
// 공격(attack): 이길 수 있는 위협 수 하나를 찾음 (OR)
// 수비(defend): 상대가 할 수 있는 모든 막기·반격 4에도 공격이 이어져야 성공 (AND)
// 판정은 보수적으로: 애매하면 '이길 수 없음'으로 봄 → 찾은 수순은 거의 확실한 필승
(function (root) {
  const O = root.Omok;
  const { BLACK } = O;
  const { W6_IN, W6_END, CELL_W6 } = O.EvalTables;
  const T = () => O.Threats;

  // c의 열린 3이 있는 6칸 구간들 (가운데 4칸에 c 3개·상대 0개, 양 끝 빈칸)
  function openThreeWindows(ev, c) {
    const o = 3 - c, out = [];
    const cc = ev.c6[c], oc = ev.c6[o];
    for (let w = 0; w < W6_IN.length; w++) if (cc[w] === 3 && !oc[w] && !ev.e6[w]) out.push(w);
    return out;
  }

  // 열린 3을 막는 자리: 가운데 빈칸 + 양 끝 (여러 구간이면 합침)
  function threeDefenses(ev, wins) {
    const s = new Set();
    for (const w of wins) {
      for (const q of W6_IN[w]) if (!ev.b[q]) s.add(q);
      for (const q of W6_END[w]) s.add(q);
    }
    return [...s];
  }

  // c가 두면 새 열린 3이 생기는 자리
  function threeMoves(ev, c) {
    const o = 3 - c, s = new Set();
    const cc = ev.c6[c], oc = ev.c6[o];
    for (let w = 0; w < W6_IN.length; w++) {
      if (cc[w] !== 2 || oc[w] || ev.e6[w]) continue;
      for (const q of W6_IN[w]) if (!ev.b[q]) s.add(q);
    }
    return [...s];
  }

  // 방금 둔 p로 생긴 c의 5 자리
  function fivePoints(search, p, c) {
    const ev = search.ev, out = [];
    for (const w of O.EvalTables.CELL_WINDOWS[p]) {
      if (ev.cnt[c][w] !== 4 || ev.cnt[3 - c][w]) continue;
      for (const q of O.EvalTables.WINDOWS[w]) if (!ev.b[q] && !out.includes(q)) {
        if (c === BLACK && !search._isExactFive(q)) continue;
        out.push(q);
      }
    }
    return out;
  }

  // c의 모든 5 자리 (판 전체)
  function allFivePoints(search, c) {
    const ev = search.ev, s = new Set();
    if (!ev.fourWins[c]) return [];
    const W = O.EvalTables.WINDOWS;
    for (let w = 0; w < W.length; w++) {
      if (ev.cnt[c][w] !== 4 || ev.cnt[3 - c][w]) continue;
      for (const q of W[w]) if (!ev.b[q] && (c !== BLACK || search._isExactFive(q))) s.add(q);
    }
    return [...s];
  }

  // opts: depth(공격 수 최대), width(한 국면 공격 후보 수), budget(최대 노드), deadline(ms 시각),
  //       vcfBudget(수비 쪽 VCF 확인 노드), counter(수비 반격 4 허용 횟수)
  function findVCT(search, c, opts = {}) {
    const ev = search.ev, o = 3 - c;
    const depth0 = opts.depth || 8, width = opts.width || 10, budget = opts.budget || 20000;
    const deadline = opts.deadline || Infinity, vcfBudget = opts.vcfBudget || 300, counter0 = opts.counter ?? 2;
    const failA = new Map(), winA = new Map();
    let nodes = 0, out = false;
    const tick = () => { if (++nodes > budget || ((nodes & 127) === 0 && Date.now() > deadline)) out = true; return out; };
    const legal = (p, col) => !ev.b[p] && !(col === BLACK && search.isForbidden(p));

    // c 차례: 이기는 첫 수 또는 -1
    function attack(depth) {
      if (tick()) return -1;
      if (ev.fourWins[o] && allFivePoints(search, o).length) return -1; // 상대 4가 먼저 (막고 이어가기는 다루지 않음)
      const five = allFivePoints(search, c).find((q) => legal(q, c));
      if (five !== undefined) return five;
      const key = ev.key;
      if ((failA.get(key) || 0) >= depth) return -1;
      if (winA.has(key)) return winA.get(key);
      const vcf = T().findVCF(search, c, 10, 400);
      if (vcf >= 0) { winA.set(key, vcf); return vcf; }
      if (depth <= 0) return -1;

      // 후보: 4 만드는 수 + 열린 3 만드는 수, 좋아 보이는 순
      const cand = new Set([...T().fourMoves(ev, c), ...threeMoves(ev, c)]);
      const list = [...cand].filter((p) => legal(p, c)).map((p) => [p, ev.pointValue(p, c)])
        .sort((a, z) => z[1] - a[1]).slice(0, width).map((x) => x[0]);
      for (const p of list) {
        ev.place(p, c);
        let ok = false;
        const fives = fivePoints(search, p, c);
        if (fives.length >= 2) ok = true; // 열린 4·쌍 4
        else if (fives.length === 1) {
          const q = fives[0];
          if (o === BLACK && search.isForbidden(q)) ok = true; // 흑이 금수라 못 막음
          else {
            ev.place(q, o);
            if (!fivePoints(search, q, o).length) ok = attack(depth - 1) >= 0;
            ev.remove(q);
          }
        } else if (openThreeWindows(ev, c).length) {
          ok = defend(depth - 1, counter0);
        }
        ev.remove(p);
        if (ok) { winA.set(key, p); return p; }
        if (out) return -1;
      }
      failA.set(key, depth);
      return -1;
    }

    // o 차례 (c의 열린 3을 마주함): 모든 대응에 대해 c가 이기면 true
    function defend(depth, counter) {
      if (tick()) return false;
      if (allFivePoints(search, o).some((q) => legal(q, o))) return false; // 상대가 바로 5
      if (T().findVCF(search, o, 10, vcfBudget) >= 0) return false;     // 상대가 4로 먼저 이김
      const wins = openThreeWindows(ev, c);
      if (!wins.length) return false;
      const replies = new Set(threeDefenses(ev, wins).filter((q) => legal(q, o)));
      const fours = counter > 0 ? T().fourMoves(ev, o).filter((q) => legal(q, o)) : [];
      for (const q of fours) replies.add(q);
      if (!replies.size) return attack(depth) >= 0; // 막을 곳이 없음 (흑 금수 등)
      for (const q of replies) {
        ev.place(q, o);
        let ok;
        const f = fivePoints(search, q, o);
        if (f.length >= 2) ok = false;
        else if (f.length === 1) {
          // 반격 4: c가 막아야 함 → 그 뒤에도 o 차례로 같은 위협을 마주함
          const r = f[0];
          if (c === BLACK && search.isForbidden(r)) ok = false;
          else {
            ev.place(r, c);
            ok = fivePoints(search, r, c).length ? true : defend(depth, counter - 1);
            ev.remove(r);
          }
        } else ok = attack(depth) >= 0;
        ev.remove(q);
        if (!ok) return false;
      }
      return true;
    }

    // 가장 짧은 수순부터 찾음: 매 수 다시 찾을 때 공격이 실제로 줄어들어 끝이 남
    let r = -1;
    for (let d = 1; d <= depth0 && r < 0 && !out; d++) { winA.clear(); r = attack(d); }
    findVCT.lastNodes = nodes;
    return r;
  }

  O.VCT = { findVCT, threeMoves, openThreeWindows };
})(typeof self !== 'undefined' ? self : globalThis);
