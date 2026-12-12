// 문제 풀기 (4·3으로 몰아 이기는 VCT 문제): 큰 판에서 풀고, 상대 수비는 고급 AI가 둠
// 규칙: 내 수는 매번 4나 열린 3(상대가 꼭 막아야 하는 수)이어야 하고, 상대가 4를 만들면 막아야 함. 오목을 만들면 성공
// 데이터: O.Puzzles (js/data/puzzles.js, 처음 열 때 불러옴). 푼 문제는 이 기기에 저장
(function (root) {
  const O = root.Omok;
  const $ = (id) => document.getElementById(id);
  const KEY = 'renju-omok-puzzles';
  const LEVELS = ['초급', '중급', '고급'];
  const DEF_TIME = 1500; // AI 수비 생각 시간(ms)
  const colorName = (c) => (c === O.BLACK ? '흑' : '백');

  function loadSolved() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function saveSolved(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 저장 불가 */ } }

  class PuzzleView {
    // view: 큰 판(BoardView), engine: EngineClient, onEnter/onExit: 대국 화면 숨기기·되돌리기
    // confirm(): '두 번 탭해서 두기'가 켜져 있으면 true (대국과 같은 방식으로 둠)
    constructor({ view, engine, onEnter, onExit, confirm }) {
      this.confirm = confirm || (() => false);
      this.ghost = -1;
      this.view = view;
      this.engine = engine;
      this.onEnter = onEnter;
      this.onExit = onExit;
      this.active = false;
      this.level = '초급';
      this.solved = loadSolved();
      $('pzListClose').addEventListener('click', () => { $('puzzles').hidden = true; });
      $('pzTabs').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-lvl]');
        if (!b) return;
        this.level = b.dataset.lvl;
        this._renderList();
      });
      $('pzList').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-k]');
        if (b) this.start(Number(b.dataset.k));
      });
      $('pzRetry').addEventListener('click', () => this.start(this.pz.k));
      $('pzAnswer').addEventListener('click', () => this._showAnswer());
      $('pzNext').addEventListener('click', () => this._next());
      $('pzToList').addEventListener('click', () => { this.close(); this.openList(); });
      $('pzExit').addEventListener('click', () => this.close());
    }

    async openList() {
      if (!O.Puzzles) {
        $('pzList').innerHTML = '<li class="empty">문제를 불러오는 중…</li>';
        $('puzzles').hidden = false;
        try { await O.loadScript('js/data/puzzles.js'); } catch (e) { $('pzList').innerHTML = '<li class="empty">문제를 불러오지 못했어요.</li>'; return; }
      }
      this._renderList();
      $('puzzles').hidden = false;
    }

    _renderList() {
      $('pzTabs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lvl === this.level)));
      const list = O.Puzzles.filter((p) => p.lvl === this.level);
      const done = list.filter((p) => this.solved[p.k]).length;
      $('pzSummary').textContent = `${this.level} ${list.length}문제 중 ${done}문제 풂 · 전체 ${O.Puzzles.filter((p) => this.solved[p.k]).length}/${O.Puzzles.length}`;
      $('pzList').innerHTML = list.map((p, i) => `<li><button class="pz-item${this.solved[p.k] ? ' done' : ''}" data-k="${p.k}">
        <b>${i + 1}</b><span>${colorName(p.side)}선</span>${this.solved[p.k] ? '<i>✓</i>' : ''}</button></li>`).join('');
    }

    // 문제 k를 처음 상태로 시작
    start(k) {
      const pz = O.Puzzles.find((p) => p.k === k);
      if (!pz) return;
      $('puzzles').hidden = true;
      this.pz = pz;
      this.board = O.createBoard();
      pz.moves.forEach((p, i) => { this.board[p] = i % 2 ? O.WHITE : O.BLACK; });
      this.played = [];
      this.ghost = -1;
      this.turn = pz.side;
      this.busy = false;
      this.over = false;
      this.answer = false;
      this.token = (this.token || 0) + 1;
      if (!this.active) { this.active = true; this.onEnter(); }
      const list = O.Puzzles.filter((p) => p.lvl === pz.lvl);
      $('pzTitle').textContent = `${pz.lvl} ${list.indexOf(pz) + 1}번`;
      this._say(`${colorName(pz.side)} 차례예요. 4와 열린 3으로 계속 몰아붙여 오목을 만드세요.`);
      this._render();
    }

    close() {
      if (!this.active) return;
      this.active = false;
      this.token++;
      this.engine.cancel('puzzle');
      this.onExit();
    }

    _next() {
      const list = O.Puzzles.filter((p) => p.lvl === this.pz.lvl);
      const i = list.indexOf(this.pz);
      const nx = list.slice(i + 1).find((p) => !this.solved[p.k]) || list[i + 1];
      if (nx) this.start(nx.k); else { this.close(); this.openList(); }
    }

    _say(t, kind) {
      const el = $('pzMsg');
      el.textContent = t;
      el.className = 'pz-msg' + (kind ? ' ' + kind : '');
    }

    _render() {
      const me = this.pz.side;
      this.view.set({
        board: this.board,
        last: this.played.length ? this.played[this.played.length - 1] : -1,
        numbers: this.played.length ? this.played : null,
        ghost: this.ghost,
        ghostColor: this.pz.side,
        rates: null,
        played: -1,
        forbidden: !this.over && !this.busy && this.turn === O.BLACK && me === O.BLACK ? this._forbidden() : [],
        winLine: null,
      });
      $('pzCount').textContent = `${this.played.length}수 진행`;
      $('pzAnswer').disabled = this.busy;
    }

    _forbidden() {
      const out = [];
      for (let p = 0; p < O.N * O.N; p++)
        if (!this.board[p] && this._near(p) && O.Rules.isForbidden(this.board, O.xOf(p), O.yOf(p))) out.push(p);
      return out;
    }

    _near(p) {
      const x = O.xOf(p), y = O.yOf(p);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        if (O.inside(x + dx, y + dy) && this.board[O.idx(x + dx, y + dy)]) return true;
      return false;
    }

    // 지금 둘 수 있는 '몰아붙이는 수': 상대 4를 막는 수(있으면 그것만), 아니면 4나 열린 3을 만드는 수
    _threatMoves(c) {
      const s = new O.Search(this.board);
      const g = s.genMoves(c, 2);
      if (g.win >= 0) return { win: g.win, set: new Set([g.win]) };
      if (g.forced) return { forced: true, set: new Set(g.moves) };
      return { set: new Set([...O.Threats.fourMoves(s.ev, c), ...O.VCT.threeMoves(s.ev, c)]) };
    }

    // 큰 판을 눌렀을 때 (main.js가 넘겨 줌)
    tap(p) {
      if (!this.active || this.over || this.busy || this.answer) return;
      const me = this.pz.side;
      if (this.turn !== me) return;
      const check = O.Rules.checkMove(this.board, p, me, 99);
      if (!check.ok) { this.ghost = -1; this._say(check.reason, 'warn'); this._render(); return; }
      if (this.confirm() && this.ghost !== p) { this.ghost = p; this._render(); return; }
      this.ghost = -1;
      const t = this._threatMoves(me);
      this._place(p, me);
      if (O.Rules.isWin(this.board, O.xOf(p), O.yOf(p), me)) return this._success();
      if (!t.set.has(p)) {
        this.over = true;
        this._say(t.forced ? '상대의 4를 막지 않았어요. 실패!' : '4나 열린 3이 아니라서 상대에게 반격할 틈을 줬어요. 실패!', 'fail');
        this._render();
        return;
      }
      this._defend();
    }

    _place(p, c) {
      this.board[p] = c;
      this.played.push(p);
      this.turn = O.other(c);
    }

    _defend() {
      const def = O.other(this.pz.side);
      this.busy = true;
      this._say('AI가 막는 중…');
      this._render();
      const token = this.token;
      this.engine.request('puzzle', { type: 'move', board: this.board, color: def, level: 4, time: DEF_TIME })
        .then(({ move }) => {
          if (token !== this.token) return;
          this.busy = false;
          if (move < 0 || this.board[move]) return this._success('상대가 더 막을 수가 없어요.');
          this._place(move, def);
          if (O.Rules.isWin(this.board, O.xOf(move), O.yOf(move), def)) {
            this.over = true;
            this._say('상대가 먼저 오목을 만들었어요. 실패!', 'fail');
          } else {
            const t = this._threatMoves(this.pz.side);
            this._say(t.forced ? `AI가 ${O.label(move)}에 4를 만들었어요. 먼저 막으세요.` : `AI가 ${O.label(move)}에 막았어요. 계속 몰아붙이세요.`);
          }
          this._render();
        })
        .catch(() => {});
    }

    _success(extra) {
      this.over = true;
      if (!this.answer) {
        this.solved[this.pz.k] = true;
        saveSolved(this.solved);
      }
      this._say(`${extra ? extra + ' ' : ''}성공! ${this.played.length}수 만에 풀었어요.`, 'ok');
      this._render();
    }

    // 정답 수순을 처음부터 한 수씩 보여 줌
    _showAnswer() {
      const pz = this.pz;
      this.token++;
      this.engine.cancel('puzzle');
      this.busy = false;
      this.answer = true;
      this.over = true;
      this.board = O.createBoard();
      pz.moves.forEach((p, i) => { this.board[p] = i % 2 ? O.WHITE : O.BLACK; });
      this.played = [];
      this.ghost = -1;
      let i = 0, c = pz.side;
      const token = this.token;
      const step = () => {
        if (token !== this.token || !this.active) return;
        if (i >= pz.sol.length) { this._say(`정답 수순 ${pz.sol.length}수예요. 숫자 순서대로 보세요. (상대 수비는 AI가 고른 한 가지 예)`, 'ok'); return; }
        this._place(pz.sol[i], c);
        c = O.other(c);
        i++;
        this._say(`정답 보기 ${i} / ${pz.sol.length}`);
        this._render();
        setTimeout(step, 650);
      };
      step();
    }
  }

  O.PuzzleView = PuzzleView;
})(self);
