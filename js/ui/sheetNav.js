// 창(시트) 공통 탐색: 좌측 상단 뒤로가기, 우측 상단 끄기, ESC 키 = 뒤로가기
// 각 창은 register(id, { back }) 로 뒤로가기 동작을 정할 수 있어요.
// draggable: true면 위 띠를 잡고 창을 옮길 수 있어요. onClose()는 창이 닫힐 때 불려요. back()이 true를 돌려주면 창 안에서 한 단계 뒤로 간 것이고, 아니면 창을 닫아요.
(function (root) {
  const O = root.Omok;
  const handlers = {};

  const close = (sheet) => {
    const h = handlers[sheet.id];
    if (h && h.onClose) h.onClose();
    sheet.hidden = true;
    resetPos(sheet);
  };

  // ---- 창 옮기기 (register에서 draggable: true인 창) ----
  // 위 띠를 잡고 끌면 창이 따라 움직이고, 뒤 배경이 투명해져 오목판이 보이고 둘 수도 있음
  // 띠를 두 번 누르거나 창을 닫으면 제자리로
  const resetPos = (sheet) => {
    const card = sheet.querySelector('.sheet-card');
    if (card) card.style.transform = '';
    sheet.classList.remove('moved');
    sheet._pos = null;
  };

  function enableDrag(sheet, bar) {
    let start = null;
    bar.addEventListener('pointerdown', (e) => {
      const h = handlers[sheet.id];
      if (!h || !h.draggable || e.target.closest('button')) return;
      const card = sheet.querySelector('.sheet-card');
      const pos = sheet._pos || { x: 0, y: 0 };
      start = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y, rect: card.getBoundingClientRect() };
      bar.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    bar.addEventListener('pointermove', (e) => {
      if (!start) return;
      const card = sheet.querySelector('.sheet-card');
      const r = start.rect, keep = 90; // 띠가 화면 안에 이만큼은 남게
      let dx = e.clientX - start.px, dy = e.clientY - start.py;
      dx = Math.max(-(r.right - keep), Math.min(innerWidth - keep - r.left, dx));
      dy = Math.max(-r.top, Math.min(innerHeight - 56 - r.top, dy));
      const x = start.x + dx, y = start.y + dy;
      sheet._pos = { x, y };
      card.style.transform = `translate(${x}px, ${y}px)`;
      sheet.classList.toggle('moved', Math.abs(x) + Math.abs(y) > 8);
    });
    const end = () => { start = null; };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) resetPos(sheet); });
  }

  const back = (sheet) => {
    const h = handlers[sheet.id];
    if (h && h.back && h.back()) return;
    close(sheet);
  };

  // 화면에 열려 있는 창 중 맨 위(문서상 가장 뒤) 창
  const topSheet = () => {
    const open = [...document.querySelectorAll('.sheet')].filter((s) => !s.hidden);
    return open[open.length - 1] || null;
  };

  function addBar(sheet) {
    const card = sheet.querySelector('.sheet-card');
    if (!card || card.querySelector('.sheet-top')) return;
    const bar = document.createElement('div');
    bar.className = 'sheet-top';
    bar.innerHTML =
      '<button type="button" class="sheet-x" data-nav="back" aria-label="뒤로가기">‹</button>' +
      '<span class="sheet-grip" aria-hidden="true"></span>' +
      '<button type="button" class="sheet-x" data-nav="close" aria-label="끄기">✕</button>';
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-nav]');
      if (!b) return;
      if (b.dataset.nav === 'back') back(sheet); else close(sheet);
    });
    card.prepend(bar);
    enableDrag(sheet, bar);
  }

  const SheetNav = {
    init() {
      document.querySelectorAll('.sheet').forEach(addBar);
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const s = topSheet();
        if (s) { e.preventDefault(); back(s); }
      });
    },
    register(id, opts) { handlers[id] = opts; },
  };

  O.SheetNav = SheetNav;
})(window);
