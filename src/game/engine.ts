/**
 * Game rules for Louvre After Dark.
 *
 * Everything here is plain data in, plain data out: no DOM, no storage, no
 * clock (callers pass `now`). Each transition checks that it is legal in the
 * current phase and silently does nothing otherwise, so a double tap or a
 * stale button can never corrupt a game.
 */
import { TIERS, WILD, type Tier, type WildCard, type WildFx } from './cards.ts';

export type TeamId = 0 | 1;
export type Phase = 'setup' | 'wild' | 'pick' | 'enemyPick' | 'reveal' | 'draw' | 'steal' | 'result';
export type DeckName = Tier | 'wild';
export type Outcome = 'got' | 'stolen' | 'nope';

export interface Settings {
  /** Points needed to win. */
  target: number;
  /** Turn length in seconds. */
  timer: number;
  /** A Wild card is flipped every N turns. 0 turns Wild cards off. */
  wildEvery: number;
  names: [string, string];
}

export interface Turn {
  wild: number | null;
  tier: Tier | null;
  card: number | null;
  /** Enemy Pick: the cards on offer. */
  options: number[] | null;
  /** Timer length, ms left when paused, and the wall-clock end when running. */
  duration: number;
  left: number;
  endsAt: number | null;
  shotUsed: boolean;
  /** Cards the drawer has traded away this turn, by skipping or switching pile. */
  swaps?: number;
  warned: boolean;
}

interface Snapshot {
  phase: Phase;
  turn: Turn;
  team: TeamId;
  turnNo: number;
  decks: Partial<Record<DeckName, number[]>>;
  lastDrawn: Partial<Record<DeckName, number>>;
}

export interface HistoryEntry {
  turnNo: number;
  team: TeamId;
  wild: string | null;
  fx: WildFx | null;
  tier: Tier;
  card: string;
  outcome: Outcome;
  winner: TeamId | null;
  points: number;
  /** True when the team that was meant to guess the card got it. */
  scored: boolean;
  /** The game as it was just before the result was entered. Powers undo. */
  snap?: Snapshot;
}

export interface GameState {
  version: 2;
  adult: boolean;
  phase: Phase;
  settings: Settings;
  scores: [number, number];
  /** Remaining cards per pile, as indexes into the card lists. Drawn from the end. */
  decks: Partial<Record<DeckName, number[]>>;
  lastDrawn: Partial<Record<DeckName, number>>;
  /** Counts every turn across both teams, starting at 1. */
  turnNo: number;
  team: TeamId;
  turn: Turn | null;
  history: HistoryEntry[];
}

export const LIMITS = {
  target: { min: 1, max: 999, fallback: 25 },
  timer: { min: 5, max: 600, fallback: 60 },
  wildEvery: { min: 0, max: 6, fallback: 3 },
} as const;

const SPEED_ROUND_SECONDS = 20;
const ENEMY_PICK_OPTIONS = 4;
/** Skips and pile switches allowed per turn: the drawer sees at most six cards. */
export const MAX_SWAPS = 5;
const WARN_AT_MS = 10_000;
const UNDO_DEPTH = 40;
const DECK_SIZE: Record<DeckName, number> = {
  regular: TIERS.regular.cards.length,
  spicy: TIERS.spicy.cards.length,
  unhinged: TIERS.unhinged.cards.length,
  wild: WILD.length,
};

let random: () => number = Math.random;
/** Swap the random source. Tests use this to make shuffles predictable. */
export function setRandom(fn: () => number): void {
  random = fn;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export const otherTeam = (team: TeamId): TeamId => (team === 0 ? 1 : 0);

export function defaultSettings(): Settings {
  return {
    target: LIMITS.target.fallback,
    timer: LIMITS.timer.fallback,
    wildEvery: LIMITS.wildEvery.fallback,
    names: ['Team A', 'Team B'],
  };
}

export function createState(): GameState {
  return {
    version: 2,
    adult: false,
    phase: 'setup',
    settings: defaultSettings(),
    scores: [0, 0],
    decks: {},
    lastDrawn: {},
    turnNo: 1,
    team: 0,
    turn: null,
    history: [],
  };
}

/* ---------- Selectors ---------- */

export function currentWild(s: GameState): WildCard | null {
  return s.turn && s.turn.wild != null ? WILD[s.turn.wild] ?? null : null;
}
export function wildFx(s: GameState): WildFx | null {
  return currentWild(s)?.fx ?? null;
}
export function cardText(s: GameState): string {
  const t = s.turn;
  return t && t.tier && t.card != null ? TIERS[t.tier].cards[t.card] ?? '' : '';
}
/** The team trying to guess the card. Traitor hands that job to the other side. */
export function guessers(s: GameState): TeamId {
  return wildFx(s) === 'traitor' ? otherTeam(s.team) : s.team;
}
/** The team that gets the steal guess when the timer runs out. */
export function stealers(s: GameState): TeamId {
  return otherTeam(guessers(s));
}
export function turnSeconds(s: GameState): number {
  return wildFx(s) === 'speed' ? SPEED_ROUND_SECONDS : s.settings.timer;
}
export function timeLeft(s: GameState, now: number): number {
  const t = s.turn;
  if (!t) return 0;
  return t.endsAt != null ? Math.max(0, t.endsAt - now) : t.left;
}
export function isRunning(s: GameState): boolean {
  return s.phase === 'draw' && s.turn?.endsAt != null;
}
export function cardsLeft(s: GameState, deck: DeckName): number {
  return s.decks[deck]?.length || DECK_SIZE[deck];
}
/** Points a result would be worth this turn, with Wild modifiers applied. */
export function pointsFor(s: GameState, outcome: Outcome): number {
  const tier = s.turn?.tier;
  if (outcome === 'nope' || !tier) return 0;
  const fx = wildFx(s);
  let points = outcome === 'stolen' ? 1 : TIERS[tier].points;
  if (outcome === 'got' && fx === 'lefty') points += 1;
  if (fx === 'double') points *= 2;
  return points;
}
/** The team that has reached the target and is ahead, if any. */
export function leader(s: GameState): TeamId | null {
  const [a, b] = s.scores;
  if (Math.max(a, b) < s.settings.target || a === b) return null;
  return a > b ? 0 : 1;
}
export function lastResult(s: GameState): HistoryEntry | null {
  return s.history[s.history.length - 1] ?? null;
}

/* ---------- Decks ---------- */

function shuffled(size: number): number[] {
  const cards = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

/** Take the next card. A pile is only reshuffled once every card has been used. */
function drawCard(s: GameState, deck: DeckName): number {
  let pile = s.decks[deck];
  if (!pile || pile.length === 0) {
    pile = shuffled(DECK_SIZE[deck]);
    const top = pile.length - 1;
    // Don't let a reshuffle deal the card that was just played.
    if (top > 0 && pile[top] === s.lastDrawn[deck]) [pile[0], pile[top]] = [pile[top], pile[0]];
    s.decks[deck] = pile;
  }
  const card = pile.pop() as number;
  s.lastDrawn[deck] = card;
  return card;
}

/* ---------- Transitions ---------- */

export function confirmAdult(s: GameState): void {
  s.adult = true;
}

/** Abandon the game and go back to the setup screen, keeping settings and the age confirmation. */
export function backToSetup(s: GameState): void {
  const { adult, settings } = s;
  Object.assign(s, createState(), { adult, settings });
}

/** Start a fresh game from the setup screen. */
export function newGame(s: GameState): void {
  backToSetup(s);
  beginTurn(s);
}

function beginTurn(s: GameState): void {
  s.turn = {
    wild: null, tier: null, card: null, options: null,
    duration: 0, left: 0, endsAt: null, shotUsed: false, swaps: 0, warned: false,
  };
  s.phase = 'pick';
  syncWild(s);
}

/** True when the Wild frequency setting calls for a Wild card on the current turn. */
function wildDue(s: GameState): boolean {
  const every = s.settings.wildEvery;
  return every > 0 && s.turnNo % every === 0;
}

/**
 * Make a turn that hasn't got going yet agree with the Wild setting: flip a
 * Wild card if one is due, or take back one that no longer is. Runs at the
 * start of every turn and again whenever the frequency is changed, so a
 * change made in Settings applies to the turn on screen, not just the next.
 */
function syncWild(s: GameState): void {
  const t = s.turn;
  if (!t) return;
  if (s.phase === 'pick' && t.wild == null && wildDue(s)) {
    t.wild = drawCard(s, 'wild');
    s.phase = 'wild';
  } else if (s.phase === 'wild' && !wildDue(s)) {
    t.wild = null;
    s.phase = 'pick';
  }
}

export function acknowledgeWild(s: GameState): void {
  if (s.phase !== 'wild' || !s.turn) return;
  if (wildFx(s) === 'enemyPick') {
    s.turn.options = Array.from({ length: ENEMY_PICK_OPTIONS }, () => drawCard(s, 'unhinged'));
    s.phase = 'enemyPick';
  } else {
    s.phase = 'pick';
  }
}

export function pickTier(s: GameState, tier: Tier): void {
  if (s.phase !== 'pick' || !s.turn || !Object.hasOwn(TIERS, tier)) return;
  s.turn.tier = tier;
  s.turn.card = drawCard(s, tier);
  s.phase = 'reveal';
}

export function pickOption(s: GameState, index: number): void {
  const options = s.turn?.options;
  if (s.phase !== 'enemyPick' || !s.turn || !options || options[index] == null) return;
  s.turn.tier = 'unhinged';
  s.turn.card = options[index];
  // The cards that weren't chosen stay out of the pile: they've been seen.
  s.turn.options = null;
  s.phase = 'reveal';
}

/** How many more times the drawer may skip or switch pile this turn. */
export function swapsLeft(s: GameState): number {
  return Math.max(0, MAX_SWAPS - (s.turn?.swaps ?? 0));
}

/** True while the drawer may still swap to a different pile. */
export function canSwitchTier(s: GameState): boolean {
  const fx = wildFx(s);
  // Under these Wild cards the other team made the choice, so it stands.
  return s.phase === 'reveal' && fx !== 'enemyPick' && fx !== 'poison';
}

/** Change of heart before the timer starts: trade the card for one from another pile. */
export function switchTier(s: GameState, tier: Tier): void {
  const t = s.turn;
  if (!t || !canSwitchTier(s) || !Object.hasOwn(TIERS, tier) || tier === t.tier) return;
  if (swapsLeft(s) === 0) return;
  t.swaps = (t.swaps ?? 0) + 1;
  t.tier = tier;
  t.card = drawCard(s, tier);
}

export function startTimer(s: GameState, now: number): void {
  if (s.phase !== 'reveal' || !s.turn) return;
  const ms = turnSeconds(s) * 1000;
  Object.assign(s.turn, { duration: ms, left: ms, endsAt: now + ms, warned: false });
  s.phase = 'draw';
}

export function pause(s: GameState, now: number): void {
  const t = s.turn;
  if (!t || t.endsAt == null) return;
  t.left = Math.max(0, t.endsAt - now);
  t.endsAt = null;
}

export function resume(s: GameState, now: number): void {
  const t = s.turn;
  if (s.phase !== 'draw' || !t || t.endsAt != null) return;
  t.endsAt = now + t.left;
}

/**
 * Swap the current card for a new one. A plain skip uses one of the turn's
 * limited swaps; `shot` spends the Drink or Draw swap instead, which is extra.
 */
export function swapCard(s: GameState, now: number, shot = false): void {
  const t = s.turn;
  if ((s.phase !== 'reveal' && s.phase !== 'draw') || !t || !t.tier) return;
  if (shot && (wildFx(s) !== 'drinkOrDraw' || t.shotUsed)) return;
  if (!shot && swapsLeft(s) === 0) return;
  pause(s, now); // give the drawer a moment to read the new card
  t.card = drawCard(s, t.tier);
  if (shot) t.shotUsed = true;
  else t.swaps = (t.swaps ?? 0) + 1;
}

/** The timer hit zero (or the drawer gave up): on to the steal. */
export function timeUp(s: GameState): void {
  if (s.phase !== 'draw' || !s.turn) return;
  s.turn.left = 0;
  s.turn.endsAt = null;
  s.phase = 'steal';
}

/**
 * Advance the clock. Returns what the caller should announce:
 * 'warn' once at ten seconds, 'timeup' when the turn ends.
 */
export function tick(s: GameState, now: number): 'warn' | 'timeup' | null {
  const t = s.turn;
  if (!isRunning(s) || !t) return null;
  const left = timeLeft(s, now);
  if (left <= 0) {
    timeUp(s);
    return 'timeup';
  }
  if (left <= WARN_AT_MS && !t.warned) {
    t.warned = true;
    return t.duration > WARN_AT_MS ? 'warn' : null;
  }
  return null;
}

/** Record how the turn ended. `winner` is who gets the points, if anyone. */
export function finish(s: GameState, outcome: Outcome, winner: TeamId | null, now: number): void {
  const t = s.turn;
  if (!t || !t.tier || t.card == null) return;
  if (outcome === 'stolen' ? s.phase !== 'steal' : s.phase !== 'draw' && s.phase !== 'steal') return;
  if ((outcome === 'nope') !== (winner == null)) return;

  pause(s, now);
  const snap: Snapshot = clone({
    phase: s.phase, turn: t, team: s.team, turnNo: s.turnNo,
    decks: s.decks, lastDrawn: s.lastDrawn,
  });
  const fx = wildFx(s);
  const points = pointsFor(s, outcome);
  if (winner != null) s.scores[winner] += points;
  const intended = fx === 'steal' ? s.team : guessers(s);

  s.history.push({
    turnNo: s.turnNo,
    team: s.team,
    wild: currentWild(s)?.name ?? null,
    fx,
    tier: t.tier,
    card: cardText(s),
    outcome,
    winner,
    points,
    scored: outcome === 'got' && winner === intended,
    snap,
  });
  // Only recent turns can be undone; older snapshots are dropped to keep storage small.
  for (const old of s.history.slice(0, -UNDO_DEPTH)) delete old.snap;
  s.phase = 'result';
}

export function nextTurn(s: GameState): void {
  if (s.phase !== 'result') return;
  const last = lastResult(s);
  const encore = !!last && last.turnNo === s.turnNo && last.fx === 'encore' && last.scored;
  s.turnNo += 1;
  if (!encore) s.team = otherTeam(s.team);
  beginTurn(s);
}

/** Take back the last result and return to the moment just before it was entered. */
export function undo(s: GameState): boolean {
  const entry = lastResult(s);
  if (!entry || !entry.snap) return false;
  s.history.pop();
  if (entry.winner != null) s.scores[entry.winner] -= entry.points;
  Object.assign(s, clone(entry.snap));
  if (s.turn) s.turn.endsAt = null; // always come back paused
  return true;
}
export function canUndo(s: GameState): boolean {
  return !!lastResult(s)?.snap;
}

/** Manual score correction from the scoreboard. */
export function adjustScore(s: GameState, team: TeamId, delta: number): void {
  s.scores[team] += delta;
}

/* ---------- Settings ---------- */

export type SettingField = 'name0' | 'name1' | 'target' | 'timer' | 'wildEvery';

/** Apply one raw form value, clamping it to something sensible. */
export function applySetting(s: GameState, field: SettingField, raw: string): void {
  const set = s.settings;
  const int = (key: keyof typeof LIMITS) => {
    const n = Number.parseInt(raw, 10);
    const { min, max, fallback } = LIMITS[key];
    return Number.isFinite(n) ? clamp(n, min, max) : fallback;
  };
  switch (field) {
    case 'name0': set.names[0] = raw.trim().slice(0, 18) || 'Team A'; break;
    case 'name1': set.names[1] = raw.trim().slice(0, 18) || 'Team B'; break;
    case 'target': set.target = int('target'); break;
    case 'timer': set.timer = int('timer'); break;
    case 'wildEvery': set.wildEvery = int('wildEvery'); syncWild(s); break;
  }
}

/* ---------- Restoring a saved game ---------- */

const PHASES: readonly Phase[] = ['setup', 'wild', 'pick', 'enemyPick', 'reveal', 'draw', 'steal', 'result'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isTeam = (v: unknown): v is TeamId => v === 0 || v === 1;
const isPair = (v: unknown, ok: (x: unknown) => boolean): boolean => Array.isArray(v) && v.length === 2 && v.every(ok);
const isIndex = (v: unknown, size: number) => isInt(v) && v >= 0 && v < size;

function restoreSettings(raw: unknown): Settings {
  const out = defaultSettings();
  if (!isObj(raw)) return out;
  const num = (key: keyof typeof LIMITS) =>
    isInt(raw[key]) ? clamp(raw[key] as number, LIMITS[key].min, LIMITS[key].max) : LIMITS[key].fallback;
  out.target = num('target');
  out.timer = num('timer');
  out.wildEvery = num('wildEvery');
  if (isPair(raw.names, (n) => typeof n === 'string' && n.trim() !== '')) out.names = raw.names as [string, string];
  return out;
}

function validTurn(raw: unknown, phase: Phase): raw is Turn {
  if (!isObj(raw)) return false;
  const { wild, tier, card, options, duration, left, endsAt } = raw;
  if (wild !== null && !isIndex(wild, DECK_SIZE.wild)) return false;
  if (tier !== null && !(typeof tier === 'string' && Object.hasOwn(TIERS, tier))) return false;
  if (card !== null && !(tier && isIndex(card, DECK_SIZE[tier as Tier]))) return false;
  if (options !== null && !(Array.isArray(options) && options.every((o) => isIndex(o, DECK_SIZE.unhinged)))) return false;
  if (typeof duration !== 'number' || typeof left !== 'number') return false;
  if (endsAt !== null && typeof endsAt !== 'number') return false;
  // Each phase needs the data its screen is going to show.
  if (phase === 'wild' && wild === null) return false;
  if (phase === 'enemyPick' && (!Array.isArray(options) || options.length !== ENEMY_PICK_OPTIONS)) return false;
  if ((phase === 'reveal' || phase === 'draw' || phase === 'steal') && card === null) return false;
  return true;
}

function validDecks(raw: unknown): raw is GameState['decks'] {
  return isObj(raw) && Object.entries(raw).every(([name, pile]) =>
    name in DECK_SIZE && Array.isArray(pile) && pile.every((c) => isIndex(c, DECK_SIZE[name as DeckName])));
}

/**
 * Turn whatever was in storage back into a game. Anything missing, out of
 * date or malformed falls back to a fresh game rather than a broken screen;
 * settings and the age confirmation are kept whenever they are readable.
 */
export function restore(raw: unknown): GameState {
  const state = createState();
  if (!isObj(raw) || raw.version !== 2) return state;
  state.adult = raw.adult === true;
  state.settings = restoreSettings(raw.settings);

  const phase = raw.phase as Phase;
  const usable =
    PHASES.includes(phase) &&
    isPair(raw.scores, isInt) &&
    isTeam(raw.team) &&
    isInt(raw.turnNo) && raw.turnNo >= 1 &&
    validDecks(raw.decks) &&
    isObj(raw.lastDrawn) &&
    Array.isArray(raw.history) && raw.history.every(isObj) &&
    (phase === 'setup' || validTurn(raw.turn, phase)) &&
    (phase !== 'result' || raw.history.length > 0);
  if (!usable) return state;

  return Object.assign(state, {
    phase,
    scores: raw.scores,
    team: raw.team,
    turnNo: raw.turnNo,
    decks: raw.decks,
    lastDrawn: raw.lastDrawn,
    history: raw.history,
    turn: phase === 'setup' ? null : raw.turn,
  });
}
