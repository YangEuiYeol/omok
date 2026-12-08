// 무적수 보기: 주형 상세 창에서 백 응수를 골라가며 흑의 무적수를 한 수씩 따라가 봄
(function (root) {
  const O = root.Omok;
  const $ = (id) => document.getElementById(id);
  const MARKS = 'abcdefghijklmnopqrstuvwxyz';

  class BookView {
    constructor() {
      this.book = null;
      $('bkOpts').addEventListener('click', (e) => {
        const b = e.target.closest('[data-p]');
        if (b) this._choose(Number(b.dataset.p));
      });
      $('bkBack').addEventListener('click', () => this._back());
      $('bkReset').addEventListener('click', () => this._reset());
    }

    // 주형 id에 무적수 자료가 있으면 보여주고, 없으면 숨김
    // 작은 자료(books.js)는 바로, 큰 자료(bigbook 파일)는 불러온 뒤에 보여 줌
    async open(openingId) {
      const token = (this.token = (this.token || 0) + 1);
      this.book = O.Book ? O.Book.tree(openingId) : null;
      if (!this.book && O.BigBook && O.BigBook.VIEW[openingId]) {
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

    _reset() {
      this.moves = [];
      this.node = this.book.tree;
      this.history = [];
      // 주형의 처음 3수는 자동으로 놓음
      for (let i = 0; i < 3 && this.node.kids.size; i++) this._push([...this.node.kids.keys()][0]);
      this._autoBlack();
      this._render();
    }

    _push(p) {
      this.moves.push(p);
      this.node = this.node.kids.get(p);
    }

    // 흑 차례이고 무적수가 하나뿐이면 바로 놓음
    _autoBlack() {
      while (this.moves.length % 2 === 0 && this.node.kids.size === 1) this._push([...this.node.kids.keys()][0]);
    }

    _choose(p) {
      if (!this.node.kids.has(p)) return;
      this.history.push({ moves: this.moves.slice(), node: this.node });
      this._push(p);
      this._render();
    }

    _back() {
      const h = this.history.pop();
      if (!h) return;
      this.moves = h.moves;
      this.node = h.node;
      this._render();
    }

    _render() {
      const kids = [...this.node.kids.entries()].sort((a, z) => z[1].lines - a[1].lines);
      const blackTurn = this.moves.length % 2 === 0;
      const marks = kids.map(([p], i) => ({ p, text: MARKS[i] || '' }));
      const size = O.MiniBoard.fitSize([...this.moves, ...kids.map(([p]) => p)]);
      $('bkBoard').innerHTML = O.MiniBoard(this.moves, size, { numbers: true, labels: true, markLast: this.moves.length > 3, marks });

      const n = this.moves.length;
      const last = this.moves[n - 1];
      let line;
      if (n <= 3) line = '주형 3수 · 다음은 백 4수';
      else line = n % 2 ? `${n}수째 흑 ${O.label(last)} (무적수) · 다음은 백 차례` : `${n}수째 백 ${O.label(last)} · 다음은 흑 차례`;
      $('bkLine').textContent = line;

      let html;
      if (!kids.length) {
        html = `<p class="bk-end">${n % 2 ? '자료의 수순이 여기서 끝나요. 흑이 이기는 모양으로 정리된 장면이에요.' : '자료에 이 다음 흑 수가 없어요.'}</p>`;
      } else {
        if (blackTurn && kids.length === 1) {
          // 흑 무적수가 하나면 '다음' 버튼 하나로 한 수씩 넘김
          const [p] = kids[0];
          html = `<p class="bk-who">흑의 무적수 자리 (판의 a)</p><button class="btn small wide bk-next" data-p="${p}">흑 무적수 ${O.label(p)} 두기 ›</button>`;
        } else {
          const who = blackTurn ? '흑의 무적수가 여러 개예요 (판의 글자)' : '백이 둘 수 있는 자리 (판의 글자)';
          html = `<p class="bk-who">${who}</p><div class="bk-grid">` + kids.map(([p, k], i) =>
            `<button class="bk-opt ${blackTurn ? 'is-b' : ''}" data-p="${p}"><b>${MARKS[i] || ''}</b>${O.label(p)}<small>${k.lines}갈래</small></button>`).join('') + '</div>';
        }
      }
      $('bkOpts').innerHTML = html;
      $('bkBack').disabled = !this.history.length;
    }
  }

  O.BookView = BookView;
})(self);
