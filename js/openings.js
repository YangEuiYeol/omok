// 렌주 26주형: 흑1 천원(H8), 백2는 바로 위(직접) 또는 오른쪽 위 대각선(간접), 흑3 위치로 이름이 정해짐
// 배치 출처: 나무위키 각 주형 문서의 배치도 / 평가 출처: renju.in 주형 목록
(function (root) {
  const O = root.Omok;

  // dx: 오른쪽(+), dy: 위쪽(+), 천원 기준 흑3 위치
  const DIRECT = [
    ['한성', '寒星', 0, 2, '흑 우세'],
    ['계월', '渓月', 1, 2, '흑 우세'],
    ['소성', '疎星', 2, 2, '동등'],
    ['화월', '花月', 1, 1, '흑 필승'],
    ['잔월', '残月', 2, 1, '흑 우세'],
    ['우월', '雨月', 1, 0, '흑 우세'],
    ['금성', '金星', 2, 0, '흑 우세'],
    ['송월', '松月', 0, -1, '흑 약간 우세'],
    ['구월', '丘月', 1, -1, '동등'],
    ['신월', '新月', 2, -1, '흑 우세'],
    ['서성', '瑞星', 0, -2, '동등'],
    ['산월', '山月', 1, -2, '흑 약간 우세'],
    ['유성', '遊星', 2, -2, '백 필승'],
  ];

  const INDIRECT = [
    ['장성', '長星', 2, 2, '백 약간 우세'],
    ['협월', '峡月', 2, 1, '흑 우세'],
    ['항성', '恒星', 2, 0, '흑 우세'],
    ['수월', '水月', 2, -1, '흑 필승'],
    ['유성', '流星', 2, -2, '백 약간 우세'],
    ['운월', '雲月', 1, 0, '흑 우세'],
    ['포월', '浦月', 1, -1, '흑 필승'],
    ['람월', '嵐月', 1, -2, '흑 우세'],
    ['은월', '銀月', 0, -1, '흑 우세'],
    ['명성', '明星', 0, -2, '흑 우세'],
    ['사월', '斜月', -1, -1, '동등'],
    ['명월', '名月', -1, -2, '흑 우세'],
    ['혜성', '彗星', -2, -2, '백 필승'],
  ];

  const at = (dx, dy) => O.idx(7 + dx, 7 - dy);

  function build(list, kind, white) {
    return list.map(([name, hanja, dx, dy, eval_], i) => ({
      id: `${kind === '직접' ? 'D' : 'I'}${i + 1}`,
      kind,
      no: i + 1,
      name,
      hanja,
      eval: eval_,
      moves: [O.CENTER, white, at(dx, dy)],
    }));
  }

  const LIST = [
    ...build(DIRECT, '직접', at(0, 1)),
    ...build(INDIRECT, '간접', at(1, 1)),
  ];

  // 평가 → 색 구분용 키
  function evalKey(e) {
    if (e.startsWith('흑 필승')) return 'bwin';
    if (e.startsWith('흑')) return 'badv';
    if (e.startsWith('백 필승')) return 'wwin';
    if (e.startsWith('백')) return 'wadv';
    return 'even';
  }

  // 화면에 보이는 평가 문구: '필승'은 정답 수순을 알 때의 이론 결과라서 '이론상'을 붙임
  function evalLabel(e) {
    return e.includes('필승') ? `이론상 ${e}` : e;
  }

  O.Openings = { LIST, get: (id) => LIST.find((o) => o.id === id) || null, evalKey, evalLabel };
})(self);
