// 형세 평가: 판의 모든 5칸 구간을 세어 점수를 매기고, 돌을 놓고 뺄 때마다 바뀐 부분만 다시 계산
(function (root) {
  const O = root.Omok;
  const { N, BLACK, DIRS } = O;

  // 한 구간에 내 돌만 k개 있을 때의 가치
  const SCORE = [0, 2, 20, 220, 2600, 1000000];

  // 모든 5칸 구간과, 칸마다 자신을 포함하는 구간 목록을 미리 만든다
  const WINDOWS = [];
  const WINDOW_DIR = [];
  const CELL_WINDOWS = Array.from({ length: N * N }, () => []);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      for (const [dx, dy] of DIRS) {
        const ex = x + 4 * dx, ey = y + 4 * dy;
        if (!O.inside(ex, ey)) continue;
        const cells = [];
        for (let k = 0; k < 5; k++) cells.push((y + k * dy) * N + (x + k * dx));
        const id = WINDOWS.length;
        WINDOWS.push(cells);
        WINDOW_DIR.push(DIRS.findIndex((d) => d[0] === dx && d[1] === dy));
        for (const c of cells) CELL_WINDOWS[c].push(id);
      }
    }
  }

  // 6칸 구간: 양 끝이 비어 있고 가운데 4칸에 한 색만 있으면 '열린' 모양 (열린 3, 열린 4 등)
  const W6_IN = [], W6_END = [];
  const CELL_W6 = Array.from({ length: N * N }, () => []); // [구간 번호, 가운데 칸이면 1 / 끝 칸이면 0]
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      for (const [dx, dy] of DIRS) {
        if (!O.inside(x + 5 * dx, y + 5 * dy)) continue;
        const cells = [];
        for (let k = 0; k < 6; k++) cells.push((y + k * dy) * N + (x + k * dx));
        const id = W6_IN.length;
        W6_IN.push(cells.slice(1, 5));
        W6_END.push([cells[0], cells[5]]);
        cells.forEach((c, k) => CELL_W6[c].push([id, k === 0 || k === 5 ? 0 : 1]));
      }
    }
  }

  // 학습용·평가용 특징 개수: 5칸 구간(색별 1~4개) 8개 + 열린 6칸 구간(색별 2~4개) 6개
  const NF = 14;

  // 주변 2칸 이내 이웃 (후보 수를 좁히는 데 사용)
  const NEAR = Array.from({ length: N * N }, (_, p) => {
    const x = p % N, y = (p / N) | 0, list = [];
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        if (!dx && !dy) continue;
        if (O.inside(x + dx, y + dy)) list.push((y + dy) * N + x + dx);
      }
    return list;
  });

  // 같은 국면을 알아보기 위한 해시 값 (칸·색마다 난수)
  let seed = 12345;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0);
  const ZOB = [null, [], []];
  for (let p = 0; p < N * N; p++) for (const c of [1, 2]) ZOB[c].push([rnd(), rnd() & 0x1fffff]);

  O.EvalTables = { WINDOWS, CELL_WINDOWS, WINDOW_DIR, W6_IN, W6_END, CELL_W6 };

  function windowValue(nb, nw) {
    if (nb && nw) return 0;
    return nb ? SCORE[nb] : -SCORE[nw];
  }

  class Evaluator {
    constructor(board) {
      this.b = O.createBoard();
      this.cnt = [null, new Uint8Array(WINDOWS.length), new Uint8Array(WINDOWS.length)];
      this.near = new Uint8Array(N * N);
      this.score = 0; // 흑 기준 점수
      this.fourWins = [0, 0, 0]; // 색별로 '4개 + 빈칸 1'인 구간 수
      this.stones = 0;
      // 특징 개수: f[0..7] = 5칸 구간 (흑 1~4, 백 1~4), f[8..13] = 열린 6칸 구간 (흑 2~4, 백 2~4)
      this.f = new Int32Array(NF);
      this.c6 = [null, new Uint8Array(W6_IN.length), new Uint8Array(W6_IN.length)];
      this.e6 = new Uint8Array(W6_IN.length);
      this.hLo = 0;
      this.hHi = 0;
      if (board) for (let p = 0; p < N * N; p++) if (board[p]) this.place(p, board[p]);
    }

    _countFour(w, sign) {
      const nb = this.cnt[1][w], nw = this.cnt[2][w];
      if (nb === 4 && nw === 0) this.fourWins[1] += sign;
      if (nw === 4 && nb === 0) this.fourWins[2] += sign;
    }

    // 5칸 구간 w의 특징 기여를 sign만큼 더하거나 뺌
    _f5(w, sign) {
      const nb = this.cnt[1][w], nw = this.cnt[2][w];
      if (nb && !nw && nb < 5) this.f[nb - 1] += sign;
      else if (nw && !nb && nw < 5) this.f[3 + nw] += sign;
    }

    // 6칸 구간 w의 특징 기여
    _f6(w, sign) {
      if (this.e6[w]) return;
      const nb = this.c6[1][w], nw = this.c6[2][w];
      if (nb >= 2 && !nw) this.f[6 + nb] += sign;
      else if (nw >= 2 && !nb) this.f[9 + nw] += sign;
    }

    _update6(p, c, d) {
      for (const [w, inner] of CELL_W6[p]) {
        this._f6(w, -1);
        if (inner) this.c6[c][w] += d; else this.e6[w] += d;
        this._f6(w, 1);
      }
    }

    place(p, c) {
      for (const w of CELL_WINDOWS[p]) {
        this.score -= windowValue(this.cnt[1][w], this.cnt[2][w]);
        this._countFour(w, -1);
        this._f5(w, -1);
        this.cnt[c][w]++;
        this.score += windowValue(this.cnt[1][w], this.cnt[2][w]);
        this._countFour(w, 1);
        this._f5(w, 1);
      }
      this._update6(p, c, 1);
      this.b[p] = c;
      this.stones++;
      this.hLo ^= ZOB[c][p][0];
      this.hHi ^= ZOB[c][p][1];
      for (const q of NEAR[p]) this.near[q]++;
    }

    remove(p) {
      const c = this.b[p];
      for (const w of CELL_WINDOWS[p]) {
        this.score -= windowValue(this.cnt[1][w], this.cnt[2][w]);
        this._countFour(w, -1);
        this._f5(w, -1);
        this.cnt[c][w]--;
        this.score += windowValue(this.cnt[1][w], this.cnt[2][w]);
        this._countFour(w, 1);
        this._f5(w, 1);
      }
      this._update6(p, c, -1);
      this.b[p] = 0;
      this.stones--;
      this.hLo ^= ZOB[c][p][0];
      this.hHi ^= ZOB[c][p][1];
      for (const q of NEAR[p]) this.near[q]--;
    }

    get key() { return this.hHi * 4294967296 + (this.hLo >>> 0); }

    // 둘 차례인 c 입장에서 본 특징 (내 것 먼저, 상대 것 다음)
    features(c) {
      const f = this.f;
      return c === BLACK
        ? [f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8], f[9], f[10], f[11], f[12], f[13]]
        : [f[4], f[5], f[6], f[7], f[0], f[1], f[2], f[3], f[11], f[12], f[13], f[8], f[9], f[10]];
    }

    // 둘 차례인 c 입장의 점수
    // 학습된 가중치(O.EvalWeights)가 있으면 '이길 확률의 로짓 × 2000', 없으면 기존 손으로 정한 점수
    evaluate(c) {
      const W = O.EvalWeights && O.EvalWeights[c];
      if (W) {
        const x = this.features(c);
        let z = W.b;
        for (let i = 0; i < NF; i++) z += W.w[i] * x[i];
        z = Math.max(-40, Math.min(40, z));
        return Math.round(z * 2000);
      }
      const s = c === BLACK ? this.score : -this.score;
      return Math.round(s * 1.0 + 30);
    }

    // 기존 손으로 정한 점수 (학습 비교용)
    handScore(c) {
      const s = c === BLACK ? this.score : -this.score;
      return s + 30;
    }

    // 빈 자리 p가 c에게 얼마나 좋은지 (공격 + 수비), 후보 정렬용
    pointValue(p, c) {
      const o = 3 - c;
      let atk = 0, def = 0;
      for (const w of CELL_WINDOWS[p]) {
        const mine = this.cnt[c][w], theirs = this.cnt[o][w];
        if (!theirs) atk += SCORE[mine + 1];
        if (!mine) def += SCORE[theirs + 1];
      }
      return atk + def * 0.85;
    }

    // 금수일 가능성이 있는 자리인지 빠르게 거르기 (흑 2개 이상인 방향이 둘 이상이거나 흑 4개 구간)
    mayBeForbidden(p) {
      let dirs = 0;
      for (const w of CELL_WINDOWS[p]) {
        const nb = this.cnt[1][w];
        if (nb >= 4) return true;
        if (nb >= 2 && !this.cnt[2][w]) dirs |= 1 << WINDOW_DIR[w];
      }
      return (dirs & (dirs - 1)) !== 0;
    }

    // p에 c를 두면 그 구간이 5가 되는지 (흑 장목은 rules에서 따로 확인)
    makesFive(p, c) {
      const o = 3 - c;
      for (const w of CELL_WINDOWS[p]) if (this.cnt[c][w] === 4 && !this.cnt[o][w]) return true;
      return false;
    }
  }

  O.Evaluator = Evaluator;
  O.EVAL_NF = NF;
  O.WIN_SCORE = 10000000;
})(typeof self !== 'undefined' ? self : globalThis);
