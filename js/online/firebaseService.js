// 온라인 대전 통신 (GitHub Pages 판): Firebase Realtime Database 사용
// onlineService.js(Claude 아티팩트 판)와 같은 사용법이라, 어떤 파일을 불러오느냐만 바꾸면 돼요.
// - lobby/<peer>      : 지금 접속한 사람 (창을 닫으면 자동 삭제)
// - inbox/<peer>/<id> : 대국 신청·응답·취소 메시지
// - games/<gid>       : 대국 상태 (흑/백, 기보, 초읽기, 기권, 시간패)
// 로그인 대신 기기마다 임의 id와 닉네임을 써요.
(function (root) {
  const O = root.Omok;
  const GAME_KEY = 'renju-online-game';
  const UID_KEY = 'renju-online-uid';
  const NAME_KEY = 'renju-online-name';
  const ID_RE = /^[a-z0-9]{6,20}$/;
  const PEER_RE = /^[a-z0-9]{6,24}$/;

  const rand = (n) => Math.random().toString(36).slice(2, 2 + n);
  const newId = () => (Date.now().toString(36) + rand(8)).slice(0, 16);
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* 저장 불가 */ } },
  };
  const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
  const byoOf = (d, k) => {
    const v = d.byo && d.byo[k];
    return Number.isInteger(v) && v >= 0 && v <= O.TurnClock.BYO_COUNT ? v : O.TurnClock.BYO_COUNT;
  };

  class OnlineService {
    constructor() {
      this.db = null;
      this.ready = false;
      this.listeners = {};
      this.lobby = {}; // peer -> { uid, name, st }
      this.nameCache = {};
      this.gameRef = null;
      this.gid = null;
      this.connected = false;
      this.myId = ls.get(UID_KEY) || ('u' + newId());
      ls.set(UID_KEY, this.myId);
      this.myPeer = 'p' + newId();
      this.alwaysShow = true; // 연결이 안 돼도 버튼을 보여 주고 이유를 안내
      this.hint = '이 페이지에 접속한 사람이 목록에 보여요. 이름을 정하고 상대를 눌러 신청하세요.';
      this.unavailableText = '온라인 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
      this.myName = cleanName(ls.get(NAME_KEY)) || '손님' + Math.floor(1000 + Math.random() * 9000);
    }

    on(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); }
    _fire(name, arg) { (this.listeners[name] || []).forEach((f) => f(arg)); }
    available() { return this.ready; }

    async init() {
      const cfg = O.FIREBASE_CONFIG;
      const fail = (why) => { this.unavailableText = '온라인 서버에 연결하지 못했어요. ' + why; this._fire('peers', []); return false; };
      if (!root.firebase) return fail('통신 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.');
      if (!cfg || !cfg.databaseURL) return fail('서버 설정이 아직 없어요. 잠시 뒤 새로고침해 주세요.');
      try {
        const app = root.firebase.apps.length ? root.firebase.app() : root.firebase.initializeApp(cfg);
        this.db = app.database();
      } catch (e) { return fail('(' + String(e && e.message || e).slice(0, 80) + ')'); }

      const lobbyRef = this.db.ref('lobby');
      lobbyRef.on('value', (snap) => {
        const v = snap.val() || {};
        this.lobby = {};
        for (const [peer, d] of Object.entries(v)) {
          if (!PEER_RE.test(peer) || !d || typeof d.uid !== 'string') continue;
          this.lobby[peer] = { uid: d.uid, name: cleanName(d.name) || '이름 없음', st: d.st === 'play' ? 'play' : 'idle' };
          this.nameCache[d.uid] = this.lobby[peer].name;
        }
        this._fire('peers', this.peers());
      });

      // 연결될 때마다 내 접속 정보를 다시 올리고, 끊기면 서버가 지우게 함
      this.db.ref('.info/connected').on('value', (snap) => {
        this.connected = !!snap.val();
        this._fire('connection', this.connected);
        if (!this.connected) return;
        const me = this.db.ref('lobby/' + this.myPeer);
        me.onDisconnect().remove();
        this.db.ref('inbox/' + this.myPeer).onDisconnect().remove();
        me.set({ uid: this.myId, name: this.myName, st: this.gid ? 'play' : 'idle', ts: Date.now() });
      });

      this.db.ref('inbox/' + this.myPeer).on('child_added', (snap) => {
        const m = snap.val();
        snap.ref.remove();
        if (m && typeof m === 'object') this._onMessage(m);
      });

      this.ready = true;
      this._fire('ready');
      const gid = ls.get(GAME_KEY);
      if (gid && ID_RE.test(gid)) this._resume(gid);
      return true;
    }

    setName(name) {
      const n = cleanName(name);
      if (!n) return this.myName;
      this.myName = n;
      ls.set(NAME_KEY, n);
      if (this.db) this.db.ref('lobby/' + this.myPeer + '/name').set(n).catch(() => {});
      return n;
    }

    setStatus(st) {
      if (this.db) this.db.ref('lobby/' + this.myPeer + '/st').set(st).catch(() => {});
    }

    // 나를 뺀 접속자 (onlineView가 쓰는 모양으로)
    peers() {
      return Object.entries(this.lobby)
        .filter(([peer]) => peer !== this.myPeer)
        .map(([peer, d]) => ({ peer, by: d.uid, guest: false, presence: { st: d.st } }));
    }

    async names(ids) {
      const out = {};
      for (const id of ids) out[id] = this.nameCache[id] || '';
      return out;
    }

    _send(toPeer, type, data) {
      if (!PEER_RE.test(toPeer)) return Promise.reject(new Error('bad peer'));
      return this.db.ref('inbox/' + toPeer).push({ type, from: this.myPeer, by: this.myId, name: this.myName, data, ts: Date.now() });
    }

    _onMessage(m) {
      if (!PEER_RE.test(String(m.from)) || typeof m.by !== 'string') return;
      if (m.name) this.nameCache[m.by] = cleanName(m.name);
      const d = m.data || {};
      if (m.type === 'invite') {
        if (!ID_RE.test(String(d.gid)) || (d.color !== 'b' && d.color !== 'w') || !O.TurnClock.LIMITS.includes(d.limit)) return;
        this._fire('invited', { peer: m.from, by: m.by, gid: d.gid, limit: d.limit, myColor: d.color === 'b' ? O.WHITE : O.BLACK });
      } else if (m.type === 'reply') {
        this._onReply(m);
      } else if (m.type === 'cancel') {
        this._fire('cancelled', m.from);
      }
    }

    // ---- 대국 신청 -----------------------------------------------------
    invite(peer, myColor, limit) {
      this.pending = { peer: peer.peer, by: peer.by, gid: newId(), myColor, limit };
      return this._send(peer.peer, 'invite', { gid: this.pending.gid, color: myColor === O.BLACK ? 'b' : 'w', limit });
    }

    cancelInvite() {
      if (!this.pending) return;
      this._send(this.pending.peer, 'cancel', {}).catch(() => {});
      this.pending = null;
    }

    answer(inv, ok) {
      this._send(inv.peer, 'reply', { gid: inv.gid, ok: !!ok }).catch(() => {});
      if (ok) this._watch(inv.gid);
    }

    async _onReply(m) {
      const p = this.pending;
      const d = m.data || {};
      if (!p || m.from !== p.peer || d.gid !== p.gid) return;
      this.pending = null;
      if (!d.ok) return this._fire('declined');
      const black = p.myColor === O.BLACK ? this.myId : m.by;
      const white = p.myColor === O.BLACK ? m.by : this.myId;
      const n = O.TurnClock.BYO_COUNT;
      try {
        await this.db.ref('games/' + p.gid).set({
          black, white, moves: [], resign: 0, timeout: 0, limit: p.limit, byo: { b: n, w: n },
          names: { [this.myId]: this.myName, [m.by]: this.nameCache[m.by] || '' }, ts: Date.now(),
        });
      } catch (e) { return this._fire('error', '대국을 만들지 못했어요'); }
      this._watch(p.gid);
    }

    // ---- 대국 진행 -----------------------------------------------------
    _watch(gid) {
      this.leaveGame(true);
      this.gid = gid;
      ls.set(GAME_KEY, gid);
      this.setStatus('play');
      const timer = setTimeout(() => this._fire('error', '상대 응답이 없어요'), 15000);
      const ref = this.db.ref('games/' + gid);
      this.gameRef = ref;
      ref.on('value', (snap) => {
        if (!snap.exists()) return;
        clearTimeout(timer);
        const d = snap.val();
        if (d.black !== this.myId && d.white !== this.myId) return this.leaveGame();
        if (d.names) for (const [id, n] of Object.entries(d.names)) if (n && !this.nameCache[id]) this.nameCache[id] = cleanName(n);
        const moves = Array.isArray(d.moves) ? d.moves : d.moves ? Object.values(d.moves) : []; // 빈 배열은 저장되지 않음
        this._fire('game', {
          gid,
          myColor: d.black === this.myId ? O.BLACK : O.WHITE,
          oppId: d.black === this.myId ? d.white : d.black,
          moves: moves.filter((p) => Number.isInteger(p)),
          resign: d.resign === 1 || d.resign === 2 ? d.resign : 0,
          timeout: d.timeout === 1 || d.timeout === 2 ? d.timeout : 0,
          limit: O.TurnClock.LIMITS.includes(d.limit) ? d.limit : 30,
          byo: { b: byoOf(d, 'b'), w: byoOf(d, 'w') },
        });
      }, () => { clearTimeout(timer); this._fire('error', '대국 정보를 불러오지 못했어요'); });
    }

    async _resume(gid) {
      try {
        const snap = await this.db.ref('games/' + gid).get();
        const d = snap.val();
        if (d && !d.resign && !d.timeout && (d.black === this.myId || d.white === this.myId)) return this._watch(gid);
        ls.set(GAME_KEY, null);
      } catch (e) { /* 이어 두기 실패: 무시 */ }
    }

    sendMoves(moves, byo) {
      if (!this.gid) return Promise.resolve();
      return this.db.ref('games/' + this.gid).update({ moves: moves.slice(), byo, ts: Date.now() })
        .catch(() => this._fire('error', '수를 보내지 못했어요. 연결을 확인해 주세요'));
    }

    timeout(color) {
      if (this.gid) this.db.ref('games/' + this.gid).update({ timeout: color, ts: Date.now() }).catch(() => {});
    }

    resign(color) {
      if (this.gid) this.db.ref('games/' + this.gid).update({ resign: color, ts: Date.now() }).catch(() => {});
    }

    leaveGame(silent) {
      if (this.gameRef) { this.gameRef.off(); this.gameRef = null; }
      const had = this.gid;
      this.gid = null;
      ls.set(GAME_KEY, null);
      this.setStatus('idle');
      if (had && !silent) this._fire('left');
    }

    oppOnline(oppId) { return Object.values(this.lobby).some((d) => d.uid === oppId); }
  }

  O.OnlineService = OnlineService;
})(self);
