/**
 * Wires the game to the page: renders the current screen, turns taps into
 * game transitions, runs the clock and saves after every change.
 */
import type { Tier } from './cards.ts';
import * as game from './engine.ts';
import type { GameState, SettingField, TeamId } from './engine.ts';
import { celebrate, cues, keepAwake, unlockAudio } from './feedback.ts';
import type { Safe } from './html.ts';
import { clearGame, loadGame, saveGame } from './storage.ts';
import * as views from './views.ts';

const el = (id: string) => document.getElementById(id) as HTMLElement;
const boardEl = el('board');
const stageEl = el('stage');
const navEl = el('nav');
const dialogEl = el('dialog');
const gateEl = el('gate');

let state: GameState = loadGame();

/* ---------- Rendering ---------- */

let shownPhase: string | null = null;
/** Set when the card was just swapped, so the next render animates the new one in. */
let dealing = false;

function render(): void {
  try {
    boardEl.innerHTML = views.board(state).value;
    stageEl.innerHTML = views.stage(state).value;
    // Ease in when the screen changes, but not on every score tweak.
    stageEl.classList.toggle('is-entering', state.phase !== shownPhase);
    if (state.phase !== shownPhase) stageEl.scrollTop = 0;
    shownPhase = state.phase;
    // A skipped card is replaced with a little deal-in so the swap is obvious.
    if (dealing) stageEl.querySelector('.card, .secret, .wild.is-hero')?.classList.add('is-dealt');
    dealing = false;
    announceWin();
    navEl.hidden = state.phase === 'setup';
    gateEl.hidden = state.adult;
    if (!state.adult && !gateEl.firstChild) gateEl.innerHTML = views.ageGate().value;
    paintTimer();
    void keepAwake(game.isRunning(state));
  } catch (error) {
    console.error(error);
    stageEl.innerHTML = views.errorScreen().value;
  }
}

/** The result that last got confetti, so a win is only celebrated once. */
let celebrated = -1;

function announceWin(): void {
  if (!views.isOver(state)) { celebrated = -1; return; }
  if (celebrated === state.history.length) return;
  celebrated = state.history.length;
  celebrate();
  cues.win();
}

/** Save and redraw. Every change to the game goes through here. */
function commit(): void {
  saveGame(state);
  render();
}

/* ---------- Dialogs ---------- */

function openDialog(content: Safe): void {
  dialogEl.innerHTML = content.value;
  dialogEl.hidden = false;
  dialogEl.querySelector<HTMLElement>('[data-action="close"]')?.focus();
}
function closeDialog(): void {
  dialogEl.hidden = true;
  dialogEl.innerHTML = '';
}

/* ---------- Actions: one per `data-action` in views.ts ---------- */

const now = () => Date.now();
const teamOf = (button: HTMLElement) => (button.dataset.team === '1' ? 1 : 0) as TeamId;

/** The win has its own fanfare, so the ordinary score chime stays out of its way. */
const scoreCue = () => { if (!views.isOver(state)) cues.score(); };

const actions: Record<string, (button: HTMLElement) => void> = {
  confirmAdult: () => game.confirmAdult(state),
  start: () => game.newGame(state),
  newGame: () => { closeDialog(); game.backToSetup(state); },
  ackWild: () => game.acknowledgeWild(state),
  newWild: () => { game.redrawWild(state); dealing = true; },
  pick: (b) => game.pickTier(state, b.dataset.tier as Tier),
  option: (b) => game.pickOption(state, Number(b.dataset.index)),
  switchTier: (b) => { game.switchTier(state, b.dataset.tier as Tier); dealing = true; },
  startTimer: () => game.startTimer(state, now()),
  pause: () => (game.isRunning(state) ? game.pause(state, now()) : game.resume(state, now())),
  skip: () => { game.swapCard(state, now()); dealing = true; },
  giveUp: () => { game.pause(state, now()); game.timeUp(state); cues.end(); },
  got: (b) => { game.finish(state, 'got', teamOf(b), now()); scoreCue(); },
  stolen: () => { game.finish(state, 'stolen', game.stealers(state), now()); scoreCue(); },
  nope: () => game.finish(state, 'nope', null, now()),
  next: () => game.nextTurn(state),
  undo: () => { if (game.undo(state)) closeDialog(); },
  adjust: (b) => game.adjustScore(state, teamOf(b), Number(b.dataset.delta) || 0),
  history: () => openDialog(views.historyDialog(state)),
  rules: () => openDialog(views.rulesDialog(state)),
  settings: () => openDialog(views.settingsDialog(state)),
  close: closeDialog,
  reset: () => { clearGame(); game.backToSetup(state); },
};

const CONFIRM_WINDOW_MS = 2500;

/** Destructive buttons need a second tap: the first one swaps the label for a prompt. */
function needsSecondTap(button: HTMLElement): boolean {
  const prompt = button.dataset.confirm;
  if (!prompt || button.dataset.armed) return false;
  const label = button.textContent;
  button.dataset.armed = 'true';
  button.textContent = prompt;
  setTimeout(() => {
    if (!button.isConnected) return;
    delete button.dataset.armed;
    button.textContent = label;
  }, CONFIRM_WINDOW_MS);
  return true;
}

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const button = target.closest<HTMLElement>('[data-action]');
  if (!button) {
    if (target === dialogEl) closeDialog(); // tap outside the sheet
    return;
  }
  unlockAudio();
  if (needsSecondTap(button)) return;
  const run = actions[button.dataset.action ?? ''];
  if (!run) return;
  run(button);
  commit();
});

/* ---------- Settings ---------- */

function onSettingEdit(event: Event): void {
  const field = event.target as HTMLInputElement;
  const key = field.dataset?.setting as SettingField | undefined;
  if (!key) return;
  game.applySetting(state, key, field.value);
  saveGame(state);
  // During setup the form lives in the stage, so only the scoreboard is
  // redrawn and the field being typed in keeps focus. Mid-game the form is in
  // a dialog and the screen behind it is refreshed too.
  if (state.phase === 'setup') boardEl.innerHTML = views.board(state).value;
  else render();
}
// Some browsers only fire `change` for a <select>, so listen for both.
document.addEventListener('input', onSettingEdit);
document.addEventListener('change', onSettingEdit);

/* ---------- Hold to peek ---------- */

function peek(show: boolean): void {
  document.getElementById('secret')?.classList.toggle('is-shown', show);
}
const onSecret = (event: Event) => (event.target as HTMLElement).closest?.('#secret');

document.addEventListener('pointerdown', (event) => {
  const secret = onSecret(event);
  if (!secret) return;
  event.preventDefault();
  try { secret.setPointerCapture(event.pointerId); } catch { /* capture is optional */ }
  peek(true);
});
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => peek(false));
window.addEventListener('blur', () => peek(false));
document.addEventListener('contextmenu', (event) => { if (onSecret(event)) event.preventDefault(); });

// On a laptop, holding Space peeks too.
const isTyping = () => /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(document.activeElement?.tagName ?? '');
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !dialogEl.hidden) return closeDialog();
  if (event.code === 'Space' && dialogEl.hidden && document.getElementById('secret') && !isTyping()) {
    event.preventDefault();
    peek(true);
  }
});
document.addEventListener('keyup', (event) => { if (event.code === 'Space') peek(false); });

/* ---------- Clock ---------- */

const TICK_MS = 100;
const HOT_MS = 10_000;
let lastSecond = -1;

function paintTimer(): void {
  const value = document.getElementById('timer-value');
  const turn = state.turn;
  if (!value || !turn) return;
  const left = game.timeLeft(state, now());
  const seconds = String(Math.ceil(left / 1000));
  if (value.textContent !== seconds) value.textContent = seconds;
  el('timer-fill').style.width = `${turn.duration ? (left / turn.duration) * 100 : 0}%`;
  el('timer').classList.toggle('is-hot', left <= HOT_MS);
}

setInterval(() => {
  if (!game.isRunning(state)) return;
  const event = game.tick(state, now());
  if (event === 'timeup') { cues.end(); commit(); return; }
  if (event === 'warn') { cues.warn(); saveGame(state); }
  paintTimer();
  const second = Math.ceil(game.timeLeft(state, now()) / 1000);
  if (second <= 3 && second !== lastSecond) cues.tick();
  lastSecond = second;
}, TICK_MS);

// The wake lock is dropped when the tab is hidden; take it back on return.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void keepAwake(game.isRunning(state));
});

/* ---------- Start ---------- */

game.tick(state, now()); // the timer may have run out while the page was closed
commit();
