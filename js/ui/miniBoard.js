// 작은 판 그림(SVG): 판의 가운데 n×n 부분과 돌을 그림. 주형 목록·상세·무적수 보기에서 같이 씀
(function (root) {
  const O = root.Omok;
  const COLS = 'ABCDEFGHJKLMNOP';

  // moves: 놓인 수(흑부터 번갈아), numbers: 수 번호, labels: 좌표, markLast: 마지막 수 빨간 번호
  // marks: [{ p, text }] 빈 자리에 작은 글자 표시 (예: 백이 둘 수 있는 자리 a, b, c)
  function miniBoard(moves, n, { numbers = false, labels = false, markLast = false, marks = [] } = {}) {
    const lo = 7 - (n - 1) / 2;
    const s = 24, pad = labels ? 22 : 14;
    const W = pad * 2 + s * (n - 1);
    const pos = (i) => pad + (i - lo) * s;
    let g = `<rect x="0" y="0" width="${W}" height="${W}" rx="8" class="mb-wood"/>`;
    for (let i = 0; i < n; i++) {
      const p = pad + i * s;
      g += `<line x1="${pad}" y1="${p}" x2="${W - pad}" y2="${p}" class="mb-line"/><line x1="${p}" y1="${pad}" x2="${p}" y2="${W - pad}" class="mb-line"/>`;
      if (labels) {
        g += `<text x="${p}" y="${W - 5}" class="mb-lab">${COLS[lo + i]}</text>`;
        g += `<text x="9" y="${p + 4}" class="mb-lab">${15 - (lo + i)}</text>`;
      }
    }
    moves.forEach((m, k) => {
      const x = pos(O.xOf(m)), y = pos(O.yOf(m));
      const black = k % 2 === 0;
      g += `<circle cx="${x}" cy="${y}" r="${s * 0.44}" class="${black ? 'mb-b' : 'mb-w'}"/>`;
      if (numbers) g += `<text x="${x}" y="${y + 5}" class="mb-num ${black ? 'on-b' : 'on-w'}${markLast && k === moves.length - 1 ? ' last' : ''}">${k + 1}</text>`;
    });
    for (const { p, text } of marks) {
      const x = pos(O.xOf(p)), y = pos(O.yOf(p));
      g += `<circle cx="${x}" cy="${y}" r="${s * 0.36}" class="mb-mark"/><text x="${x}" y="${y + 4}" class="mb-mtxt">${text}</text>`;
    }
    return `<svg viewBox="0 0 ${W} ${W}" role="img" aria-hidden="true">${g}</svg>`;
  }

  // 수들이 퍼진 범위에 맞는 판 크기 (최소 9줄, 최대 15줄)
  function fitSize(moves) {
    let far = 0;
    for (const m of moves) far = Math.max(far, Math.abs(O.xOf(m) - 7), Math.abs(O.yOf(m) - 7));
    return Math.min(15, Math.max(9, far * 2 + 3));
  }

  O.MiniBoard = miniBoard;
  O.MiniBoard.fitSize = fitSize;
})(self);
