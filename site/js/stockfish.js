const ENGINE_PATH = new URL("../vendor/stockfish-19-lite-single.js", import.meta.url);

export class BrowserEngine {
  constructor(onInfo = () => {}) {
    this.onInfo = onInfo;
    this.worker = null;
    this.lines = [];
    this.waiters = [];
    this.readyPromise = null;
  }

  start() {
    if (this.readyPromise) return this.readyPromise;
    this.worker = new Worker(ENGINE_PATH);
    this.worker.onmessage = ({ data }) => {
      const line = String(data).trim();
      this.lines.push(line);
      this.onInfo(line);
      for (const waiter of [...this.waiters]) {
        if (waiter.test(line)) {
          this.waiters.splice(this.waiters.indexOf(waiter), 1);
          clearTimeout(waiter.timer);
          waiter.resolve(line);
        }
      }
    };
    this.worker.onerror = (event) => {
      const error = new Error(event.message || "Не удалось запустить Stockfish в браузере");
      for (const waiter of this.waiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.reject(error);
      }
    };
    this.readyPromise = (async () => {
      await this.waitFor((line) => line === "uciok", 20000, "Stockfish не ответил на UCI");
      this.worker.postMessage("isready");
      await this.waitFor((line) => line === "readyok", 10000, "Stockfish не готов");
    })();
    this.worker.postMessage("uci");
    return this.readyPromise;
  }

  waitFor(test, timeoutMs, message) {
    const queuedIndex = this.lines.findIndex(test);
    if (queuedIndex !== -1) return Promise.resolve(this.lines.splice(queuedIndex, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = {
        test,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters.splice(this.waiters.indexOf(waiter), 1);
          reject(new Error(message));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  async bestMove(fen, movetimeMs = 3000) {
    await this.start();
    this.lines.length = 0;
    this.worker.postMessage(`position fen ${fen}`);
    const result = this.waitFor(
      (line) => line.startsWith("bestmove "),
      movetimeMs + 10000,
      "Время анализа истекло",
    );
    this.worker.postMessage(`go movetime ${movetimeMs}`);
    const line = await result;
    const match = line.match(/^bestmove\s+(\S+)/);
    if (!match || match[1] === "(none)" || match[1] === "0000") {
      throw new Error("В этой позиции нет легальных ходов");
    }
    return match[1];
  }

  stop() {
    this.worker?.postMessage("stop");
  }
}
