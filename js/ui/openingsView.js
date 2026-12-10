// 26주형 화면: 목록(작은 판 미리보기) → 터치하면 3수 기보 보기 → 흑/백으로 이어서 대국
(function (root) {
  const O = root.Omok;
  const $ = (id) => document.getElementById(id);

  const miniBoard = (...a) => O.MiniBoard(...a);

  class OpeningsView {
    constructor({ onPlay, engine }) {
      this.onPlay = onPlay;
      this.current = null;
      this.bookView = new O.BookView(engine);
      this._renderList();
      $('opClose').addEventListener('click', () => this.close());
      $('opBack').addEventListener('click', () => this._showList());
      $('openings').addEventListener('click', (e) => {
        const b = e.target.closest('[data-op]');
        if (b) this._showDetail(b.dataset.op);
      });
      $('opNav').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || !this.ref) return;
        const n = this.ref.m.length;
        const to = { first: 3, prev: this.step - 1, next: this.step + 1, last: n }[b.dataset.s];
        this._setStep(Math.max(3, Math.min(n, to)));
      });
      $('opFilter').addEventListener('click', (e) => {
        const b = e.target.closest('[data-f]');
        if (b) { this.filter = b.dataset.f; this._renderGames(); }
      });
      $('opGames').addEventListener('click', (e) => {
        const b = e.target.closest('[data-g]');
        if (b) this._selectGame(Number(b.dataset.g));
      });
      $('opBlack').addEventListener('click', () => this._play(O.BLACK));
      $('opWhite').addEventListener('click', () => this._play(O.WHITE));
    }

    _renderList() {
      const item = (o) => `<button class="op-item" data-op="${o.id}">
          ${miniBoard(o.moves, 5)}
          <span class="op-name">${o.name}<small>${o.hanja}</small></span>
          <span class="op-eval ev-${O.Openings.evalKey(o.eval)}">${O.Openings.evalLabel(o.eval)}</span>
          ${(O.BookData || []).some((b) => b.opening === o.id) || (O.BigBook && O.BigBook.hasView(o.id)) ? '<span class="op-book-badge">무적수</span>' : ''}
          ${this._games(o.id).length ? `<span class="op-count">실전 ${this._games(o.id).length}판</span>` : ''}
        </button>`;
      $('opDirect').innerHTML = O.Openings.LIST.filter((o) => o.kind === '직접').map(item).join('');
      $('opIndirect').innerHTML = O.Openings.LIST.filter((o) => o.kind === '간접').map(item).join('');
    }

    // 실전 기보 자료는 주형 목록을 처음 열 때 불러옴 (못 불러와도 목록·무적수 보기는 그대로 씀)
    _loadGames() {
      if (!this._gamesReady) {
        this._gamesReady = (O.ProGames ? Promise.resolve() : O.loadScript('js/data/proGames.js'))
          .then(() => {
            this._renderList();
            // 불러오는 사이에 상세 화면을 열었으면 실전 기보 목록을 채움
            if (this.current && !$('opDetail').hidden && this.ref === null) this._showGames();
          }, () => {});
      }
      return this._gamesReady;
    }

    open() {
      this._showList();
      $('openings').hidden = false;
      this._loadGames();
    }

    close() { $('openings').hidden = true; }

    // 복기 중인 수순(앞부분)으로 그 주형의 상세와 무적수 보기를 엶
    openFor(moves) {
      const cands = O.BigBook ? O.BigBook.orient(moves) : [];
      if (!cands.length) { this.open(); return false; }
      const id = cands[0].id;
      this._loadGames();
      this._showDetail(id, true);
      $('openings').hidden = false;
      this.bookView.openWith(id, cands.filter((c) => c.id === id).map((c) => c.moves)).then(() => {
        const el = $('opBook');
        if (!el.hidden) el.scrollIntoView({ block: 'start' });
      });
      return true;
    }

    // 상세 화면이면 목록으로 돌아가고 true, 목록이면 false(창 닫기)
    back() {
      if ($('opDetail').hidden) return false;
      this._showList();
      return true;
    }

    _showList() {
      $('opDetail').hidden = true;
      $('opListView').hidden = false;
    }

    // skipBook: 무적수 보기는 부른 쪽에서 따로 엶
    _showDetail(id, skipBook) {
      const o = O.Openings.get(id);
      if (!o) return;
      this.current = o;
      if (!skipBook) this.bookView.open(o.id);
      $('opName').textContent = `${o.name} (${o.hanja})`;
      $('opMeta').innerHTML = `${o.kind}주형 ${o.no}번 · <span class="op-eval ev-${O.Openings.evalKey(o.eval)}">${O.Openings.evalLabel(o.eval)}</span>`;
      // 실전 기보 목록 (처음엔 3수만 보여주고, 기보를 고르면 한 수씩 넘겨 볼 수 있음)
      this._showGames();
      this._setStep(3);
      $('opListView').hidden = true;
      $('opDetail').hidden = false;
      $('openings').querySelector('.op-card').scrollTop = 0;
    }

    _showGames() {
      const o = this.current;
      this.ref = null;
      this.sel = -1;
      this.filter = 'all';
      this.size = 9;
      const gs = this._games(o.id);
      $('opRef').hidden = true;
      $('opPro').hidden = !gs.length;
      $('opNone').hidden = !!gs.length;
      if (gs.length) {
        const cnt = (r) => gs.filter((g) => g.r === r).length;
        $('opProSum').textContent = `${gs.length}판 · 흑 ${cnt(1)}승 · 백 ${cnt(2)}승 · 무 ${cnt(0)}`;
        this._renderGames();
      }
    }

    // 주형별 실전 기보 (수순 문자열은 처음 쓸 때 칸 번호 배열로 바꿔 둠)
    _games(id) {
      const list = ((O.ProGames || {}).games || {})[id] || [];
      for (const g of list) {
        if (typeof g.m !== 'string') continue;
        const s = g.m, m = [];
        for (let i = 0; i + 1 < s.length; i += 2) m.push(parseInt(s[i + 1], 16) * O.N + parseInt(s[i], 16));
        g.m = m;
      }
      return list;
    }

    _renderGames() {
      const gs = this._games(this.current.id);
      for (const b of $('opFilter').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.f === this.filter));
      const res = { 1: '흑 승', 2: '백 승', 0: '무승부' };
      const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
      $('opGames').innerHTML = gs.map((g, k) => ({ g, k }))
        .filter(({ g }) => this.filter === 'all' || String(g.r) === this.filter)
        .map(({ g, k }) => `<button data-g="${k}" class="${k === this.sel ? 'on' : ''}">
            <b class="res res-${g.r === 1 ? 'b' : g.r === 2 ? 'w' : 'd'}">${res[g.r]}</b>
            <span>흑 ${esc(g.b)} · 백 ${esc(g.w)}<small class="src">${esc(g.s || '')}</small></span><small>${g.m.length}수</small></button>`).join('')
        || '<p class="muted-d">해당하는 기보가 없어요.</p>';
    }

    _selectGame(k) {
      const g = this._games(this.current.id)[k];
      if (!g) return;
      this.sel = k;
      this.ref = g;
      let far = 0;
      for (const m of g.m) far = Math.max(far, Math.abs(O.xOf(m) - 7), Math.abs(O.yOf(m) - 7));
      this.size = Math.min(15, Math.max(9, far * 2 + 3));
      $('opRefTitle').textContent = `흑 ${g.b} · 백 ${g.w}`;
      $('opRefResult').textContent = g.r === 1 ? '흑 승' : g.r === 2 ? '백 승' : '무승부';
      $('opRef').hidden = false;
      this._renderGames();
      this._setStep(g.m.length);
      $('opBoard').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    _setStep(step) {
      const o = this.current;
      this.step = step;
      const moves = this.ref ? this.ref.m.slice(0, step) : o.moves;
      $('opBoard').innerHTML = miniBoard(moves, this.size, { numbers: true, labels: true, markLast: step > 3 });
      if (step <= 3) {
        $('opMoves').textContent = `흑1 ${O.label(o.moves[0])} · 백2 ${O.label(o.moves[1])} · 흑3 ${O.label(o.moves[2])} · 다음은 백 4수 차례`;
      } else {
        const m = moves[step - 1];
        const end = this.ref && step === this.ref.m.length;
        const res = this.ref ? ({ 1: '흑 승', 2: '백 승', 0: '무승부' })[this.ref.r] : '';
        $('opMoves').textContent = `${step}수째 ${step % 2 ? '흑' : '백'} ${O.label(m)}` + (end ? ` · 여기서 끝 (${res})` : '');
      }
      if (this.ref) $('opStep').textContent = `${step} / ${this.ref.m.length}수`;
    }

    _play(color) {
      if (!this.current) return;
      this.close();
      this.onPlay(this.current, color);
    }
  }

  O.OpeningsView = OpeningsView;
})(self);
