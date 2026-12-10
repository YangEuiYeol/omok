// 같은 국면 기억표(트랜스포지션 테이블): 수순만 다르고 같은 국면을 다시 읽지 않도록 결과를 저장
// 국면 열쇠는 Evaluator의 조브리스트 해시(hLo, hHi) + 둘 차례 색
(function (root) {
  const O = root.Omok;

  const BITS = 19;                 // 약 52만 칸 (메모리 약 7MB)
  const SIZE = 1 << BITS, MASK = SIZE - 1;
  const EXACT = 1, LOWER = 2, UPPER = 3;

  class TTable {
    constructor() {
      this.lo = new Int32Array(SIZE);
      this.hi = new Int32Array(SIZE);
      this.val = new Int32Array(SIZE);
      this.move = new Int16Array(SIZE);
      this.depth = new Int8Array(SIZE);
      this.flag = new Uint8Array(SIZE);
      this.gen = new Uint8Array(SIZE);
      this.cur = 1;
    }

    // 새 계산을 시작할 때 부름: 이전 계산의 기록은 무시됨 (설정이 달랐을 수 있으므로)
    newSearch() {
      this.cur = (this.cur % 255) + 1;
      if (this.cur === 1) this.gen.fill(0);
    }

    _slot(lo, hi, c) {
      const i = (lo ^ (hi >>> 7) ^ (c * 0x2545f491)) & MASK;
      return (this.gen[i] === this.cur && this.lo[i] === lo && this.hi[i] === (hi ^ c)) ? i : -1;
    }

    // 찾으면 { v, depth, flag, move }, 없으면 null. v는 승리 점수를 ply에 맞게 되돌린 값
    probe(ev, c, ply, win) {
      const i = this._slot(ev.hLo | 0, ev.hHi | 0, c);
      if (i < 0) return null;
      let v = this.val[i];
      if (v >= win / 2) v -= ply; else if (v <= -win / 2) v += ply;
      return { v, depth: this.depth[i], flag: this.flag[i], move: this.move[i] };
    }

    // 깊이가 더 깊거나 다른 국면이면 덮어씀. 승리 점수는 ply와 무관하게 저장
    store(ev, c, ply, win, depth, v, flag, move) {
      const lo = ev.hLo | 0, hi = ev.hHi | 0;
      const i = (lo ^ (hi >>> 7) ^ (c * 0x2545f491)) & MASK;
      const same = this.gen[i] === this.cur && this.lo[i] === lo && this.hi[i] === (hi ^ c);
      if (same && this.depth[i] > depth) return;
      if (v >= win / 2) v += ply; else if (v <= -win / 2) v -= ply;
      this.lo[i] = lo; this.hi[i] = hi ^ c; this.val[i] = v;
      this.move[i] = move; this.depth[i] = depth; this.flag[i] = flag; this.gen[i] = this.cur;
    }
  }

  TTable.EXACT = EXACT;
  TTable.LOWER = LOWER;
  TTable.UPPER = UPPER;

  // 계산 하나(Worker 하나)에 표 하나를 같이 씀
  let shared = null;
  TTable.shared = () => shared || (shared = new TTable());

  O.TTable = TTable;
})(self);
