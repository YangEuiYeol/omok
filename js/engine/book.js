// 무적수 북: 자료(O.BookData)의 수순을 국면별로 정리해, 흑이 둘 무적수를 찾아줌
// 판을 돌리거나 뒤집은 같은 모양(8가지 대칭)도 찾음
(function (root) {
  const O = root.Omok;
  const { N, BLACK, WHITE } = O;

  // 천원 기준 8가지 대칭과 그 역변환 (5번과 6번은 서로 역, 나머지는 자기 자신)
  const TF = [
    (x, y) => [x, y], (x, y) => [-x, y], (x, y) => [x, -y], (x, y) => [-x, -y],
    (x, y) => [y, x], (x, y) => [-y, x], (x, y) => [y, -x], (x, y) => [-y, -x],
  ];
  const INV = [0, 1, 2, 3, 4, 6, 5, 7];
  const tp = (t, p) => {
    const [a, b] = TF[t](O.xOf(p) - 7, O.yOf(p) - 7);
    return O.idx(7 + a, 7 + b);
  };

  let built = null;

  function decode(s) {
    const m = [];
    for (let i = 0; i + 1 < s.length; i += 2) m.push(parseInt(s[i + 1], 16) * N + parseInt(s[i], 16));
    return m;
  }

  function keyOf(blacks, whites) {
    return blacks.slice().sort((a, z) => a - z).join(',') + '|' + whites.slice().sort((a, z) => a - z).join(',');
  }

  // 줄 묶음 풀기: 각 줄 = 앞 줄과 같은 앞부분 수 개수(16진수 2글자) + 나머지 수
  function unpack(packed) {
    const out = [];
    let prev = '';
    for (const part of packed.split(',')) {
      const n = parseInt(part.slice(0, 2), 16);
      prev = prev.slice(0, n * 2) + part.slice(2);
      out.push(prev);
    }
    return out;
  }

  // 자료를 읽어 (1) 국면 → 흑 무적수 표, (2) 수순 나무(보기 화면용)를 만듦
  function build() {
    if (built) return built;
    built = { pos: new Map(), trees: {} };
    for (const book of O.BookData || []) {
      const tree = { kids: new Map(), lines: 0 };
      built.trees[book.opening] = { ...book, tree };
      const lines = book.packed ? unpack(book.packed) : book.lines;
      for (const s of lines) {
        const m = decode(s);
        let node = tree;
        node.lines++;
        const bs = [], ws = [];
        m.forEach((p, i) => {
          if (i % 2 === 0 && i >= 3) {
            const k = keyOf(bs, ws);
            if (!built.pos.has(k)) built.pos.set(k, { move: p, name: book.name });
          }
          if (!node.kids.has(p)) node.kids.set(p, { kids: new Map(), lines: 0 });
          node = node.kids.get(p);
          node.lines++;
          (i % 2 === 0 ? bs : ws).push(p);
        });
        node.end = m.length % 2 === 1 ? 'black' : 'open';
      }
    }
    return built;
  }

  // 지금 판에서 흑이 둘 무적수 (없으면 null): { move, name }
  function blackMove(board) {
    const B = build();
    if (!B.pos.size) return null;
    const bs = [], ws = [];
    for (let p = 0; p < N * N; p++) if (board[p] === BLACK) bs.push(p); else if (board[p] === WHITE) ws.push(p);
    if (bs.length !== ws.length) return null; // 흑 차례는 흑·백 돌 수가 같음
    for (let t = 0; t < 8; t++) {
      const hit = B.pos.get(keyOf(bs.map((p) => tp(t, p)), ws.map((p) => tp(t, p))));
      if (hit) {
        const move = tp(INV[t], hit.move);
        if (!board[move]) return { move, name: hit.name };
      }
    }
    return null;
  }

  // 보기 화면용: 주형 id의 수순 나무 (자료가 없으면 null)
  function tree(openingId) {
    return build().trees[openingId] || null;
  }

  O.Book = { blackMove, tree, decode };
})(typeof self !== 'undefined' ? self : globalThis);
