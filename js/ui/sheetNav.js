// 창(시트) 공통 탐색: 좌측 상단 뒤로가기, 우측 상단 끄기, ESC 키 = 뒤로가기
// 각 창은 register(id, { back }) 로 뒤로가기 동작을 정할 수 있어요.
// onClose()는 창이 닫힐 때 불려요. back()이 true를 돌려주면 창 안에서 한 단계 뒤로 간 것이고, 아니면 창을 닫아요.
(function (root) {
  const O = root.Omok;
  const handlers = {};

  const close = (sheet) => {
    const h = handlers[sheet.id];
    if (h && h.onClose) h.onClose();
    sheet.hidden = true;
  };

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
      '<button type="button" class="sheet-x" data-nav="close" aria-label="끄기">✕</button>';
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-nav]');
      if (!b) return;
      if (b.dataset.nav === 'back') back(sheet); else close(sheet);
    });
    card.prepend(bar);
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
