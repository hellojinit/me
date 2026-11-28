import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, WILD, type WildFx } from './cards.ts';
import * as g from './engine.ts';

const NOW = 1_000_000;
const wildIndex = (fx: WildFx) => WILD.findIndex((w) => w.fx === fx);

/** A game sitting on the pile-choice screen, optionally with a Wild card in play. */
function game(fx?: WildFx, settings: Partial<g.Settings> = {}): g.GameState {
  const s = g.createState();
  Object.assign(s.settings, { wildEvery: 0 }, settings);
  g.newGame(s);
  if (fx) {
    s.turn!.wild = wildIndex(fx);
    s.phase = 'wild';
    g.acknowledgeWild(s);
  }
  return s;
}
/** Play from the pile choice through to a running timer. */
function toDrawing(s: g.GameState, tier: 'regular' | 'spicy' | 'unhinged' = 'spicy'): g.GameState {
  if (s.phase === 'enemyPick') g.pickOption(s, 0);
  else g.pickTier(s, tier);
  g.startTimer(s, NOW);
  return s;
}

beforeEach(() => g.setRandom(Math.random));

test('card lists match the spec', () => {
  assert.equal(TIERS.regular.cards.length, 80);
  assert.equal(TIERS.regular.points, 2);
  assert.equal(TIERS.spicy.cards.length, 80);
  assert.equal(TIERS.unhinged.cards.length, 80);
  assert.equal(WILD.length, 32);
  for (const list of [TIERS.regular.cards, TIERS.spicy.cards, TIERS.unhinged.cards, WILD.map((w) => w.name)]) {
    assert.equal(new Set(list).size, list.length, 'no duplicate cards');
  }
});

test('a pile never repeats a card until it runs out, then reshuffles without an instant repeat', () => {
  const s = game();
  const seen: string[] = [];
  for (let i = 0; i < 161; i++) {
    g.pickTier(s, 'spicy');
    seen.push(g.cardText(s));
    g.startTimer(s, NOW);
    g.finish(s, 'nope', null, NOW);
    g.nextTurn(s);
  }
  assert.equal(new Set(seen.slice(0, 80)).size, 80);
  assert.equal(new Set(seen.slice(80, 160)).size, 80);
  assert.notEqual(seen[79], seen[80]);
  assert.notEqual(seen[159], seen[160]);
});

test('teams alternate and a Wild card is flipped every Nth turn', () => {
  const s = game(undefined, { wildEvery: 3 });
  const log: string[] = [];
  for (let i = 0; i < 6; i++) {
    log.push(`${s.team}${s.phase === 'wild' ? 'W' : ''}`);
    g.acknowledgeWild(s);
    toDrawing(s);
    g.finish(s, 'nope', null, NOW);
    g.nextTurn(s);
  }
  // Encore may hand a team a second turn only when it scores; nobody scored here.
  assert.deepEqual(log, ['0', '1', '0W', '1', '0', '1W']);
});

test('guessing the card scores the tier points', () => {
  const spicy = toDrawing(game(), 'spicy');
  g.finish(spicy, 'got', 0, NOW);
  assert.deepEqual(spicy.scores, [2, 0]);

  const unhinged = toDrawing(game(), 'unhinged');
  g.finish(unhinged, 'got', 0, NOW);
  assert.deepEqual(unhinged.scores, [3, 0]);
});

test('when time runs out the other team can steal for one point', () => {
  const s = toDrawing(game());
  assert.equal(g.tick(s, NOW + 59_000), 'warn');
  assert.equal(g.tick(s, NOW + 59_500), null, 'warns only once');
  assert.equal(g.tick(s, NOW + 60_000), 'timeup');
  assert.equal(s.phase, 'steal');
  assert.equal(g.stealers(s), 1);
  g.finish(s, 'stolen', g.stealers(s), NOW);
  assert.deepEqual(s.scores, [0, 1]);
});

test('the drawer can switch piles before the timer starts, but not after', () => {
  const s = game();
  g.pickTier(s, 'spicy');
  g.switchTier(s, 'unhinged');
  assert.equal(s.turn!.tier, 'unhinged');
  assert.ok(TIERS.unhinged.cards.includes(g.cardText(s)));
  g.switchTier(s, 'regular');
  assert.equal(s.turn!.tier, 'regular');
  assert.equal(s.decks.spicy!.length, 79, 'the card given up is not dealt again');

  g.startTimer(s, NOW);
  g.switchTier(s, 'spicy');
  assert.equal(s.turn!.tier, 'regular');
  g.finish(s, 'got', 0, NOW);
  assert.deepEqual(s.scores, [2, 0], 'scores the pile that was finally drawn from');
});

test('piles chosen by the other team cannot be switched', () => {
  const poison = game('poison');
  g.pickTier(poison, 'unhinged');
  assert.equal(g.canSwitchTier(poison), false);
  g.switchTier(poison, 'regular');
  assert.equal(poison.turn!.tier, 'unhinged');

  const enemy = game('enemyPick');
  g.pickOption(enemy, 0);
  assert.equal(g.canSwitchTier(enemy), false);
});

test('a last-second guess can still be awarded after time runs out', () => {
  const s = toDrawing(game(), 'unhinged');
  g.timeUp(s);
  g.finish(s, 'got', g.guessers(s), NOW);
  assert.deepEqual(s.scores, [3, 0]);
  assert.equal(g.lastResult(s)!.scored, true);
});

test('a steal cannot be recorded while the timer is still running', () => {
  const s = toDrawing(game());
  g.finish(s, 'stolen', 1, NOW);
  assert.equal(s.phase, 'draw');
  assert.deepEqual(s.scores, [0, 0]);
});

test('Speed Round shortens the timer to 20 seconds', () => {
  const s = toDrawing(game('speed'));
  assert.equal(g.timeLeft(s, NOW), 20_000);
});

test('Double Down doubles card points and steals', () => {
  const got = toDrawing(game('double'), 'unhinged');
  g.finish(got, 'got', 0, NOW);
  assert.deepEqual(got.scores, [6, 0]);

  const stolen = toDrawing(game('double'));
  g.timeUp(stolen);
  g.finish(stolen, 'stolen', 1, NOW);
  assert.deepEqual(stolen.scores, [0, 2]);
});

test('Lefty Loosey adds a bonus point, but not to a steal', () => {
  const got = toDrawing(game('lefty'));
  g.finish(got, 'got', 0, NOW);
  assert.deepEqual(got.scores, [3, 0]);

  const stolen = toDrawing(game('lefty'));
  g.timeUp(stolen);
  g.finish(stolen, 'stolen', 1, NOW);
  assert.deepEqual(stolen.scores, [0, 1]);
});

test('Steal! lets either team take the points', () => {
  const s = toDrawing(game('steal'), 'unhinged');
  g.finish(s, 'got', 1, NOW);
  assert.deepEqual(s.scores, [0, 3]);
  assert.equal(g.lastResult(s)!.scored, false, 'the drawing team did not score');
});

test('Traitor sends the points to the other team and flips who steals', () => {
  const s = toDrawing(game('traitor'));
  assert.equal(g.guessers(s), 1);
  assert.equal(g.stealers(s), 0);
  g.finish(s, 'got', g.guessers(s), NOW);
  assert.deepEqual(s.scores, [0, 2]);
});

test('Enemy Pick offers four Unhinged cards and all four leave the pile', () => {
  const s = game('enemyPick');
  assert.equal(s.phase, 'enemyPick');
  const options = [...s.turn!.options!];
  assert.equal(new Set(options).size, 4);
  g.pickOption(s, 1);
  assert.equal(s.turn!.tier, 'unhinged');
  assert.equal(s.turn!.card, options[1]);
  assert.equal(s.decks.unhinged!.length, 76);
  for (const card of options) assert.ok(!s.decks.unhinged!.includes(card));
});

test('Wild cards on every turn start with the very first turn', () => {
  const s = g.createState();
  g.applySetting(s, 'wildEvery', '1');
  g.newGame(s);
  assert.equal(s.turnNo, 1);
  assert.equal(s.phase, 'wild');
});

test('changing the Wild frequency applies to the turn on screen', () => {
  const s = game(); // Wild cards off, waiting on the pile choice
  g.applySetting(s, 'wildEvery', '1');
  assert.equal(s.phase, 'wild');
  assert.notEqual(s.turn!.wild, null);
  g.applySetting(s, 'wildEvery', '0');
  assert.equal(s.phase, 'pick');
  assert.equal(s.turn!.wild, null);

  // Once a card is in play the turn is left alone.
  g.pickTier(s, 'spicy');
  g.applySetting(s, 'wildEvery', '1');
  assert.equal(s.phase, 'reveal');
  assert.equal(s.turn!.wild, null);
});

test('Encore gives the same team another turn only if it scored', () => {
  const scored = toDrawing(game('encore'));
  g.finish(scored, 'got', 0, NOW);
  g.nextTurn(scored);
  assert.equal(scored.team, 0);
  assert.equal(scored.turnNo, 2);

  const missed = toDrawing(game('encore'));
  g.finish(missed, 'nope', null, NOW);
  g.nextTurn(missed);
  assert.equal(missed.team, 1);
});

test('Drink or Draw allows exactly one shot swap, and only with that Wild card', () => {
  const s = game('drinkOrDraw');
  g.pickTier(s, 'spicy');
  const first = s.turn!.card;
  g.swapCard(s, NOW, true);
  assert.notEqual(s.turn!.card, first);
  const second = s.turn!.card;
  g.swapCard(s, NOW, true);
  assert.equal(s.turn!.card, second, 'second shot is ignored');

  const plain = game();
  g.pickTier(plain, 'spicy');
  const card = plain.turn!.card;
  g.swapCard(plain, NOW, true);
  assert.equal(plain.turn!.card, card);
});

test('a turn allows five swaps in total across skips and pile switches', () => {
  const s = game();
  g.pickTier(s, 'spicy');
  const seen = new Set([g.cardText(s)]);
  g.swapCard(s, NOW);
  g.switchTier(s, 'unhinged');
  g.swapCard(s, NOW);
  g.switchTier(s, 'regular');
  seen.add(g.cardText(s));
  assert.equal(g.swapsLeft(s), 1);
  g.startTimer(s, NOW);
  g.swapCard(s, NOW); // the limit carries over to the timer screen
  assert.equal(g.swapsLeft(s), 0);
  const last = g.cardText(s);
  g.swapCard(s, NOW);
  assert.equal(g.cardText(s), last, 'the sixth card has to be played');

  const fresh = game();
  g.pickTier(fresh, 'spicy');
  for (let i = 0; i < 5; i++) g.swapCard(fresh, NOW);
  const tier = fresh.turn!.tier;
  g.switchTier(fresh, 'unhinged');
  assert.equal(fresh.turn!.tier, tier, 'switching pile is blocked too');

  g.finish(s, 'nope', null, NOW);
  g.nextTurn(s);
  assert.equal(g.swapsLeft(s), 5, 'every turn starts with a full allowance');
});

test('the Drink or Draw shot does not use up a skip', () => {
  const s = game('drinkOrDraw');
  g.pickTier(s, 'spicy');
  g.swapCard(s, NOW, true);
  assert.equal(g.swapsLeft(s), 5);
});

test('skipping a card mid-turn pauses the timer', () => {
  const s = toDrawing(game());
  g.swapCard(s, NOW + 5_000);
  assert.equal(g.isRunning(s), false);
  assert.equal(g.timeLeft(s, NOW + 30_000), 55_000);
});

test('pause and resume keep the remaining time', () => {
  const s = toDrawing(game());
  g.pause(s, NOW + 10_000);
  assert.equal(g.timeLeft(s, NOW + 99_000), 50_000);
  g.resume(s, NOW + 99_000);
  assert.equal(g.timeLeft(s, NOW + 100_000), 49_000);
});

test('undo restores the score and returns to the paused turn with the same card', () => {
  const s = toDrawing(game());
  const card = g.cardText(s);
  g.finish(s, 'got', 0, NOW + 20_000);
  g.nextTurn(s);
  g.pickTier(s, 'unhinged'); // already into the next turn
  assert.equal(g.undo(s), true);
  assert.deepEqual(s.scores, [0, 0]);
  assert.equal(s.phase, 'draw');
  assert.equal(s.team, 0);
  assert.equal(s.turnNo, 1);
  assert.equal(g.cardText(s), card);
  assert.equal(g.isRunning(s), false);
  assert.equal(g.timeLeft(s, NOW + 90_000), 40_000);
  assert.equal(s.history.length, 0);
  assert.equal(g.undo(s), false, 'nothing left to undo');
});

test('undo leaves manual score corrections alone', () => {
  const s = toDrawing(game());
  g.finish(s, 'got', 0, NOW);
  g.adjustScore(s, 1, 4);
  g.undo(s);
  assert.deepEqual(s.scores, [0, 4]);
});

test('going back to setup clears the game but keeps the settings', () => {
  const s = toDrawing(game(undefined, { target: 40, names: ['Reds', 'Blues'] }));
  s.adult = true;
  g.finish(s, 'got', 0, NOW);
  g.backToSetup(s);
  assert.equal(s.phase, 'setup');
  assert.deepEqual(s.scores, [0, 0]);
  assert.equal(s.history.length, 0);
  assert.equal(s.turn, null);
  assert.equal(s.adult, true);
  assert.equal(s.settings.target, 40);
  assert.deepEqual(s.settings.names, ['Reds', 'Blues']);
});

test('the leader is the team at or past the target and ahead', () => {
  const s = game(undefined, { target: 5 });
  s.scores = [4, 3];
  assert.equal(g.leader(s), null);
  s.scores = [4, 6];
  assert.equal(g.leader(s), 1);
  s.scores = [6, 6];
  assert.equal(g.leader(s), null);
});

test('actions that do not belong to the current phase are ignored', () => {
  const s = game();
  const before = JSON.stringify(s);
  g.startTimer(s, NOW);
  g.finish(s, 'got', 0, NOW);
  g.nextTurn(s);
  g.pickOption(s, 0);
  g.timeUp(s);
  g.acknowledgeWild(s);
  assert.equal(JSON.stringify(s), before);
});

test('settings are clamped to sensible values', () => {
  const s = g.createState();
  g.applySetting(s, 'target', '-4');
  g.applySetting(s, 'timer', '99999');
  g.applySetting(s, 'wildEvery', 'abc');
  g.applySetting(s, 'name0', '   ');
  assert.equal(s.settings.target, 1);
  assert.equal(s.settings.timer, 600);
  assert.equal(s.settings.wildEvery, 3);
  assert.equal(s.settings.names[0], 'Team A');
});

test('a saved game survives a round trip through storage', () => {
  const s = toDrawing(game('double', { names: ['Reds', 'Blues'] }));
  s.adult = true;
  const restored = g.restore(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(restored, s);
});

test('unreadable or corrupt saves fall back to a fresh game', () => {
  const fresh = g.createState();
  for (const junk of [null, 'nope', 42, [], {}, { version: 1 }]) {
    assert.deepEqual(g.restore(junk), fresh);
  }
  const s = toDrawing(game(undefined, { target: 40 }));
  s.adult = true;
  const broken = JSON.parse(JSON.stringify(s));
  broken.turn.card = 9999;
  const restored = g.restore(broken);
  assert.equal(restored.phase, 'setup');
  assert.equal(restored.adult, true, 'keeps the age confirmation');
  assert.equal(restored.settings.target, 40, 'keeps readable settings');

  const noTurn = JSON.parse(JSON.stringify(s));
  noTurn.turn = null;
  assert.equal(g.restore(noTurn).phase, 'setup');
});
