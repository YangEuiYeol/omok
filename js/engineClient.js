// 화면과 계산 Worker 사이 연결. 새 요청이 오면 진행 중이던 같은 종류의 계산은 버림
(function (root) {
  const O = root.Omok;

  class EngineClient {
    constructor() {
      this.seq = 0;
      this.workers = {};
      this.pending = {};
      this.useWorker = typeof Worker !== 'undefined';
    }

    _worker(channel) {
      if (!this.workers[channel]) this.workers[channel] = new Worker('js/worker.js');
      return this.workers[channel];
    }

    cancel(channel) {
      const job = this.pending[channel];
      if (!job) return;
      this.pending[channel] = null;
      if (this.workers[channel]) { this.workers[channel].terminate(); this.workers[channel] = null; }
      job.reject(new Error('cancelled'));
    }

    // channel: 'ai' 또는 'analysis'
    request(channel, msg) {
      this.cancel(channel);
      const id = ++this.seq;
      return new Promise((resolve, reject) => {
        this.pending[channel] = { id, reject };
        if (!this.useWorker) return this._runInline(channel, id, msg, resolve);
        let w;
        try { w = this._worker(channel); } catch (err) {
          this.useWorker = false;
          return this._runInline(channel, id, msg, resolve);
        }
        w.onmessage = (e) => {
          if (e.data.id !== id || !this.pending[channel] || this.pending[channel].id !== id) return;
          this.pending[channel] = null;
          resolve(e.data);
        };
        w.onerror = () => {
          // Worker를 쓸 수 없는 환경이면 화면 쪽에서 직접 계산
          this.workers[channel] = null;
          this.useWorker = false;
          this._runInline(channel, id, msg, resolve);
        };
        w.postMessage({ ...msg, id, board: Array.from(msg.board) });
      });
    }

    _runInline(channel, id, msg, resolve) {
      setTimeout(() => {
        if (!this.pending[channel] || this.pending[channel].id !== id) return;
        const s = new O.Search(Uint8Array.from(msg.board));
        const data = msg.type === 'move'
          ? { id, type: 'move', move: s.bestMove(msg.color, msg.level) }
          : { id, type: 'analyze', results: s.analyze(msg.color, 1200, 6) };
        this.pending[channel] = null;
        resolve(data);
      }, 30);
    }
  }

  O.EngineClient = EngineClient;
})(self);
