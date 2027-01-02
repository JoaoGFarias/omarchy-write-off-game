async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  const out = {};
  const errs = [];
  const $ = id => document.getElementById(id);
  const press = (type, k, c = k) =>
    (document.activeElement ?? window).dispatchEvent(new KeyboardEvent(type, { key: k, code: c, bubbles: true }));
  const key = (k, c) => {
    press('keydown', k, c);
    press('keyup', k, c);
  };
  const until = async f => {
    for (let i = 0; i < 200 && !f(); i++) await wait(30);
    return !!f();
  };
  addEventListener('error', e => errs.push(e.message));
  key('ArrowUp');
  out.grade = await until(() => T.own.grade === 2);
  key('ArrowDown');
  await until(() => T.own.grade === 1);
  key('1', 'Digit1');
  await wait(80);
  out.tooDear = T.own.parts.engine === 0 && T.own.credits === 600;
  key(' ', 'Space');
  out.formFirst = await until(() => T.form === 'b0');
  key(' ', 'Space');
  out.started = await until(() => T.state === 'playing');
  out.counts = $('count').textContent === '3';
  out.named = await until(() => /Market/.test($('live').textContent) && /Market/.test($('herald').textContent));
  T.r.count = 0.05;
  out.go = await until(() => T.r.count <= 0 && $('count').textContent === '');
  const { me } = T.r;
  const x = me.x + me.z;
  press('keydown', 'ArrowUp');
  out.drives = await until(() => Math.abs(me.x + me.z - x) > 1.5);
  const a = me.angle;
  press('keydown', 'ArrowRight');
  out.steers = await until(() => me.angle > a + 0.02);
  press('keyup', 'ArrowRight');
  press('keyup', 'ArrowUp');
  out.dials = /km\/h/.test($('pace').textContent) && /^\d:\d\d$/.test($('clock').textContent) && /90/.test($('crowd').textContent);
  T.r.things.length = 0;
  const p = T.r.people[0];
  Object.assign(p, { x: me.x + Math.cos(me.angle) * 4, z: me.z + Math.sin(me.angle) * 4 });
  Object.assign(me, { vx: Math.cos(me.angle) * 16, vz: Math.sin(me.angle) * 16, y: 0, vy: 0 });
  out.hits = await until(() => T.r.killed === 1);
  out.flies = T.bodies > 0;
  out.paid = await until(() => $('score').textContent !== '600');
  me.hp = 50;
  press('keydown', 'e', 'KeyE');
  out.mends = await until(() => me.hp > 60);
  press('keyup', 'e', 'KeyE');
  key('t', 'KeyT');
  out.towed = await until(() => me.y > 0 || Math.hypot(me.vx, me.vz) < 1);
  key('i', 'KeyI');
  out.told = await until(() => /percent/.test($('alert').textContent));
  T.r.perks.turbo = 9;
  out.perk = await until(() => /Turbo/.test($('perks').textContent));
  if (T.state !== 'playing')
    return JSON.stringify({
      ok: false,
      stopped: T.state,
      title: $('over-title')?.textContent,
      clock: T.r?.clock ?? T.r?.time,
      hp: me.hp,
      out,
      errs,
    }); // Esc would leave the game
  key('Escape');
  out.paused = await until(() => T.state === 'paused');
  key('Escape');
  await until(() => T.state === 'playing');
  T.r.credits = 900;
  for (const c of T.r.cars.slice(1)) c.wreck = true;
  // The last moment is seen first, without dials or words. A key goes on to the page, but not at once.
  out.moment = await until(() => T.state === 'ending');
  out.noWords = !$('over').classList.contains('show') && getComputedStyle($('hud')).visibility === 'hidden';
  key(' ', 'Space');
  await wait(60);
  out.notAtOnce = T.state === 'ending' || T.since() > 0.6;
  await until(() => T.since() > 0.65 || T.state !== 'ending');
  key(' ', 'Space');
  out.won = await until(() => T.state === 'won');
  out.spaceSays = /next race/.test($('again').textContent);
  out.prizeRead = $('over')
    .firstElementChild.getAttribute('aria-describedby')
    .split(' ')
    .some(id => /3,900/.test($(id).textContent));
  out.wreckOne = !/\b1 (cars|rivals|people)\b/.test($('over-detail').textContent);
  out.prize = T.own.credits === 3900 && T.own.open === 2 && /3,900/.test($('over-money').textContent);
  key('b', 'KeyB');
  out.formAfter = await until(() => T.form === 'a0');
  key(' ', 'Space');
  out.garage = await until(() => T.state === 'title' && /2\/8/.test($('event').textContent));
  for (const k of ['e', 't', 'c']) key(k, `Key${k.toUpperCase()}`);
  await wait(120);
  out.onlyNumbersBuy = T.own.credits === 3900;
  key('2', 'Digit2');
  out.bought = await until(() => T.own.parts.armour === 1 && T.own.credits === 2400);
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, errs });
}
