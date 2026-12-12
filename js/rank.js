// 급수: AI 대국 결과로 점수(엘로 방식)를 올리고 내려 18급 ~ 9단으로 보여 줌. 이 기기 브라우저에 저장
// AI 난이도별 점수는 난이도끼리 둔 실측 결과(입문↔초급 3:49, 초급↔중급 1:51, 중급↔고급 12:40)로 맞춤
// 흑이 유리하므로(같은 실력이면 흑이 약 70% 승) 내가 흑이면 내 점수를 FIRST만큼 높게 보고 기대 승률을 계산
(function (root) {
  const O = root.Omok;
  const KEY = 'renju-omok-rank';
  const AI_RATING = { 1: 500, 2: 1000, 3: 1650, 4: 1850 };
  const FIRST = 150; // 흑(선공) 이점
  const START = 600; // 처음 점수 (17급 근처)
  const K = 40; // 한 판에 움직이는 최대 점수
  const STEP = 70; // 급 하나의 폭

  function load() {
    try { return { rating: START, games: 0, wins: 0, best: START, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
    catch (e) { return { rating: START, games: 0, wins: 0, best: START }; }
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 저장 불가 */ } }

  // 점수 → 급수 이름: 500점 미만 18급, 70점마다 한 급씩, 1급 다음은 초단·2단…
  function title(r) {
    const n = Math.floor((r - 500) / STEP); // 0이면 17급
    if (n < 0) return '18급';
    if (n < 17) return `${17 - n}급`;
    const dan = n - 16;
    return dan === 1 ? '초단' : `${Math.min(9, dan)}단`;
  }

  // 다음 급까지 남은 점수
  function toNext(r) {
    const n = Math.floor((r - 500) / STEP);
    return n < 0 ? 500 - r : 500 + (n + 1) * STEP - r;
  }

  // 한 판 반영. result: 1 이김, 0.5 무승부, 0 짐. 반환: { before, after, delta, up, down, titleBefore, titleAfter }
  function record(level, myColor, result) {
    const s = load();
    const me = s.rating + (myColor === O.BLACK ? FIRST : 0);
    const ai = AI_RATING[level] + (myColor === O.BLACK ? 0 : FIRST);
    const expect = 1 / (1 + Math.pow(10, (ai - me) / 400));
    const delta = Math.round(K * (result - expect));
    const before = s.rating;
    s.rating = Math.max(0, before + delta);
    s.games++;
    if (result === 1) s.wins++;
    s.best = Math.max(s.best, s.rating);
    save(s);
    const tb = title(before), ta = title(s.rating);
    return { before, after: s.rating, delta, titleBefore: tb, titleAfter: ta, up: ta !== tb && s.rating > before, down: ta !== tb && s.rating < before };
  }

  function summary() {
    const s = load();
    return { ...s, title: title(s.rating), toNext: toNext(s.rating) };
  }

  function reset() { save({ rating: START, games: 0, wins: 0, best: START }); }

  O.Rank = { record, summary, title, reset, AI_RATING };
})(self);
