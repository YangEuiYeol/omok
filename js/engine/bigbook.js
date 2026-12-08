// 큰 무적수 북: 무적수 자료를 주형별 압축 나무(js/data/bigbook/<주형>.json)로 만든 것
// AI가 흑일 때 대국 수순을 따라가며 자료에 있는 흑 수를 둠. 파일은 그 주형 대국에서만 불러옴
// VIEW에 있는 주형은 모든 갈래를 담고 있어 '무적수 보기' 화면에서도 씀 (형제는 연구된 갈래가 많은 순)
(function (root) {
  const O = root.Omok;
  const { N } = O;

  // 자료가 있는 주형 (협월·항성·람월은 자료 구조가 달라 AI용으로 쓸 수 있는 수가 남지 않아 뺌)
  // D2: 협계_2.lib, I9: 무적수.zip + 은월4포 무적수(25수까지)
  const AVAILABLE = ['D2', 'D4', 'D7', 'D8', 'D11', 'I4', 'I6', 'I7', 'I9', 'I10', 'I12'];
  // 무적수 보기 화면에도 보여 줄 주형
  const VIEW = { D2: { name: '계월 무적수', source: '협계_2.lib' } };
  // Worker(js/worker.js)와 화면(index.html)에서 파일 위치 기준이 다름
  const BASE = (typeof document !== 'undefined' ? 'js/' : '') + 'data/bigbook/';

  // 26주형: 백 2수(직접 H9 / 간접 J9)와 흑 3수 위치(천원 기준, 위쪽 +)
  const DIRECT = [[0, 2], [1, 2], [2, 2], [1, 1], [2, 1], [1, 0], [2, 0], [0, -1], [1, -1], [2, -1], [0, -2], [1, -2], [2, -2]];
  const INDIRECT = [[2, 2], [2, 1], [2, 0], [2, -1], [2, -2], [1, 0], [1, -1], [1, -2], [0, -1], [0, -2], [-1, -1], [-1, -2], [-2, -2]];
  const CANON = new Map();
  DIRECT.forEach(([dx, dy], i) => CANON.set(`${O.idx(7, 6)},${O.idx(7 + dx, 7 - dy)}`, `D${i + 1}`));
  INDIRECT.forEach(([dx, dy], i) => CANON.set(`${O.idx(8, 6)},${O.idx(7 + dx, 7 - dy)}`, `I${i + 1}`));

  const TF = [
    (x, y) => [x, y], (x, y) => [-x, y], (x, y) => [x, -y], (x, y) => [-x, -y],
    (x, y) => [y, x], (x, y) => [-y, x], (x, y) => [y, -x], (x, y) => [-y, -x],
  ];
  const INV = [0, 1, 2, 3, 4, 6, 5, 7];
  const tp = (t, p) => {
    const [a, b] = TF[t](O.xOf(p) - 7, O.yOf(p) - 7);
    return O.idx(7 + a, 7 + b);
  };

  const trees = {};
  const loading = {};

  // 대국 첫 3수로 주형과 대칭 번호 찾기: { id, t } 또는 null
  function openingOf(moves) {
    if (!moves || moves.length < 3 || moves[0] !== O.CENTER) return null;
    for (let t = 0; t < 8; t++) {
      const id = CANON.get(`${tp(t, moves[1])},${tp(t, moves[2])}`);
      if (id) return { id, t };
    }
    return null;
  }

  // 압축 나무 풀기: 노드마다 [수, 표시(1: 자식 있음, 2: 다음 형제 있음)], 전위 순회 순서
  function addTree(json) {
    const bin = typeof atob === 'function' ? atob(json.t) : Buffer.from(json.t, 'base64').toString('binary');
    const n = bin.length / 2;
    const mv = new Uint8Array(n), fc = new Int32Array(n), ns = new Int32Array(n);
    let i = 0;
    const readList = () => {
      const first = i;
      let prev = -1;
      for (;;) {
        const me = i++;
        mv[me] = bin.charCodeAt(me * 2);
        const flag = bin.charCodeAt(me * 2 + 1);
        if (prev >= 0) ns[prev] = me;
        prev = me;
        fc[me] = flag & 1 ? readList() : -1;
        if (!(flag & 2)) break;
      }
      ns[prev] = -1;
      return first;
    };
    const rootList = n ? readList() : -1;
    trees[json.o] = { mv, fc, ns, rootList };
  }

  // 그 주형 파일을 불러옴 (Worker 안에서 fetch). 없는 주형이면 아무것도 안 함
  function ensure(id) {
    if (trees[id] || !AVAILABLE.includes(id)) return Promise.resolve();
    if (!loading[id]) {
      loading[id] = fetch(`${BASE}${id}.json`).then((r) => r.json()).then(addTree)
        .catch(() => { delete loading[id]; });
    }
    return loading[id];
  }

  // 대국 수순(moves)에서 흑이 둘 자료의 수 (없으면 -1). 흑 차례일 때만
  function blackMove(moves) {
    if (!moves || moves.length % 2 !== 0 || moves.length < 4) return -1;
    const op = openingOf(moves);
    if (!op) return -1;
    const tree = trees[op.id];
    if (!tree) return -1;
    let list = tree.rootList;
    for (const p of moves) {
      const q = tp(op.t, p);
      let node = list;
      while (node >= 0 && tree.mv[node] !== q) node = tree.ns[node];
      if (node < 0) return -1;
      list = tree.fc[node];
      if (list < 0) return -1;
    }
    return tp(INV[op.t], tree.mv[list]);
  }

  // 보기 화면용 나무: book.js의 tree()와 같은 모양 { name, source, tree: { kids: Map(수 → 노드), lines } }
  // 노드의 kids는 처음 볼 때 만들어서, 큰 나무도 가볍게 다룸. lines = 그 아래 갈래(끝수) 개수
  async function viewTree(id) {
    if (!VIEW[id]) return null;
    await ensure(id);
    const t = trees[id];
    if (!t) return null;
    if (!t.leaf) {
      const n = t.mv.length, leaf = new Int32Array(n);
      for (let i = n - 1; i >= 0; i--) {
        if (t.fc[i] < 0) { leaf[i] = 1; continue; }
        let sum = 0;
        for (let c = t.fc[i]; c >= 0; c = t.ns[c]) sum += leaf[c];
        leaf[i] = sum;
      }
      t.leaf = leaf;
    }
    const node = (list, lines) => {
      let kids = null;
      return {
        lines,
        get kids() {
          if (!kids) {
            kids = new Map();
            for (let c = list; c >= 0; c = t.ns[c]) kids.set(t.mv[c], node(t.fc[c], t.leaf[c]));
          }
          return kids;
        },
      };
    };
    let total = 0;
    for (let c = t.rootList; c >= 0; c = t.ns[c]) total += t.leaf[c];
    return { ...VIEW[id], opening: id, tree: node(t.rootList, total) };
  }

  O.BigBook = { AVAILABLE, VIEW, openingOf, addTree, ensure, blackMove, viewTree };
})(typeof self !== 'undefined' ? self : globalThis);
