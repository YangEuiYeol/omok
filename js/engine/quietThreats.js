// 조용한 위협 수 찾기: 당장 3·4를 만들지 않아 겉보기 점수는 낮지만,
// 그 자리에 두면 다음 차례에 4·3으로 몰아 이기는 수순(VCT)이 생기는 수
// AI는 겉보기 점수 상위 몇 곳만 깊게 읽기 때문에 이런 수를 놓치므로, 따로 찾아 후보에 넣고
// 상대의 막는 수마다 내 필승이 남는지 확인해 둠
(function (root) {
  const O = root.Omok;
  const { N } = O;

  // c가 둘 만한 자리 중 exclude에 없는 것을 겉보기 점수 순으로 scan개 보고,
  // 두면 VCT 위협이 생기는 수를 돌려줌. 반환: [수]
  function detect(search, c, exclude, opts) {
    const ev = search.ev, out = [];
    const list = [];
    for (let p = 0; p < N * N; p++) {
      if (ev.b[p] || !ev.near[p] || exclude.has(p)) continue;
      if (c === O.BLACK && search.isForbidden(p)) continue;
      list.push([p, ev.pointValue(p, c)]);
    }
    list.sort((a, z) => z[1] - a[1]);
    for (const [p] of list.slice(0, opts.scan)) {
      if (Date.now() > opts.deadline) break;
      ev.place(p, c);
      // 상대가 바로 5를 만들 수 있으면 위협이 아님
      const danger = ev.fourWins[3 - c] > 0;
      const v = danger ? -1 : O.VCT.findVCT(search, c, { ...opts.vct, deadline: opts.deadline });
      ev.remove(p);
      if (v >= 0) out.push(p);
    }
    return out;
  }

  // 상대(o) 차례인 지금, 상대 응수마다 c의 필승(VCF·VCT)이 남는지 확인 (AND)
  // 상대가 응수로 4를 만들면 c가 막은 뒤 다시 확인 (opts.counter번까지)
  // 반환: null(상대가 바로 이김) 또는 { replies, refuted: Set(필승이 남는 응수), done(모두 확인했는지) }
  function holds(search, c, opts, counter) {
    const ev = search.ev, o = 3 - c;
    const g = search.genMoves(o, opts.replyWidth);
    if (g.win >= 0) return null;
    // 응수 후보: 상대가 둘 만한 자리 + 내가 4·열린 3을 만들 자리(상대가 미리 막는 수)
    let replies = g.moves;
    if (!g.forced) {
      const s = new Set(replies);
      for (const q of [...O.Threats.fourMoves(ev, c), ...O.VCT.threeMoves(ev, c)]) {
        if (!ev.b[q] && !(o === O.BLACK && search.isForbidden(q))) s.add(q);
      }
      replies = [...s];
    }
    const refuted = new Set();
    let done = true;
    for (const r of replies) {
      if (Date.now() > opts.deadline) { done = false; break; }
      ev.place(r, o);
      let ok = false;
      if (ev.fourWins[o] > 0) {
        // 상대가 4를 만들었으면 c는 막아야 함 → 막은 뒤 상대 차례에서 다시 확인
        const gc = search.genMoves(c, 2);
        if (gc.win >= 0) ok = true;
        else if (counter > 0 && gc.forced && gc.moves.length === 1) {
          const b = gc.moves[0];
          ev.place(b, c);
          const sub = holds(search, c, opts, counter - 1);
          ev.remove(b);
          ok = !!sub && sub.done && sub.refuted.size === sub.replies.length;
        }
      } else {
        let v = O.Threats.findVCF(search, c, 14, 2000);
        if (v < 0) v = O.VCT.findVCT(search, c, { ...opts.vct, deadline: opts.deadline });
        ok = v >= 0;
      }
      ev.remove(r);
      if (ok) refuted.add(r);
      else if (opts.stopOnFail) { done = false; break; }
    }
    return { replies, refuted, done };
  }

  // 위협 수 m을 두었을 때 상대의 응수마다 내 필승이 남는지
  function verify(search, c, m, opts) {
    search.ev.place(m, c);
    const res = holds(search, c, opts, opts.counter ?? 2);
    search.ev.remove(m);
    return res;
  }

  O.QuietThreats = { detect, verify, holds };
})(typeof self !== 'undefined' ? self : globalThis);
