// 무적수 자료 국면 색인: 압축 나무(bigbook.js)의 모든 '흑 차례' 국면을 돌 배치로 찾을 수 있게 함
// 수순이 자료와 달라도(같은 돌을 다른 순서로 둠) 같은 국면이면 자료의 흑 수를 찾음
// 색인은 그 나무를 처음 찾을 때 한 번 만들어 둠 (화월 자료 기준 약 0.1~0.3초)
(function (root) {
  const O = root.Omok;
  const { N } = O;

  // 국면 열쇠(조브리스트): 색·자리마다 정해진 난수 (32비트 + 16비트)
  const Z = [null, [], []];
  let seed = 0x5eed1234;
  const rnd = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return seed | 0;
  };
  for (const c of [1, 2]) for (let p = 0; p < N * N; p++) Z[c].push([rnd(), rnd() & 0xffff]);

  const EMPTY = 255;
  const MIN_STONES = 4; // 이보다 앞은 수순으로 충분히 찾음

  // 나무 t의 흑 차례 국면 표 만들기
  function build(t) {
    const { mv, fc, ns, rootList } = t;
    // 1) 칸 수 세기: 흑 차례 국면 = 짝수 수째에 있는 형제 묶음
    let count = 0;
    const countList = (list, d) => {
      if (d % 2 === 0 && d >= MIN_STONES) count++;
      for (let c = list; c >= 0; c = ns[c]) if (fc[c] >= 0) countList(fc[c], d + 1);
    };
    if (rootList >= 0) countList(rootList, 0);
    let size = 1024;
    while (size < count * 1.4) size *= 2; // 3/4 이하로 차게 해 메모리를 아낌
    const lo = new Int32Array(size), hi = new Uint16Array(size), mvOut = new Uint8Array(size).fill(EMPTY);
    const mask = size - 1;

    // 2) 국면마다 자료 첫 흑 수를 넣음 (같은 국면이 여러 번 나오면 먼저 나온 것)
    const visit = (list, d, hl, hh) => {
      if (d % 2 === 0 && d >= MIN_STONES) {
        let i = (hl ^ (hh * 31)) & mask;
        while (mvOut[i] !== EMPTY && !(lo[i] === hl && hi[i] === hh)) i = (i + 1) & mask;
        if (mvOut[i] === EMPTY) { lo[i] = hl; hi[i] = hh; mvOut[i] = mv[list]; }
      }
      const color = d % 2 === 0 ? 1 : 2;
      for (let c = list; c >= 0; c = ns[c]) {
        if (fc[c] < 0) continue;
        const z = Z[color][mv[c]];
        visit(fc[c], d + 1, hl ^ z[0], hh ^ z[1]);
      }
    };
    if (rootList >= 0) visit(rootList, 0, 0, 0);
    return { lo, hi, mv: mvOut, mask };
  }

  // 대국 수순 moves(이미 나무 방향으로 바꾼 좌표)의 국면에서 자료의 흑 수 (없으면 -1)
  function lookup(t, moves) {
    if (moves.length % 2 !== 0 || moves.length < MIN_STONES) return -1;
    const ix = t.posIndex || (t.posIndex = build(t));
    let hl = 0, hh = 0;
    moves.forEach((p, k) => {
      const z = Z[k % 2 === 0 ? 1 : 2][p];
      hl ^= z[0]; hh ^= z[1];
    });
    let i = (hl ^ (hh * 31)) & ix.mask;
    while (ix.mv[i] !== EMPTY) {
      if (ix.lo[i] === hl && ix.hi[i] === hh) return ix.mv[i];
      i = (i + 1) & ix.mask;
    }
    return -1;
  }

  O.BookIndex = { lookup };
})(typeof self !== 'undefined' ? self : globalThis);
