async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100 && !window.T; i++) await wait(100);
  // Driving by W A S D and by arrows, the arrow to the next gate, and the water's edge: first a wall, then open, by the menu.
  const out = {};
  const errs = [];
  const $ = id => document.getElementById(id);
  const send = (type, k, c) =>
    (document.activeElement ?? window).dispatchEvent(new KeyboardEvent(type, { key: k, code: c, bubbles: true, cancelable: true }));
  const key = (k, c) => {
    send('keydown', k, c);
    send('keyup', k, c);
  };
  const until = async (f, s = 8) => {
    for (let i = 0; i < s * 33 && !f(); i++) await wait(30);
    return !!f();
  };
  addEventListener('error', e => errs.push(e.message));
  T.go();
  const on = () => T.state === 'playing' && T.race.count <= 0;
  out.starts = await until(on, 20);
  const { me } = T.race;
  const along = () => me.vx * Math.cos(me.angle) + me.vz * Math.sin(me.angle);
  const empty = () => {
    T.race.things.length = T.race.ramps.length = 0;
    for (const c of T.race.cars) if (c !== me) ((c.wreck = false), (c.x = c.z = 0), (c.lost = 1e9), (c.y = -50));
    T.race.clock = 999;
  };
  empty();
  for (const [name, up, down, left, right] of [
    ['wasd', ['w', 'KeyW'], ['s', 'KeyS'], ['a', 'KeyA'], ['d', 'KeyD']],
    ['arrows', ...['Up', 'Down', 'Left', 'Right'].map(d => [`Arrow${d}`, `Arrow${d}`])],
  ]) {
    T.tow();
    await until(() => me.y === 0);
    send('keydown', ...up);
    out[`${name}Go`] = await until(() => along() > 6);
    const a = me.angle;
    send('keydown', ...right);
    out[`${name}Right`] = await until(() => me.angle > a + 0.1);
    send('keyup', ...right);
    const b = me.angle;
    send('keydown', ...left);
    out[`${name}Left`] = await until(() => me.angle < b - 0.1);
    send('keyup', ...left);
    send('keyup', ...up);
    send('keydown', ...down);
    out[`${name}Back`] = await until(() => along() < -1.5);
    send('keyup', ...down);
  }
  T.tow();
  await wait(900);
  const turn = () => +/-?[\d.]+/.exec($('way-turn').getAttribute('transform'))[0];
  const was = turn();
  out.far = /\d/.test($('way-far').textContent);
  me.angle += 1.2;
  out.turns = await until(() => Math.abs(turn() - was) > 20);
  const gate = T.gate();
  me.angle = Math.atan2(gate.z - me.z, gate.x - me.x);
  out.points = await until(() => $('way').classList.contains('true') && Math.abs(turn() % 360) < 14);
  const sea = () => {
    T.race.clock = 99;
    Object.assign(me, T.shore(), { vx: -14, vz: 0, spin: 0, angle: Math.PI, y: 0, vy: 0, lost: 0 });
  };
  sea();
  await wait(1200);
  out.wall = !me.lost && T.race.sinks === 0;
  key('Escape', 'Escape');
  await until(() => T.state === 'paused');
  key('o', 'KeyO');
  await until(() => T.state === 'options');
  const rows = [...document.querySelectorAll('#settings .row')];
  const n = rows.findIndex(r => r.querySelectorAll('button').length === 4);
  rows[n - 1].querySelectorAll('button')[1].click();
  rows[n].querySelectorAll('button')[0].click();
  out.chosen = T.race.sinks === 1 && JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith(':edge')))).after === 1;
  key('Escape', 'Escape');
  await until(() => T.state === 'paused');
  key('Escape', 'Escape');
  await until(() => T.state === 'playing');
  sea();
  out.falls = await until(() => me.lost > 0);
  out.sinks = await until(() => me.y < -0.5);
  out.back = await until(() => !me.lost && me.y >= 0);
  out.dry = T.dry();
  T.edge({ open: false, after: 2 });
  return JSON.stringify({ ok: !errs.length && Object.values(out).every(Boolean), out, errs: errs.slice(0, 5) });
};
