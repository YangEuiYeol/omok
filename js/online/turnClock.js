// 온라인 대전 시간 규칙 (바둑식 초읽기)
// 한 수마다 기본 시간(limit초)이 있고, 넘기면 15초 초읽기에 들어가요.
// 초읽기 15초를 다 넘길 때마다 1회가 줄고, 남은 횟수가 0이 되면 시간패예요.
// 초읽기 안에 두면 그 회차는 줄지 않아요.
(function (root) {
  const O = root.Omok;
  const BYO_SEC = 15;
  const BYO_COUNT = 3;
  const LIMITS = [15, 30, 60];

  // elapsed: 이번 차례가 시작된 뒤 흐른 초, periods: 남은 초읽기 횟수
  function state(limit, periods, elapsed) {
    if (elapsed < limit) return { byo: false, left: limit - elapsed, periods, expired: false };
    const over = elapsed - limit;
    const used = Math.floor(over / BYO_SEC);
    if (used >= periods) return { byo: true, left: 0, periods: 0, expired: true };
    return { byo: true, left: BYO_SEC - (over - used * BYO_SEC), periods: periods - used, expired: false };
  }

  // 수를 둔 시점에 남는 초읽기 횟수
  const periodsAfter = (limit, periods, elapsed) => Math.max(0, state(limit, periods, elapsed).periods);

  const text = (s) => s.expired ? '시간 초과' : `${Math.ceil(s.left)}초${s.byo ? ' (초읽기)' : ''}`;

  O.TurnClock = { BYO_SEC, BYO_COUNT, LIMITS, state, periodsAfter, text };
})(self);
