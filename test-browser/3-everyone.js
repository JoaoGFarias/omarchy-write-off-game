async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  const out = {};
  const errs = [];
  const $ = id => document.getElementById(id);
  const key = (k, c = k) => {
    for (const type of ['keydown', 'keyup'])
      (document.activeElement ?? window).dispatchEvent(new KeyboardEvent(type, { key: k, code: c, bubbles: true, cancelable: true }));
  };
  const until = async f => {
    for (let i = 0; i < 100 && !f(); i++) await wait(30);
    return !!f();
  };
  addEventListener('error', e => errs.push(e.message));
  const cut = () =>
    [...document.querySelectorAll('.screen.show > div, .screen.show button, #hud > span, #panel button')]
      .filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1)
      .map(e => e.id || e.textContent.slice(0, 20));
  out.titleFocus = document.activeElement.closest('#title') !== null;
  const button = $('to-options');
  button.focus();
  key('Enter');
  await wait(100);
  out.enterStaysOnButton = T.state === 'title';
  document.activeElement.blur();
  key('o', 'KeyO');
  out.options = await until(() => T.state === 'options');
  out.optionsFocus = document.activeElement.closest('#options') !== null;
  out.behindIsShut = $('title').inert;
  const rows = [...document.querySelectorAll('#settings .row')];
  rows.find(r => r.querySelectorAll('button').length === 3).children[2].click();
  out.calm = T.calm();
  rows.at(-1).children[1].click();
  out.log = $('log').value.includes('screen') && !/file:|\/home\//.test($('log').value);
  if (cut().length) errs.push(`options cut off: ${cut()}`);
  key('Escape');
  await until(() => T.state === 'title');
  if (cut().length) errs.push(`title cut off: ${cut()}`);
  T.skipStory?.();
  key('Enter');
  await wait(60);
  if (T.state === 'title') key(' ', 'Space');
  out.started = await until(() => T.state === 'playing');
  T.r.count = 0.02;
  await wait(700);
  const pads = [{ connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }];
  const frames = async n => {
    for (; n; n--) await new Promise(requestAnimationFrame);
  };
  const hold = async (b, ms = 120) => {
    pads[0].buttons[b] = { pressed: true, value: 1 };
    await wait(ms);
    await frames(2);
    pads[0].buttons[b] = { pressed: false, value: 0 };
    await wait(120);
    await frames(2);
  };
  navigator.getGamepads = () => pads;
  await hold(4, 60);
  const { me } = T.r;
  const at = me.x + me.z;
  pads[0].buttons[7] = { pressed: true, value: 1 };
  out.padDrives = await until(() => Math.abs(me.x + me.z - at) > 1);
  pads[0].axes[0] = 1;
  const turn = me.angle;
  out.padSteers = await until(() => me.angle !== turn);
  pads[0].axes[0] = 0;
  pads[0].buttons[7] = { pressed: false, value: 0 };
  me.hp = 40;
  await hold(2, 300);
  out.padMends = me.hp > 41;
  const c = T.r.credits;
  await hold(3);
  out.padTows = T.r.credits < c;
  Object.assign(me, { y: 0, vy: 0, vx: 0, vz: 0 });
  await until(() => {
    if (!T.r.barrels.some(b => b.mine)) T.r.barrels.push({ x: me.x, z: me.z, what: 'cash', back: 0, mine: true });
    return T.r.barrels.at(-1).back > 0;
  });
  out.told = await until(() => /500/.test($('live').textContent));
  T.r.events.push({ what: 'pay', pay: 75, x: me.x, z: me.z });
  await until(() => document.querySelector('.pay'));
  const paid = [...document.querySelectorAll('.pay')];
  out.payStays = paid.length > 0 && paid.every(e => getComputedStyle(e).animationName === 'none');
  for (const c of T.r.cars.slice(2)) c.wreck = true;
  T.r.wrecks = 0;
  key('i', 'KeyI');
  T.tick(2);
  await until(() => /rival/.test($('alert').textContent));
  out.oneRival = /\b1 rival left/.test($('alert').textContent);
  window.dispatchEvent(new Event('blur'));
  out.waitsAway = await until(() => T.state === 'paused');
  await wait(100);
  key('Escape');
  await until(() => T.state === 'playing');
  key('i', 'KeyI');
  T.tick(2);
  await wait(250);
  out.info = $('alert').textContent.length > 10;
  key('Escape');
  await until(() => T.state === 'paused');
  await wait(100);
  out.pauseFocus = document.activeElement.closest('#paused') !== null;
  if (cut().length) errs.push(`pause cut off: ${cut()}`);
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, lang: document.documentElement.lang, errs });
};
