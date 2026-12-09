const c = (n) => (s) => (process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${n}m${s}\x1b[0m` : s);
const dim = c(2), bold = c(1), green = c(32), cyan = c(36), red = c(31), violet = c('38;5;141'), yellow = c(33);
module.exports = {
  title: (s) => console.log(`\n${violet('◆')} ${bold(s)}\n`),
  step: (s) => console.log(`${cyan('›')} ${s}`),
  ok: (s) => console.log(`${green('✓')} ${s}`),
  info: (s) => console.log(`  ${dim(s)}`),
  err: (s) => console.error(`${red('✗')} ${s}`),
  bold, dim, green, cyan, violet, yellow,
};
