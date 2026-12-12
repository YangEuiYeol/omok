// 복기 화면: 기보 목록, 한 수씩 넘기기, 최선 자리 표시, 승률 그래프, 실수 목록
(function (root) {
  const O = root.Omok;
  const R = () => O.Review;
  const $ = (id) => document.getElementById(id);
  const colorName = (c) => (c === O.BLACK ? '흑' : '백');
  const GRADE_COLOR = { best: '#ffd34d', good: '#4f9cf0', miss: '#f0a23a', blunder: '#e2554a' };

  class ReviewView {
    // onReplay(기보, 장면): 이 장면부터 AI와 다시 두기
    // onBook(수순): 지금 장면까지의 수순으로 주형·무적수 창 열기
    constructor({ view, engine, onEnter, onExit, onReplay, onBook }) {
      this.onBook = onBook;
      this.view = view;
      this.analyzer = new O.Review.ReviewAnalyzer(engine);
      this.onEnter = onEnter;
      this.onExit = onExit;
      this.onReplay = onReplay;
      this.rec = null;
      this.analysis = [];
      this.total = 0;
      this.done = false;
      this.s = 0;
      this.active = false;
      this._bind();
    }

    _bind() {
      $('recClose').addEventListener('click', () => { $('records').hidden = true; });
      $('recList').addEventListener('click', (e) => {
        const del = e.target.closest('[data-del]');
        if (del) {
          if (del.dataset.armed) { O.Records.remove(del.dataset.del); this.openList(); }
          else { del.dataset.armed = '1'; del.textContent = '삭제 확인'; }
          return;
        }
        const open = e.target.closest('[data-open]');
        if (open) { $('records').hidden = true; this.open(open.dataset.open); }
      });
      $('rvExit').addEventListener('click', () => this.close());
      $('rvBookBtn').addEventListener('click', () => {
        if (this.rec && this.onBook) this.onBook(this.rec.moves.slice(0, Math.max(3, this.s)));
      });
      // 이 장면부터 내가 고른 색(흑/백)으로 AI와 다시 두기
      const replay = (color) => {
        if (!this.rec || $('rvReplayB').disabled) return;
        const rec = this.rec, s = this.s;
        this.close();
        this.onReplay(rec, s, color);
      };
      $('rvReplayB').addEventListener('click', () => replay(O.BLACK));
      $('rvReplayW').addEventListener('click', () => replay(O.WHITE));
      $('rvNav').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || !this.rec) return;
        const n = this.rec.moves.length;
        const go = { first: 0, prev: this.s - 1, next: this.s + 1, last: n, mistake: this._nextMistake() }[b.dataset.go];
        if (go != null) this.step(go);
      });
      $('rvNextMistake').addEventListener('click', () => {
        const go = this._nextMistake();
        if (go != null) this.step(go);
      });
      $('rvSlider').addEventListener('input', (e) => this.step(Number(e.target.value)));
      $('rvList').addEventListener('click', (e) => {
        const b = e.target.closest('[data-i]');
        if (b) this.step(Number(b.dataset.i));
      });
      document.addEventListener('keydown', (e) => {
        if (!this.active) return;
        if (e.key === 'ArrowLeft') this.step(this.s - 1);
        if (e.key === 'ArrowRight') this.step(this.s + 1);
      });
      const svg = $('rvGraph').querySelector('svg');
      svg.addEventListener('pointerup', (e) => {
        if (!this.analysis.length) return;
        const r = svg.getBoundingClientRect();
        const k = Math.round(((e.clientX - r.left - 10) / Math.max(1, r.width - 20)) * Math.max(1, this.total - 1));
        const a = this.analysis[Math.max(0, Math.min(this.analysis.length - 1, k))];
        if (a) this.step(a.i);
      });
      this.graphRO = new ResizeObserver(() => this._drawGraph());
      this.graphRO.observe($('rvGraph'));
    }

    // 기보 목록 창
    openList() {
      const list = O.Records.list();
      $('recList').innerHTML = list.length ? list.map((r) => {
        const res = O.Records.resultText(r);
        return `<li>
          <button class="rec-open" data-open="${r.id}">
            <b class="res res-${res === '승' ? 'win' : res === '패' ? 'lose' : 'draw'}">${res}</b>
            <span><strong>${O.Records.dateText(r.date)}</strong>
            <small>${r.opening ? r.opening + ' · ' : ''}${(O.LEVELS[r.level] || O.LEVELS[4]).name} · 나 ${O.Records.colorText(r)} · ${r.moves.length}수${r.analysis ? ' · 분석 완료' : ''}</small></span>
          </button>
          <button class="rec-del" data-del="${r.id}">삭제</button>
        </li>`;
      }).join('') : '<li class="empty">아직 저장된 기보가 없어요. 게임을 끝까지 두면 자동으로 저장돼요.</li>';
      $('records').hidden = false;
    }

    open(id) {
      const rec = O.Records.get(id);
      if (!rec) return;
      this.rec = rec;
      this.active = true;
      this.analysis = rec.analysis || [];
      this.done = !!rec.analysis;
      this.total = rec.moves.filter((_, i) => O.Records.isMine(rec, i) && i >= Math.max(1, rec.base || 0)).length;
      const res = O.Records.resultText(rec);
      $('rvTitle').textContent = res === '승' ? '이긴 판 복기' : res === '패' ? '진 판 복기' : '무승부 복기';
      $('rvMeta').textContent = `${O.Records.dateText(rec.date)} · ${rec.opening ? rec.opening + ' · ' : ''}${(O.LEVELS[rec.level] || O.LEVELS[4]).name} · 나 ${O.Records.colorText(rec)}`;
      $('rvSlider').max = rec.moves.length;
      this.onEnter();
      // 첫 화면: 분석이 있으면 가장 큰 실수 직전, 없으면 처음부터
      this.step(this._worstStep() ?? 0);
      if (!this.done) this._runAnalysis();
      this._traceBook(rec);
    }

    // 무적수 자료와 어디까지 같은지 찾아 '무적수 밖' 표시
    _traceBook(rec) {
      this.book = null;
      $('rvBook').hidden = true;
      if (!O.BigBook) return;
      O.BigBook.trace(rec.moves).then((b) => {
        if (this.rec !== rec || !b) return;
        this.book = b;
        this._renderBook();
        this.step(this.s);
      }).catch(() => {});
    }

    _renderBook() {
      const b = this.book, el = $('rvBook'), moves = this.rec.moves;
      el.hidden = !b;
      if (!b) return;
      if (b.n >= moves.length) { el.textContent = '끝까지 무적수 자료 안의 수순이에요.'; return; }
      if (b.none) { el.textContent = '이 주형은 이 방향의 무적수 자료가 없어요.'; return; }
      const k = b.n; // 자료를 벗어난 수의 번호(0부터)
      const alt = b.next.length ? ` · 자료에는 ${b.next.slice(0, 4).map(O.label).join(', ')}` : '';
      el.innerHTML = `무적수: ${k}수까지 자료와 같아요. <b>${k + 1}수째 ${colorName(R().colorAt(k))} ${O.label(moves[k])}부터 무적수 밖</b>${alt}
        <button class="btn small" id="rvBookGo">그 장면 보기</button>`;
      $('rvBookGo').addEventListener('click', () => this.step(k + 1));
    }

    close() {
      this.analyzer.stop();
      this.active = false;
      this.rec = null;
      this.onExit();
    }

    _runAnalysis() {
      const rec = this.rec;
      this.analyzer.run(rec, (out, total) => {
        if (this.rec !== rec) return;
        this.analysis = out.slice();
        this.total = total;
        this.step(this.s);
      }).then((out) => {
        if (this.rec !== rec) return;
        this.done = true;
        this.analysis = out;
        O.Records.update(rec.id, { analysis: out });
        rec.analysis = out;
        this.step(this._worstStep() ?? this.s);
      }).catch(() => {});
    }

    _entry(s) { return this.analysis.find((a) => a.i === s) || null; }

    _mistakes() {
      return this.analysis.map((a) => ({ a, g: R().grade(a) })).filter((x) => x.g.key === 'miss' || x.g.key === 'blunder');
    }

    _nextMistake() {
      const m = this._mistakes().find((x) => x.a.i > this.s) || this._mistakes()[0];
      return m ? m.a.i : null;
    }

    _worstStep() {
      let worst = null, loss = 9;
      for (const a of this.analysis) {
        const g = R().grade(a);
        if ((g.loss || 0) > loss) { loss = g.loss; worst = a.i; }
      }
      return worst;
    }

    step(s) {
      if (!this.rec) return;
      const moves = this.rec.moves;
      this.s = Math.max(0, Math.min(moves.length, s));
      s = this.s;
      const entry = this._entry(s);
      let rates = null;
      if (entry) {
        rates = entry.top.slice();
        if (!rates.some((r) => r.p === entry.played)) rates.push({ p: entry.played, rate: entry.playedRate });
      }
      this.view.set({
        board: R().boardAt(moves, s),
        last: s ? moves[s - 1] : -1,
        numbers: moves.slice(0, s),
        ghost: -1,
        rates,
        played: entry ? entry.played : -1,
        playedColor: R().colorAt(s), // 분석한 수는 내 수라서 이 수의 색이 곧 내 색
        forbidden: [],
        winLine: null,
      });
      $('rvSlider').value = s;
      $('rvCount').textContent = `${s} / ${moves.length}수`;
      // 끝난 장면(오목 완성)에서는 다시 둘 수 없음
      const ended = s === moves.length && this.rec.winner;
      $('rvReplayB').disabled = $('rvReplayW').disabled = !!ended;
      $('rvReplayLabel').textContent = ended ? '끝난 장면이라 다시 둘 수 없어요'
        : `${s + 1}수째부터 AI와 다시 두기 · 다음은 ${s % 2 ? '백' : '흑'} 차례`;
      this._renderMove(s, entry);
      this._renderProgress();
      this._renderList();
      this._drawGraph();
    }

    _renderMove(s, entry) {
      const rec = this.rec, moves = rec.moves, el = $('rvMove');
      if (entry) {
        const g = R().grade(entry);
        el.innerHTML = `<span class="badge g-${g.key}">${g.text}</span>
          <span>${s + 1}수째 내 차례</span>
          <span class="pair">내가 둔 곳 <b>${O.label(entry.played)} · ${entry.playedRate}%</b></span>
          <span class="pair">최선 자리 <b>${O.label(entry.best)} · ${entry.bestRate}%</b></span>`;
      } else if (s >= moves.length) {
        el.textContent = `끝 · ${rec.winner ? colorName(rec.winner) + ' 승리' : '무승부'} (${moves.length}수)`;
      } else if (O.Records.isMine(rec, s)) {
        el.textContent = s === 0 ? '1수째: 첫 수는 천원 고정이라 분석하지 않아요.'
          : s < (rec.base || 0) ? `${s + 1}수째: ${rec.opening || '주형'}의 정해진 수라 분석하지 않아요.`
          : `${s + 1}수째 내 차례 · 분석 중…`;
      } else {
        el.textContent = `${s + 1}수째 AI 차례 → ${O.label(moves[s])}. 다음을 누르면 내 차례로 넘어가요.`;
      }
      // 방금 놓인 수가 무적수 자료를 벗어난 수면 표시
      const b = this.book;
      if (b && !b.none && b.n < moves.length && s === b.n + 1) {
        el.insertAdjacentHTML('afterbegin', `<span class="badge g-out">${s}수째 무적수 밖</span>`);
      }
    }

    _renderProgress() {
      const p = $('rvProgress');
      if (this.done) { p.hidden = true; return; }
      p.hidden = false;
      const n = this.analysis.length, t = Math.max(1, this.total);
      p.querySelector('i').style.width = (n / t) * 100 + '%';
      p.querySelector('span').textContent = `내 수 분석 중 ${n} / ${this.total} (한 수에 약 3초)`;
    }

    _renderList() {
      const list = this._mistakes();
      const html = list.map(({ a, g }) =>
        `<button data-i="${a.i}" class="${a.i === this.s ? 'on' : ''}">
          <i style="background:${GRADE_COLOR[g.key]}"></i>${a.i + 1}수 ${g.text}
          <small>${O.label(a.played)} → 최선 ${O.label(a.best)} (−${g.loss}%)</small></button>`).join('');
      $('rvList').innerHTML = html || `<p class="muted">${this.done ? '아쉬운 수 없이 잘 뒀어요.' : '분석이 끝나면 실수한 수가 여기에 모여요.'}</p>`;
    }

    // 내 승률 흐름 그래프 (실선: 내가 둔 수, 점선: 최선을 뒀다면)
    _drawGraph() {
      const svg = $('rvGraph').querySelector('svg');
      const W = svg.clientWidth, H = svg.clientHeight;
      if (!W || !this.rec) return;
      const n = Math.max(2, this.total);
      const x = (k) => 10 + (k / (n - 1)) * (W - 20);
      const y = (r) => 8 + (1 - r / 100) * (H - 16);
      const pts = this.analysis.map((a, k) => [x(k), y(a.playedRate), a]);
      const bestPts = this.analysis.map((a, k) => `${x(k)},${y(a.bestRate)}`).join(' ');
      const cur = this.analysis.findIndex((a) => a.i === this.s);
      svg.innerHTML = `
        <line x1="10" x2="${W - 10}" y1="${y(50)}" y2="${y(50)}" class="g-mid"/>
        <text x="${W - 10}" y="${y(50) - 4}" text-anchor="end" class="g-txt">50%</text>
        ${cur >= 0 ? `<line x1="${x(cur)}" x2="${x(cur)}" y1="4" y2="${H - 4}" class="g-cur"/>` : ''}
        <polyline points="${bestPts}" class="g-bestline"/>
        <polyline points="${pts.map((p) => p[0] + ',' + p[1]).join(' ')}" class="g-line"/>
        ${pts.map(([px, py, a], k) => `<circle cx="${px}" cy="${py}" r="${k === cur ? 6 : 4}" fill="${GRADE_COLOR[R().grade(a).key]}" class="g-dot"/>`).join('')}
        ${!pts.length ? `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="g-txt">분석 중…</text>` : ''}`;
    }
  }

  O.ReviewView = ReviewView;
})(self);
