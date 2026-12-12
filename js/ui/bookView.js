// 무적수 보기: 주형 상세 창에서 백 응수를 골라가며 흑의 무적수를 한 수씩 따라가 봄
(function (root) {
  const O = root.Omok;
  const $ = (id) => document.getElementById(id);
  const MARKS = 'abcdefghijklmnopqrstuvwxyz';

  const AI_TIME = 5000; // AI 연구: 자료 밖 흑 수 찾는 시간(ms)
  const WHITE_TIME = 3000; // 백 차례 추천 자리 찾는 시간(ms)
  const AI_KEY = 'omok.bookAI'; // AI 추천 켜기/끄기 저장 (다음에 열 때도 유지)

  function loadAiOn() {
    try { return localStorage.getItem(AI_KEY) !== 'off'; } catch (e) { return true; }
  }
  function saveAiOn(on) {
    try { localStorage.setItem(AI_KEY, on ? 'on' : 'off'); } catch (e) { /* 저장 불가 환경 */ }
  }

  class BookView {
    constructor(engine) {
      this.engine = engine;
      this.book = null;
      $('bkOpts').addEventListener('click', (e) => {
        const b = e.target.closest('[data-p]');
        if (b) this._choose(Number(b.dataset.p));
        if (e.target.closest('#bkAsk')) this._askAI();
      });
      // 판을 직접 누르면 그 자리에 다음 돌을 둠 (자료 밖이면 AI 연구로 이어감)
      $('bkBoard').addEventListener('click', (e) => {
        const svg = $('bkBoard').querySelector('svg');
        if (!svg || !this.book) return; // AI가 생각 중이어도 바로 둘 수 있음 (그 생각은 멈춤)
        const p = O.MiniBoard.pointAt(svg, this.size, e.clientX, e.clientY);
        if (p >= 0) this._choose(p);
      });
      // AI 추천 켜기/끄기: 끄면 AI 연구·추천을 멈추고 자료 수순만 보여 줌
      this.aiOn = loadAiOn();
      this._showAiSwitch();
      $('bkAiToggle').addEventListener('click', () => {
        this.aiOn = !this.aiOn;
        saveAiOn(this.aiOn);
        this._showAiSwitch();
        if (!this.book) return;
        if (this.aiOn) { this._render(); this._afterMove(); }
        else { this._stopAI(); this._render(); }
      });
      $('bkBack').addEventListener('click', () => this._back());
      $('bkReset').addEventListener('click', () => this._reset());
    }

    // 주형 id에 무적수 자료가 있으면 보여주고, 없으면 숨김
    // 작은 자료(books.js)는 바로, 큰 자료(bigbook 파일)는 불러온 뒤에 보여 줌
    async open(openingId) {
      const token = (this.token = (this.token || 0) + 1);
      this._stopAI();
      this.book = O.Book ? O.Book.tree(openingId) : null;
      // 큰 자료가 있는 주형은 작은 책과 합쳐서 보여 줌
      if (O.BigBook && O.BigBook.AVAILABLE.includes(openingId)) {
        $('opBook').hidden = false;
        $('bkSrc').textContent = '무적수 자료를 불러오는 중…';
        $('bkBoard').innerHTML = '';
        $('bkLine').textContent = '';
        $('bkOpts').innerHTML = '';
        const book = await O.BigBook.viewTree(openingId).catch(() => null);
        if (token !== this.token) return; // 그 사이 다른 주형을 열었음
        if (!book) { $('bkSrc').textContent = '무적수 자료를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; return; }
        this.book = book;
      }
      $('opBook').hidden = !this.book;
      if (!this.book) return;
      $('bkSrc').textContent = `자료: ${this.book.source}`;
      this._reset();
    }

    // empty: 처음 3수도 놓지 않고 빈 판에서 (수순 따라 놓기용)
    _reset(empty) {
      this._stopAI();
      this.moves = [];
      this.node = this.book.tree;
      this.history = [];
      this.ai = new Set();   // AI 연구로 둔 수의 번호(0부터)
      this.outAt = -1;       // 자료를 벗어난 첫 수의 번호
      if (empty) return;
      // 주형의 처음 3수는 자동으로 놓음
      for (let i = 0; i < 3 && this.node.kids.size; i++) this._push([...this.node.kids.keys()][0]);
      this._autoBlack();
      this._render();
      this._afterMove();
    }

    _push(p) {
      this.moves.push(p);
      this.node = this.node ? this.node.kids.get(p) || null : null;
    }

    // 흑 차례이고 무적수가 하나뿐이면 바로 놓음
    _autoBlack() {
      while (this.node && this.moves.length % 2 === 0 && this.node.kids.size === 1) this._push([...this.node.kids.keys()][0]);
    }

    _snapshot() {
      this.history.push({ moves: this.moves.slice(), node: this.node, ai: new Set(this.ai), outAt: this.outAt });
    }

    // 다음 돌 두기: 자료에 있으면 자료대로, 없으면 '자료 밖'으로 두고 흑 차례면 AI에게 물음
    // 주형을 열고 주어진 수순(주형 방향)을 따라 놓음. 대칭 후보가 여럿이면 자료와 가장 오래 같은 쪽
    async openWith(openingId, candidates) {
      await this.open(openingId);
      if (!this.book || !candidates.length) return;
      const depth = (ms) => { let node = this.book.tree, n = 0; for (const p of ms) { node = node.kids.get(p); if (!node) break; n++; } return n; };
      const best = candidates.reduce((a, c) => (depth(c) > depth(a) ? c : a));
      this._reset(true);
      for (const p of best) {
        if (this._over()) break;
        this._choose(p, true);
      }
      this._render();
      this._afterMove();
    }

    // quiet: 수순 따라 놓기 중이라 AI에게 묻지 않음
    _choose(p, quiet) {
      if (this.moves.includes(p)) return;
      const color = this.moves.length % 2 === 0 ? O.BLACK : O.WHITE;
      const board = this._board();
      if (color === O.BLACK && O.Rules.isForbidden(board, O.xOf(p), O.yOf(p))) return;
      if (this._over()) return;
      const suggested = this.suggest;
      this._stopAI();
      this._snapshot();
      const inBook = this.node && this.node.kids.has(p);
      // AI가 찾아 둔 자리에 직접 두면 'AI 연구' 수로 표시
      if (suggested === p) this.ai.add(this.moves.length);
      if (!inBook && this.outAt < 0) this.outAt = this.moves.length;
      this._push(p);
      if (quiet) return;
      this._render();
      this._afterMove();
    }

    _board() {
      const b = O.createBoard();
      this.moves.forEach((m, i) => { b[m] = i % 2 ? O.WHITE : O.BLACK; });
      return b;
    }

    // 마지막 수로 오목이 완성됐는지
    _over() {
      const n = this.moves.length;
      if (!n) return false;
      const b = this._board(), m = this.moves[n - 1];
      return O.Rules.isWin(b, O.xOf(m), O.yOf(m), (n - 1) % 2 ? O.WHITE : O.BLACK);
    }

    _showAiSwitch() {
      const t = $('bkAiToggle');
      t.setAttribute('aria-checked', String(this.aiOn));
      t.querySelector('.switch-text').textContent = this.aiOn ? '켜짐' : '꺼짐';
    }

    // 흑 차례에 바로 이길 수 있는 수: 오목 자리 또는 연속 4(VCF) 첫 수. 없으면 -1
    // 자료의 긴 수순 대신 이 수를 먼저 보여 줌 (AI 추측이 아니라 확실한 승리라서 AI 끄기와 상관없이 보여 줌)
    _quickWin() {
      if (this.moves.length % 2 !== 0 || this._over() || !O.Search || !O.Threats) return { p: -1 };
      const key = this.moves.join(',');
      if (this._qwKey === key) return this._qw;
      const s = new O.Search(this._board());
      const g = s.genMoves(O.BLACK, 2);
      let r = { p: -1 };
      if (g.win >= 0) r = { p: g.win, kind: '오목' };
      else if (!g.forced) {
        const v = O.Threats.findVCF(s, O.BLACK, 14, 4000);
        if (v >= 0) r = { p: v, kind: '연속 4' };
      }
      this._qwKey = key;
      this._qw = r;
      return r;
    }

    // 수가 놓인 뒤: 백 차례면 백 추천 자리를, 자료가 없는 흑 차례면 흑 수를 AI에게 물음
    _afterMove() {
      if (this._over() || !this.aiOn) return;
      const blackTurn = this.moves.length % 2 === 0;
      if (blackTurn && this._quickWin().p >= 0) return; // 바로 이기는 수가 있으면 AI에게 묻지 않음
      if (!blackTurn || !(this.node && this.node.kids.size)) this._askAI();
    }

    // 고급 AI가 지금 차례의 좋은 자리를 찾음. 찾은 자리는 판에 'AI'로 표시만 하고 두는 건 직접
    _askAI() {
      if (!this.engine || !this.aiOn || this.thinking || this._over()) return;
      const color = this.moves.length % 2 === 0 ? O.BLACK : O.WHITE;
      // 같은 국면에서 이미 고른 AI 추천(대국 승률 포함)이 있으면 그대로 보여 줌
      const board = this._board();
      const known = O.AIMemo ? O.AIMemo.get(board) : -1;
      if (known >= 0) { this.aiFail = false; this.suggest = known; this._render(); return; }
      const token = (this.aiToken = (this.aiToken || 0) + 1);
      this.thinking = true;
      this._render();
      this.engine.request('research', { type: 'move', board, color, level: 4, moves: this.moves.slice(), time: color === O.BLACK ? AI_TIME : WHITE_TIME })
        .then(({ move }) => {
          if (token !== this.aiToken) return;
          this.thinking = false;
          if (move < 0 || this.moves.includes(move)) { this.aiFail = true; this._render(); return; }
          this.aiFail = false;
          if (O.AIMemo) O.AIMemo.put(board, move);
          this.suggest = move;
          this._render();
        })
        .catch(() => {});
    }

    _stopAI() {
      if (this.thinking && this.engine) this.engine.cancel('research');
      this.aiToken = (this.aiToken || 0) + 1;
      this.thinking = false;
      this.aiFail = false;
      this.suggest = -1;
    }

    _back() {
      const h = this.history.pop();
      if (!h) return;
      this._stopAI();
      this.moves = h.moves;
      this.node = h.node;
      this.ai = h.ai;
      this.outAt = h.outAt;
      this._render();
      this._afterMove();
    }

    _render() {
      const kids = this.node ? [...this.node.kids.entries()].sort((a, z) => z[1].lines - a[1].lines) : [];
      const blackTurn = this.moves.length % 2 === 0;
      const marks = kids.map(([p], i) => ({ p, text: MARKS[i] || '' }));
      if (this.suggest >= 0) marks.push({ p: this.suggest, text: 'AI' });
      const win = blackTurn ? this._quickWin() : { p: -1 };
      if (win.p >= 0) { const k = marks.findIndex((m) => m.p === win.p); if (k >= 0) marks.splice(k, 1); marks.push({ p: win.p, text: '승' }); }
      this.size = O.MiniBoard.fitSize([...this.moves, ...kids.map(([p]) => p)]);
      $('bkBoard').innerHTML = O.MiniBoard(this.moves, this.size, { numbers: true, labels: true, markLast: this.moves.length > 3, marks, rings: this.ai });

      const n = this.moves.length;
      const last = this.moves[n - 1];
      let line;
      if (n <= 3) line = '주형 3수 · 다음은 백 4수';
      else {
        const k = n - 1;
        const tag = this.ai.has(k) ? (n % 2 ? ' (AI 연구)' : ' (AI 추천)') : k === this.outAt ? ' (자료 밖)' : this.outAt >= 0 && k > this.outAt ? (n % 2 ? ' (직접 둠)' : '') : n % 2 ? ' (무적수)' : '';
        line = `${n}수째 ${n % 2 ? '흑' : '백'} ${O.label(last)}${tag} · ${this._over() ? `${n % 2 ? '흑' : '백'} 오목 완성` : `다음은 ${n % 2 ? '백' : '흑'} 차례`}`;
      }
      $('bkLine').textContent = line;

      let html;
      const tapHint = `<p class="bk-tip">목록에 없는 자리도 판을 눌러 둘 수 있어요.${this.aiOn ? ' 자료 밖이면 AI가 흑 응수를 찾아요(AI 연구, 고리 표시).' : ''}</p>`;
      const who = blackTurn ? '흑' : '백';
      // AI 추천 줄 (백 차례는 항상, 흑 차례는 자료가 없을 때)
      let rec = '';
      if (this.suggest >= 0) {
        const i = kids.findIndex(([p]) => p === this.suggest);
        const where = i >= 0 ? `자료의 ${MARKS[i] || ''}` : '자료 밖';
        rec = `<p class="bk-who">AI 추천 ${who} 자리: <b>${O.label(this.suggest)}</b> (판의 AI 표시 · ${where})</p>
          <button class="btn small wide bk-next bk-ai" data-p="${this.suggest}">AI 추천 ${O.label(this.suggest)} 두기 ›</button>`;
      } else if (this.thinking) {
        rec = `<p class="bk-tip">AI가 ${who} 추천 자리를 찾는 중… (약 ${(blackTurn ? AI_TIME : WHITE_TIME) / 1000}초) · 기다리지 않고 판을 눌러 바로 둬도 돼요.</p>`;
      }
      if (this._over()) {
        html = `<p class="bk-end">오목이 완성됐어요.${this.outAt >= 0 ? ' 자료 밖 수순은 AI 연구 결과라 확실한 무적수는 아니에요.' : ''}</p>`;
      } else if (!kids.length) {
        if (blackTurn) {
          html = rec || `<p class="bk-end">${this.aiFail ? 'AI가 둘 수를 찾지 못했어요.' : '자료에 이 다음 흑 수가 없어요.'}${this.aiOn ? '' : ' AI 추천이 꺼져 있어요. 판을 눌러 직접 둘 수 있어요.'}</p>` +
            (this.aiOn ? '<button class="btn small wide" id="bkAsk">AI에게 흑 수 묻기 (AI 연구)</button>' : '');
        } else {
          html = rec + `<p class="bk-end">${this.outAt >= 0 ? `자료 밖 수순이에요. 판을 눌러 백 수를 ${this.aiOn ? '두면 AI가 흑 응수를 찾아요.' : '둘 수 있어요.'}` : '자료의 수순이 여기서 끝나요. 흑이 이기는 모양으로 정리된 장면이에요. 판을 눌러 백 수를 더 둬 볼 수 있어요.'}</p>`;
        }
      } else if (blackTurn && kids.length === 1) {
        // 흑 무적수가 하나면 '다음' 버튼 하나로 한 수씩 넘김
        const [p] = kids[0];
        html = `<p class="bk-who">흑의 무적수 자리 (판의 a)</p><button class="btn small wide bk-next" data-p="${p}">흑 무적수 ${O.label(p)} 두기 ›</button>`;
      } else {
        const head = blackTurn ? '흑의 무적수가 여러 개예요 (판의 글자)' : '백이 둘 수 있는 자리 (판의 글자 · a가 가장 많이 연구된 방어)';
        html = (blackTurn ? '' : rec) + `<p class="bk-who">${head}</p><div class="bk-grid">` + kids.map(([p, k], i) =>
          `<button class="bk-opt ${blackTurn ? 'is-b' : ''} ${p === this.suggest ? 'is-ai' : ''}" data-p="${p}"><b>${MARKS[i] || ''}</b>${O.label(p)}<small>${k.lines}갈래</small></button>`).join('') + '</div>';
        if (!blackTurn) html += tapHint;
      }
      // 흑이 이미 이긴 판이면 자료 수순보다 바로 이기는 수를 맨 위에 보여 줌
      if (win.p >= 0 && !this._over()) {
        html = `<p class="bk-who">흑이 바로 이길 수 있어요 (판의 '승' · ${win.kind})</p>
          <button class="btn small wide bk-next bk-win" data-p="${win.p}">바로 이기는 수 ${O.label(win.p)} 두기 ›</button>` + html;
      }
      $('bkOpts').innerHTML = html;
      $('bkBack').disabled = !this.history.length;
    }
  }

  O.BookView = BookView;
})(self);
