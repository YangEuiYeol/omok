// 앱 진행: 차례 관리, AI 호출, 승률 표시 켜기/끄기, 무르기, 새 게임
{
  const O = self.Omok;
  const $ = (id) => document.getElementById(id);

  const settings = O.Settings.load();
  const game = new O.Game();
  const engine = new O.EngineClient();
  const view = new O.BoardView($('board'), onTap);

  let ghost = -1;
  let rates = null;
  let forbidden = [];
  let analyzing = false;
  let aiBusy = false;
  let analysisToken = 0;
  let aiToken = 0;
  let infoTimer = 0;
  let reviewing = false;
  let lastRecordId = null;
  let online = null; // 온라인 대국 중이면 { gid, oppId, oppName }
  let puzzle = null; // 문제 풀기 (PuzzleView)

  const colorName = (c) => (c === O.BLACK ? '흑' : '백');
  // 자리별 승률 켜짐 여부: 친구 대전은 따로 저장 (기본 꺼짐)
  const RATE_KEY = () => (game.friend && !online ? 'friendRates' : 'showRates');
  const ratesOn = () => !!settings[RATE_KEY()];

  function flash(text) {
    $('info').textContent = text;
    $('info').classList.add('warn');
    clearTimeout(infoTimer);
    infoTimer = setTimeout(() => { $('info').classList.remove('warn'); render(); }, 2200);
  }

  function render() {
    if (reviewing) return;
    const humanTurn = game.isHumanTurn() && !aiBusy && !online;
    const friend = game.friend && !online;
    view.set({
      numbers: null,
      played: -1,
      board: game.board,
      last: game.last,
      ghost,
      ghostColor: game.human,
      rates: ratesOn() && humanTurn ? rates : null,
      forbidden: humanTurn && game.human === O.BLACK ? forbidden : [],
      winLine: game.winLine,
    });

    let status;
    if (online) status = onlineStatus();
    else if (friend) status = game.over ? (game.winner ? `${colorName(game.winner)} 승리!` : '무승부') : `${colorName(game.toMove)} 차례` + (game.moves.length === 0 ? ' · 가운데에 첫 수' : '');
    else if (game.over) status = game.winner ? (game.winner === game.human ? '승리했어요!' : 'AI가 이겼어요') : '무승부';
    else if (aiBusy) status = `AI(${colorName(game.ai)}) 차례`;
    else status = `내 차례 · ${colorName(game.human)}` + (game.moves.length === 0 ? ' · 가운데에 첫 수' : '');
    $('status').textContent = status;
    $('thinking').hidden = !aiBusy;

    if (!$('info').classList.contains('warn'))
      $('info').textContent = online ? `온라인 대전 · 상대 ${online.oppName} · 나 ${colorName(game.human)} · ${game.moves.length}수` : friend ? `${game.opening ? game.opening + ' · ' : ''}친구 대전 · ${game.moves.length}수` + (settings.confirmTap ? ' · 두 번 탭해서 두기' : '') : (game.opening ? `${game.opening} · ` : '') + `${O.LEVELS[game.level].name} · 나 ${colorName(game.human)} · ${game.moves.length}수` +
        (settings.confirmTap ? ' · 두 번 탭해서 두기' : '');

    renderRateCard(humanTurn);
    $('playBlack').classList.toggle('on', game.human === O.BLACK);
    $('playWhite').classList.toggle('on', game.human === O.WHITE);
    $('undoBtn').disabled = aiBusy || !!online || !game.canUndo();
    $('swapBtn').disabled = !!online || game.over;
    $('swapBtn').hidden = friend;
    $('swapBtn').textContent = `이 판에서 흑백 바꾸기 (나 → ${colorName(O.other(game.human))})`;
    renderRank();
    $('resignBtn').hidden = !online || game.over;
    // 온라인 대전은 '새 게임'에서 시작. 이 줄은 온라인 대국 중 기권 버튼만 보여 줌
    $('onlineBar').hidden = $('resignBtn').hidden;
  }

  // 내 급수 줄 (AI 대국 결과로 바뀜)
  function renderRank() {
    const r = O.Rank.summary();
    $('rankLine').textContent = `내 급수 ${r.title} · ${r.rating}점 · 다음 급까지 ${r.toNext}점`;
  }

  // AI 대국이 끝나면 급수 반영. 도움을 쓴 판(연습 대국)은 반영하지 않음
  function rankResult() {
    const el = $('resultRank');
    el.hidden = true;
    if (game.friend || online || game.rankDone) return;
    game.rankDone = true;
    if (game.assist.size) {
      el.textContent = `연습 대국이라 급수에 반영하지 않았어요 (${[...game.assist].join(', ')} 사용)`;
      el.hidden = false;
      return;
    }
    const res = game.winner === game.human ? 1 : game.winner ? 0 : 0.5;
    const r = O.Rank.record(game.level, game.human, res);
    el.textContent = `급수 ${r.delta >= 0 ? '+' : ''}${r.delta}점 → ${r.after}점 · ${r.titleAfter}` +
      (r.up ? ` · ${r.titleAfter}로 올랐어요!` : r.down ? ` · ${r.titleAfter}로 내려갔어요` : '');
    el.classList.toggle('up', r.up);
    el.hidden = false;
    renderRank();
  }

  function renderRateCard(humanTurn) {
    const on = ratesOn();
    const sw = $('rateToggle');
    sw.setAttribute('aria-checked', String(on));
    sw.querySelector('.switch-text').textContent = on ? '켜짐' : '꺼짐';
    $('rateCard').classList.toggle('off', !on);
    const fill = $('meterFill');
    let line, pct = 0;
    if (!on) line = '켜면 내 차례마다 두기 좋은 자리를 판 위에 숫자(%)로 보여줘요.';
    else if (game.over) line = '대국이 끝났어요.';
    else if (online) line = '온라인 대전 중에는 승률 표시를 쉬어요.';
    else if (!humanTurn) line = 'AI 차례에는 분석을 쉬어요.';
    else if (analyzing || !rates) line = '자리별 승률 계산 중…';
    else if (!rates.length) line = '둘 수 있는 자리가 없어요.';
    else {
      const best = rates[0];
      pct = best.rate;
      line = best.book
        ? `무적수 ${O.label(best.p)} · ${best.book} 자료에 있는 수예요`
        : `최선 ${O.label(best.p)} · ${game.friend && !online ? colorName(game.toMove) : '내'} 승률 약 ${best.rate}%` + (best.rate >= 100 ? ' (이기는 수)' : best.rate <= 0 ? ' (막기 어려움)' : '');
    }
    $('rateLine').textContent = line;
    fill.style.width = pct + '%';
    fill.style.background = O.rateColor(pct, 1);
  }

  function onTap(p) {
    if (puzzle && puzzle.active) return puzzle.tap(p);
    if (reviewing || !game.isHumanTurn() || aiBusy) return;
    if (online && !onlineSvc.gid) return;
    if (settings.confirmTap && ghost !== p) {
      const check = O.Rules.checkMove(game.board, p, game.human, game.moves.length);
      if (!check.ok) { ghost = -1; flash(check.reason); render(); return; }
      ghost = p;
      render();
      return;
    }
    const res = game.play(p);
    ghost = -1;
    if (!res.ok) { flash(res.reason); render(); return; }
    rates = null;
    afterMove();
  }

  function afterMove() {
    render();
    if (online) {
      // 내가 둔 수면 남은 초읽기와 함께 상대에게 보냄 (상대 수는 onOnlineGame에서 들어옴)
      if (game.toMove !== game.human || game.over) {
        const k = game.human === O.BLACK ? 'b' : 'w';
        online.byo[k] = O.TurnClock.periodsAfter(online.limit, online.byo[k], (Date.now() - online.turnStart) / 1000);
        online.turnStart = Date.now();
        onlineSvc.sendMoves(game.moves, { ...online.byo });
      }
      if (game.over) showResult();
      return;
    }
    if (game.over) return showResult();
    if (game.toMove === game.ai) aiMove();
    else startHumanTurn();
  }

  function aiMove() {
    aiBusy = true;
    engine.cancel('analysis');
    analyzing = false;
    render();
    const started = Date.now();
    const token = ++aiToken;
    engine.request('ai', { type: 'move', board: game.board, color: game.ai, level: game.level, moves: game.moves.slice() })
      .then(({ move }) => {
        const wait = Math.max(0, 350 - (Date.now() - started));
        setTimeout(() => {
          if (token !== aiToken) return;
          aiBusy = false;
          if (move < 0) { game.over = true; game.winner = game.human; render(); return showResult(); }
          game.play(move);
          afterMove();
        }, wait);
      })
      .catch(() => {});
  }

  function startHumanTurn() {
    forbidden = game.human === O.BLACK ? game.forbiddenPoints() : [];
    rates = null;
    render();
    if (ratesOn() && !online) analyze();
  }

  // 무적수 자료 안/밖 표시 (자리별 승률이 켜져 있을 때만)
  let bookToken = 0;
  function updateBookStatus() {
    const el = $('rateBook');
    const token = ++bookToken;
    if (!ratesOn() || online || !O.BookStatus) { el.hidden = true; return; }
    O.BookStatus.check(game.moves.slice()).then((st) => {
      if (token !== bookToken) return;
      el.hidden = !st;
      if (!st) return;
      el.textContent = st.text;
      el.classList.toggle('out', !st.inBook);
    }).catch(() => { el.hidden = true; });
  }

  function analyze() {
    const token = ++analysisToken;
    game.assist.add('자리별 승률');
    updateBookStatus();
    analyzing = true;
    render();
    engine.request('analysis', { type: 'analyze', board: game.board, color: game.human, moves: game.moves.slice(), time: (settings.atime || 4) * 1000 })
      .then((d) => {
        if (token !== analysisToken) return;
        analyzing = false;
        rates = O.AIMemo ? O.AIMemo.align(game.board, d.results) : d.results;
        render();
      })
      .catch(() => {});
  }

  function showResult() {
    // 끝난 게임은 기보로 자동 저장
    if (!game.saved) {
      game.saved = true;
      lastRecordId = O.Records.saveGame(game).id;
    }
    const win = game.winner === game.human;
    $('resultTitle').textContent = !game.winner ? '무승부' : game.friend && !online ? `${colorName(game.winner)} 승리!` : win ? '승리!' : '패배';
    $('resultText').textContent = game.timedOut
      ? `${colorName(game.timedOut)}이 시간을 다 써서 졌어요.`
      : game.resigned
      ? `${colorName(game.resigned)}이 기권했어요.`
      : game.winner
        ? `${colorName(game.winner)}이 ${game.moves.length}수 만에 오목을 완성했어요.`
        : '판이 가득 찼어요.';
    if (online) onlineSvc.leaveGame(true); // 끝난 판은 이어 두기 대상에서 뺌
    rankResult();
    setTimeout(() => { $('result').hidden = false; }, 500);
  }

  // opening: 26주형 중 하나로 시작할 때 (처음 3수가 놓인 상태에서 이어 둠)
  function newGame(cfg, opening) {
    leaveOnline();
    aiToken++;
    analysisToken++;
    Object.assign(settings, cfg);
    O.Settings.save(settings);
    engine.cancel('ai');
    engine.cancel('analysis');
    aiBusy = false;
    analyzing = false;
    bookToken++;
    $('rateBook').hidden = true;
    game.reset(settings.color, settings.level, settings.opponent === 2);
    if (opening) game.loadMoves(opening.moves, opening.name);
    ghost = -1;
    rates = null;
    forbidden = [];
    $('result').hidden = true;
    if (game.toMove === game.ai) aiMove();
    else startHumanTurn();
  }

  $('rateToggle').addEventListener('click', () => {
    settings[RATE_KEY()] = !ratesOn();
    O.Settings.save(settings);
    if (ratesOn()) {
      if (game.isHumanTurn() && !aiBusy && !rates && !online) analyze();
    } else {
      engine.cancel('analysis');
      analyzing = false;
      bookToken++;
      $('rateBook').hidden = true;
    }
    render();
  });

  // 지금 판을 그대로 두고 내 돌만 바꿈: AI가 내가 두던 색을 이어받음
  $('swapBtn').addEventListener('click', () => {
    if (online || game.over) return;
    aiToken++;
    analysisToken++;
    engine.cancel('ai');
    engine.cancel('analysis');
    aiBusy = false;
    analyzing = false;
    game.swapSides();
    game.assist.add('흑백 바꾸기');
    ghost = -1;
    rates = null;
    if (game.toMove === game.ai) aiMove();
    else startHumanTurn();
  });

  $('undoBtn').addEventListener('click', () => {
    aiToken++;
    engine.cancel('ai');
    engine.cancel('analysis');
    aiBusy = false;
    if (!game.undo()) return render();
    game.assist.add('무르기');
    ghost = -1;
    $('result').hidden = true;
    if (game.toMove === game.ai) aiMove();
    else startHumanTurn();
  });

  // 복기: 들어가면 대국 패널을 숨기고, 나오면 대국 화면을 다시 그림
  const review = new O.ReviewView({
    view,
    engine,
    // 복기 중 고른 장면까지의 수를 놓고, 그 기보의 내 돌 색으로 AI와 이어서 둠 (난이도는 지금 설정)
    onBook: (moves) => openings.openFor(moves),
    onReplay(rec, s, color) {
      newGame({ color, opponent: 1 }, { moves: rec.moves.slice(0, s), name: rec.opening ? `${rec.opening} 복기` : '복기에서 이어 두기' });
      game.assist.add('복기에서 이어 두기');
    },
    onEnter() {
      reviewing = true;
      engine.cancel('analysis');
      analyzing = false;
      $('playSide').hidden = true;
      $('rateCard').hidden = true;
      $('reviewSide').hidden = false;
      $('thinking').hidden = true;
      $('status').textContent = '복기 중';
    },
    onExit() {
      reviewing = false;
      $('reviewSide').hidden = true;
      $('playSide').hidden = false;
      $('rateCard').hidden = false;
      render();
      if (ratesOn() && game.isHumanTurn() && !aiBusy && !rates) analyze();
    },
  });
  // 메인 화면에서 바로 흑/백을 골라 새 게임 (난이도는 그대로)
  $('playBlack').addEventListener('click', () => newGame({ color: O.BLACK, opponent: 1 }));
  $('playWhite').addEventListener('click', () => newGame({ color: O.WHITE, opponent: 1 }));
  const openings = new O.OpeningsView({ onPlay: (o, color) => newGame({ color }, o), engine });
  O.SheetNav.init();
  // 주형 상세 화면에서 뒤로가기 → 주형 목록
  O.SheetNav.register('openings', { back: () => openings.back(), draggable: true });
  $('openingsBtn').addEventListener('click', () => openings.open());
  // 문제 풀기: 큰 판을 문제 판으로 쓰고, 끝나면 대국 화면으로 돌아옴
  puzzle = new O.PuzzleView({
    view,
    engine,
    confirm: () => settings.confirmTap,
    onEnter() {
      reviewing = true; // 대국 화면 그리기를 멈춤
      engine.cancel('analysis');
      analyzing = false;
      $('playSide').hidden = true;
      $('rateCard').hidden = true;
      $('puzzleSide').hidden = false;
      $('thinking').hidden = true;
      $('status').textContent = '문제 풀이 중';
    },
    onExit() {
      reviewing = false;
      $('puzzleSide').hidden = true;
      $('playSide').hidden = false;
      $('rateCard').hidden = false;
      render();
      if (ratesOn() && game.isHumanTurn() && !aiBusy && !rates) analyze();
    },
  });
  $('puzzleBtn').addEventListener('click', () => puzzle.openList());
  O.SheetNav.register('puzzles', {});

  $('rankLine').addEventListener('click', () => {
    const r = O.Rank.summary();
    flash(`급수 대국 ${r.games}판 ${r.wins}승 · 최고 ${O.Rank.title(r.best)} (${r.best}점) · 도움 없이 둔 AI 대국만 반영`);
  });
  $('recordsBtn').addEventListener('click', () => review.openList());
  $('resultReview').addEventListener('click', () => {
    $('result').hidden = true;
    if (lastRecordId) review.open(lastRecordId);
  });

  const setup = O.Settings.setupDialog(settings, newGame, () => onlineView.open());
  $('newBtn').addEventListener('click', () => setup.open());
  $('resultAgain').addEventListener('click', () => {
    $('result').hidden = true;
    if (online) onlineView.open(); else setup.open();
  });
  $('resultClose').addEventListener('click', () => { $('result').hidden = true; });

  // ---- 온라인 대전 (로그인해 초대받은 사람끼리) ----
  const onlineSvc = new O.OnlineService();
  const onlineView = new O.OnlineView(onlineSvc);

  function onlineStatus() {
    if (game.over) return game.winner ? (game.winner === game.human ? '승리했어요!' : '상대가 이겼어요') : '무승부';
    const away = onlineSvc.gid && !onlineSvc.oppOnline(online.oppId) ? ' · 상대 연결 끊김' : '';
    return (game.toMove === game.human ? `내 차례 · ${colorName(game.human)}` : `상대(${online.oppName}) 차례`) + away;
  }

  // AI 대국으로 돌아갈 때: 진행 중인 온라인 판은 기권 처리
  function leaveOnline() {
    if (!online) return;
    if (!game.over && onlineSvc.gid) onlineSvc.resign(game.human);
    onlineSvc.leaveGame(true);
    online = null;
  }

  // db의 대국 상태가 바뀔 때마다 (시작, 상대 수, 기권)
  async function onOnlineGame(st) {
    if (reviewing) review.close();
    if (!online || online.gid !== st.gid) {
      aiToken++; analysisToken++;
      engine.cancel('ai'); engine.cancel('analysis');
      aiBusy = false; analyzing = false;
      game.reset(st.myColor, settings.level);
      online = { gid: st.gid, oppId: st.oppId, oppName: onlineView.nameFor(st.oppId), limit: st.limit, byo: { ...st.byo }, turnStart: Date.now(), claimed: false };
      ghost = -1; rates = null; forbidden = [];
      $('result').hidden = true;
      onlineView.loadName(st.oppId).then((n) => { if (online) { online.oppName = n; game.opening = `온라인 · ${n}`; render(); } });
      game.opening = `온라인 · ${online.oppName}`;
    }
    if (game.over) return;
    // 받은 기보가 지금 판에서 이어지는 수일 때만 반영 (규칙 위반 수는 무시)
    const same = game.moves.every((p, i) => st.moves[i] === p);
    if (same) {
      const before = game.moves.length;
      for (let i = game.moves.length; i < st.moves.length; i++) if (!game.play(st.moves[i]).ok) break;
      if (game.moves.length !== before) online.turnStart = Date.now(); // 상대 수가 들어온 순간부터 내 시간
      if (st.moves.length >= game.moves.length) online.byo = { ...st.byo };
    }
    if ((st.resign || st.timeout) && !game.over) {
      game.over = true;
      if (st.timeout) game.timedOut = st.timeout; else game.resigned = st.resign;
      game.winner = O.other(st.timeout || st.resign);
    }
    ghost = -1;
    if (game.over) { render(); return showResult(); }
    if (game.toMove === game.human) startHumanTurn(); else render();
  }

  // 차례 시계: 0.25초마다 남은 시간 표시, 시간패 판정
  const GRACE = 5; // 상대 시간패를 선언할 때 통신 지연을 감안한 여유(초)
  setInterval(() => {
    const el = $('clock');
    if (!online || game.over || !onlineSvc.gid) { el.hidden = true; return; }
    const mine = game.toMove === game.human;
    const k = game.toMove === O.BLACK ? 'b' : 'w';
    const elapsed = (Date.now() - online.turnStart) / 1000;
    const st = O.TurnClock.state(online.limit, online.byo[k], elapsed);
    const myK = game.human === O.BLACK ? 'b' : 'w', opK = myK === 'b' ? 'w' : 'b';
    el.hidden = false;
    const live = (key) => (key === k ? Math.max(0, st.periods) : online.byo[key]); // 지금 차례인 쪽은 줄어드는 횟수 그대로
    el.textContent = `${mine ? '내' : '상대'} 시간 ${O.TurnClock.text(st)} · 초읽기 나 ${live(myK)}회 · 상대 ${live(opK)}회`;
    el.classList.toggle('urgent', st.byo || st.left <= 5);
    if (online.claimed) return;
    if (mine && st.expired) { online.claimed = true; onlineSvc.timeout(game.human); }
    if (!mine && O.TurnClock.state(online.limit, online.byo[k], elapsed - GRACE).expired) { online.claimed = true; onlineSvc.timeout(game.ai); }
  }, 250);

  onlineSvc.on('game', onOnlineGame);
  onlineSvc.on('peers', () => { if (online) render(); });
  onlineSvc.on('error', (t) => flash(t));
  $('resignBtn').addEventListener('click', () => {
    if (!online || game.over) return;
    onlineSvc.resign(game.human);
  });
  O.SheetNav.register('invite', { onClose: () => onlineView._answer(false) });
  O.SheetNav.register('online', { onClose: () => { if (onlineView.waiting) { onlineSvc.cancelInvite(); onlineView.waiting = null; } } });

  newGame({});
  onlineSvc.init();
}
