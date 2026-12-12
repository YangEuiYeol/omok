// 수 읽기: 알파-베타 탐색 + VCF(연속 4 필승) 읽기로 AI의 수를 고르고, 후보 자리별 승률을 계산
(function (root) {
  const O = root.Omok;
  const { N, BLACK, CENTER } = O;
  const WIN = O.WIN_SCORE;
  const INF = WIN * 2;
  const T = () => O.Threats;
  const TT_EXACT = 1, TT_LOWER = 2, TT_UPPER = 3;

  // 난이도: 읽는 깊이, 한 수에 볼 후보 수, 생각 시간(ms), 일부러 섞는 실수, VCF 사용 여부
  // vcf: 내 연속 4 필승 찾기, guard: 상대 연속 4 필승 막기, vct: 4·3 연속 필승 찾기, vctGuard: 상대 4·3 연속 필승 막기
  const LEVELS = {
    1: { name: '입문', depth: 1, width: 8, time: 400, noise: 2500, blunder: 0.25 },
    2: { name: '초급', depth: 2, width: 10, time: 800, noise: 400, blunder: 0.05 },
    3: { name: '중급', depth: 6, width: 10, time: 1500, noise: 0, blunder: 0, vcf: true },
    // vct: 4·열린 3으로 몰아 이기기 읽기 (VCT 문제집 학습용 131문제로 맞춘 값, 검증용 풀이율 42% → 70%)
    4: { name: '고급', depth: 10, width: 12, time: 3000, noise: 0, blunder: 0, vcf: true, guard: true,
      vct: { depth: 10, width: 12, budget: 60000, counter: 1, timeFrac: 0.6 },
      // quiet: 조용한 위협 수(두면 다음에 VCT가 생기는 수) 찾기·확인 (quietThreats.js)
      quiet: { scan: 16, detectBudget: 2000, verifyBudget: 15000, maxVerify: 3, timeFrac: 0.3 },
      // vctGuard: 상대 VCT 막기. budget = 상대 VCT 찾기, each = 내 후보 하나당 확인
      vctGuard: { depth: 8, width: 10, budget: 15000, each: 4000, counter: 1, timeFrac: 0.15 },
      // vctPost: 상대 VCT가 있는 국면에서, 고른 수를 둔 뒤 상대 VCT가 남는지 더 깊게 확인 (check개까지, 생각 시간의 timeFrac을 남겨 씀)
      vctPost: { depth: 10, width: 12, budget: 60000, counter: 1, check: 4, timeFrac: 0.3 } },
  };

  // 승률로 바꿀 때의 눈금 (점수가 이만큼 앞서면 약 73%)
  const WINRATE_SCALE = 2000;

  class Search {
    constructor(board) {
      this.ev = new O.Evaluator(board);
      this.width = 10;
      this.deadline = Infinity;
      this.aborted = false;
      this.nodes = 0;
      this.forbidCache = new Map();
      // 같은 국면 기억표 (ttable.js가 없거나 useTT=false면 쓰지 않음)
      this.tt = O.TTable && Search.useTT ? O.TTable.shared() : null;
      if (this.tt) this.tt.newSearch();
    }

    _isExactFive(p) {
      const b = this.ev.b;
      b[p] = BLACK;
      const ok = O.Rules.isWin(b, p % N, (p / N) | 0, BLACK);
      b[p] = 0;
      return ok;
    }

    isForbidden(p) {
      if (!this.ev.mayBeForbidden(p)) return false;
      const key = this.ev.key + ':' + p;
      let v = this.forbidCache.get(key);
      if (v === undefined) {
        v = O.Rules.isForbidden(this.ev.b, p % N, (p / N) | 0);
        if (this.forbidCache.size > 200000) this.forbidCache.clear();
        this.forbidCache.set(key, v);
      }
      return v;
    }

    // c가 둘 후보 수: 바로 이기는 수 → 5 막기 → 좋아 보이는 순서
    genMoves(c, width) {
      const ev = this.ev, b = ev.b, o = 3 - c;
      if (ev.stones === 0) return { win: -1, moves: [CENTER] };
      const empties = [];
      for (let p = 0; p < N * N; p++) if (!b[p] && ev.near[p]) empties.push(p);

      for (const p of empties)
        if (ev.makesFive(p, c) && (c !== BLACK || this._isExactFive(p))) return { win: p, moves: [p] };

      const blocks = empties.filter((p) => ev.makesFive(p, o) && (o !== BLACK || this._isExactFive(p)));
      if (blocks.length) {
        const moves = c === BLACK ? blocks.filter((p) => !this.isForbidden(p)) : blocks;
        return { win: -1, moves, forced: true };
      }

      const scored = empties.map((p) => [p, ev.pointValue(p, c)]).sort((a, z) => z[1] - a[1]);
      const moves = [];
      for (const [p] of scored) {
        if (c === BLACK && this.isForbidden(p)) continue;
        moves.push(p);
        if (moves.length >= width) break;
      }
      return { win: -1, moves };
    }

    _leafScore(c, ply) {
      const ev = this.ev;
      if (ev.fourWins[c] > 0) return WIN - ply - 1; // 다음 수에 5를 만들 수 있음
      return ev.evaluate(c);
    }

    negamax(c, depth, alpha, beta, ply) {
      if ((++this.nodes & 511) === 0 && Date.now() > this.deadline) this.aborted = true;
      if (this.aborted) return 0;
      if (depth <= 0) return this._leafScore(c, ply);
      const ev = this.ev, tt = this.tt;

      // 같은 국면을 이만큼 이상 깊게 읽은 기록이 있으면 그대로 씀
      let ttMove = -1;
      const alpha0 = alpha;
      if (tt) {
        const e = tt.probe(ev, c, ply, WIN);
        if (e) {
          ttMove = e.move;
          if (e.depth >= depth) {
            if (e.flag === TT_EXACT) return e.v;
            if (e.flag === TT_LOWER && e.v >= beta) return e.v;
            if (e.flag === TT_UPPER && e.v <= alpha) return e.v;
          }
        }
      }

      const g = this.genMoves(c, this.width);
      if (g.win >= 0) return WIN - ply;
      if (!g.moves.length) return ev.stones >= N * N ? 0 : -(WIN - ply);

      // 기록된 가장 좋은 수를 먼저 읽음 (후보 안에 있을 때만)
      let moves = g.moves;
      if (ttMove >= 0 && moves[0] !== ttMove) {
        const k = moves.indexOf(ttMove);
        if (k > 0) { moves = moves.slice(); moves.splice(k, 1); moves.unshift(ttMove); }
      }

      let best = -INF, bestMove = -1;
      for (const m of moves) {
        ev.place(m, c);
        const v = -this.negamax(3 - c, depth - 1, -beta, -alpha, ply + 1);
        ev.remove(m);
        if (this.aborted) return 0;
        if (v > best) { best = v; bestMove = m; }
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      if (tt) tt.store(ev, c, ply, WIN, depth, best, best <= alpha0 ? TT_UPPER : best >= beta ? TT_LOWER : TT_EXACT, bestMove);
      return best;
    }

    // 뿌리 후보마다 점수 계산. exact면 모든 후보의 정확한 점수를 구함
    _rootScores(c, moves, depth, exact, fixed) {
      const out = [];
      let alpha = -INF;
      for (const m of moves) {
        let v;
        if (fixed && fixed.has(m)) v = fixed.get(m);
        else {
          this.ev.place(m, c);
          v = -this.negamax(3 - c, depth - 1, -INF, exact ? INF : -alpha, 1);
          this.ev.remove(m);
          if (this.aborted) return null;
        }
        out.push({ p: m, v });
        if (v > alpha) alpha = v;
      }
      return out.sort((a, z) => z.v - a.v);
    }

    // 상대 VCT 막기: 지금 상대가 둘 차례라면 VCT가 있는지 보고, 있으면 내 후보마다 둔 뒤에도 남는지 확인
    // 남는 후보는 패배로 표시. 상대 VCT의 첫 수(급소)는 후보에 꼭 넣음
    _guardVCT(c, moves, lost, g) {
      const o = 3 - c, V = O.VCT;
      const opt = { ...g, deadline: Math.min(this.deadline, Date.now() + g.time) };
      const key = V.findVCT(this, o, opt);
      this.oppVCT = key >= 0;
      if (key < 0) return moves;
      const list = moves.includes(key) || this.ev.b[key] || (c === BLACK && this.isForbidden(key)) ? moves : [key, ...moves];
      const each = { ...g, budget: g.each, deadline: opt.deadline };
      for (const m of list) {
        if (lost.has(m)) continue;
        if (Date.now() > opt.deadline) break;
        this.ev.place(m, c);
        if (V.findVCT(this, o, each) >= 0) lost.set(m, -(WIN - 40));
        this.ev.remove(m);
      }
      return list;
    }

    // 조용한 위협 수 찾기 → 앞에서부터 maxVerify개를 상대 응수마다 확인
    // 반환: { win: 모든 응수에 필승이 남는 수 또는 -1, threats: 찾은 위협 수들 }
    _quiet(c, moves, q, time) {
      const QT = O.QuietThreats;
      const deadline = Math.min(this.deadline, Date.now() + time * q.timeFrac);
      const vct = { depth: 10, width: 12, counter: 1 };
      const threats = QT.detect(this, c, new Set(moves), { scan: q.scan, deadline, vct: { ...vct, budget: q.detectBudget } });
      for (const m of threats.slice(0, q.maxVerify)) {
        if (Date.now() > deadline) break;
        const r = QT.verify(this, c, m, { replyWidth: this.width, deadline, vct: { ...vct, budget: q.verifyBudget }, stopOnFail: true });
        if (r && r.done && r.refuted.size === r.replies.length) return { win: m, threats };
      }
      return { win: -1, threats };
    }

    // 내가 m을 둔 뒤 상대에게 VCF·VCT가 있는지 (m이 4를 만들면 false: 상대가 먼저 막아야 함)
    _oppVCTAfter(c, m, opt) {
      const o = 3 - c;
      this.ev.place(m, c);
      let lost = false;
      if (!(this.ev.fourWins[c] > 0)) lost = T().findVCF(this, o, 14, 4000) >= 0 || O.VCT.findVCT(this, o, opt) >= 0;
      this.ev.remove(m);
      return lost;
    }

    // 상대 연속 4 필승을 막지 못하는 후보는 패배로 표시
    _guard(c, moves) {
      const o = 3 - c, lost = new Map();
      for (const m of moves) {
        this.ev.place(m, c);
        if (T().findVCF(this, o, 12, 1500) >= 0) lost.set(m, -(WIN - 30));
        this.ev.remove(m);
      }
      return lost;
    }

    bestMove(c, level) {
      const cfg = LEVELS[level] || LEVELS[3];
      this.width = cfg.width;
      const g = this.genMoves(c, cfg.width + 2);
      this.why = { kind: 'win' };
      this.lastRoot = null;
      if (g.win >= 0) return g.win;

      // 이미 이긴 판이면(연속 4로 바로 이김) 자료의 긴 수순보다 이기는 수를 먼저 둠
      if (cfg.vcf && !g.forced) {
        const v = T().findVCF(this, c, 14, 6000);
        if (v >= 0) { this.why = { kind: 'win' }; return v; }
      }

      // 중급 이상 흑은 무적수 자료에 있는 국면이면 그 수를 그대로 둠
      if (c === BLACK && level >= 3) {
        const bk = this._bookMove(g);
        this.why = { kind: 'book', name: this.bookName };
        if (bk >= 0) return bk;
        // 큰 무적수 북(대국 수순으로 찾음): 빈 자리이고, 흑 금수가 아니고, 급한 5 막기를 무시하지 않을 때만
        if (O.BigBook && this.moves) {
          const bm = O.BigBook.blackMove(this.moves);
          this.why = { kind: 'book', name: '무적수 자료' };
          if (bm >= 0 && !this.ev.b[bm] && !(g.forced && !g.moves.includes(bm)) && !this.isForbidden(bm)) return bm;
        }
      }
      this.why = { kind: 'search' };
      if (!g.moves.length) return -1;
      if (g.moves.length === 1) return g.moves[0];

      this.deadline = Date.now() + cfg.time;
      this.aborted = false;

      // 4와 열린 3으로 몰아 이기는 수순(VCT)이 있으면 둠. 생각 시간의 일부만 씀
      if (cfg.vct && !g.forced && O.VCT) {
        const o = cfg.vct;
        const v = O.VCT.findVCT(this, c, { ...o, deadline: Date.now() + cfg.time * (o.timeFrac || 0.5) });
        if (v >= 0) { this.why = { kind: 'win' }; return v; }
      }

      let order = g.moves;
      // 조용한 위협 수: 상대가 어떻게 받아도 필승이 남으면 바로 둠, 아니면 후보에만 더함
      if (cfg.quiet && !g.forced && O.QuietThreats) {
        const q = this._quiet(c, g.moves, cfg.quiet, cfg.time);
        if (q.win >= 0) { this.why = { kind: 'win' }; return q.win; }
        if (q.threats.length) order = order.concat(q.threats);
      }
      let fixed = null;
      this.oppVCT = false;
      if (cfg.guard) {
        fixed = this._guard(c, order);
        if (cfg.vctGuard && O.VCT && !g.forced) order = this._guardVCT(c, order, fixed, { ...cfg.vctGuard, time: cfg.time * cfg.vctGuard.timeFrac });
        if (fixed.size && fixed.size < order.length) order = order.filter((m) => !fixed.has(m)).concat(order.filter((m) => fixed.has(m)));
      }

      const exact = cfg.noise > 0;
      let last = null;
      // 상대 VCT가 있으면 마지막 확인에 쓸 시간을 남겨 둠
      const post = cfg.vctPost && this.oppVCT && !exact ? cfg.vctPost : null;
      const endAll = this.deadline;
      if (post) this.deadline = Math.max(Date.now() + 200, endAll - cfg.time * post.timeFrac);
      for (let d = 1; d <= cfg.depth; d++) {
        const res = this._rootScores(c, order, d, exact, fixed);
        if (!res) break;
        last = res;
        order = res.map((r) => r.p);
        if (res[0].v >= WIN / 2) break; // 이기는 수를 찾음
      }
      this.deadline = endAll;
      this.aborted = false;
      if (!last) return order[0];
      this.lastRoot = last;

      // 고른 수 뒤에 상대 VCT가 남으면 패배로 보고 다음 후보를 봄 (내가 4를 만드는 수는 확인하지 않고 넘김)
      if (post && last[0].v < WIN / 2) {
        const pool = last.filter((r) => r.v > -WIN / 2).slice(0, post.check);
        for (const r of pool) {
          if (Date.now() > endAll) break;
          if (!this._oppVCTAfter(c, r.p, { ...post, deadline: endAll })) {
            if (r !== last[0]) this.lastRoot = [r, ...last.filter((x) => x !== r)];
            return r.p;
          }
          r.v = -(WIN - 40);
        }
        this.lastRoot = last.slice().sort((a, z) => z.v - a.v);
        return this.lastRoot[0].p;
      }

      if (exact) {
        const top = last.slice(0, 5);
        if (Math.random() < cfg.blunder) return top[(Math.random() * top.length) | 0].p;
        let pick = top[0], bestV = -INF;
        for (const r of top) {
          if (r.v >= WIN / 2) return r.p;
          const v = r.v + Math.random() * cfg.noise;
          if (v > bestV) { bestV = v; pick = r; }
        }
        return pick.p;
      }
      return last[0].p;
    }

    // 무적수 자료의 흑 수 (5 막기가 급한데 그 수가 막는 수가 아니면 쓰지 않음)
    _bookMove(g) {
      if (!O.Book) return -1;
      const bk = O.Book.blackMove(this.ev.b);
      if (!bk) return -1;
      if (g && g.forced && !g.moves.includes(bk.move)) return -1;
      if (this.isForbidden(bk.move)) return -1;
      this.bookName = bk.name;
      return bk.move;
    }

    // 자리별 승률 분석: c가 둘 차례일 때 후보마다 '그 자리에 두면 c의 승률'
    // 자리별 승률. 확실한 것은 먼저 정해 둠:
    //  내 연속 4(VCF)·4·3(VCT) 필승의 첫 수 → 100%, 상대 연속 4·4·3 필승을 못 막는 자리 → 0%
    //  흑 차례에 무적수 자료(작은 책·큰 책)에 있는 수 → 맨 앞에 '무적수'로
    analyze(c, timeMs = 3000, maxDepth = 8, count = 12) {
      this.width = 12;
      const g = this.genMoves(c, count);
      if (!g.moves.length) return [];
      if (g.win >= 0) return [{ p: g.win, rate: 100, v: WIN, depth: 0 }];
      const start = Date.now();
      this.deadline = start + timeMs;
      this.aborted = false;

      const fixed = this._guard(c, g.moves);
      let moves = g.moves;
      let vcf = -1; // 연속 4로 바로 이기는 수 (있으면 무적수 자료 수보다 앞에 둠)
      if (!g.forced) {
        let v = vcf = T().findVCF(this, c, 14, 4000);
        if (v < 0 && O.VCT) v = O.VCT.findVCT(this, c, { ...ANALYZE_VCT, deadline: start + timeMs * 0.25 });
        if (v >= 0) {
          fixed.set(v, WIN - 30);
          if (!moves.includes(v)) moves = [v, ...moves];
        }
        if (O.VCT) moves = this._guardVCT(c, moves, fixed, { ...ANALYZE_GUARD, time: timeMs * 0.35 });
      }

      let last = moves.map((p) => ({ p, v: fixed.get(p) || 0 }));
      let depth = 0;
      for (let d = 1; d <= maxDepth; d++) {
        const res = this._rootScores(c, moves, d, true, fixed);
        if (!res) break;
        last = res;
        depth = d;
      }
      const out = last.map((r) => ({ p: r.p, rate: toWinRate(r.v), v: r.v, depth }));
      if (c === BLACK && vcf < 0) {
        let bk = this._bookMove(g), name = this.bookName;
        if (bk < 0 && O.BigBook && this.moves) {
          const bm = O.BigBook.blackMove(this.moves);
          if (bm >= 0 && !this.ev.b[bm] && !(g.forced && !g.moves.includes(bm)) && !this.isForbidden(bm)) { bk = bm; name = '무적수 자료'; }
        }
        // 상대 필승을 못 막는 수로 판정된 자리는 무적수라도 앞에 두지 않음
        if (bk >= 0 && !(fixed.get(bk) < 0)) {
          const rest = out.filter((r) => r.p !== bk);
          return [{ p: bk, rate: 100, v: WIN - 50, depth, book: name }, ...rest];
        }
      }
      return out;
    }

    // 깊은 승률: 1위 자리는 고급 AI와 똑같이 고르고(시간의 75%), 나머지 자리는 남은 시간으로 매김
    // 실측: 1위만 따라 두면 고급 AI와 26승 26패 (4초·6초 결과 같음 → 4초 사용)
    // 고급 AI가 깊게 비교한 후보는 그 점수를 쓰고, 어떤 자리도 1위보다 높게 보이지 않게 맞춤
    analyzeDeep(c, timeMs = 4000) {
      const cfg = LEVELS[4], keep = cfg.time;
      cfg.time = Math.round(timeMs * 0.75);
      let pick;
      try { pick = this.bestMove(c, 4); } finally { cfg.time = keep; }
      const why = this.why || { kind: 'search' }, deep = this.lastRoot;
      const rest = this.analyze(c, Math.max(600, Math.round(timeMs * 0.25)));
      if (pick < 0) return rest;
      const deepRate = new Map((deep || []).map((r) => [r.p, toWinRate(r.v)]));
      const certain = (r) => r.rate === 0 || r.rate === 100;
      let pickRate = why.kind === 'win' || why.kind === 'book' ? 100 : deepRate.get(pick);
      if (pickRate == null) pickRate = (rest.find((r) => r.p === pick) || { rate: 50 }).rate;
      const others = rest.filter((r) => r.p !== pick).map((r) => {
        let rate = certain(r) ? r.rate : deepRate.has(r.p) ? deepRate.get(r.p) : r.rate;
        if (rate >= pickRate && pickRate < 100) rate = Math.max(0, pickRate - 1);
        return { ...r, rate };
      }).sort((a, z) => z.rate - a.rate);
      const top = { p: pick, rate: pickRate, v: 0, depth: rest[0] ? rest[0].depth : 0, pick: true };
      if (why.kind === 'book') top.book = why.name;
      return [top, ...others];
    }
  }

  // 승률 표시용 VCT 설정 (대국 AI보다 조금 가볍게)
  const ANALYZE_VCT = { depth: 10, width: 12, budget: 40000, counter: 1 };
  const ANALYZE_GUARD = { depth: 8, width: 10, budget: 15000, each: 4000, counter: 1 };

  function toWinRate(v) {
    if (v >= WIN / 2) return 100;
    if (v <= -WIN / 2) return 0;
    const r = 100 / (1 + Math.exp(-v / WINRATE_SCALE));
    return Math.min(99, Math.max(1, Math.round(r)));
  }

  Search.useTT = true;
  O.Search = Search;
  O.LEVELS = LEVELS;
})(typeof self !== 'undefined' ? self : globalThis);
