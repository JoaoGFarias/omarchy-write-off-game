window.T = {
  get race() {
    return race;
  },
  go() {
    this.skipStory();
    startRound();
  },
  tow: () => tow(race, race.me),
  gate: () => crossing(race.city, race.path[race.me.next]),
  edge: setEdge,
  dry: () => tileAt(race.city, race.me.x, race.me.z) !== WATER,
  // The last dry piece of street beside the water, which lies to the west.
  shore() {
    for (let z = 0; z < H; z++)
      for (let x = 1; x < W; x++)
        if (race.city.tiles[z * W + x] === ROAD && race.city.tiles[z * W + x - 1] === WATER)
          return { x: (x + 0.5) * TILE, z: (z + 0.5) * TILE };
  },
  tick(n) {
    for (let i = 0; i < n && state === 'playing'; i++) update(1 / 120);
  },
  get r() {
    return race;
  },
  get w() {
    return race;
  },
  get own() {
    return own;
  },
  get state() {
    return state;
  },
  get bodies() {
    return bodies.length;
  },
  busy: false,
  mine: () => true,
  show,
  calm,
  name: NAME,
  words: WORDS[LANG],
  end() {
    race.count = race.clock = 0;
    left = TICK;
    update(0);
  },
  skipStory() {
    FORMS.forEach(id => markRead(own.file, id));
    keepCareer();
  },
  read(id) {
    openForms(
      [id],
      () => show('title'),
      () => show('title'),
    );
  },
  // The last moment before the page, and the way home after the choice.
  get last() {
    return lastScene;
  },
  get home() {
    return home;
  },
  since: () => sinceEnd(),
  get form() {
    return state === 'form' && !home?.playing ? pile[sheet] : null;
  },
  // Plays by itself: along the track, turning aside for whoever is in front.
  auto(seconds, hunt = true) {
    const { me } = race;
    for (let n = 0; n < seconds * 60 && state === 'playing'; n++) {
      me.mood = 99;
      me.prey = false;
      let inp = rival({ ...race, grade: 1, me: { x: 1e6, z: 1e6, vx: 0, vz: 0 } }, me, TICK);
      if (hunt && me.back <= 0) {
        let best = 30;
        let turn = null;
        for (const p of race.people) {
          const d = Math.hypot(p.x - me.x, p.z - me.z);
          const o = Math.atan2(
            Math.sin(Math.atan2(p.z - me.z, p.x - me.x) - me.angle),
            Math.cos(Math.atan2(p.z - me.z, p.x - me.x) - me.angle),
          );
          if (d < best && Math.abs(o) < 0.5) {
            best = d;
            turn = o;
          }
        }
        if (turn !== null) inp = { gas: 1, steer: clamp(turn * 2.4, -1, 1) };
      }
      inp.mend = me.hp < 45;
      tick(race, inp, TICK);
      for (const e of race.events.splice(0)) show_(e);
      draw(TICK);
    }
  },
};
