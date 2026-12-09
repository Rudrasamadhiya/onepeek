/**
 * The live "Building" view. Before Metro starts, every file of the app is
 * already mapped (project-graph.js): which ones are components, layouts and
 * screens, and which files each screen needs. While Metro compiles, each file
 * it finishes is ticked off, and a screen turns ✓ once everything it needs is
 * built:
 *
 *   ⠹ Building     ███████████░░░░░░░░░  56%  1,204/2,150 files · 0:41
 *     Components   ███████████████████░  104/111   LiquidTabBar.tsx
 *     Layouts      ████████████████████    7/7
 *     Screens      ████████░░░░░░░░░░░░   15/37    ✓ Home  ✓ Streak  ✓ Unit
 *     Hooks & code ████████████████░░░░   70/88
 *     Packages     1,020 files
 *     → app/(tabs)/profile.tsx
 *
 * At the end, printSummary() prints a tree of every screen, like `next build`.
 */
const fs = require('fs');
const path = require('path');
const log = require('./log');

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const tty = process.stdout.isTTY && !process.env.CI_PLAIN;
const GROUPS = [
  ['component', 'Components'],
  ['layout', 'Layouts'],
  ['screen', 'Screens'],
  ['code', 'Hooks & code'],
];
const groupOf = (kind) => (kind === 'hook' || kind === 'module' || kind === 'entry' ? 'code' : kind);

const visible = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const clip = (s, n) => (visible(s).length <= n ? s : visible(s).slice(0, Math.max(0, n - 1)) + '…');
const fmtTime = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const bar = (frac, w) => { const f = Math.round(Math.max(0, Math.min(1, frac)) * w); return log.violet('█'.repeat(f)) + log.dim('░'.repeat(w - f)); };
const kb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1024).toFixed(1) + ' kB');

class BuildView {
  constructor(pg, { logFile, root }) {
    this.pg = pg;
    this.root = root;
    this.logFile = logFile;
    this.t0 = Date.now();
    this.frame = 0;
    this.done = 0;
    this.total = 0;
    this.detail = 'starting Metro';
    this.current = '';
    this.built = new Set(); // app files compiled in this run
    this.packages = 0;
    this.broken = [];
    this.missing = [];
    this.stubbed = [];
    this.recent = []; // screens that just finished
    this.group = {};
    for (const [g] of GROUPS) this.group[g] = { done: 0, total: 0, last: '' };
    for (const n of pg.nodes.values()) this.group[groupOf(n.kind)].total++;
    // Each screen waits for the files it needs.
    this.waiting = new Map();
    this.screenOf = new Map();
    for (const s of pg.screens) {
      this.waiting.set(s.route.id, new Set(s.need));
      for (const f of s.need) { if (!this.screenOf.has(f)) this.screenOf.set(f, []); this.screenOf.get(f).push(s); }
    }
    this.readyScreens = new Set();
    this.offset = 0;
    this.lines = 0;
    this.lastPlain = 0;
    if (logFile) { try { fs.writeFileSync(logFile, ''); } catch {} }
    this.timer = setInterval(() => { this.poll(); this.draw(); }, tty ? 100 : 1000);
    if (this.timer.unref) this.timer.unref();
    this.draw();
  }

  // Metro's own overall numbers (files in the whole bundle, packages included).
  update(done, total, detail) {
    if (done != null) this.done = done;
    if (total != null) this.total = total;
    if (detail != null) this.detail = String(detail);
  }
  stub(name) { if (!this.stubbed.includes(name)) this.stubbed.push(name); }

  poll() {
    if (!this.logFile) return;
    let buf;
    try {
      const fd = fs.openSync(this.logFile, 'r');
      const size = fs.fstatSync(fd).size;
      if (size > this.offset) { buf = Buffer.alloc(size - this.offset); fs.readSync(fd, buf, 0, buf.length, this.offset); }
      fs.closeSync(fd);
    } catch { return; }
    if (!buf) return;
    const text = buf.toString('utf8');
    const end = text.lastIndexOf('\n');
    if (end < 0) return;
    this.offset += Buffer.byteLength(text.slice(0, end + 1));
    for (const line of text.slice(0, end).split('\n')) this.line(line.trim());
  }

  line(l) {
    if (!l) return;
    if (l[0] === '!') {
      const [kind, a, b] = l.slice(1).split('\t');
      if (kind === 'broken') this.broken.push({ file: a, message: b });
      else if (kind === 'missing') { if (!this.missing.includes(a)) this.missing.push(a); }
      else if (kind === 'stub') this.stub(a);
      return;
    }
    const abs = path.resolve(this.root, l);
    if (/[\\/]node_modules[\\/]/.test(abs)) { this.packages++; this.current = l.replace(/^.*node_modules[\\/]/, ''); return; }
    this.fileDone(abs, l);
  }

  fileDone(abs, label) {
    const n = this.pg.nodes.get(abs);
    if (!n || this.built.has(abs)) return;
    this.built.add(abs);
    this.current = label || n.rel;
    const g = this.group[groupOf(n.kind)];
    g.done++;
    g.last = path.basename(n.rel);
    for (const s of this.screenOf.get(abs) || []) {
      const w = this.waiting.get(s.route.id);
      w.delete(abs);
      if (!w.size && !this.readyScreens.has(s.route.id)) {
        this.readyScreens.add(s.route.id);
        this.recent.unshift(s.route.name);
        this.recent.length = Math.min(this.recent.length, 4);
      }
    }
  }

  frameLines() {
    const cols = Math.max(60, (process.stdout.columns || 100) - 1);
    const spin = log.cyan(FRAMES[this.frame++ % FRAMES.length]);
    const time = log.dim(fmtTime(Date.now() - this.t0));
    const out = [];
    if (this.total) {
      const frac = this.done / this.total;
      out.push(`${spin} ${log.bold('Building'.padEnd(12))} ${bar(frac, 20)} ${String(Math.floor(frac * 100)).padStart(3)}%  ${log.dim(`${this.done.toLocaleString()}/${this.total.toLocaleString()} files`)} · ${time}`);
    } else {
      // Expo reports its percentage late; until then, count the files compiled so far.
      const compiled = this.built.size + this.packages;
      out.push(`${spin} ${log.bold('Building'.padEnd(12))} ${log.dim(compiled ? `${compiled.toLocaleString()} files compiled` : this.detail || 'working…')} · ${time}`);
    }
    for (const [g, label] of GROUPS) {
      const s = this.group[g];
      if (!s.total) continue;
      const shown = g === 'screen' ? this.readyScreens.size : s.done;
      const total = g === 'screen' ? this.pg.screens.length || s.total : s.total;
      const note = g === 'screen' ? this.recent.map((n) => log.green('✓ ') + n).join('  ') : s.last && shown < total ? log.dim(s.last) : shown >= total ? log.green('✓') : '';
      out.push(`  ${label.padEnd(13)}${bar(total ? shown / total : 0, 20)} ${String(shown).padStart(4)}/${String(total).padEnd(4)} ${note}`);
    }
    out.push(`  ${'Packages'.padEnd(13)}${log.dim(`${this.packages.toLocaleString()} files`)}`);
    if (this.broken.length || this.missing.length) out.push(`  ${log.yellow('⚠')} ${this.broken.length + this.missing.length} problem(s) in the app's code: kept building, details at the end`);
    out.push(log.dim(`  → ${this.current || this.detail}`));
    return out.map((l) => clip(l, cols));
  }

  draw() {
    if (!tty) {
      if (Date.now() - this.lastPlain < 4000) return;
      this.lastPlain = Date.now();
      const s = this.group.screen;
      console.log(`  Building ${this.total ? Math.floor((this.done / this.total) * 100) + '% ' : ''}· components ${this.group.component.done}/${this.group.component.total} · screens ${this.readyScreens.size}/${this.pg.screens.length || s.total}`);
      return;
    }
    const lines = this.frameLines();
    let s = this.lines > 1 ? `\x1b[${this.lines - 1}A` : '';
    s += '\r' + lines.map((l) => '\x1b[2K' + l).join('\n');
    if (this.lines > lines.length) s += ('\n\x1b[2K').repeat(this.lines - lines.length) + `\x1b[${this.lines - lines.length}A`;
    process.stdout.write(s);
    this.lines = Math.max(this.lines, lines.length);
  }

  clear() {
    if (!tty || !this.lines) return;
    let s = this.lines > 1 ? `\x1b[${this.lines - 1}A` : '';
    s += '\r' + Array(this.lines).fill('\x1b[2K').join('\n');
    if (this.lines > 1) s += `\x1b[${this.lines - 1}A`;
    process.stdout.write(s + '\r');
    this.lines = 0;
  }

  stop(message, ok = true) {
    clearInterval(this.timer);
    this.poll();
    // Files Metro took from its cache were never compiled in this run: they are built too.
    this.fromCache = 0;
    if (ok) for (const abs of this.pg.nodes.keys()) if (!this.built.has(abs) && this.screenOf.has(abs)) { this.fromCache++; this.fileDone(abs); }
    this.clear();
    const time = log.dim(`(${fmtTime(Date.now() - this.t0)})`);
    const extra = ok && this.fromCache ? log.dim(` · ${this.fromCache} unchanged files from cache`) : '';
    if (message) (ok ? log.ok : log.err)(`${message}${extra} ${time}`);
  }
}

/** The `next build`-style tree printed at the end. */
function printSummary(pg, graph, view, { file, bytes, seconds, byKind, largest }) {
  const cols = Math.max(60, (process.stdout.columns || 100) - 1);
  const broken = new Set((view && view.broken || []).map((b) => path.resolve(pg.root, b.file.replace(/:\d+:\d+$/, ''))));
  for (const b of (view && view.broken) || []) b.file = b.file.split(path.sep).join('/');
  const screens = [...pg.screens].sort((a, b) => (a.route.path || '').localeCompare(b.route.path || ''));
  const nameW = Math.min(26, Math.max(8, ...screens.map((s) => s.route.name.length)));
  const showPath = graph.router !== 'react-navigation'; // React Navigation screens have names, not paths
  const pathW = showPath ? Math.min(30, Math.max(6, ...screens.map((s) => (s.route.path || '').length))) : 0;
  console.log('');
  console.log(log.bold(`  Screens (${graph.router})`.padEnd(nameW + pathW + 9)) + log.dim('code'.padStart(9) + '   uses'));
  screens.forEach((s, i) => {
    const glyph = screens.length === 1 ? '─' : i === 0 ? '┌' : i === screens.length - 1 ? '└' : '├';
    const bad = s.need.some((f) => broken.has(f));
    const mark = bad ? log.yellow('⚠') : log.green('✓');
    const comps = s.need.filter((f) => pg.nodes.get(f).kind === 'component').length;
    const kind = s.route.kind === 'auth' ? log.dim(' (sign-in)') : '';
    const line = `  ${log.dim(glyph)} ${mark} ${s.route.name.padEnd(nameW)} ${showPath ? log.dim((s.route.path || '').padEnd(pathW)) + ' ' : ''}${kb(s.size).padStart(9)}   ${comps ? comps + ' component' + (comps === 1 ? '' : 's') : log.dim('—')}${kind}`;
    console.log(clip(line, cols));
  });

  const nodes = [...pg.nodes.values()];
  const comps = nodes.filter((n) => n.kind === 'component').sort((a, b) => b.usedBy.size - a.usedBy.size);
  const layouts = nodes.filter((n) => n.kind === 'layout');
  const code = nodes.filter((n) => groupOf(n.kind) === 'code');
  console.log('');
  if (layouts.length) console.log(clip(`  ${log.green('✓')} ${String(layouts.length).padStart(3)} layouts      ${log.dim(layouts.slice(0, 6).map((n) => n.rel).join(', ') + (layouts.length > 6 ? ' …' : ''))}`, cols));
  const shared = comps.filter((c) => c.usedBy.size > 1).slice(0, 5).map((c) => `${path.basename(c.rel)} (${c.usedBy.size})`).join(', ');
  if (comps.length) console.log(clip(`  ${log.green('✓')} ${String(comps.length).padStart(3)} components   ${log.dim(shared ? 'most shared: ' + shared : comps.slice(0, 5).map((c) => path.basename(c.rel)).join(', '))}`, cols));
  if (code.length) console.log(`  ${log.green('✓')} ${String(code.length).padStart(3)} hooks & code`);

  if (view && (view.broken.length || view.missing.length || view.stubbed.length)) {
    console.log('');
    for (const b of view.broken) console.log(clip(`  ${log.yellow('⚠')} ${b.file}  ${log.dim(b.message)}`, cols) + '\n    ' + log.dim('has a code error: it shows an error card in the preview, everything else works'));
    for (const m of view.missing) console.log(clip(`  ${log.yellow('⚠')} missing import ${m}`, cols) + '\n    ' + log.dim('left blank in the preview'));
    if (view.stubbed.length) console.log(clip(`  ○ phone-only, replaced with stand-ins: ${view.stubbed.join(', ')}`, cols));
  }
  // A big file: say what makes it big, so it is clear what to trim.
  if (byKind && bytes > 15 * 1048576) {
    console.log('');
    const kinds = Object.entries(byKind).sort((a, b) => b[1].bytes - a[1].bytes).filter(([, v]) => v.bytes > bytes * 0.03);
    console.log(`  ${log.bold('Size')}  ${kinds.map(([k, v]) => `${k} ${kb(v.bytes)} ${log.dim(`(${v.count})`)}`).join(' · ')}`);
    for (const l of largest || []) console.log(clip(`     ${kb(l.bytes).padStart(9)}  ${log.dim(l.url)}`, cols));
  }
  console.log('');
  console.log(`  ${log.green('✓')} ${log.bold(file)}  ${log.bold(kb(bytes))}  ${log.dim(`${screens.length || graph.routes.length} screens · ${comps.length} components · ${seconds}s`)}`);
}

module.exports = { BuildView, printSummary };
