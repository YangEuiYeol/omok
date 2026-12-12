// 대국 상태: 판, 기보, 차례, 승패, 무르기
(function (root) {
  const O = root.Omok;
  const { N, BLACK, WHITE, DIRS } = O;

  class Game {
    constructor() { this.reset(BLACK, 3); }

    reset(humanColor, level) {
      this.board = O.createBoard();
      this.moves = [];
      this.human = humanColor;
      this.ai = O.other(humanColor);
      this.level = level;
      this.winner = 0;
      this.over = false;
      this.winLine = null;
      this.saved = false; // 기보 저장 여부
      this.base = 0; // 무르기로 되돌릴 수 없는 시작 수 (주형으로 시작하면 3)
      this.opening = null; // 주형으로 시작했을 때 주형 이름
      this.resigned = 0; // 온라인 대전에서 기권한 쪽 색
      this.timedOut = 0; // 온라인 대전에서 시간패한 쪽 색
      this.swaps = []; // 흑백을 바꾼 시점(그때까지 놓인 수 개수). 기보에 저장해 수마다 누가 뒀는지 알 수 있게 함
      this.undoFloor = 0; // 무르기로 넘어갈 수 없는 수 개수 (흑백을 바꾼 시점)
    }

    // 주형 등 정해진 수순으로 시작
    loadMoves(moves, openingName) {
      for (const p of moves) this.play(p);
      this.base = this.moves.length;
      this.opening = openingName || null;
    }

    // 무르기로 돌아갈 수 있는 가장 앞 (주형의 정해진 수, 흑백을 바꾼 시점)
    _floor() { return Math.max(this.base, this.undoFloor); }

    // 시작 수(또는 흑백을 바꾼 뒤) 이후에 내가 둔 수가 있어야 무를 수 있음
    canUndo() {
      for (let i = Math.max(this._floor(), 1); i < this.moves.length; i++)
        if ((i % 2 === 0 ? BLACK : WHITE) === this.human) return true;
      return false;
    }

    get toMove() { return this.moves.length % 2 === 0 ? BLACK : WHITE; }
    get last() { return this.moves.length ? this.moves[this.moves.length - 1] : -1; }
    // 지금 판 그대로 내 돌과 AI 돌을 바꿈
    // 바꾼 시점을 기록해 두고, 그 앞의 수는 무르지 못하게 함 (앞의 수는 다른 색으로 둔 수라서)
    swapSides() {
      this.human = O.other(this.human);
      this.ai = O.other(this.ai);
      const n = this.moves.length;
      // 같은 자리에서 두 번 바꾸면 원래대로이니 기록도 지움
      if (this.swaps[this.swaps.length - 1] === n) this.swaps.pop();
      else this.swaps.push(n);
      this.undoFloor = this.swaps.length ? this.swaps[this.swaps.length - 1] : 0;
    }

    isHumanTurn() { return !this.over && this.toMove === this.human; }

    play(p) {
      if (this.over) return { ok: false, reason: '대국이 끝났어요' };
      const c = this.toMove;
      const check = O.Rules.checkMove(this.board, p, c, this.moves.length);
      if (!check.ok) return check;
      this.board[p] = c;
      this.moves.push(p);
      const x = O.xOf(p), y = O.yOf(p);
      if (O.Rules.isWin(this.board, x, y, c)) {
        this.over = true;
        this.winner = c;
        this.winLine = this._findLine(x, y, c);
      } else if (this.moves.length >= N * N) {
        this.over = true;
      }
      return { ok: true };
    }

    // 내 차례로 돌아갈 때까지 되돌리기 (보통 AI 수 + 내 수)
    undo() {
      if (!this.canUndo()) return false;
      do {
        this.board[this.moves.pop()] = 0;
      } while (this.moves.length > this._floor() && this.toMove !== this.human);
      this.over = false;
      this.winner = 0;
      this.winLine = null;
      return true;
    }

    _findLine(x, y, c) {
      for (const [dx, dy] of DIRS) {
        const cells = [O.idx(x, y)];
        for (const s of [1, -1]) {
          let i = x + s * dx, j = y + s * dy;
          while (O.inside(i, j) && this.board[O.idx(i, j)] === c) { cells.push(O.idx(i, j)); i += s * dx; j += s * dy; }
        }
        if (cells.length >= 5) return cells;
      }
      return null;
    }

    // 지금 흑이 둘 수 없는 금수 자리 (돌 주변만 확인)
    forbiddenPoints() {
      const out = [];
      if (this.over || this.toMove !== BLACK) return out;
      for (let p = 0; p < N * N; p++) {
        if (this.board[p] || !this._hasNeighbor(p)) continue;
        if (O.Rules.isForbidden(this.board, O.xOf(p), O.yOf(p))) out.push(p);
      }
      return out;
    }

    _hasNeighbor(p) {
      const x = O.xOf(p), y = O.yOf(p);
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          if (O.inside(x + dx, y + dy) && this.board[O.idx(x + dx, y + dy)]) return true;
      return false;
    }
  }

  O.Game = Game;
})(self);
