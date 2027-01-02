// ---- The race on screen: camera, streets, sound, dials and the garage ------------------------------
const TICK = 1 / 60;
const moves = smooth();
let race;
let own = career(FIXED_SEED ? null : saved.get('career', null));
let views = new Map();
let left = 0;
let view = 0;
let eye = { x: 0, y: 6, z: 0, turn: 0, far: 9 };
let props;
let litter = [];
let sparks = [];
let puffs;
let blots;
let skids;
let skidAt = 0;
let ramps;
let barrelViews;
let gateView;
let sky;
let rings = [];
let cityOf = -1;
let engine_ = null;
let lastTick = 0;
let cries = 0;
const keepCareer = () => {
  if (!FIXED_SEED) saved.set('career', own);
};

const many = (geometry, material, n, cast = true) => {
  const m = new THREE.InstancedMesh(geometry, material, n);
  m.frustumCulled = false;
  m.castShadow = cast;
  m.receiveShadow = !cast;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < n; i++) {
    m.setMatrixAt(i, hide);
    m.setColorAt(i, TINT.set('#ffffff'));
  }
  scene.add(m);
  return m;
};

const AIR = mix(BG, PALETTE.blue, DARK ? 0.16 : 0.22);

// Street furniture: each kind is a few boxes and tubes. [what, forward, up, side, size..., colour]
const TUBE = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const MAKE = {
  lamp: [
    ['t', 0, 2.6, 0, 0.16, 5.2, 0.16, mix(BG, FG, 0.5)],
    ['b', 0.5, 5.2, 0, 1.3, 0.14, 0.3, mix(BG, FG, 0.5)],
    ['g', 0.95, 5.1, 0, 0.5, 0.1, 0.26, new THREE.Color('#ffe2a0')],
  ],
  bin: [
    ['t', 0, 0.5, 0, 0.6, 1, 0.6, mix(PALETTE.green, BG, 0.4)],
    ['t', 0, 1.03, 0, 0.68, 0.1, 0.68, mix(BG, FG, 0.35)],
  ],
  stall: [
    ['b', 0, 0.5, 0, 1.4, 0.9, 2.2, mix(PALETTE.orange, BG, 0.45)],
    ['b', 0, 2.2, 0, 1.8, 0.1, 2.6, new THREE.Color(PALETTE.red)],
    ['b', 0, 2.26, 0, 1.82, 0.06, 0.8, new THREE.Color('#fff4e0')],
    ['t', 0.7, 1.2, 1.1, 0.08, 2.1, 0.08, mix(BG, FG, 0.5)],
    ['t', 0.7, 1.2, -1.1, 0.08, 2.1, 0.08, mix(BG, FG, 0.5)],
    ['t', -0.7, 1.2, 1.1, 0.08, 2.1, 0.08, mix(BG, FG, 0.5)],
    ['t', -0.7, 1.2, -1.1, 0.08, 2.1, 0.08, mix(BG, FG, 0.5)],
    ['b', 0, 1.05, 0.6, 1, 0.25, 0.8, new THREE.Color(PALETTE.yellow)],
    ['b', 0, 1.05, -0.5, 1, 0.25, 0.8, new THREE.Color(PALETTE.green)],
  ],
  booth: [
    ['b', 0, 1.2, 0, 1, 2.4, 1, mix(PALETTE.red, '#ffffff', 0.05)],
    ['b', 0, 1.35, 0, 1.04, 1.5, 0.7, mix(BG, PALETTE.blue, 0.35)],
    ['b', 0, 1.35, 0, 0.7, 1.5, 1.04, mix(BG, PALETTE.blue, 0.35)],
  ],
  petrol: [
    ['t', 0, 0.6, 0, 0.8, 1.2, 0.8, new THREE.Color(PALETTE.orange)],
    ['t', 0, 0.6, 0, 0.84, 0.3, 0.84, new THREE.Color('#1c1c1c')],
  ],
};

function build() {
  scene.background = new THREE.Color(AIR);
  scene.fog = new THREE.Fog(AIR, 70, 270);
  camera.fov = 62;
  camera.near = 0.3;
  camera.far = 420;
  camera.updateProjectionMatrix();
  buildGlow(0.34, 0.84);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 190 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun.target);
  readyCars();
  readyPeople();
  props = {
    b: many(BOX, seeThrough(std('#ffffff')), 5200),
    t: many(TUBE, seeThrough(std('#ffffff')), 3600),
    g: many(BOX, seeThrough(new THREE.MeshBasicMaterial({ color: '#ffffff' })), 700, false),
  };
  blots = many(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ roughness: 0.25, transparent: true, opacity: 0.9, depthWrite: false }),
    90 * 6,
    false,
  );
  skids = many(
    new THREE.PlaneGeometry(1, 0.26).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }),
    700,
    false,
  );
  puffs = many(
    new THREE.IcosahedronGeometry(1, 0),
    seeThrough(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 })),
    320,
    false,
  );
  ramps = many(rampShape(), seeThrough(std('#ffffff', { side: THREE.DoubleSide })), 90);
  barrelViews = many(TUBE, seeThrough(std('#ffffff', { roughness: 0.4 })), 160 * 3);
  gateView = new THREE.Group();
  const flag = new THREE.MeshBasicMaterial({
    color: PALETTE.yellow,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 1.6, 40, 1, true), flag);
  beam.position.y = 0.8;
  gateView.add(beam);
  scene.add(gateView);

  // The sky: a dome that fades into the haze, with stars at night and clouds by day.
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ink = canvas.getContext('2d');
  const fade = ink.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, css(DARK ? mix(BG, '#000000', 0.35) : mix(PALETTE.blue, '#ffffff', 0.35)));
  fade.addColorStop(0.45, css(mix(AIR, DARK ? PALETTE.magenta : '#ffffff', DARK ? 0.14 : 0.3)));
  fade.addColorStop(0.5, css(AIR));
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 1024, 256);
  const luck = dice(8);
  ink.fillStyle = '#ffffff';
  for (let k = 0; k < (DARK ? 260 : 60); k++) {
    const x = luck(1024);
    const y = luck(DARK ? 118 : 90);
    ink.globalAlpha = DARK ? 0.2 + luck(60) / 100 : 0.12;
    if (DARK) ink.fillRect(x, y, 2, 1);
    else {
      ink.beginPath();
      ink.ellipse(x, y + 20, 30 + luck(50), 4 + luck(7), 0, 0, 7);
      ink.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
  buildGarage();
}

function rampShape() {
  const s = new THREE.Shape();
  s.moveTo(-2, 0);
  s.lineTo(0, 0.9);
  s.lineTo(2, 0);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: false }).translate(0, 0, -1.7);
}

function resized() {
  fitPixels();
}

function dropCar(model) {
  scene.remove(model);
  model.traverse(o => {
    if (o.userData.fused) o.geometry.dispose();
  });
}

function reset() {
  endHome();
  race = newRace(entry(own), own, own.grade, FIXED_SEED ? 7 : 1 + Math.floor(random() * 1e9));
  if (cityOf !== EVENTS[own.at].seed) {
    buildTown(race.city);
    cityOf = EVENTS[own.at].seed;
  }
  race.sinks = edge.open ? edge.after : 0;
  clearStage();
  for (const v of views.values()) dropCar(v);
  views = new Map(race.cars.map(c => [c, carView(c)]));
  bodies = [];
  litter = [];
  sparks = [];
  rings = [];
  left = 0;
  score = race.credits;
  lastTick = 0;
  skidAt = 0;
  for (let i = 0; i < 700; i++) skids.setMatrixAt(i, hide);
  skids.instanceMatrix.needsUpdate = true;
  $('perks').replaceChildren();
  put_('count', '3');
  layProps();
  Object.assign(eye, {
    x: race.me.x - Math.cos(race.me.angle) * 9,
    z: race.me.z - Math.sin(race.me.angle) * 9,
    y: 5,
    turn: race.me.angle,
    far: 9,
    room: 9,
  });
}

// Every thing in the street gets its places in the shared meshes, so breaking one only moves those.
function layProps() {
  const at = { b: 0, t: 0, g: 0 };
  for (const t of race.things) {
    t.parts = [];
    for (const [k, f, y, s, sx, sy, sz, color] of MAKE[t.what]) {
      if (at[k] >= props[k].instanceMatrix.count) continue;
      const c = Math.cos(t.turn);
      const q = Math.sin(t.turn);
      const n = at[k]++;
      props[k].setMatrixAt(n, place(t.x + c * f - q * s, y, t.z + q * f + c * s, t.turn, sx, sy, sz));
      props[k].setColorAt(n, color);
      t.parts.push([k, n, f, y, s, sx, sy, sz]);
    }
  }
  for (const k of ['b', 't', 'g']) {
    props[k].count = at[k];
    props[k].instanceMatrix.needsUpdate = props[k].instanceColor.needsUpdate = true;
  }
  race.ramps.forEach((r, n) => {
    ramps.setMatrixAt(n, place(r.x, 0, r.z, r.angle));
    ramps.setColorAt(n, TINT.set(PALETTE.yellow));
  });
  ramps.count = race.ramps.length;
  ramps.instanceMatrix.needsUpdate = ramps.instanceColor.needsUpdate = true;
}

function herald(text, seconds = 1.6) {
  $('herald').textContent = text;
  $('herald').className = 'show';
  clearTimeout(herald.timer);
  herald.timer = setTimeout(() => {
    $('herald').className = '';
  }, seconds * 1000);
}

const loud = e => clamp(1 - Math.hypot(e.x - race.me.x, e.z - race.me.z) / 80, 0, 1);
const spray = (x, y, z, n, color, speed, life, size, drift = [0, 0]) => {
  for (let k = 0; k < n && sparks.length < 320; k++) {
    const a = Math.random() * 6.28;
    const s = speed * (0.3 + Math.random());
    sparks.push({
      x,
      y,
      z,
      vx: Math.cos(a) * s + drift[0],
      vy: speed * Math.random(),
      vz: Math.sin(a) * s + drift[1],
      t: 0,
      life: life * (0.6 + Math.random() * 0.7),
      color,
      size,
    });
  }
};

const SPARK_TINT = new THREE.Color('#ffd98a');
const FIRE_TINT = new THREE.Color('#ff9a3c');
const SMOKE_TINT = new THREE.Color('#4a4038');
const ZAP_TINT = new THREE.Color('#bfe9ff');
function pop(event, text, big) {
  const p = V3.set(event.x, 2.2, event.z).project(camera);
  if (p.z > 1) p.set(0, 0.1, 0);
  const d = document.createElement('div');
  d.className = calm() ? 'pay still' : 'pay';
  d.textContent = text;
  d.style.left = `${clamp((p.x + 1) * 50, 8, 92)}%`;
  d.style.top = `${clamp((1 - p.y) * 50, 14, 80)}%`;
  if (big) d.style.fontSize = '32px';
  document.body.append(d);
  setTimeout(() => d.remove(), 900);
}

function show_(event) {
  const volume = event.x === undefined ? 1 : loud(event);
  const mine = event.mine && !calm();
  if (event.what === 'count') {
    put_('count', event.n || '');
    if (event.n === 2) {
      const name = say(`v_${EVENTS[own.at].id}`);
      herald(name, 2);
      tell(name);
    }
    if (!event.n) {
      herald(say('go'));
      urge(say('go'));
    }
    sound(event.n ? 330 : 660, event.n ? 0.12 : 0.4, 'square', event.n ? 330 : 660, 0.14);
  }
  if (event.what === 'fell') {
    fling(event, own.blood);
    if (own.blood < 2) spray(event.x, 1, event.z, 16, GORE[own.blood], 5, 0.6, 0.14, [event.vx * 0.5, event.vz * 0.5]);
    noise(0.12, 0.5 * volume, 380);
    if (volume > 0.2 && race.time - cries > 0.12) {
      cries = race.time;
      const f = (event.look === 3 ? 420 : 520) + Math.random() * 380;
      sound(f, 0.32, 'sawtooth', f * 0.45, 0.07 * volume);
    }
    if (mine) shake = Math.max(shake, 0.12);
  }
  if (event.what === 'pay' && event.pay) {
    score = race.credits;
    const chained = event.chain > 1;
    const ways = event.ways?.length ? event.ways.map(w => say(`w_${w}`)).join(' + ') : '';
    pop(event, `+${event.pay}`, chained);
    if (event.chain) {
      sound(440 * 2 ** (Math.min(event.chain, 10) / 12), 0.09, 'square', 880, 0.06);
      if (ways || chained || event.old)
        herald([chained ? say('chain', { n: event.chain }) : '', ways, event.old ? say('old') : ''].filter(Boolean).join(' · '));
    }
  }
  if (event.what === 'crash' && event.hard > 4) {
    spray(event.x, 0.7, event.z, Math.min(18, event.hard), SPARK_TINT, 6, 0.35, 0.08);
    noise(0.12 + event.hard * 0.012, Math.min(0.6, event.hard / 26) * volume, 600);
    sound(130, 0.12, 'square', 60, 0.12 * volume);
    if (mine) shake = Math.min(0.5, event.hard / 40);
  }
  if (event.what === 'broke') {
    const thing = race.things.find(q => q.x === event.x && q.z === event.z);
    if (thing)
      litter.push({ t: thing, vx: event.vx, vz: event.vz, vy: 3 + Math.random() * 3, y: 0, x: 0, z: 0, a: 0, spin: 3 + Math.random() * 6 });
    noise(0.1, 0.3 * volume, 1500);
    sound(300, 0.08, 'square', 120, 0.07 * volume);
  }
  if (event.what === 'blast' || event.what === 'wreck') {
    rings.push({ x: event.x, z: event.z, t: 0 });
    spray(event.x, 1, event.z, 50, FIRE_TINT, 14, 0.7, 0.6);
    spray(event.x, 1.5, event.z, 30, SMOKE_TINT, 6, 1.7, 1);
    noise(1, 0.9 * volume, 220);
    if (!calm()) shake = Math.max(shake, 0.8 * volume);
  }
  if (event.what === 'wreck') {
    lastWreck = race.cars.find(c => c.name === event.name);
    const text = say(event.mine ? 'wrecked' : 'outNow', { who: event.name });
    herald(text, 3);
    urge(text);
  }
  if (event.what === 'zap') {
    spray(event.x, 1.2, event.z, 10, ZAP_TINT, 7, 0.3, 0.12);
    sound(1800, 0.1, 'sawtooth', 200, 0.08);
  }
  if (event.what === 'perk') {
    herald(say(`p_${event.perk}`), 2);
    tell(say(`p_${event.perk}`));
    sound(520, 0.1, 'triangle', 1040, 0.18);
    setTimeout(() => sound(780, 0.12, 'triangle', 1560, 0.16), 90);
  }
  if (event.what === 'lap' && event.n < race.laps) {
    const text = say('lapNow', { n: event.n + 1, of: race.laps });
    herald(text, 2.4);
    urge(text);
    sound(660, 0.2, 'square', 990, 0.12);
  }
  if (event.what === 'gate') sound(880, 0.07, 'triangle', 1180, 0.1);
  if (event.what === 'jump' && event.mine) sound(200, 0.4, 'triangle', 500, 0.1);
  if (event.what === 'land' && event.mine) {
    noise(0.15, 0.35, 300);
    if (!calm()) shake = 0.2;
  }
  if (event.what === 'rebuilt' && event.paid) {
    herald(say('rebuilt', { n: REBUILD }), 3);
    urge(say('rebuilt', { n: REBUILD }));
    score = race.credits;
  }
  if (event.what === 'splash') {
    spray(event.x, 0.2, event.z, 26, ZAP_TINT, 6, 0.9, 0.5);
    const k = loud(event);
    if (k > 0) {
      noise(0.5, 0.5 * k, 700);
      sound(180, 0.4, 'sine', 60, 0.2 * k);
    }
  }
  if (event.what === 'overboard' && event.mine) {
    herald(say('overboard', { n: event.seconds }), Math.min(event.seconds, 3));
    urge(say('overboard', { n: event.seconds }));
  }
  if (event.what === 'ashore' && event.mine) sound(420, 0.2, 'triangle', 640, 0.12);
  if (event.what === 'tow') {
    herald(say('towed', { n: TOW }));
    score = race.credits;
  }
  if (event.what === 'over') finish();
}

function finish() {
  const { won, how, place: at } = race.over;
  const got = settle(own, race);
  keepCareer();
  score = race.credits + got.prize;
  const lines = [say(`o_${how}`, { n: at }), say('runOver', { n: race.killed, crowd: race.crowd }), say('scrapped', { n: race.wrecks })];
  if (got.first) lines.push(say('opened', { name: say(`v_${EVENTS[own.at].id}`) }));
  if (got.last) lines.push(say('champion'));
  put_(
    'over-money',
    got.prize ? say('prize', { n: formatScore(got.prize), all: formatScore(own.credits) }) : say('kept', { n: formatScore(own.credits) }),
  );
  result = got;
  sayNext();
  endRound(won, {
    title: say(got.last ? 'won' : won ? 'youWon' : how === 'time' ? 'timeUp' : 'writtenOff'),
    detail: sentences(lines, LANG),
  });
  quiet();
  beginLast(how);
}

// What Space does on the end page. A fixed seed skips the forms. Once a form was read there, it does something else.
let result = null;
function sayNext() {
  const key = spaceDoes(own.file, result);
  fill($('again'), FIXED_SEED && key === 'toFile' ? 'again' : key);
}

// The clock is running, so the race waits while the player is in another window.
const pausesAway = () => true;
function update(dt) {
  if (wasPressed('view')) view = (view + 1) % 3;
  if (wasPressed('tow') && race.count <= 0) {
    tow(race, race.me);
  }
  if (wasPressed('info'))
    urge(
      sentences(
        [
          say('seconds', { n: Math.ceil(race.clock) }),
          say('lapNow', { n: Math.min(race.me.laps + 1, race.laps), of: race.laps }),
          say('placeOf', { n: standing(race) }),
          say('foesOn', { n: race.cars.filter(c => c !== race.me && !c.wreck).length }),
          say('crowdOn', { n: race.people.length }),
          say('health', { hp: Math.ceil((race.me.hp / race.me.tune.hp) * 100) }),
        ],
        LANG,
      ),
    );
  left += dt;
  if (left < TICK) return;
  left -= TICK;
  moves.keep([...race.cars, ...race.people]);
  tick(
    race,
    {
      gas: (isHeld('up') ? 1 : 0) - (isHeld('down') ? 1 : 0),
      steer: (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0),
      hand: isHeld('action'),
      mend: isHeld('mend'),
    },
    TICK,
  );
  const { me } = race;
  for (const e of race.events.splice(0)) show_(e);
  if (race.clock < 10 && Math.ceil(race.clock) !== lastTick) {
    lastTick = Math.ceil(race.clock);
    sound(990, 0.05, 'square', 990, 0.08);
    if (lastTick === 10 || lastTick === 5) urge(say('seconds', { n: lastTick }));
  }
  // Tyre marks where a car slides, and smoke from one that is nearly done for.
  for (const c of race.cars) {
    const side = Math.abs(c.vz * Math.cos(c.angle) - c.vx * Math.sin(c.angle));
    if (side > 3.5 && !c.y)
      for (const s of [-1, 1]) {
        const x = c.x - Math.cos(c.angle) * 1.4 - Math.sin(c.angle) * s * 0.8;
        const z = c.z - Math.sin(c.angle) * 1.4 + Math.cos(c.angle) * s * 0.8;
        skids.setMatrixAt(skidAt, place(x, 0.025 + skidAt * 0.00001, z, Math.atan2(c.vz, c.vx), 0.6, 1, 1));
        skids.setColorAt(skidAt, TINT.set('#0c0c0e'));
        skidAt = (skidAt + 1) % 700;
        skids.instanceMatrix.needsUpdate = skids.instanceColor.needsUpdate = true;
      }
    if (c.hp < spec(c).hp * 0.35 && Math.random() < (c.wreck ? 0.25 : 0.12))
      spray(c.x + Math.cos(c.angle) * 1.5, 1.2 + c.y, c.z + Math.sin(c.angle) * 1.5, 1, c.wreck ? FIRE_TINT : SMOKE_TINT, 1.6, 1, 0.42);
  }
  if (me.hp < spec(me).hp * 0.35 && race.time % 4 < TICK) tell(say('failing'));
}

// The engine: two tones that follow the pace, silent whenever the race isn't on.
function purr() {
  if (!_audio || _audio.state !== 'running') return;
  const on = state === 'playing' && !_muted;
  const speed = Math.abs(ahead(race.me));
  if (!engine_) {
    const gain = _audio.createGain();
    const low = _audio.createBiquadFilter();
    gain.gain.value = 0;
    low.type = 'lowpass';
    low.frequency.value = 420;
    low.connect(gain);
    gain.connect(speakers());
    engine_ = {
      gain,
      low,
      tones: [1, 0.5].map(k => {
        const o = _audio.createOscillator();
        o.type = 'sawtooth';
        o.connect(low);
        o.start();
        return [o, k];
      }),
    };
  }
  const gear = speed < 1 ? 0 : (speed % 9) / 9;
  const f = 42 + Math.min(4, Math.floor(speed / 9)) * 9 + gear * 46;
  for (const [o, k] of engine_.tones) o.frequency.setTargetAtTime(f * k * (race.perks.turbo ? 1.25 : 1), _audio.currentTime, 0.05);
  engine_.low.frequency.setTargetAtTime(isHeld('up') ? 760 : 380, _audio.currentTime, 0.08);
  engine_.gain.gain.setTargetAtTime(on ? 0.075 : 0, _audio.currentTime, 0.06);
}

function quiet() {
  engine_?.gain.gain.setTargetAtTime(0, _audio.currentTime, 0.05);
}

// A bass line and a kick that hurry when the clock runs low.
const strum = (t, freq, length, volume, type) => {
  const o = _audio.createOscillator();
  const gain = _audio.createGain();
  o.type = type;
  o.frequency.value = freq;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(gain);
  gain.connect(speakers());
  o.start(t);
  o.stop(t + length);
};

const beat_ = { next: 0, n: 0 };
function drums() {
  if (!_audio || _audio.state !== 'running' || _muted || state !== 'playing') {
    beat_.next = 0;
    return;
  }
  const now = _audio.currentTime;
  const step = race.clock < 15 ? 0.105 : 0.125;
  if (beat_.next < now) beat_.next = now + 0.03;
  while (beat_.next < now + 0.12) {
    const t = beat_.next;
    const beat = beat_.n++;
    const root = 55 * 2 ** ([0, 0, 3, 5, 0, 0, 7, 6][(beat >> 4) % 8] / 12);
    if ([0, 3, 6, 8, 11, 14].includes(beat % 16)) strum(t, root * (beat % 16 === 6 ? 2 : 1), 0.16, 0.11, 'sawtooth');
    if (beat % 4 === 0) {
      const o = _audio.createOscillator();
      const gain = _audio.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(gain);
      gain.connect(speakers());
      o.start(t);
      o.stop(t + 0.15);
    }
    if (beat % 16 === 12 || beat % 16 === 4) strum(t, 190, 0.05, 0.06, 'square');
    beat_.next += step;
  }
}

const _flying = new THREE.Matrix4();
const _flyingAt = new THREE.Vector3();
// Cars, a little ahead of the rules' last step so that they move evenly on any screen.
function drawCars(dt, k, going, ease) {
  for (const [car, model] of views) {
    const at = moves.at(car, k);
    model.position.set(at.x, at.y, at.z);
    const slide = car.vz * Math.cos(car.angle) - car.vx * Math.sin(car.angle);
    const pull = going ? ahead(car) - (model.was ?? 0) : 0;
    model.was = ahead(car);
    model.lean = ease(model.lean, clamp(slide * 0.02, -0.14, 0.14), 8);
    model.dip = ease(model.dip, car.y > 0 ? clamp(car.vy * 0.04, -0.3, 0.3) : clamp(pull * 0.12, -0.05, 0.05), 6);
    model.rotation.set(model.lean, -at.angle, model.dip, 'YXZ');
    if (going) for (const w_ of model.wheels) w_.rotation.z -= (ahead(car) * dt) / 0.36;
    dent(model, car.dents);
    if (model.spikes) model.spikes.visible = !!race.perks.spikes;
    if (car.wreck && !model.burnt) {
      model.burnt = true;
      model.traverse(o => {
        if (o.isMesh) o.material = car.kind === 'coupe' ? ownScorched : scorched;
      });
    }
  }
}

// The camera: behind the car and a little late, further back when fast, never inside a house. On the title it circles.
function followCar(dt, me, ease, k) {
  const fast = speedOf(me);
  if (state === 'title' || (state === 'form' && race.count === 3)) {
    eye.turn += dt * (calm() ? 0 : 0.12);
    eye.far = 8.5;
    eye.y = 3.2;
  } else {
    // It looks back once you reverse in earnest, and doesn't change its mind at every bump.
    eye.back = isHeld('down') && ahead(me) < (eye.back ? -1 : -4);
    const back = eye.back ? Math.PI : 0;
    const off = Math.atan2(Math.sin(me.angle + back - eye.turn), Math.cos(me.angle + back - eye.turn));
    eye.turn += clamp(off * (1 - Math.exp(-(back ? 3 : 4.5) * dt)), -SWING * dt, SWING * dt);
    eye.far = ease(eye.far, [7.2, 11, 5.4][view] + fast * 0.05, 4);
    eye.y = ease(eye.y, [2.9, 7, 1.9][view] + Math.max(0, me.y) * 0.6 + fast * 0.012, 4);
  }
  const { x: cx, z: cz } = moves.at(me, k);
  const far = roomBehind(cx, cz, eye.turn, eye.far);
  eye.room = ease(eye.room, far, far < eye.room ? 16 : 5);
  camera.position.set(cx - Math.cos(eye.turn) * eye.room, eye.y + (eye.far - eye.room) * 0.35, cz - Math.sin(eye.turn) * eye.room);
  camera.lookAt(cx + Math.cos(eye.turn) * 5, 1.1 + Math.max(-1, me.y) * 0.8, cz + Math.sin(eye.turn) * 5);
  const fov = 62 + (calm() ? 0 : clamp(fast - 14, 0, 26) * 0.6 + (race.perks.turbo ? 8 : 0));
  if (Math.abs(camera.fov - fov) > 0.1) {
    camera.fov = ease(camera.fov, fov, 4);
    camera.updateProjectionMatrix();
  }
  lightAt(cx + Math.cos(eye.turn) * 34, cz + Math.sin(eye.turn) * 34);
  keepInView(me, { x: cx, z: cz });
}

function lightAt(x, z) {
  sun.position.set(x - 40, 78, z + 34);
  sun.target.position.set(x, 0, z);
  sky.position.copy(camera.position);
}

// How far back the camera can stand without being in a house. It also feels to both sides, so that a corner that is about to
// come between camera and car draws the camera in gently beforehand, and not at a stroke.
const SWING = 3.4; // radians a second: the fastest it swings round
const FEELERS = [0, -0.12, 0.12, -0.25, 0.25, -0.4, 0.4, -0.55, 0.55];
function roomBehind(x, z, turn, far) {
  let room = far;
  for (const aside of FEELERS) {
    const cos = Math.cos(turn + aside);
    const sin = Math.sin(turn + aside);
    const blocked = d => tileAt(race.city, x - cos * (d + 0.7), z - sin * (d + 0.7)) === BUILDING;
    const more = Math.abs(aside) * 9;
    for (let d = 1.5; d + more < room; d += 0.5)
      if (blocked(d)) {
        let free = d - 0.5;
        for (let step = 0.25; step > 0.02; step /= 2) if (!blocked(free + step)) free += step;
        room = free + more;
      }
  }
  return Math.max(2.4, room);
}

// Tells the see-through materials (town.js) where the car is that has to stay in view, and how much of it lies towards the camera.
function keepInView(car, at = car) {
  const { long, wide } = CARS[car.kind];
  camera.updateMatrixWorld();
  inView.at.value.set(at.x, 0.8 + Math.max(0, car.y), at.z).applyMatrix4(camera.matrixWorldInverse);
  const look = Math.atan2(at.z - camera.position.z, at.x - camera.position.x) - car.angle;
  // Your own car is never see-through, so what touches it may thin out as well.
  inView.near.value = car.kind === 'coupe' ? 0.5 : (Math.abs(Math.cos(look)) * long + Math.abs(Math.sin(look)) * wide) / 2 + 0.3;
}

// Broken things fly off as one, turning as they go, and stay where they come to rest.
function flyLitter(dt, going) {
  for (const flung of litter)
    if (going && !flung.still) {
      flung.vy -= 14 * dt;
      flung.y += flung.vy * dt;
      flung.x += flung.vx * dt;
      flung.z += flung.vz * dt;
      flung.a += flung.spin * dt;
      if (flung.y < 0.15 && flung.vy < 0) {
        flung.y = 0.15;
        flung.vy *= -0.3;
        flung.vx *= 0.6;
        flung.vz *= 0.6;
        flung.spin *= 0.5;
        if (Math.hypot(flung.vx, flung.vz) < 0.5) {
          flung.still = true;
          flung.a = Math.PI / 2;
        }
      }
      const wild = Math.atan2(flung.vz, flung.vx);
      _flying.compose(
        _flyingAt.set(flung.t.x + flung.x, flung.y, flung.t.z + flung.z),
        _Q.setFromEuler(_E.set(0, -wild, -flung.a, 'YZX')),
        S3.set(1, 1, 1),
      );
      _E.order = 'XYZ';
      for (const [k, n, f, y, s, sx, sy, sz] of flung.t.parts) {
        props[k].setMatrixAt(n, _part.multiplyMatrices(_flying, _step.compose(V3.set(f, y, s), _Q.identity(), S3.set(sx, sy, sz))));
        props[k].instanceMatrix.needsUpdate = true;
      }
    }
}

function drawBlood() {
  let n = 0;
  for (const stain of race.blood)
    for (let k = 0; k < 6 && own.blood < 2; k++) {
      const r = Math.min(1, (race.time - stain.at) * 2 + 0.2);
      const a = stain.x * 9 + k * 2.2;
      const d = k ? 0.6 + k * 0.24 : 0;
      blots.setMatrixAt(
        n,
        place(stain.x + Math.cos(a) * d * r, 0.03 + n * 0.00005, stain.z + Math.sin(a) * d * r, 0, (k ? 0.5 - k * 0.05 : 1) * r),
      );
      blots.setColorAt(n++, GORE[own.blood]);
    }
  blots.count = n;
  blots.instanceMatrix.needsUpdate = blots.instanceColor.needsUpdate = true;
}

function drawBarrels() {
  let drawn = 0;
  for (const barrel of race.barrels) {
    const y = barrel.back ? -5 : 1 + (calm() ? 0 : Math.sin(race.time * 3 + barrel.x) * 0.12);
    for (const [dy, h, r, color] of [
      [0, 1.3, 1, PALETTE.magenta],
      [0.35, 0.16, 1.06, '#ffffff'],
      [-0.35, 0.16, 1.06, '#ffffff'],
    ]) {
      barrelViews.setMatrixAt(drawn, place(barrel.x, y + dy, barrel.z, 0, r, h, r));
      barrelViews.setColorAt(drawn++, TINT.set(color));
    }
  }
  barrelViews.count = drawn;
  barrelViews.instanceMatrix.needsUpdate = barrelViews.instanceColor.needsUpdate = true;
}

function drawSparks(dt, going) {
  if (going)
    for (const spark of sparks) {
      spark.t += dt;
      spark.x += spark.vx * dt;
      spark.y = Math.max(0.05, spark.y + spark.vy * dt);
      spark.z += spark.vz * dt;
      spark.vy -= (spark.color === SMOKE_TINT ? -1 : 11) * dt;
    }
  sparks = sparks.filter(s => s.t < s.life);
  sparks.forEach((s, k) => {
    puffs.setMatrixAt(k, place(s.x, s.y, s.z, s.t * 5, s.size * (1 - (s.t / s.life) * 0.7)));
    puffs.setColorAt(k, s.color);
  });
  puffs.count = sparks.length;
  puffs.instanceMatrix.needsUpdate = puffs.instanceColor.needsUpdate = true;
}

function draw(dt, rest = 0) {
  formPad();
  const { me } = race;
  const going = state === 'playing';
  const moving = going || stillMoving();
  const k = going ? clamp((left + rest * STEP) / TICK, 0, 1) : 1;
  const ease = (a, b, k) => THREE.MathUtils.damp(a, b, k, dt);
  document.body.classList.toggle('playing', going);
  document.body.classList.toggle('hurt', me.hp < me.tune.hp * 0.35);
  passHome(dt);
  if (lastScene && state !== 'title') lookLast(dt);
  else followCar(dt, me, ease, k);
  drawCars(dt, k, moving, ease);
  const nearCar = p => home.cars.some(c => Math.hypot(c.x - p.x, c.z - p.z) < 6);
  drawPeople(dt, home ? { ...race, people: race.people.filter(p => !nearCar(p)) } : race, camera.position, moving, k);
  flyLitter(dt, moving);
  drawBlood();
  drawBarrels();
  drawSparks(dt, moving);
  const finished = lastScene?.how === 'laps'; // the finish stays lit behind you
  const gate = crossing(race.city, race.path[finished ? 0 : me.next]);
  gateView.visible = going || finished;
  gateView.position.set(gate.x, 0, gate.z);
  if (going) pointer_(gate, dt);
  dials(going);
  purr();
  drums();
}

// The way to the next gate: a flat arrow that turns with every degree and grows a green ring once the car points at it.
// Its stripes run the faster the nearer the gate is. Up is where the camera looks, as on the map.
const way_ = { turn: 0, run: 0 };
const turned_ = a => Math.atan2(Math.sin(a), Math.cos(a));
function pointer_(gate, dt) {
  const { me } = race;
  const to = Math.atan2(gate.z - me.z, gate.x - me.x);
  const far = Math.hypot(gate.x - me.x, gate.z - me.z);
  const true_ = Math.abs(turned_(to - me.angle)) < 0.1;
  way_.turn += turned_(to - eye.turn - way_.turn) * (1 - Math.exp(-18 * dt));
  if (!calm()) way_.run = (way_.run + dt * clamp(70 / Math.max(far, 1), 0.7, 4)) % 1;
  $('way-turn').setAttribute('transform', `rotate(${((way_.turn * 180) / Math.PI).toFixed(1)})`);
  $('way-run').setAttribute('transform', `translate(0 ${(-way_.run * 20).toFixed(1)})`);
  $('way').classList.toggle('true', true_);
  put_('way-far', say('metres', { n: Math.round(far / 5) * 5 }));
}

function dials(going) {
  if (!going) return;
  const { me } = race;
  const s = Math.ceil(race.clock);
  put_('clock', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  $('clock').classList.toggle('late', s <= 10);
  put_('where', `${say('lapOf', { n: Math.min(me.laps + 1, race.laps), of: race.laps })} · ${say('placeOf', { n: standing(race) })}`);
  put_('crowd', say('crowdLeft', { n: race.people.length }));
  put_('foes', say('foesLeft', { n: race.cars.filter(c => c !== me && !c.wreck).length }));
  put_('pace', `${Math.round(speedOf(me) * 3.6)} km/h`);
  $('hp').style.width = `${(me.hp / me.tune.hp) * 100}%`;
  const tip =
    race.count > 0
      ? 'tipReady'
      : me.hp < me.tune.hp * 0.5 && race.credits > 20
        ? 'tipMend'
        : speedOf(me) < 1 && race.time > 4
          ? 'tipTow'
          : '';
  if (tip !== dials.tip) {
    dials.tip = tip;
    if (tip) fill($('tip'), tip);
    else $('tip').textContent = '';
  }
  const box = $('perks');
  const names = Object.keys(race.perks);
  while (box.children.length > names.length) box.lastChild.remove();
  while (box.children.length < names.length) {
    const p = document.createElement('span');
    p.append(document.createElement('b'), document.createElement('i'));
    box.append(p);
  }
  names.forEach((k, i) => {
    const [b, bar] = box.children[i].children;
    const text = say(`p_${k}`);
    if (b.textContent !== text) b.textContent = text;
    bar.style.width = `${(race.perks[k] / PERKS[k]) * 100}%`;
  });
  // The map: streets, the track, people, rivals and the next gate, turned with the car.
  const ink = $('map').getContext('2d');
  const k = 36 / TILE;
  const zoom = 0.105;
  ink.save();
  ink.clearRect(0, 0, 180, 180);
  ink.translate(90, 112);
  ink.rotate(-Math.PI / 2 - eye.turn);
  ink.scale(zoom, zoom);
  ink.drawImage(mapBase, -me.x * k, -me.z * k);
  ink.fillStyle = css(mix(GROUND.slab, BG, 0.45));
  for (const house of race.city.buildings)
    ink.fillRect((house.x * TILE - me.x) * k, (house.y * TILE - me.z) * k, house.w * 36, house.h * 36);
  ink.strokeStyle = PALETTE.yellow;
  ink.globalAlpha = 0.6;
  ink.lineWidth = 16;
  ink.beginPath();
  race.path.forEach((n, i) => {
    const p = crossing(race.city, n);
    ink[i ? 'lineTo' : 'moveTo']((p.x - me.x) * k, (p.z - me.z) * k);
  });
  ink.closePath();
  ink.stroke();
  ink.globalAlpha = 1;
  const dot = (o, color, r) => {
    ink.fillStyle = color;
    ink.beginPath();
    ink.arc((o.x - me.x) * k, (o.z - me.z) * k, r / zoom, 0, 7);
    ink.fill();
  };
  for (const p of race.people) dot(p, FG, 1.4);
  for (const b of race.barrels) if (!b.back) dot(b, PALETTE.magenta, 2);
  dot(crossing(race.city, race.path[me.next]), PALETTE.yellow, 5);
  for (const q of race.cars) if (q !== me && !q.wreck) dot(q, PALETTE.red, 4);
  ink.restore();
  ink.fillStyle = PALETTE.accent;
  ink.beginPath();
  ink.moveTo(90, 104);
  ink.lineTo(96, 119);
  ink.lineTo(84, 119);
  ink.fill();
}

// ---- The garage, on the title screen --------------------------------------------------------------
function buildGarage() {
  const button = (box, act) => {
    const button = document.createElement('button');
    button.onclick = act;
    $(box).append(button);
    return button;
  };
  for (const n of [0, 1, 2])
    button('grades', () => {
      own.grade = n;
      changed();
    });
  PARTS.forEach((p, n) =>
    button('parts', () => {
      shop(n);
    }),
  );
  $('before').onclick = () => {
    choose(own, -1);
    changed(true);
  };
  $('after').onclick = () => {
    choose(own, 1);
    changed(true);
  };
  $('to-garage').onclick = () => pastForms(toGarage);
  buildForms();
  $('over').firstElementChild.setAttribute('aria-describedby', 'over-detail over-best over-money');
  garage();
}

function changed(place_) {
  keepCareer();
  garage();
  if (place_) {
    reset();
    urge(`${$('event').textContent}. ${$('about').textContent}`);
  }
}

function shop(n) {
  if (buy(own, PARTS[n])) {
    sound(520, 0.12, 'triangle', 780, 0.16);
    changed();
    reset();
    urge($('parts').children[n].textContent);
  } else {
    sound(140, 0.1, 'triangle', 100, 0.12);
    urge(say('tooDear'));
  }
}

function garage() {
  const e = EVENTS[own.at];
  put_('event', `${own.at + 1}/${EVENTS.length} ${say(`v_${e.id}`)}`);
  put_('about', say('about', { laps: e.laps, people: e.people, prize: formatScore(e.prize) }));
  put_('purse', say('purse', { n: formatScore(own.credits) }));
  fill($('to-file'), undecided(own.file) ? 'fileOpen' : 'fileKey');
  for (const id of ['before', 'after']) $(id).disabled = own.open < 2;
  [...$('grades').children].forEach((b, n) => {
    b.textContent = say(`g${n}`);
    b.classList.toggle('on', own.grade === n);
    b.setAttribute('aria-pressed', own.grade === n);
  });
  [...$('parts').children].forEach((b, n) => {
    const part = PARTS[n];
    const price = priceOf(own, part);
    const key = document.createElement('b');
    key.textContent = `${n + 1} `;
    b.replaceChildren(key, `${say(`b_${part}`)} ${own.parts[part]}/${TOP} · ${price === null ? say('full') : formatScore(price)}`);
    b.style.opacity = price === null || own.credits >= price ? 1 : 0.6;
  });
}

function toGarage() {
  show('title');
  garage();
  reset();
}

function screenInput(code) {
  if (state !== 'title') {
    if (ACTIONS.garage.includes(code)) {
      pastForms(toGarage);
      return true;
    }
    if (ACTIONS.action.includes(code)) {
      toRace();
      return true;
    }
    return false;
  }
  if (ACTIONS.action.includes(code)) {
    toRace();
    return true;
  }
  if (ACTIONS.file.includes(code)) {
    openFile();
    return true;
  }
  for (const [n, k] of ['one', 'two', 'three'].entries())
    if (ACTIONS[k].includes(code)) {
      shop(n);
      return true;
    }
  const by = ACTIONS.left.includes(code) ? -1 : ACTIONS.right.includes(code) ? 1 : 0;
  if (by) {
    choose(own, by);
    changed(true);
    return true;
  }
  const up = ACTIONS.up.includes(code) ? 1 : ACTIONS.down.includes(code) ? -1 : 0;
  if (up) {
    own.grade = clamp(own.grade + up, 0, 2);
    changed();
    urge(say(`g${own.grade}`));
    return true;
  }
  return false;
}

// What the player wants at the water's edge: a wall nobody sees, or an open edge and how many seconds later a car is back.
const SINKS = [1, 2, 3, 5];
const edge = { open: false, after: 2 };
{
  const kept = saved.get('edge', null);
  if (typeof kept?.open === 'boolean') edge.open = kept.open;
  if (SINKS.includes(kept?.after)) edge.after = kept.after;
}

function setEdge(more) {
  Object.assign(edge, more);
  saved.set('edge', edge);
  race.sinks = edge.open ? edge.after : 0;
}

function gameOptions(setting) {
  setting(say('optEdge'), [say('edgeWall'), say('edgeOpen')], edge.open ? 1 : 0, n => setEdge({ open: n === 1 }));
  setting(
    say('optAfter'),
    SINKS.map(n => say('secs', { n })),
    SINKS.indexOf(edge.after),
    n => setEdge({ after: SINKS[n] }),
  );
  setting(say('optBlood'), [say('blood0'), say('blood1'), say('blood2')], own.blood, n => {
    own.blood = n;
    keepCareer();
  });
}
