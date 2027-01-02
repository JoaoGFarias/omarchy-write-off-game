// ---- The claim forms on screen ----------------------------------------------------------------------
// A screen of the game's own. The shared frame doesn't know it, so its keys and its gamepad buttons are read here.
SCREENS.push('form');
{
  const box = $('form').firstElementChild;
  box.tabIndex = -1;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'form-name');
  box.setAttribute('aria-describedby', 'form-text form-stamp');
}

const PAUSING = ACTIONS.pause;
let pile = [];
let sheet = 0;
let browsing = false;
let goOn = null;
let goBack = null;
let padWas = new Set();
let formWas = false;
const formRows = id =>
  say(`s_${id}`)
    .split('\n')
    .map(row => row.split('|'));
const formSaid = id =>
  sentences(
    [say(`h_${id}`), ...formRows(id).map(row => row.join(LANG === 'zh' ? '：' : LANG === 'fr' ? ' : ' : ': ')), say(`k_${id}`)],
    LANG,
  );

// ids: the forms, one after the other. onward: what comes after the last. back: where Esc leads. at: the one to begin with, when browsing the whole file.
function openForms(ids, onward_, back, at) {
  pile = ids;
  sheet = at ?? 0;
  browsing = at !== undefined;
  goOn = onward_;
  goBack = back;
  layForm();
  show('form');
  formKeys();
}

function layForm() {
  const id = pile[sheet];
  const choice = id === CHOICE;
  const box = $('form');
  const fresh = state !== 'form';
  markRead(own.file, id);
  keepCareer();
  box.dataset.id = id;
  put_('form-name', say(`h_${id}`));
  put_('form-no', say('formNo', { n: FORMS.indexOf(ENDINGS.includes(id) ? ENDINGS[0] : id) + 1, of: FORMS.length - 1 }));
  put_('form-stamp', say(`k_${id}`));
  $('form-text').replaceChildren(
    ...formRows(id).map(([what, text]) => {
      const p = document.createElement('p');
      const b = document.createElement('b');
      const s = document.createElement('span');
      b.textContent = what;
      s.textContent = text;
      p.append(b, ' ', s);
      return p;
    }),
  );
  $('form-sign').hidden = !choice;
  ENDINGS.forEach(e => {
    $(`sign-${e}`).classList.toggle('on', own.file.ending === e);
    $(`sign-${e}`).setAttribute('aria-pressed', own.file.ending === e);
  });
  $('form-before').hidden = $('form-after').hidden = !browsing;
  $('form-before').disabled = !sheet;
  $('form-after').disabled = sheet === pile.length - 1;
  fill($('form-on'), browsing ? 'back' : choice && !own.file.ending ? 'decideLater' : 'putAway');
  const stamp = $('form-stamp');
  stamp.classList.remove('thump');
  if (!calm()) {
    void stamp.offsetWidth;
    stamp.classList.add('thump');
  }
  noise(0.09, 0.4, 260);
  sound(95, 0.09, 'square', 50, 0.1);
  if (!fresh) {
    if (!document.activeElement?.getClientRects().length || document.activeElement.disabled)
      box.firstElementChild.focus({ preventScroll: true });
    box.scrollTop = 0;
    urge(formSaid(id));
  }
}

function closeForms() {
  const back = goBack;
  back();
  formKeys();
}

function nextForm() {
  if (browsing || (pile[sheet] === CHOICE && !own.file.ending)) return closeForms();
  if (++sheet < pile.length) return layForm();
  const onward_ = goOn;
  onward_();
  formKeys();
}

function turnPage(by) {
  if (sheet + by < 0 || sheet + by >= pile.length) return;
  sheet += by;
  layForm();
}

function signForm(ending) {
  sign(own.file, ending);
  keepCareer();
  log('info', 'signed', ending);
  garage();
  // First what the choice leads to, then the form about it.
  goHome(ending, () => {
    pile = browsing
      ? drawer(own.file, own.open)
      : [...pile.slice(0, sheet + 1), ending, ...pile.slice(sheet + 1).filter(id => !ENDINGS.includes(id))];
    sheet = pile.indexOf(ending);
    layForm();
    $('form').firstElementChild.focus({ preventScroll: true });
  });
}

// To the race or to the garage, past whatever is to be read first. A fixed seed is for pictures and tests of a race, so it skips the story.
function toRace() {
  const ids = FIXED_SEED ? [] : waiting(own.file, own.at);
  const from = state;
  if (ids.length)
    openForms(ids, startRound, () => {
      if (from !== 'title') sayNext();
      show(from);
    });
  else startRound();
}

function pastForms(then) {
  if (own.file.due.length && !FIXED_SEED) openForms([...own.file.due], then, then);
  else then();
}

function openFile() {
  const ids = drawer(own.file, own.open);
  openForms(
    ids,
    null,
    () => {
      show('title');
      garage();
      $('to-file').focus({ preventScroll: true });
    },
    own.file.due.length ? ids.indexOf(own.file.due[0]) : ids.length - 1,
  );
}

// Space puts a form away, Esc goes back. Neither ever makes the choice: with nothing in focus, Space only goes to it.
function formSpace() {
  if (pile[sheet] === CHOICE && !browsing && !own.file.ending) $(`sign-${ENDINGS[0]}`).focus();
  else nextForm();
}

function formKeys() {
  ACTIONS.pause = state === 'form' ? [] : PAUSING;
}

addEventListener(
  'keydown',
  event => {
    if (state !== 'form' || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = keyBinding(event);
    const on = event.target.closest?.('button');
    const by =
      ACTIONS.left.includes(key) || ACTIONS.up.includes(key) ? -1 : ACTIONS.right.includes(key) || ACTIONS.down.includes(key) ? 1 : 0;
    if (home?.playing) {
      if (!PAUSING.includes(key) && !ACTIONS.action.includes(key) && key !== 'Enter') return;
      if (!event.repeat) skipHome();
    } else if (PAUSING.includes(key)) {
      if (!event.repeat) closeForms();
    } else if (ACTIONS.action.includes(key) || key === 'Enter') {
      if (on) return;
      if (!event.repeat) formSpace();
    } else if (by && (ACTIONS.up.includes(key) || ACTIONS.down.includes(key)) && $('form').scrollHeight > $('form').clientHeight + 1)
      $('form').scrollBy(0, by * 80);
    else if (by && browsing && (ACTIONS.left.includes(key) || ACTIONS.right.includes(key))) turnPage(by);
    else if (by) {
      const all = [...$('form').querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length);
      const at = all.indexOf(document.activeElement);
      all[at < 0 ? 0 : (at + by + all.length) % all.length].focus();
    } else return;
    event.preventDefault();
    event.stopImmediatePropagation();
    _unlockSound();
  },
  true,
);
// A click beside the buttons starts a race too, so it has to come past the forms.
renderer.domElement.addEventListener(
  'pointerdown',
  event => {
    if (['title', 'over', 'won'].includes(state) && event.button === 0) {
      event.stopImmediatePropagation();
      _unlockSound();
      toRace();
    } else if (state === 'form' && home?.playing && event.button === 0) skipHome();
  },
  true,
);
// The frame moves the focus with a gamepad and presses what is in focus. What it leaves alone is done here: B, Start, and A with nothing in focus.
function formPad() {
  const fresh = [..._padHeld].filter(key => !padWas.has(key));
  const was = formWas;
  padWas = new Set(_padHeld);
  formWas = state === 'form';
  formKeys();
  if (!was || !formWas) return;
  if (home?.playing) {
    if (['back', 'Escape', 'press'].some(key => fresh.includes(key))) skipHome();
  } else if (fresh.includes('back') || fresh.includes('Escape')) closeForms();
  else if (fresh.includes('press') && !document.activeElement?.closest('#form button')) formSpace();
}

function buildForms() {
  for (const [id, act] of [
    ['form-on', nextForm],
    ['form-before', () => turnPage(-1)],
    ['form-after', () => turnPage(1)],
    ['to-file', openFile],
    ['begin', toRace],
    ['again', toRace],
    ...ENDINGS.map(e => [`sign-${e}`, () => signForm(e)]),
  ])
    $(id).onclick = act;
}
