// 설정 저장/불러오기와 새 게임 창(내 돌, 난이도, 두 번 탭) 처리
(function (root) {
  const O = root.Omok;
  const KEY = 'renju-omok-settings';
  // atime: 자리별 승률 분석 시간(초). 1위 자리는 고급 AI 판단으로 정함 (6초도 실측상 차이가 없어 4초 고정)
  const DEFAULTS = { color: 1, level: 3, showRates: false, confirmTap: true, atime: 4 };

  function load() {
    try {
      const s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
      if (!O.LEVELS[s.level]) s.level = 4; // 없어진 난이도(최강)는 고급으로
      return s;
    }
    catch (e) { return { ...DEFAULTS }; }
  }

  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 저장 불가 환경 */ }
  }

  // 새 게임 창. onStart(설정)로 결과 전달
  function setupDialog(settings, onStart) {
    const sheet = document.getElementById('setup');
    const form = document.getElementById('setupForm');
    const confirmTap = document.getElementById('confirmTap');
    const draft = {};

    function paint() {
      for (const seg of form.querySelectorAll('.seg')) {
        const name = seg.dataset.name;
        for (const b of seg.querySelectorAll('button'))
          b.setAttribute('aria-pressed', String(Number(b.dataset.value) === draft[name]));
      }
    }

    form.addEventListener('click', (e) => {
      const b = e.target.closest('.seg button');
      if (!b) return;
      draft[b.closest('.seg').dataset.name] = Number(b.dataset.value);
      paint();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      sheet.hidden = true;
      onStart({ color: draft.color, level: draft.level, confirmTap: confirmTap.checked });
    });

    document.getElementById('setupCancel').addEventListener('click', () => { sheet.hidden = true; });

    return {
      open() {
        draft.color = settings.color;
        draft.level = settings.level;
        confirmTap.checked = settings.confirmTap;
        paint();
        sheet.hidden = false;
      },
    };
  }

  O.Settings = { load, save, setupDialog };
})(self);
