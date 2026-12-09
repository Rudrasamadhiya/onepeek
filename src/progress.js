/**
 * Live progress line for the terminal:
 *   ⠹ Bundling  ███████████░░░░░░░░░  56%  1,204/2,150 files · 0:41
 * Redraws in place on a TTY; prints a line every few seconds otherwise (CI, logs).
 */
const log = require('./log');

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const tty = process.stdout.isTTY && !process.env.CI_PLAIN;

function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function bar(frac, width) {
  const full = Math.round(Math.max(0, Math.min(1, frac)) * width);
  return log.violet('█'.repeat(full)) + log.dim('░'.repeat(width - full));
}

class Progress {
  constructor(label, { total = 0, unit = '' } = {}) {
    this.label = label;
    this.total = total;
    this.unit = unit;
    this.done = 0;
    this.detail = '';
    this.t0 = Date.now();
    this.frame = 0;
    this.lastPlain = 0;
    this.timer = tty ? setInterval(() => this.draw(), 90) : null;
    if (this.timer && this.timer.unref) this.timer.unref();
    this.draw();
  }

  update(done, total, detail) {
    if (done != null) this.done = done;
    if (total != null) this.total = total;
    if (detail != null) this.detail = String(detail);
    // Synchronous work (parsing, gzip) blocks the timer, so redraw from here too.
    if (tty && Date.now() - (this.lastDraw || 0) > 60) this.draw();
    if (!tty && Date.now() - this.lastPlain > 4000) {
      this.lastPlain = Date.now();
      console.log(`  ${this.label} ${this.total ? Math.round((this.done / this.total) * 100) + '%' : ''} ${this.detail}`.trimEnd());
    }
  }

  tick(detail) { this.update(this.done + 1, null, detail); }

  line() {
    const cols = process.stdout.columns || 100;
    const spin = log.cyan(FRAMES[this.frame++ % FRAMES.length]);
    const time = log.dim(fmtTime(Date.now() - this.t0));
    let mid;
    if (this.total) {
      const frac = this.done / this.total;
      const pct = `${String(Math.floor(frac * 100)).padStart(3)}%`;
      const count = log.dim(`${this.done.toLocaleString()}/${this.total.toLocaleString()}${this.unit ? ' ' + this.unit : ''}`);
      mid = `${bar(frac, 22)} ${pct}  ${count}`;
    } else {
      mid = log.dim('working…');
    }
    const head = `${spin} ${this.label.padEnd(10)} ${mid} · ${time}`;
    const room = cols - visible(head).length - 4;
    const detail = this.detail && room > 8 ? '  ' + log.dim(this.detail.length > room ? '…' + this.detail.slice(-(room - 1)) : this.detail) : '';
    return head + detail;
  }

  draw() {
    if (!tty) return;
    this.lastDraw = Date.now();
    process.stdout.write('\r\x1b[2K' + this.line());
  }

  stop(message, ok = true) {
    if (this.timer) clearInterval(this.timer);
    if (tty) process.stdout.write('\r\x1b[2K');
    const time = log.dim(`(${fmtTime(Date.now() - this.t0)})`);
    if (message) (ok ? log.ok : log.err)(`${message} ${time}`);
  }
}

function visible(s) { return s.replace(/\x1b\[[0-9;]*m/g, ''); }

module.exports = { Progress };
