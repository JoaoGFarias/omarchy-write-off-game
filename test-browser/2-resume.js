async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // The page was loaded again: the career is as it was left. Then every race is opened and driven for a while by itself.
  const out = {};
  const errs = [];
  const $ = id => document.getElementById(id);
  const key = (k, c = k) => {
    for (const type of ['keydown', 'keyup'])
      (document.activeElement ?? window).dispatchEvent(new KeyboardEvent(type, { key: k, code: c, bubbles: true }));
  };
  const until = async f => {
    for (let i = 0; i < 200 && !f(); i++) await wait(30);
    return !!f();
  };
  addEventListener('error', e => errs.push(e.message));
  out.kept = T.own.credits === 2400 && T.own.parts.armour === 1 && T.own.open === 2;
  T.own.open = 8;
  let ran = 0;
  let forms = 0;
  for (let n = 0; n < 8; n++) {
    key('ArrowRight');
    await wait(120);
    const at = T.own.at;
    key(' ', 'Space');
    await until(() => T.form || T.state === 'playing');
    if (T.form) {
      key(' ', 'Space');
      forms++;
    }
    await until(() => T.state === 'playing');
    T.r.count = 0;
    T.auto(6);
    if (T.r.time > 5 && T.r.me.done >= 0 && $('where').textContent.includes('1/')) ran++;
    T.r.clock = 0;
    await until(() => T.state === 'over');
    key('b', 'KeyB');
    await until(() => T.state === 'title');
    if (T.own.at !== at) errs.push('moved on after a loss');
  }
  out.all = ran === 8;
  out.forms = forms === 7;
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, ran, forms, errs });
}
