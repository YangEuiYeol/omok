// 오목판 그리기: 격자, 돌, 마지막 수, 금수 표시, 자리별 승률 표시, 탭 처리
(function (root) {
  const O = root.Omok;
  const { N, BLACK } = O;
  const STARS = [[3, 3], [11, 3], [7, 7], [3, 11], [11, 11]];

  // 승률 → 색 (낮음 빨강 · 중간 주황 · 높음 파랑)
  function rateColor(r, alpha) {
    const stops = [[0, [200, 62, 52]], [50, [226, 150, 40]], [100, [36, 104, 214]]];
    let a = stops[0], b = stops[2];
    if (r <= 50) b = stops[1]; else a = stops[1];
    const t = (r - a[0]) / (b[0] - a[0] || 1);
    const c = a[1].map((v, i) => Math.round(v + (b[1][i] - v) * t));
    return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }

  class BoardView {
    constructor(canvas, onTap) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onTap = onTap;
      this.state = { board: O.createBoard(), last: -1, ghost: -1, rates: null, forbidden: [], winLine: null, numbers: null, played: -1 };
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
      // 두 손가락 확대·끌어 옮기기, 탭은 확대를 되돌린 판 좌표로 받음 (boardZoom.js)
      this.zoom = O.BoardZoom
        ? new O.BoardZoom(canvas, { onChange: () => this.draw(), onTap: (x, y) => this._tapAt(x, y), resetBtn: document.getElementById('zoomReset') })
        : null;
      if (!this.zoom) canvas.addEventListener('pointerup', (e) => { const r = canvas.getBoundingClientRect(); this._tapAt(e.clientX - r.left, e.clientY - r.top); });
      this.resize();
    }

    set(partial) { Object.assign(this.state, partial); this.draw(); }

    resize() {
      const size = this.canvas.clientWidth;
      if (!size) return;
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = Math.round(size * dpr);
      this.canvas.height = Math.round(size * dpr);
      this.size = size;
      // 가장자리 여백: 좌표 글자가 들어갈 만큼만 (가장자리 돌과 겹치지 않게)
      const padCells = 0.95;
      this.cell = size / (N - 1 + padCells * 2);
      this.pad = this.cell * padCells;
      this.dpr = dpr;
      this.draw();
    }

    pos(i) { return this.pad + i * this.cell; }

    // (px, py): 확대 전 판 기준 CSS 좌표
    _tapAt(px, py) {
      const x = Math.round((px - this.pad) / this.cell);
      const y = Math.round((py - this.pad) / this.cell);
      if (O.inside(x, y)) this.onTap(O.idx(x, y));
    }

    draw() {
      const { ctx, cell, size } = this;
      if (!size) return;
      const s = this.state;
      const dpr = this.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      // 확대 중이면 판 전체를 배율·위치만큼 옮겨 그림
      const z = this.zoom ? this.zoom : { z: 1, ox: 0, oy: 0 };
      ctx.setTransform(dpr * z.z, 0, 0, dpr * z.z, dpr * z.ox, dpr * z.oy);

      // 격자와 화점
      ctx.strokeStyle = 'rgba(48,30,10,.78)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const p = Math.round(this.pos(i)) + 0.5;
        ctx.moveTo(this.pos(0), p); ctx.lineTo(this.pos(N - 1), p);
        ctx.moveTo(p, this.pos(0)); ctx.lineTo(p, this.pos(N - 1));
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(48,30,10,.85)';
      for (const [x, y] of STARS) {
        ctx.beginPath(); ctx.arc(this.pos(x), this.pos(y), Math.max(2, cell * 0.1), 0, Math.PI * 2); ctx.fill();
      }

      // 좌표: 위아래 A~P(I 없음, 기보 표기와 같음), 좌우 1~15(아래가 1)
      this._coords();

      // 금수 표시
      ctx.strokeStyle = 'rgba(180,30,30,.85)';
      ctx.lineWidth = Math.max(1.5, cell * 0.08);
      for (const p of s.forbidden) {
        const cx = this.pos(O.xOf(p)), cy = this.pos(O.yOf(p)), d = cell * 0.2;
        ctx.beginPath();
        ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d);
        ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d);
        ctx.stroke();
      }

      // 돌
      for (let p = 0; p < N * N; p++) if (s.board[p]) this._stone(p, s.board[p], 1);
      if (s.ghost >= 0 && !s.board[s.ghost]) this._stone(s.ghost, s.ghostColor || BLACK, 0.45);

      // 복기: 돌마다 수 번호 (마지막 수는 빨간 번호)
      if (s.numbers) this._numbers(s.numbers);

      // 마지막 수
      if (s.last >= 0 && !s.numbers) {
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.arc(this.pos(O.xOf(s.last)), this.pos(O.yOf(s.last)), cell * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }

      // 다섯 줄 강조
      if (s.winLine) {
        ctx.strokeStyle = '#ffd34d';
        ctx.lineWidth = Math.max(2, cell * 0.1);
        for (const p of s.winLine) {
          ctx.beginPath(); ctx.arc(this.pos(O.xOf(p)), this.pos(O.yOf(p)), cell * 0.5, 0, Math.PI * 2); ctx.stroke();
        }
      }

      if (s.rates) this._rates(s.rates);
      if (s.played >= 0) this._playedRing(s.played, s.playedColor);
    }

    _numbers(list) {
      const { ctx, cell } = this;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.max(8, cell * (list.length > 99 ? 0.3 : 0.38))}px "Noto Sans KR", system-ui, sans-serif`;
      list.forEach((p, i) => {
        const last = i === list.length - 1;
        ctx.fillStyle = last ? '#ff4d3d' : i % 2 === 0 ? '#f3efe4' : '#1a1a1a';
        ctx.fillText(String(i + 1), this.pos(O.xOf(p)), this.pos(O.yOf(p)) + 0.5);
      });
    }

    // 복기: 실제로 내가 둔 자리를 점선 테두리로 표시
    _playedRing(p, c) {
      const { ctx, cell } = this;
      ctx.save();
      ctx.setLineDash([cell * 0.14, cell * 0.1]);
      ctx.lineWidth = Math.max(2, cell * 0.1);
      ctx.strokeStyle = c === BLACK ? '#111' : '#fff';
      ctx.beginPath();
      ctx.arc(this.pos(O.xOf(p)), this.pos(O.yOf(p)), cell * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _stone(p, c, alpha) {
      const { ctx, cell } = this;
      const x = this.pos(O.xOf(p)), y = this.pos(O.yOf(p)), r = cell * 0.47;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = 'rgba(0,0,0,.35)';
      ctx.shadowBlur = cell * 0.12;
      ctx.shadowOffsetY = cell * 0.06;
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      if (c === BLACK) { g.addColorStop(0, '#5a5a5a'); g.addColorStop(1, '#0b0b0b'); }
      else { g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfcbc2'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    _coords() {
      const { ctx, cell, size } = this;
      const off = this.pad * 0.27;
      ctx.fillStyle = 'rgba(70,45,15,.8)';
      ctx.font = `600 ${Math.max(8, cell * 0.34)}px "Noto Sans KR", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < N; i++) {
        const t = O.COLS[i], n = String(N - i), p = this.pos(i);
        ctx.fillText(t, p, off);
        ctx.fillText(t, p, size - off);
        ctx.fillText(n, off, p);
        ctx.fillText(n, size - off, p);
      }
    }

    // 후보 자리마다 승률 원과 숫자, 1위 자리는 금색 테두리
    _rates(list) {
      const { ctx, cell } = this;
      const font = Math.max(10, cell * 0.44);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      list.forEach((r, i) => {
        const x = this.pos(O.xOf(r.p)), y = this.pos(O.yOf(r.p));
        ctx.fillStyle = rateColor(r.rate, i === 0 ? 0.95 : 0.8);
        ctx.beginPath(); ctx.arc(x, y, cell * 0.44, 0, Math.PI * 2); ctx.fill();
        if (i === 0) {
          ctx.strokeStyle = '#ffd34d';
          ctx.lineWidth = Math.max(2, cell * 0.11);
          ctx.stroke();
        }
        ctx.fillStyle = '#fff';
        ctx.font = `700 ${font}px "Noto Sans KR", system-ui, sans-serif`;
        ctx.fillText(String(r.rate), x, y + 0.5);
      });
    }
  }

  O.BoardView = BoardView;
  O.rateColor = rateColor;
})(self);
