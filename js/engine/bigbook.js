// 큰 무적수 북: 무적수 자료를 주형별 압축 나무(js/data/bigbook/<주형>.json)로 만든 것
// AI가 흑일 때 대국 수순을 따라가며 자료에 있는 흑 수를 둠. 파일은 그 주형 대국에서만 불러옴
// VIEW에 있는 주형은 모든 갈래를 담고 있어 '무적수 보기' 화면에서도 씀 (형제는 연구된 갈래가 많은 순)
(function (root) {
  const O = root.Omok;
  const { N } = O;

  // 자료가 있는 주형 (협월·항성·람월은 무적수.zip 자료 구조가 달라 그 자료만 빼고 씀)
  // 출처: 무적수.zip, 협계_2.lib(D2), 은월4포 무적수(I9, 25수까지), 필승정석.lib, 오목나라 학습 프로그램 16개
  // 파일: <주형>.json = AI용(모든 자료를 합쳐 흑 수 하나로 추림), <주형>.view.json = 무적수 보기용(한 자료의 모든 갈래)
  // 다시 만들기: /home/claude/book2/build_all.sh
  const AVAILABLE = ['D1', 'D2', 'D4', 'D5', 'D6', 'D7', 'D8', 'D10', 'D11', 'D12', 'I2', 'I3', 'I4', 'I6', 'I7', 'I8', 'I9', 'I10', 'I12'];
  // 무적수 보기 화면에 보여 줄 주형 (산월·포월은 books.js 자료로 보여 줌)
  const ON = '오목나라 학습 프로그램';
  const VIEW = {
    D1: { name: '한성 무적수', source: ON }, D2: { name: '계월 무적수', source: '협계_2.lib' },
    D4: { name: '화월 무적수', source: ON }, D5: { name: '잔월 무적수', source: ON },
    D6: { name: '우월 무적수', source: ON }, D8: { name: '송월 무적수', source: ON },
    D10: { name: '신월 무적수', source: ON }, D11: { name: '서성 무적수', source: ON },
    I2: { name: '협월 무적수', source: ON }, I3: { name: '항성 무적수', source: ON },
    I4: { name: '수월 무적수', source: ON }, I8: { name: '람월 무적수', source: ON },
    I9: { name: '은월 무적수', source: ON }, I10: { name: '명성 무적수', source: ON },
    I12: { name: '명월 무적수', source: ON },
  };
  const aiFile = (id) => id;
  const viewFile = (id) => id + '.view';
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

  // 그 주형 파일을 불러옴. 없는 주형이면 아무것도 안 함
  // forView: 보기 화면용 파일(주형 id 그대로), 아니면 AI용 파일
  function ensure(id, forView) {
    if (!AVAILABLE.includes(id)) return Promise.resolve();
    const file = forView ? viewFile(id) : aiFile(id);
    if (trees[file]) return Promise.resolve();
    if (!loading[file]) {
      loading[file] = fetch(`${BASE}${file}.json`).then((r) => r.json()).then(addTree)
        .catch(() => { delete loading[file]; });
    }
    return loading[file];
  }

  // 대국 수순(moves)에서 흑이 둘 자료의 수 (없으면 -1). 흑 차례일 때만
  // 처음 3수가 좌우 대칭인 주형은 맞는 대칭이 둘이라, 자료가 있는 쪽을 찾을 때까지 모두 시도
  // 수순이 달라 못 찾으면 같은 돌 배치(국면)로 다시 찾음 (bookIndex.js)
  function blackMove(moves) {
    if (!moves || moves.length % 2 !== 0 || moves.length < 4 || moves[0] !== O.CENTER) return -1;
    const found = [];
    for (let t = 0; t < 8; t++) {
      const id = CANON.get(`${tp(t, moves[1])},${tp(t, moves[2])}`);
      if (!id) continue;
      const tree = trees[aiFile(id)];
      if (!tree) return -1;
      const m = follow(tree, moves, t);
      if (m >= 0) return m;
      found.push([tree, t]);
    }
    if (!O.BookIndex) return -1;
    for (const [tree, t] of found) {
      const q = O.BookIndex.lookup(tree, moves.map((p) => tp(t, p)));
      if (q >= 0) return tp(INV[t], q);
    }
    return -1;
  }

  function follow(tree, moves, t) {
    let list = tree.rootList;
    for (const p of moves) {
      const q = tp(t, p);
      let node = list;
      while (node >= 0 && tree.mv[node] !== q) node = tree.ns[node];
      if (node < 0) return -1;
      list = tree.fc[node];
      if (list < 0) return -1;
    }
    return tp(INV[t], tree.mv[list]);
  }

  // 대국 수순을 무적수 보기의 방향(주형 기준)으로 바꿈. 처음 3수가 대칭인 주형은 후보가 여럿
  // 반환: [{ id, moves }] (주형이 아니면 빈 배열)
  function orient(moves) {
    const out = [];
    if (!moves || moves.length < 3 || moves[0] !== O.CENTER) return out;
    for (let t = 0; t < 8; t++) {
      const id = CANON.get(`${tp(t, moves[1])},${tp(t, moves[2])}`);
      if (id) out.push({ id, moves: moves.map((p) => tp(t, p)) });
    }
    return out;
  }

  // 대국 수순이 무적수 자료와 몇 수까지 같은지 (복기의 '무적수 밖' 표시용)
  // 작은 책(books.js), 보기 파일, AI 파일을 모두 봄. 반환: { id, n, next } 또는 자료가 없으면 null
  //   n = 처음부터 자료와 같은 수의 개수, next = 그 다음 자리에서 자료에 있던 수들(대국 방향 좌표)
  async function trace(moves) {
    if (!moves || moves.length < 3 || moves[0] !== O.CENTER) return null;
    let best = null;
    for (let t = 0; t < 8; t++) {
      const id = CANON.get(`${tp(t, moves[1])},${tp(t, moves[2])}`);
      if (!id) continue;
      const cm = moves.map((p) => tp(t, p));
      const back = (q) => tp(INV[t], q);
      const take = (n, next) => { if (!best || n > best.n) best = { id, n, next: next.map(back) }; };
      const small = O.Book && O.Book.tree(id);
      if (small) {
        let node = small.tree, n = 0;
        for (const q of cm) { const k = node.kids.get(q); if (!k) break; node = k; n++; }
        take(n, n < cm.length ? [...node.kids.keys()] : []);
      }
      if (AVAILABLE.includes(id)) {
        await ensure(id);
        if (VIEW[id]) await ensure(id, true);
        for (const f of [aiFile(id), VIEW[id] ? viewFile(id) : null]) {
          const tr = f && trees[f];
          if (!tr) continue;
          let list = tr.rootList, n = 0;
          for (const q of cm) {
            let node = list;
            while (node >= 0 && tr.mv[node] !== q) node = tr.ns[node];
            if (node < 0) break;
            n++; list = tr.fc[node];
            if (list < 0) break;
          }
          const next = [];
          if (n < cm.length) for (let c = list; c >= 0; c = tr.ns[c]) next.push(tr.mv[c]);
          take(n, next);
        }
      }
    }
    if (best && best.n <= 3) best = { ...best, none: !best.next.length };
    return best;
  }

  // 보기 화면용 나무: book.js의 tree()와 같은 모양 { name, source, tree: { kids: Map(수 → 노드), lines } }
  // 자료 세 가지를 합쳐 보여 줌: 작은 책(books.js, 산월·포월) + 보기 파일(<주형>.view) + AI 정리본(<주형>.json)
  // AI 정리본은 무적수.zip·필승정석·오목나라 등을 합쳐 흑 수를 하나로 추린 것 → 백 갈래가 가장 넓음
  // 노드의 kids는 처음 볼 때 만들어서 큰 나무도 가볍게 다룸. lines = 그 아래 갈래 수(자료 중 가장 큰 값)
  function leafOf(t) {
    if (t.leaf) return t.leaf;
    const n = t.mv.length, leaf = new Int32Array(n);
    for (let i = n - 1; i >= 0; i--) {
      if (t.fc[i] < 0) { leaf[i] = 1; continue; }
      let sum = 0;
      for (let c = t.fc[i]; c >= 0; c = t.ns[c]) sum += leaf[c];
      leaf[i] = sum;
    }
    return (t.leaf = leaf);
  }
  // 자료 하나를 같은 모양으로: { lines, kidsMap() }
  const arrayPart = (t, list, lines) => ({
    lines,
    kidsMap() {
      const m = new Map(), leaf = leafOf(t);
      for (let c = list; c >= 0; c = t.ns[c]) m.set(t.mv[c], arrayPart(t, t.fc[c], leaf[c]));
      return m;
    },
  });
  const mapPart = (node) => ({
    lines: node.lines,
    kidsMap() {
      const m = new Map();
      for (const [p, k] of node.kids) m.set(p, mapPart(k));
      return m;
    },
  });
  function merged(parts) {
    let kids = null;
    return {
      lines: Math.max(...parts.map((x) => x.lines || 0)),
      get kids() {
        if (!kids) {
          const acc = new Map();
          for (const part of parts) for (const [p, k] of part.kidsMap()) (acc.get(p) || acc.set(p, []).get(p)).push(k);
          kids = new Map([...acc].map(([p, ps]) => [p, merged(ps)]));
        }
        return kids;
      },
    };
  }
  const rootPart = (t) => {
    const leaf = leafOf(t);
    let total = 0;
    for (let c = t.rootList; c >= 0; c = t.ns[c]) total += leaf[c];
    return arrayPart(t, t.rootList, total);
  };

  async function viewTree(id) {
    const small = O.Book && O.Book.tree(id);
    if (!AVAILABLE.includes(id)) return small || null;
    await ensure(id);
    if (VIEW[id]) await ensure(id, true);
    const parts = [], src = [];
    if (small) { parts.push(mapPart(small.tree)); src.push(small.source); }
    if (VIEW[id] && trees[viewFile(id)]) { parts.push(rootPart(trees[viewFile(id)])); src.push(VIEW[id].source); }
    if (trees[aiFile(id)]) { parts.push(rootPart(trees[aiFile(id)])); src.push('무적수.zip 등 AI 정리본'); }
    if (!parts.length) return null;
    const name = (small && small.name) || (VIEW[id] && VIEW[id].name) || '무적수';
    return { name, source: src.join(' + '), opening: id, tree: merged(parts) };
  }

  // 무적수 보기가 있는 주형인지 (작은 책이나 큰 자료가 있음)
  const hasView = (id) => AVAILABLE.includes(id) || !!(O.Book && O.Book.tree(id));

  O.BigBook = { AVAILABLE, VIEW, openingOf, addTree, ensure, blackMove, viewTree, trace, orient, hasView };
})(typeof self !== 'undefined' ? self : globalThis);
