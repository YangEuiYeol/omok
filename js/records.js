// 기보 저장소: 끝난 게임을 이 기기 브라우저에 저장하고 불러오기 (최근 50판)
(function (root) {
  const O = root.Omok;
  const KEY = 'renju-omok-records';
  const MAX = 50;

  function readAll() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; }
  }

  function writeAll(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; } catch (e) { return false; }
  }

  // game: O.Game 인스턴스 (끝난 상태)
  function saveGame(game) {
    const rec = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: Date.now(),
      friend: !!game.friend, // 친구와 이 화면에서 둔 판 (흑백 모두 사람)
      human: game.human, // 마지막에 내가 둔 색 (흑백을 바꿨으면 바꾼 뒤의 색)
      swaps: (game.swaps || []).slice(), // 흑백을 바꾼 시점들
      level: game.level,
      moves: game.moves.slice(),
      winner: game.winner,
      base: game.base || 0, // 주형으로 시작한 경우 정해진 앞 수
      opening: game.opening || null,
      analysis: null, // 복기 분석 결과 (처음 복기할 때 채움)
    };
    const list = readAll();
    list.unshift(rec);
    writeAll(list);
    return rec;
  }

  function list() { return readAll(); }
  function get(id) { return readAll().find((r) => r.id === id) || null; }

  function update(id, patch) {
    const all = readAll();
    const r = all.find((x) => x.id === id);
    if (!r) return;
    Object.assign(r, patch);
    writeAll(all);
  }

  function remove(id) { writeAll(readAll().filter((r) => r.id !== id)); }

  // i번째 수(0부터)를 둘 때 내 색. 흑백을 바꾼 기보는 바꾼 시점마다 색이 뒤집힘
  function humanAt(rec, i) {
    let c = rec.human;
    for (const s of rec.swaps || []) if (i < s) c = O.other(c);
    return c;
  }

  // i번째 수를 내가 뒀는지
  function isMine(rec, i) {
    if (rec.friend) return true; // 친구 대전은 두 사람 수 모두 복기
    return (i % 2 === 0 ? O.BLACK : O.WHITE) === humanAt(rec, i);
  }

  // 목록·복기 제목에 쓰는 내 색 (바꿨으면 '흑→백')
  function colorText(rec) {
    const name = (c) => (c === O.BLACK ? '흑' : '백');
    return rec.swaps && rec.swaps.length ? `${name(humanAt(rec, 0))}→${name(rec.human)}` : name(rec.human);
  }

  function resultText(rec) {
    if (!rec.winner) return '무승부';
    if (rec.friend) return rec.winner === O.BLACK ? '흑승' : '백승';
    return rec.winner === rec.human ? '승' : '패';
  }

  // 목록·복기에 쓰는 대국 설명 (난이도 · 내 색, 친구 대전이면 '친구 대전')
  function metaText(rec) {
    if (rec.friend) return '친구 대전';
    return `${(O.LEVELS[rec.level] || O.LEVELS[4]).name} · 나 ${colorText(rec)}`;
  }

  function dateText(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  O.Records = { saveGame, list, get, update, remove, resultText, dateText, humanAt, isMine, colorText, metaText };
})(self);
