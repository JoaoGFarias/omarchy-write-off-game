async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // Every claim form in one language after another (repeat 8): it fits the window, nothing is cut off, and a short label or stamp isn't squeezed.
  const errs = [];
  const langs = ['', 'en', 'pt', 'es', 'fr', 'de', 'zh', ''];
  const turn = Number(localStorage.getItem('forms') ?? 0);
  const key = `omarchy-game:${T.name}:lang`;
  const ids = Object.keys(T.words)
    .filter(k => k.startsWith('s_'))
    .map(k => k.slice(2));
  const $ = id => document.getElementById(id);
  const lines = e => {
    const range = document.createRange();
    range.selectNodeContents(e);
    return new Set([...range.getClientRects()].filter(r => r.width).map(r => Math.round(r.bottom / 6))).size;
  };
  let most = 0;
  if (langs[turn] && document.documentElement.lang.slice(0, 2) !== langs[turn])
    errs.push(`speaks ${document.documentElement.lang}, not ${langs[turn]}`);
  for (const id of ids) {
    T.read(id);
    await wait(20);
    const box = document.querySelector('#form > div');
    const r = box.getBoundingClientRect();
    most = Math.max(most, Math.round(r.height));
    if (T.form !== id) errs.push(`${id} doesn't open`);
    if (r.height > innerHeight || r.left < 0 || r.right > innerWidth)
      errs.push(`${id} doesn't fit: ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (/[{}|]|undefined/.test(box.textContent)) errs.push(`${id}: a gap is open`);
    for (const e of box.querySelectorAll('h1, button, p, p > *, #form-stamp'))
      if (e.getClientRects().length && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 2)
        errs.push(`${id}: "${e.textContent.slice(0, 20)}" is cut off`);
    for (const e of [$('form-stamp'), ...box.querySelectorAll('button')])
      if (e.getClientRects().length && e.id !== 'form-stamp' && lines(e) > 1)
        errs.push(`${id}: "${e.textContent}" is on ${lines(e)} lines`);
  }
  T.show('title');
  if (langs[turn + 1]) localStorage.setItem(key, JSON.stringify(langs[turn + 1]));
  else localStorage.removeItem(key);
  if (turn < langs.length - 1) localStorage.setItem('forms', turn + 1);
  else localStorage.removeItem('forms');
  return JSON.stringify({
    ok: !errs.length,
    lang: document.documentElement.lang,
    forms: ids.length,
    highest: most,
    errs: errs.slice(0, 8),
  });
};
