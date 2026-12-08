// 온라인 대전 화면: 접속자 목록, 내 돌 고르기, 대국 신청/받기 창
(function (root) {
  const O = root.Omok;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  class OnlineView {
    constructor(service) {
      this.svc = service;
      this.color = O.BLACK;
      this.limit = 30;
      this.invite = null; // 받은 신청
      this.nameOf = {};

      $('onColor').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-c]');
        if (!b) return;
        this.color = Number(b.dataset.c);
        this._renderColor();
      });
      $('onLimit').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-l]');
        if (!b) return;
        this.limit = Number(b.dataset.l);
        this._renderColor();
      });
      $('onPeers').addEventListener('click', (e) => {
        const b = e.target.closest('[data-peer]');
        if (!b) return;
        const peer = this.svc.peers().find((p) => p.peer === b.dataset.peer);
        if (!peer) return;
        this.waiting = peer;
        this.svc.invite(peer, this.color, this.limit).catch(() => this._msg('신청을 보내지 못했어요'));
        this._render();
      });
      $('onCancel').addEventListener('click', () => { this.svc.cancelInvite(); this.waiting = null; this._render(); });
      $('invAccept').addEventListener('click', () => this._answer(true));
      $('invDecline').addEventListener('click', () => this._answer(false));

      service.on('peers', () => this._render());
      service.on('invited', (inv) => this._showInvite(inv));
      service.on('cancelled', (peer) => { if (this.invite && this.invite.peer === peer) { this.invite = null; $('invite').hidden = true; } });
      service.on('declined', () => { this.waiting = null; this._msg('상대가 신청을 거절했어요'); this._render(); });
      service.on('game', () => { this.waiting = null; $('online').hidden = true; $('invite').hidden = true; });
      service.on('error', (t) => { this.waiting = null; this._msg(t); this._render(); });
      service.on('connection', () => this._render());
      this._renderColor();

      // 닉네임을 쓰는 통신 방식(GitHub Pages 판)에서만 이름 칸을 보여 줌
      if (service.setName) {
        $('onNickRow').hidden = false;
        $('onNick').value = service.myName;
        $('onNick').addEventListener('change', () => { $('onNick').value = service.setName($('onNick').value); });
      }
      if (service.hint) $('onHint').textContent = service.hint;
    }

    open() {
      $('onMsg').textContent = '';
      $('online').hidden = false;
      this._render();
    }

    _msg(t) { $('onMsg').textContent = t; }

    _renderColor() {
      $('onColor').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.c) === this.color)));
      $('onLimit').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.l) === this.limit)));
    }

    async _render() {
      if ($('online').hidden) return;
      if (!this.svc.available()) {
        $('onPeers').innerHTML = '';
        $('onState').textContent = this.svc.unavailableText || '온라인 대전에 연결하지 못했어요. 초대받은 계정으로 로그인했는지 확인해 주세요.';
        return;
      }
      const peers = this.svc.peers();
      const ids = peers.map((p) => p.by).filter((id) => id && !(id in this.nameOf));
      if (ids.length) Object.assign(this.nameOf, await this.svc.names(ids));

      $('onWait').hidden = !this.waiting;
      if (this.waiting) $('onWaitText').textContent = `${this._name(this.waiting.by)}님의 응답을 기다리는 중…`;
      $('onState').textContent = peers.length
        ? '대국할 상대를 누르면 신청이 가요.'
        : '지금 접속한 사람이 없어요. 상대가 이 페이지를 열면 여기에 보여요.';
      $('onPeers').innerHTML = peers.map((p) => {
        const busy = p.presence && p.presence.st === 'play';
        return `<button class="on-peer" data-peer="${esc(p.peer)}" ${busy || this.waiting ? 'disabled' : ''}>
          <span class="on-dot ${busy ? 'busy' : ''}"></span>
          <span class="on-name">${esc(this._name(p.by))}${p.guest ? ' <small>외부</small>' : ''}</span>
          <span class="on-tag">${busy ? '대국 중' : '신청'}</span>
        </button>`;
      }).join('');
    }

    _name(id) { return (id && this.nameOf[id]) || '이름 없음'; }

    async _showInvite(inv) {
      if (this.svc.gid) return this.svc.answer(inv, false); // 대국 중엔 자동 거절
      this.invite = inv;
      if (!(inv.by in this.nameOf)) Object.assign(this.nameOf, await this.svc.names([inv.by]));
      $('invText').textContent = `${this._name(inv.by)}님이 대국을 신청했어요. 나는 ${inv.myColor === O.BLACK ? '흑(선공)' : '백(후공)'}이고, 한 수 ${inv.limit}초 + 초읽기 ${O.TurnClock.BYO_SEC}초 ${O.TurnClock.BYO_COUNT}회예요.`;
      $('invite').hidden = false;
    }

    _answer(ok) {
      if (!this.invite) return;
      this.svc.answer(this.invite, ok);
      this.invite = null;
      $('invite').hidden = true;
    }

    nameFor(id) { return this._name(id); }
    async loadName(id) { if (!(id in this.nameOf)) Object.assign(this.nameOf, await this.svc.names([id])); return this._name(id); }
  }

  O.OnlineView = OnlineView;
})(self);
