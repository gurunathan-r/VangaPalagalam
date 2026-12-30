import {themedWordPairs} from './imposterWords.js';
// Guess the Imposter: pure rules. Words and the imposter's seat never leave the server until the reveal.
export const MIN_PLAYERS = 3, MAX_PLAYERS = 10;
export const PHASE_SECONDS = { discuss: 120, vote: 30, reveal: 12 };
export const WORD_PAIRS = [
  ...themedWordPairs,
  ['Tea', 'Coffee'], ['Train', 'Bus'], ['Mango', 'Papaya'], ['Cricket', 'Baseball'], ['Beach', 'Desert'],
  ['Doctor', 'Nurse'], ['Guitar', 'Violin'], ['Lion', 'Tiger'], ['Pizza', 'Burger'], ['Rain', 'Snow'],
  ['Library', 'Bookshop'], ['Pencil', 'Pen'], ['Moon', 'Sun'], ['Laptop', 'Tablet'], ['River', 'Lake'],
  ['Bicycle', 'Scooter'], ['Cinema', 'Theatre'], ['Fork', 'Spoon'], ['Idli', 'Dosa'], ['Elephant', 'Rhino'],
  ['Airport', 'Railway station'], ['Football', 'Hockey'], ['Candle', 'Torch'], ['Chess', 'Carrom'],
  ['Pillow', 'Cushion'], ['Jungle', 'Garden'], ['Watch', 'Clock'], ['Juice', 'Milkshake'], ['Police', 'Army'], ['Kite', 'Balloon'],
];

export function createImposterGame(random = Math.random, capacity = MAX_PLAYERS) {
  if (!Number.isInteger(capacity) || capacity < MIN_PLAYERS || capacity > MAX_PLAYERS) throw new RangeError('imposter room capacity must be 3–10');
  const g = { phase: 'waiting', seats: Array(capacity).fill(null), votes: {}, result: null };
  let words = null, imposter = -1, lastPair = -1; // secret
  const seatOf = id => g.seats.findIndex(p => p?.id === id);
  const seated = () => g.seats.map((p, i) => (p ? i : -1)).filter(i => i >= 0);
  const pick = n => Math.min(n - 1, Math.floor(random() * n));
  function reveal(reason) {
    const counts = Array(MAX_PLAYERS).fill(0);
    Object.values(g.votes).forEach(s => counts[s]++);
    const top = Math.max(...counts), leaders = counts.flatMap((c, i) => (c === top && top > 0 ? [i] : []));
    const caught = reason === 'imposter left' || (leaders.length === 1 && leaders[0] === imposter); // a tie lets the imposter escape
    g.phase = 'reveal';
    g.result = { imposter, name: g.seats[imposter]?.name ?? 'left the game', caught, reason, counts, words: { crew: words.crew, imposter: words.odd } };
  }
  return {
    state: g,
    seatOf,
    join(id, name) {
      if (g.phase !== 'waiting') return { error: 'a round is running, please wait' };
      const seat = g.seats.indexOf(null);
      if (seat < 0) return { error: 'room full' };
      g.seats[seat] = { id, name };
      return { seat };
    },
    leave(id) {
      const seat = seatOf(id);
      if (seat < 0) return;
      const mid = g.phase === 'discuss' || g.phase === 'vote';
      if (mid && seat === imposter) { reveal('imposter left'); g.seats[seat] = null; delete g.votes[seat]; return; }
      g.seats[seat] = null; delete g.votes[seat];
      for (const [voter, target] of Object.entries(g.votes)) if (target === seat) delete g.votes[voter];
      if (mid && seated().length < MIN_PLAYERS) this.reset();
    },
    start(id) {
      if (g.phase !== 'waiting') return { error: 'cannot start now' };
      if (seatOf(id) < 0) return { error: 'join first' };
      const players = seated();
      if (players.length < MIN_PLAYERS) return { error: `need at least ${MIN_PLAYERS} players` };
      let p = pick(WORD_PAIRS.length); if (p === lastPair) p = (p + 1) % WORD_PAIRS.length; lastPair = p;
      const flip = pick(2);
      words = { crew: WORD_PAIRS[p][flip], odd: WORD_PAIRS[p][1 - flip] };
      imposter = players[pick(players.length)];
      g.phase = 'discuss'; g.votes = {}; g.result = null;
      return {};
    },
    wordFor(id) { const s = seatOf(id); return !words || s < 0 || g.phase === 'waiting' ? null : s === imposter ? words.odd : words.crew; },
    vote(id, target) {
      const seat = seatOf(id);
      if (g.phase !== 'vote') return { error: 'voting opens after the 2 minute discussion' };
      if (seat < 0 || !Number.isInteger(target) || !g.seats[target] || target === seat) return { error: 'pick another player' };
      g.votes[seat] = target;
      if (seated().every(s => s in g.votes)) reveal('votes');
      return {};
    },
    advance() { // called when the current phase's timer runs out
      if (g.phase === 'discuss') g.phase = 'vote';
      else if (g.phase === 'vote') reveal('votes');
      else if (g.phase === 'reveal') this.reset();
    },
    reset() { g.phase = 'waiting'; g.votes = {}; g.result = null; words = null; imposter = -1; },
    publicState() { return { phase: g.phase, seats: g.seats.map(p => p && { name: p.name }), voted: Object.keys(g.votes).map(Number), result: g.result }; },
  };
}
