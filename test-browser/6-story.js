async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // The story from the first form to both endings, with the page loaded again on the way (repeat 4): a new career, then the last race and one ending, then the other, then a career from before the story.
  const out = {};
  const errs = [];
  const $ = id => document.getElementById(id);
  const name = k => `omarchy-game:${T.name}:${k}`;
  const turn = Number(localStorage.getItem('story') ?? 0);
  const until = async f => {
    for (let i = 0; i < 200 && !f(); i++) await wait(30);
    return !!f();
  };
  addEventListener('error', e => errs.push(e.message));
  const key = (k, c = k) => {
    for (const type of ['keydown', 'keyup'])
      (document.activeElement ?? window).dispatchEvent(new KeyboardEvent(type, { key: k, code: c, bubbles: true, cancelable: true }));
  };
  const space = () => key(' ', 'Space');
  const at = id => until(() => T.form === id);
  const playing = () => until(() => T.state === 'playing');
  const win = async () => {
    await playing();
    T.r.count = 0;
    await wait(60);
    for (const c of T.r.cars.slice(1)) c.wreck = true;
    await until(() => T.state !== 'playing');
    await until(() => T.state !== 'ending' || T.since() > 0.65);
    if (T.state === 'ending') space();
    return until(() => T.state === 'won');
  };
  // After the choice comes the way home, and then the form about it.
  const wayHome = async () => {
    const seen = !!T.home?.playing && T.form === null && getComputedStyle($('form-text')).visibility === 'hidden';
    await until(() => T.home.t > 0.65);
    space();
    return seen && until(() => T.form !== null && !T.home.playing);
  };
  // A form fits the window, says all it has to, and has nothing cut off.
  const looks = () => {
    const box = document.querySelector('#form > div');
    const r = box.getBoundingClientRect();
    const id = T.form;
    if (r.top < -1 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth)
      errs.push(`${id} doesn't fit: ${Math.round(r.height)} of ${innerHeight}`);
    if (
      $('form-text').children.length !== T.words[`s_${id}`].split('\n').length ||
      !$('form-stamp').textContent ||
      /[{}|]|undefined/.test(box.textContent)
    )
      errs.push(`${id} is not whole`);
    for (const e of box.querySelectorAll('h1, button, p, p > *, #form-stamp'))
      if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline')
        errs.push(`${id}: "${e.textContent.slice(0, 20)}" is cut off`);
  };
  const again = () => {
    localStorage.setItem('story', turn + 1);
  };

  if (turn === 0) {
    Object.assign(T.own, { open: 1, at: 0, credits: 600, file: { read: [], due: [], ending: null } });
    T.show('title');
    $('begin').click();
    out.first = await at('b0');
    await wait(100);
    looks();
    out.focus = document.activeElement.closest('#form') !== null;
    out.described = $('form')
      .firstElementChild.getAttribute('aria-describedby')
      .split(' ')
      .every(id => $(id).textContent.length > 2);
    out.behindIsShut = $('title').inert;
    key('?', 'Slash');
    out.help = await until(() => T.state === 'help');
    key('x', 'KeyX');
    out.helpBack = await at('b0');
    key('o', 'KeyO');
    out.options = await until(() => T.state === 'options');
    key('Escape');
    out.optionsBack = await at('b0');
    key('Escape');
    out.escGoesBack = await until(() => T.state === 'title');
    space();
    out.readOnce = await playing();
    key('Escape');
    out.pauseWorks = await until(() => T.state === 'paused');
    key('Escape');
    out.won = await win();
    // On from the end screen: what the win brought, then the next race. The bar held down skips nothing.
    space();
    out.after = await at('a0');
    looks();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, repeat: true }));
    await wait(80);
    out.heldStays = T.form === 'a0';
    space();
    out.next = await at('b1');
    looks();
    out.saidNext = await until(() => $('alert').textContent.includes('Duke'));
    space();
    out.raceTwo = (await playing()) && T.own.at === 1;
    out.wonTwo = await win();
    out.kept = JSON.parse(localStorage.getItem(name('career'))).file.due.join() === 'a1';
    again();
  } else if (turn === 1) {
    // Loaded again with a form still unread: the file on the title begins with it. Then all the races up to the last.
    out.stillDue = T.own.file.due.join() === 'a1' && T.own.open === 3;
    key('l', 'KeyL');
    out.fileOpens = await at('a1');
    key('ArrowLeft');
    out.back = await at('b1');
    key('ArrowRight');
    await at('a1');
    key('ArrowRight');
    await at('b2');
    out.endShut = $('form-after').disabled;
    key('Escape');
    out.fileCloses = (await until(() => T.state === 'title')) && document.activeElement === $('to-file');
    document.activeElement.blur();
    for (let n = 2; n < 8; n++) {
      space();
      await until(() => T.state !== 'title' && T.state !== 'won');
      for (let i = 0; i < 4 && T.form; i++) {
        looks();
        space();
        await wait(60);
      }
      if (!(await win())) errs.push(`race ${n} not won`);
    }
    out.last = /last|CHAMPION/i.test($('over-title').textContent);
    out.spaceOpensFile = /claims file/.test($('again').textContent);
    space();
    await at('a7');
    key('Escape');
    await until(() => T.state === 'won');
    out.spaceRacesAgain = /again/.test($('again').textContent);
    T.own.file.read.pop();
    T.own.file.due.push('a7');
    key('b', 'KeyB');
    out.choice = await at('a7');
    looks();
    out.open = !$('form-sign').hidden;
    await wait(60);
    $('form').firstElementChild.focus();
    space();
    out.spaceOnlyGoesThere = T.form === 'a7' && document.activeElement === $('sign-money') && T.own.file.ending === null;
    key('ArrowRight');
    out.arrows = document.activeElement === $('sign-stamp');
    key('Escape');
    out.later = (await until(() => T.state === 'title')) && /decided/.test($('to-file').textContent);
    space();
    out.noNagging = await playing();
    again();
  } else if (turn === 2) {
    // The choice is still open after loading again. One ending, then the other.
    out.waits = T.own.file.ending === null && /decided/.test($('to-file').textContent);
    const { credits } = T.own;
    $('to-file').click();
    out.choice = await at('a7');
    $('sign-money').click();
    out.wayHome = await wayHome();
    out.money = await at('money');
    looks();
    out.told = await until(() => /Everlaster/.test($('alert').textContent));
    key('Escape');
    await until(() => T.state === 'title');
    out.settled = !/decided/.test($('to-file').textContent);
    key('l', 'KeyL');
    await at('money');
    key('ArrowLeft');
    await at('a7');
    out.marked = $('sign-money').getAttribute('aria-pressed') === 'true';
    $('sign-stamp').click();
    out.withNan = await wayHome();
    out.stamp = await at('stamp');
    looks();
    out.struck = getComputedStyle(document.querySelector('#form-top span')).textDecorationLine === 'line-through';
    key('ArrowLeft');
    out.oneEnding = await at('a7');
    key('Escape');
    await until(() => T.state === 'title');
    out.sceneGone = await until(() => T.home === null && T.last === null);
    out.noCredits = T.own.credits === credits;
    out.savedEnding = JSON.parse(localStorage.getItem(name('career'))).file.ending === 'stamp';
    const old = JSON.parse(localStorage.getItem(name('career')));
    delete old.file;
    Object.assign(old, { open: 5, at: 4 });
    localStorage.setItem(name('career'), JSON.stringify(old));
    again();
  } else {
    // A career from before the story: it loads, hears who you are, and drives on. With a gamepad alone.
    out.loads = T.own.open === 5 && T.own.at === 4 && T.own.file.read.length === 0;
    const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    const frames = async n => {
      for (; n; n--) await new Promise(requestAnimationFrame);
    };
    navigator.getGamepads = () => [pad];
    const press = async b => {
      pad.buttons[b] = { pressed: true, value: 1 };
      await frames(3);
      pad.buttons[b] = { pressed: false, value: 0 };
      await frames(3);
    };
    await frames(3);
    await press(0);
    out.intro = await at('b0');
    await press(0);
    out.then = await at('b4');
    await press(1);
    out.bGoesBack = await until(() => T.state === 'title');
    await press(0);
    out.drives = await playing();
    await press(9);
    out.pauses = await until(() => T.state === 'paused');
    await press(1);
    await playing();
    out.won = await win();
    await frames(5);
    await press(0);
    out.after = await at('a4');
    await press(9);
    out.startGoesBack = T.state === 'won';
    await press(0);
    await at('b5');
    await press(13);
    out.chosen = document.activeElement === $('form-on');
    await press(0);
    out.on = await playing();
    T.show('title');
    localStorage.removeItem('story');
  }
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), turn, out, errs: errs.slice(0, 8) });
}
