// 오목판 확대: 두 손가락으로 벌려 확대(최대 3배), 확대한 상태에서 한 손가락으로 끌어 옮김
// 손가락을 거의 움직이지 않고 떼면 '탭'으로 보고 onTap(화면 좌표)을 부름
// 확대 상태는 { z, ox, oy } (CSS 픽셀 기준: 화면 = 판 좌표 * z + o)
(function (root) {
  const O = root.Omok;

  const MAX = 3;
  const TAP_MOVE = 10; // 이만큼(px) 넘게 움직이면 탭이 아니라 끌기

  class BoardZoom {
    // onChange(): 확대·위치가 바뀌면 다시 그리기, onTap(x, y): 판 기준 좌표(확대 전 CSS px)
    constructor(canvas, { onChange, onTap, resetBtn }) {
      this.canvas = canvas;
      this.onChange = onChange;
      this.onTap = onTap;
      this.resetBtn = resetBtn;
      this.z = 1; this.ox = 0; this.oy = 0;
      this.pts = new Map(); // 누르고 있는 손가락 pointerId → {x, y}
      this.gesture = null;
      canvas.addEventListener('pointerdown', (e) => this._down(e));
      canvas.addEventListener('pointermove', (e) => this._move(e));
      canvas.addEventListener('pointerup', (e) => this._up(e, true));
      canvas.addEventListener('pointercancel', (e) => this._up(e, false));
      // 컴퓨터: Ctrl + 휠로 확대
      canvas.addEventListener('wheel', (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        const p = this._local(e);
        this._zoomAt(p.x, p.y, this.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
      }, { passive: false });
      if (resetBtn) resetBtn.addEventListener('click', () => this.reset());
      this._apply();
    }

    reset() { this.z = 1; this.ox = 0; this.oy = 0; this._apply(); }

    _size() { return this.canvas.clientWidth || 1; }

    _local(e) {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    // 판이 화면 밖으로 빠지지 않게 위치 제한
    _clamp() {
      const s = this._size();
      this.z = Math.min(MAX, Math.max(1, this.z));
      const min = s - s * this.z;
      this.ox = Math.min(0, Math.max(min, this.ox));
      this.oy = Math.min(0, Math.max(min, this.oy));
    }

    // 화면의 (x, y)가 가리키는 판 위 지점을 그대로 둔 채 확대 배율을 z로
    _zoomAt(x, y, z) {
      const bx = (x - this.ox) / this.z, by = (y - this.oy) / this.z;
      this.z = Math.min(MAX, Math.max(1, z));
      this.ox = x - bx * this.z;
      this.oy = y - by * this.z;
      this._apply();
    }

    _apply() {
      this._clamp();
      if (this.z < 1.02) { this.z = 1; this.ox = 0; this.oy = 0; }
      const zoomed = this.z > 1;
      // 확대 중에는 판 위 손가락 동작을 모두 앱이 받음 (화면 스크롤 대신 판 이동)
      this.canvas.style.touchAction = zoomed ? 'none' : 'pan-y';
      if (this.resetBtn) this.resetBtn.hidden = !zoomed;
      this.onChange();
    }

    _down(e) {
      this.pts.set(e.pointerId, this._local(e));
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      if (this.pts.size === 1) {
        const p = this._local(e);
        this.gesture = { type: 'tap', sx: p.x, sy: p.y, ox: this.ox, oy: this.oy };
      } else if (this.pts.size === 2) {
        const [a, b] = [...this.pts.values()];
        this.gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: this.z, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ox: this.ox, oy: this.oy };
      }
    }

    _move(e) {
      if (!this.pts.has(e.pointerId) || !this.gesture) return;
      const p = this._local(e);
      this.pts.set(e.pointerId, p);
      const g = this.gesture;
      if (g.type === 'pinch' && this.pts.size >= 2) {
        const [a, b] = [...this.pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        // 시작할 때 두 손가락 가운데가 가리키던 판 지점을 지금 가운데에 맞춤
        const bx = (g.cx - g.ox) / g.z, by = (g.cy - g.oy) / g.z;
        this.z = Math.min(MAX, Math.max(1, g.z * d / g.d));
        this.ox = cx - bx * this.z;
        this.oy = cy - by * this.z;
        this._apply();
        return;
      }
      if (g.type === 'tap' && Math.hypot(p.x - g.sx, p.y - g.sy) > TAP_MOVE) g.type = this.z > 1 ? 'pan' : 'none';
      if (g.type === 'pan') {
        this.ox = g.ox + (p.x - g.sx);
        this.oy = g.oy + (p.y - g.sy);
        this._apply();
      }
    }

    _up(e, ok) {
      if (!this.pts.has(e.pointerId)) return;
      const g = this.gesture;
      this.pts.delete(e.pointerId);
      if (this.pts.size > 0) {
        // 두 손가락 중 하나를 떼면 남은 손가락으로 이어서 옮길 수 있게
        if (g && g.type === 'pinch') {
          const p = [...this.pts.values()][0];
          this.gesture = { type: 'pan', sx: p.x, sy: p.y, ox: this.ox, oy: this.oy };
        }
        return;
      }
      this.gesture = null;
      if (ok && g && g.type === 'tap') {
        const p = this._local(e);
        this.onTap((p.x - this.ox) / this.z, (p.y - this.oy) / this.z);
      }
    }
  }

  O.BoardZoom = BoardZoom;
})(self);
