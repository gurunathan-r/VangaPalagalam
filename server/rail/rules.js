// Balloon Drop Roulette: pure game rules, no networking or graphics. The server is the only authority.
export const TABLE_SIZES = [2, 4, 8, 10];
export const CHAMBERS = 6;
export const TURN_MS = 15000;

export function createTable(size, random = Math.random) {
  if (!TABLE_SIZES.includes(size)) throw new Error('table size must be 2, 4, 8 or 10');
  const t = { size, seats: Array(size).fill(null), phase: 'waiting', turn: -1, chamber: 0, winner: null };
  let loaded = 0; // secret: never put this in the state sent to players
  const alive = () => t.seats.map((s, i) => (s && s.alive ? i : -1)).filter(i => i >= 0);
  const nextAlive = from => { for (let k = 1; k <= size; k++) { const i = (from + k) % size; if (t.seats[i]?.alive) return i; } return -1; };
  const spin = () => { loaded = Math.floor(random() * CHAMBERS); t.chamber = 0; return { type: 'spin' }; };
  const finishIfOver = events => {
    const a = alive();
    if (a.length > 1) return false;
    t.phase = 'finished'; t.turn = -1; t.winner = a.length ? a[0] : null;
    t.winnerName = t.seats[t.winner]?.name ?? null;
    events.push({ type: 'winner', seat: t.winner, name: t.winner === null ? null : t.seats[t.winner].name });
    return true;
  };
  return {
    state: t,
    join(id, name) {
      if (t.phase !== 'waiting') return { error: 'game already running' };
      if (t.seats.some(s => s?.id === id)) return { error: 'already seated' };
      const seat = t.seats.indexOf(null);
      if (seat < 0) return { error: 'table full' };
      t.seats[seat] = { id, name, alive: true };
      return { seat, events: [{ type: 'joined', seat, name }] };
    },
    leave(id) {
      const seat = t.seats.findIndex(s => s?.id === id);
      if (seat < 0) return { events: [] };
      const events = [{ type: 'left', seat }];
      if (t.phase === 'playing') {
        t.seats[seat].alive = false; t.seats[seat].id = null;
        if (!finishIfOver(events) && t.turn === seat) { t.turn = nextAlive(seat); events.push({ type: 'turn', seat: t.turn }); }
      } else t.seats[seat] = null;
      return { events };
    },
    start(id) {
      if (t.phase !== 'waiting') return { error: 'cannot start now' };
      if (!t.seats.some(s => s?.id === id)) return { error: 'sit down first' };
      if (alive().length < 2) return { error: 'need at least 2 players' };
      t.phase = 'playing'; t.turn = alive()[0];
      return { events: [{ type: 'started' }, spin(), { type: 'turn', seat: t.turn }] };
    },
    pull(id) {
      if (t.phase !== 'playing') return { error: 'no game running' };
      const seat = t.turn;
      if (t.seats[seat]?.id !== id) return { error: 'not your turn' };
      const pop = t.chamber === loaded;
      const events = [{ type: 'pulled', seat, chamber: t.chamber, pop }];
      if (pop) {
        t.seats[seat].alive = false;
        events.push({ type: 'eliminated', seat });
        if (finishIfOver(events)) return { events };
        events.push(spin());
      } else t.chamber++;
      t.turn = nextAlive(seat); events.push({ type: 'turn', seat: t.turn });
      return { events };
    },
    reset() {
      t.seats = t.seats.map(s => (s && s.id ? { ...s, alive: true } : null));
      t.phase = 'waiting'; t.turn = -1; t.chamber = 0; t.winner = null; t.winnerName = null;
      return { events: [{ type: 'reset' }] };
    },
  };
}
