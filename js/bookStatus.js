// 대국 수순이 무적수 자료 안인지 밖인지 알려 줌 (자리별 승률 카드에 표시)
// 자료 밖이면 몇 수째 어느 수부터 벗어났는지. 수순이 달라도 같은 국면이 자료에 있으면 자료 안으로 봄
(function (root) {
  const O = root.Omok;

  // 반환: null(주형 대국이 아니거나 자료가 없음) 또는 { inBook, text }
  async function check(moves) {
    if (!O.BigBook || !moves || moves.length < 3) return null;
    const r = await O.BigBook.trace(moves);
    if (!r) return null;
    if (r.n >= moves.length) return { inBook: true, text: '무적수 자료 안 · 지금 국면이 자료에 있어요' };
    // 순서만 다르고 같은 국면이 자료에 있으면 (흑 차례일 때 찾을 수 있음)
    if (moves.length % 2 === 0 && O.BigBook.blackMove(moves) >= 0) {
      return { inBook: true, text: '무적수 자료 안 · 수순은 달라도 같은 국면이 자료에 있어요' };
    }
    const k = r.n; // 0부터 센 첫 번째 자료 밖 수
    return {
      inBook: false,
      text: `무적수 자료 밖 · ${k + 1}수째 ${k % 2 ? '백' : '흑'} ${O.label(moves[k])}부터 · 지금 추천은 AI 계산이에요`,
    };
  }

  O.BookStatus = { check };
})(self);
