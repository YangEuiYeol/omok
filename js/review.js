// 복기 분석: 저장된 기보에서 내 차례마다 최선 자리와 내가 둔 자리의 승률을 계산
(function (root) {
  const O = root.Omok;
  const { BLACK, WHITE } = O;

  const colorAt = (i) => (i % 2 === 0 ? BLACK : WHITE);

  // 앞에서 k수까지 놓인 판
  function boardAt(moves, k) {
    const b = O.createBoard();
    for (let i = 0; i < k; i++) b[moves[i]] = colorAt(i);
    return b;
  }

  // 내가 둔 수의 평가
  function grade(a) {
    if (a.played === a.best) return { key: 'best', text: '최선' };
    const loss = Math.max(0, a.bestRate - a.playedRate);
    if (loss >= 25) return { key: 'blunder', text: '큰 실수', loss };
    if (loss >= 10) return { key: 'miss', text: '아쉬운 수', loss };
    return { key: 'good', text: '좋은 수', loss };
  }

  class ReviewAnalyzer {
    constructor(engine) {
      this.engine = engine;
      this.runId = 0;
    }

    stop() {
      this.runId++;
      this.engine.cancel('review');
    }

    _analyze(board, color) {
      return this.engine.request('review', { type: 'analyze', board, color }).then((d) => d.results);
    }

    // onProgress(지금까지 결과 배열, 전체 개수)
    async run(rec, onProgress) {
      const id = ++this.runId;
      const targets = [];
      rec.moves.forEach((p, i) => {
        if (O.Records.isMine(rec, i) && i >= Math.max(1, rec.base || 0)) targets.push(i); // 내가 둔 수만 (천원·주형 수는 제외)
      });
      const out = [];
      onProgress(out, targets.length);
      for (const i of targets) {
        const board = boardAt(rec.moves, i);
        const me = colorAt(i); // 이 수를 둘 때의 내 색 (흑백을 바꾼 판도 맞게)
        const results = await this._analyze(board, me);
        if (id !== this.runId) throw new Error('cancelled');
        const played = rec.moves[i];
        let playedRate;
        const hit = results.find((r) => r.p === played);
        if (hit) {
          playedRate = hit.rate;
        } else {
          // 후보 밖의 수: 둔 뒤 상대가 가장 좋은 수를 뒀을 때의 상대 승률로 계산
          board[played] = me;
          if (O.Rules.isWin(board, O.xOf(played), O.yOf(played), me)) playedRate = 100;
          else {
            const reply = await this._analyze(board, O.other(me));
            if (id !== this.runId) throw new Error('cancelled');
            playedRate = reply.length ? 100 - reply[0].rate : 50;
          }
        }
        const best = results.length ? results[0] : { p: played, rate: playedRate };
        out.push({
          i,
          played,
          playedRate,
          best: best.p,
          bestRate: Math.max(best.rate, playedRate),
          top: results.slice(0, 5).map((r) => ({ p: r.p, rate: r.rate })),
        });
        onProgress(out, targets.length);
      }
      return out;
    }
  }

  O.Review = { ReviewAnalyzer, boardAt, grade, colorAt };
})(self);
