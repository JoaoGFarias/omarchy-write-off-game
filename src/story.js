// The story: which claim form comes when, which can be read again, and how it ends. No page and no drawing in here; the words are in words.js.
// A form is known by its id: b0 comes before the first race, a0 after it is won, and so on; money and stamp are the two endings.
// build.mjs puts this file into index.html without `import` lines and the word `export`.
export const LAST = 7;
export const ENDINGS = ['money', 'stamp'];
export const CHOICE = `a${LAST}`;
export const FORMS = [...Array.from({ length: LAST + 1 }, (_, n) => [`b${n}`, `a${n}`]).flat(), ...ENDINGS];

// What is kept with a career. read: the forms seen so far. due: those of races won that are still to be seen. ending: the choice made, if any.
export const newFile = () => ({ read: [], due: [], ending: null });
// A saved file with everything unknown left out, so that a career from before the story starts with an empty one.
export function fileOf(kept) {
  const known = list => (Array.isArray(list) ? FORMS.filter(id => list.includes(id)) : []);
  const read = known(kept?.read);
  return {
    read,
    due: known(kept?.due).filter(id => id[0] === 'a' && !read.includes(id)),
    ending: ENDINGS.includes(kept?.ending) ? kept.ending : null,
  };
}

// Race n is won: its form is due, unless it was read long ago.
export function turnIn(file, n) {
  const id = `a${n}`;
  if (!file.read.includes(id) && !file.due.includes(id)) file.due.push(id);
}

export function markRead(file, id) {
  if (!file.read.includes(id)) file.read.push(id);
  file.due = file.due.filter(other => other !== id);
}

// What to read on the way to race n. The first form says who you are, so it comes before any other race too.
export const waiting = (file, n) => [...file.due, ...new Set(['b0', `b${n}`])].filter(id => !file.read.includes(id));
// The choice is there to be made. It stays open for as long as you like.
export const undecided = file => !file.ending && [...file.read, ...file.due].includes(CHOICE);
// What Space does on the page after a race, as the key of its words. got: what settle() in league.js gave back.
export const spaceDoes = (file, got) => (got.first ? 'nextRace' : got.last && file.due.includes(CHOICE) ? 'toFile' : 'again');
export function sign(file, ending) {
  file.ending = ending;
}

// Every form that can be read again, in order, with `open` races open. Of the two endings, only the one chosen.
export const drawer = (file, open) =>
  FORMS.filter(id =>
    ENDINGS.includes(id)
      ? id === file.ending
      : file.read.includes(id) || file.due.includes(id) || Number(id[1]) < (id[0] === 'b' ? open : open - 1),
  );
