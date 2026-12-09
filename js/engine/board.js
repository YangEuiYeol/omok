// 판의 기본 상수와 좌표 도우미 (메인 화면과 Web Worker가 함께 사용)
(function (root) {
  const Omok = root.Omok || (root.Omok = {});

  const N = 15;
  Omok.N = N;
  Omok.EMPTY = 0;
  Omok.BLACK = 1;
  Omok.WHITE = 2;
  Omok.CENTER = 7 * N + 7;

  // 가로, 세로, 대각선 두 방향
  Omok.DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

  Omok.idx = (x, y) => y * N + x;
  Omok.xOf = (p) => p % N;
  Omok.yOf = (p) => (p / N) | 0;
  Omok.inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  Omok.other = (c) => 3 - c;
  Omok.createBoard = () => new Uint8Array(N * N);

  // 사람이 읽는 좌표 (예: H8)
  const COLS = 'ABCDEFGHJKLMNOP';
  Omok.label = (p) => COLS[p % N] + (N - ((p / N) | 0));
  Omok.COLS = COLS;
})(typeof self !== 'undefined' ? self : globalThis);
