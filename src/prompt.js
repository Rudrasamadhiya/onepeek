/**
 * A small arrow-key picker, like the ones create-vite shows. No dependencies.
 * Resolves with the chosen value, or the default when there is no terminal to ask.
 */
const readline = require('readline');
const log = require('./log');

function select(question, choices, { initial = 0 } = {}) {
  const input = process.stdin, out = process.stdout;
  if (!input.isTTY || !out.isTTY || process.env.CI) return Promise.resolve(choices[initial].value);
  return new Promise((resolve) => {
    let i = initial;
    const lines = choices.length + 2;
    const draw = (first) => {
      if (!first) out.write(`\x1b[${lines}A`);
      out.write(`\x1b[2K${log.cyan('?')} ${log.bold(question)} ${log.dim(choices.some((c) => c.key) ? `(${choices.map((c) => c.key).join('/')}, or ↑↓ then Enter)` : '(↑↓ then Enter)')}\n`);
      choices.forEach((c, k) => {
        const on = k === i;
        out.write(`\x1b[2K  ${on ? log.cyan('❯ ' + c.title) : '  ' + c.title}${c.hint ? '  ' + log.dim(c.hint) : ''}\n`);
      });
      out.write('\x1b[2K\n');
    };
    readline.emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    out.write('\x1b[?25l');
    draw(true);
    const done = (v) => {
      input.removeListener('keypress', onKey);
      input.setRawMode(false);
      input.pause();
      out.write(`\x1b[${lines}A\x1b[J`);
      out.write(`\x1b[?25h${log.green('✓')} ${log.bold(question)} ${log.cyan(choices[i].title)}\n`);
      resolve(v);
    };
    const onKey = (s, k = {}) => {
      if (k.ctrl && k.name === 'c') { out.write('\x1b[?25h\n'); process.exit(130); }
      if (k.name === 'up' || k.name === 'k') i = (i - 1 + choices.length) % choices.length;
      else if (k.name === 'down' || k.name === 'j' || k.name === 'tab') i = (i + 1) % choices.length;
      else if (/^[1-9]$/.test(s || '') && choices[+s - 1]) i = +s - 1;
      else if (s && choices.some((c) => c.key === s.toLowerCase())) { i = choices.findIndex((c) => c.key === s.toLowerCase()); draw(false); return done(choices[i].value); }
      else if (k.name === 'return' || k.name === 'enter') return done(choices[i].value);
      draw(false);
    };
    input.on('keypress', onKey);
  });
}

const OUTPUTS = [
  { value: 'map', title: 'Preview + 3D map, one file', hint: 'app.html: tap through the app beside a map of every screen' },
  { value: 'app', title: 'Preview only', hint: 'app.html: just the app in a phone, simplest to share' },
  { value: 'both', title: 'Both, as two files', hint: 'app.html (preview) + app-map.html (preview with map)' },
];

async function askOutput(opts) {
  if (opts.output) {
    if (!OUTPUTS.some((o) => o.value === opts.output)) throw new Error(`--output must be one of: ${OUTPUTS.map((o) => o.value).join(', ')}`);
    return opts.output;
  }
  return select('What should onepeek make?', OUTPUTS);
}

module.exports = { select, askOutput, OUTPUTS };
