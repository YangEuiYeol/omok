// 백그라운드 계산 담당: 화면이 멈추지 않도록 AI 수 읽기와 승률 분석을 여기서 처리
importScripts('engine/board.js', 'engine/rules.js', 'engine/eval.js', 'engine/evalWeights.js', 'engine/threats.js', 'engine/vct.js', 'engine/quietThreats.js', 'engine/ttable.js', 'data/books.js', 'engine/book.js', 'engine/bookIndex.js', 'engine/bigbook.js', 'engine/search.js');

self.onmessage = async (e) => {
  const { id, type, board, color, level, moves, time } = e.data;
  // AI 수 고르기·승률 분석 모두, 그 주형의 큰 무적수 북 파일이 있으면 먼저 불러옴
  if (moves && self.Omok.BigBook) {
    const op = self.Omok.BigBook.openingOf(moves);
    if (op) await self.Omok.BigBook.ensure(op.id);
  }
  const search = new self.Omok.Search(Uint8Array.from(board));
  search.moves = moves || null;
  if (type === 'move') {
    // time이 오면 이번 한 번만 그 생각 시간으로 읽음 (무적수 보기의 AI 연구)
    const cfg = self.Omok.LEVELS[level], keep = cfg && cfg.time;
    if (time && cfg) cfg.time = time;
    try { self.postMessage({ id, type, move: search.bestMove(color, level) }); } finally { if (cfg) cfg.time = keep; }
  } else if (type === 'analyze') {
    // time이 오면 깊은 승률(1위 = 고급 AI 판단)
    self.postMessage({ id, type, results: time ? search.analyzeDeep(color, time) : search.analyze(color) });
  }
};
