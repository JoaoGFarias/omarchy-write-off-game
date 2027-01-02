// ---- The last moment: what is seen before a page with words covers it ------------------------------
// The rules stand still by now. Here the cars only roll out, the camera looks at what decided the race, and nothing counts any more.
const lastMoment = won => (calm() ? 1.8 : won ? 3.6 : 3);
const STAGES = {
  laps: { far: 7, high: 1.7, side: 0.55, orbit: 0.22, fast: 0.45 },
  rivals: { far: 9, high: 3, side: 2.2, orbit: 0.3, fast: 1.6 },
  streets: { far: 9, high: 4, side: 2.6, orbit: 0.12, fast: 0.8, rise: 4.5 },
  time: { far: 6, high: 1.4, side: 0.7, orbit: 0.1, fast: 1.1, dark: 0.6 },
  writeoff: { far: 7.5, high: 2.4, side: 0.8, orbit: 0.28, fast: 1.8, dark: 0.45 },
  stamp: { far: 6.5, high: 1.6, side: 2.5, orbit: 0, fast: 0, rise: 0.9 },
  money: { far: 7.5, high: 1.9, side: 0.6, orbit: 0, fast: 1.3 },
};

const DAYLIGHT = sun.intensity;
let lastScene = null; // { how, star: what the camera looks at, turn, room, t, left, next }
let lastWreck = null;
let home = null; // the way home after the choice: { ending, t, long, hidden, cars, done }
const stillMoving = () => !calm() && (state === 'ending' || (state === 'form' && !!home?.playing));

// Where the camera stands best: on the side the scene asks for, or else on the one with the most room.
function setStage(how, star) {
  const { far, side } = STAGES[how];
  const sides = [side, -side, side + 0.5, -side - 0.5, side + 1.1, -side - 1.1].map(a => star.angle + Math.PI + a);
  const room = sides.map(turn => roomBehind(star.x, star.z, turn, far));
  const turn = sides[room.findIndex(r => r === Math.max(...room))];
  lastScene = { how, star, turn, room: Math.max(...room), t: 0, left: 0, next: 0.45 };
  for (const p of document.querySelectorAll('.pay')) p.remove();
  // Without motion there is one still picture: fire and sparks in the middle of their way.
  if (calm()) drawSparks(0.3, true);
}

function clearStage() {
  lastScene = null;
  lastWreck = null;
  sun.intensity = DAYLIGHT;
}

const chord = (notes, type, volume) =>
  notes.forEach((f, k) => setTimeout(() => sound(f, k === notes.length - 1 ? 0.5 : 0.14, type, f, volume), k * 130));
function beginLast(how) {
  const { me } = race;
  if (how === 'writeoff') show_({ what: 'blast', x: me.x, z: me.z });
  setStage(how, how === 'rivals' ? (lastWreck ?? me) : me);
  if (how === 'laps') chord(race.over.place === 1 ? [523, 659, 784, 1047] : [523, 587, 659], 'square', 0.1);
  if (how === 'rivals') chord([392, 523, 659], 'square', 0.1);
  if (how === 'streets') {
    noise(2.6, 0.09, 420); // only the wind is left
    chord([392, 494, 587], 'triangle', 0.14);
  }
  if (how === 'time')
    for (const [k, f] of [150, 120, 95, 62].entries()) setTimeout(() => sound(f, 0.2, 'sawtooth', f * 0.5, 0.12), k * 260);
}

// One step of rolling out. Cars lose their pace, keep out of each other and of the walls.
function rollOut(cars, slow, dt) {
  for (const car of cars) {
    if (car.lost > 0) {
      car.y = Math.max(-1.5, car.y - 0.7 * dt);
      continue;
    }
    if (car.y > 0 || car.vy > 0) {
      car.vy -= FALL * dt;
      car.y = Math.max(0, car.y + car.vy * dt);
      if (!car.y) car.vy = 0;
    }
    const keep = Math.exp(-(car.wreck ? 1.8 : slow) * dt);
    car.vx *= keep;
    car.vz *= keep;
    car.spin *= Math.exp(-2.2 * dt);
    car.x += car.vx * dt;
    car.z += car.vz * dt;
    car.angle += car.spin * dt;
    hitWalls(race.city, car);
  }
  cars.forEach((a, i) => {
    for (const b of cars.slice(i + 1)) if (Math.abs(a.y - b.y) < 1.2) collide(a, b);
  });
}

function playLast(dt) {
  const scene_ = lastScene;
  const { how, star } = scene_;
  scene_.t += dt;
  scene_.left += dt;
  while (scene_.left >= TICK) {
    scene_.left -= TICK;
    if (home) drivenHome(TICK);
    else {
      race.time += TICK;
      rollOut(race.cars, STAGES[how].fast, TICK);
      for (const person of race.people) stroll(race.city, person, race.roll, TICK);
    }
  }
  if (scene_.t > scene_.next && (how === 'rivals' || how === 'writeoff' || how === 'time')) {
    scene_.next += how === 'time' ? 0.12 : 0.07;
    const x = star.x + Math.cos(star.angle) * (how === 'time' ? 1.6 : Math.random() * 2 - 0.6);
    const z = star.z + Math.sin(star.angle) * (how === 'time' ? 1.6 : Math.random() * 2 - 0.6);
    spray(x, 1 + star.y, z, 1, how === 'time' || Math.random() < 0.4 ? SMOKE_TINT : FIRE_TINT, 1.6, 1.1, 0.5);
  }
}

// The camera of the scene. It stays where it is once the page is there.
function lookLast(dt) {
  const { how, star } = lastScene;
  const stage = STAGES[how];
  if (stillMoving()) playLast(dt);
  const t = calm() ? 0.9 : lastScene.t;
  const turn = lastScene.turn + (calm() ? 0 : t * stage.orbit);
  const far = stage.far + (stage.rise ?? 0) * t * 0.5;
  const room = roomBehind(star.x, star.z, turn, far);
  lastScene.room = Math.min(room, THREE.MathUtils.damp(lastScene.room, room, 3, dt));
  // On the way home with Nan the camera stays behind and lets the car go.
  const from = how === 'stamp' ? home.stand : star;
  const high = stage.high + (stage.rise ?? 0) * t + (far - lastScene.room) * 0.35;
  camera.position.set(from.x - Math.cos(turn) * lastScene.room, high, from.z - Math.sin(turn) * lastScene.room);
  camera.lookAt(star.x, 0.9 + Math.max(-1, star.y) * 0.8, star.z);
  if (camera.fov !== 50) {
    camera.fov = 50;
    camera.updateProjectionMatrix();
  }
  sun.intensity = DAYLIGHT * (1 - (stage.dark ?? 0) * Math.min(1, t / 1.5));
  lightAt(star.x, star.z);
  keepInView(star);
}

// ---- The way home, after the choice. Nan drives you, or somebody has waited forty years to ram you. ----
const HOMEWARD = { stamp: 5, money: 4.4 };
// A long street, and the side of it where neither a ramp nor a barrel stands.
function streetHome() {
  let best = null;
  for (const n of Array(race.city.xs.length * race.city.ys.length).keys())
    for (const way of [0, 1]) {
      const m = onward(race.city, n, way);
      if (m === -1) continue;
      const a = crossing(race.city, n);
      const b = crossing(race.city, m);
      const long = b.x - a.x + b.z - a.z;
      if (best && long <= best.long) continue;
      const [dx, dz] = WAYS[way];
      const inWay = [...race.ramps, ...race.barrels].find(
        o =>
          Math.abs((o.x - a.x) * dz - (o.z - a.z) * dx) < 4 &&
          (o.x - a.x) * dx + (o.z - a.z) * dz > 0 &&
          (o.x - a.x) * dx + (o.z - a.z) * dz < long,
      );
      const side = inWay && (inWay.z - a.z) * dx - (inWay.x - a.x) * dz > 0 ? -2 : 2;
      best = { a, dx, dz, long, side };
    }
  return best;
}

function goHome(ending, done) {
  endHome();
  const { a, dx, dz, long, side } = streetHome();
  const angle = Math.atan2(dz, dx);
  const put = (kind, on, pace) =>
    Object.assign(newCar(kind, a.x + dx * on - dz * side, a.z + dz * on + dx * side, angle), {
      y: 0,
      vy: 0,
      vx: dx * pace,
      vz: dz * pace,
      dents: [0, 0, 0, 0],
    });
  const cars = ending === 'stamp' ? [put('runabout', 12, 0)] : [put('coupe', 26, 6), put('runabout', 2, 17)];
  for (const v of views.values()) v.visible = false;
  home = { ending, t: 0, playing: true, hidden: views, cars, done, hit: false, pace: (long - 22) / 9, dx, dz };
  home.stand = { x: cars[0].x, z: cars[0].z };
  views = new Map(cars.map(c => [c, carView(c)]));
  setStage(ending, cars[0]);
  if (calm() && ending === 'money') ramHome();
  if (ending === 'stamp') for (const k of [0, 1]) setTimeout(() => sound(392, 0.12, 'square', 392, 0.1), 350 + k * 190);
  $('form').classList.add('away');
}

// The bump that Nan has waited for.
function ramHome() {
  const [mine, nan] = home.cars;
  home.hit = true;
  const x = mine.x - home.dx * 2.2;
  const z = mine.z - home.dz * 2.2;
  const apart = (CARS[mine.kind].long + CARS[nan.kind].long) / 2;
  if (calm()) Object.assign(nan, { x: mine.x - home.dx * apart, z: mine.z - home.dz * apart });
  else {
    mine.spin = 2.4;
    shake = 0.35;
  }
  mine.dents = [0, 0.2, 0.9, 0.3];
  nan.dents = [0.5, 0, 0, 0];
  spray(x, 0.8, z, 18, SPARK_TINT, 6, 0.5, 0.1);
  noise(0.4, 0.5, 600);
  sound(130, 0.2, 'square', 60, 0.14);
}

function drivenHome(dt) {
  const [first, nan] = home.cars;
  if (home.ending === 'stamp') {
    // She pulls away gently and keeps to her side of the street.
    const pace = Math.min(home.t * home.pace * 0.9, home.pace * 2.4);
    first.vx = home.dx * pace;
    first.vz = home.dz * pace;
  }
  if (nan && !home.hit && Math.hypot(first.x - nan.x, first.z - nan.z) < 4.3) ramHome();
  rollOut(home.cars, home.hit ? 1.3 : 0, dt);
}

// Called with each picture. The form follows by itself, or at once with a key.
function passHome(dt) {
  if (!home) return;
  if (!['form', 'help', 'options'].includes(state)) endHome();
  else if (home.playing && state === 'form') {
    home.t += dt;
    if (home.t > (calm() ? 2 : HOMEWARD[home.ending])) arriveHome();
  }
}

function skipHome() {
  if (home.t > 0.6) arriveHome();
}

function arriveHome() {
  home.playing = false;
  $('form').classList.remove('away');
  home.done();
}

function endHome() {
  if (!home) return;
  for (const v of views.values()) dropCar(v);
  views = home.hidden;
  for (const v of views.values()) v.visible = true;
  home = null;
  lastScene = null;
  $('form').classList.remove('away');
  if (race.over) setStage(race.over.how, race.over.how === 'rivals' ? (lastWreck ?? race.me) : race.me);
  else clearStage();
}
