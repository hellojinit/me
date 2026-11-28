/**
 * Screens. Each function takes the game state and returns markup; none of
 * them touch the DOM or change the game. Buttons carry a `data-action` that
 * app.ts maps to a game transition.
 */
import { TIERS, TIER_ORDER, type Tier } from './cards.ts';
import {
  canSwitchTier, canUndo, cardsLeft, cardText, currentWild, guessers, isRunning, lastResult, leader,
  MAX_SWAPS, otherTeam, pointsFor, stealers, swapsLeft, turnSeconds, wildFx, LIMITS,
  type GameState, type HistoryEntry, type Phase, type TeamId,
} from './engine.ts';
import { html, type Safe } from './html.ts';

const GAME_NAME = 'Louvre After Dark';

const team = (s: GameState, id: TeamId) => s.settings.names[id];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** True while the finale is on screen: a result that took a team to the target. */
export const isOver = (s: GameState) => s.phase === 'result' && leader(s) != null;

/* ---------- Scoreboard ---------- */

export function board(s: GameState): Safe {
  const playing = s.phase !== 'setup';
  const over = isOver(s);
  const side = (id: TeamId) => {
    const status = over ? (leader(s) === id ? 'is-winner' : '') : playing && s.team === id ? 'is-up' : '';
    const progress = Math.min(1, Math.max(0, s.scores[id] / s.settings.target)) * 100;
    return html`
      <section class="team ${id === 1 ? 'is-right' : ''} ${status}">
        <div class="team-info">
          <div class="team-name">${team(s, id)}</div>
          <div class="stepper">
            <button class="step" data-action="adjust" data-team="${id}" data-delta="-1" aria-label="${team(s, id)}: take away a point">−</button>
            <button class="step" data-action="adjust" data-team="${id}" data-delta="1" aria-label="${team(s, id)}: add a point">+</button>
          </div>
        </div>
        <div class="team-score" aria-live="polite">${s.scores[id]}</div>
        <div class="team-progress"><i style="width:${progress.toFixed(1)}%"></i></div>
      </section>`;
  };
  return html`${side(0)}
    <div class="board-mid">
      <span>First to</span>
      <strong>${s.settings.target}</strong>
      ${playing && html`<span>Turn ${s.turnNo}</span>`}
    </div>
    ${side(1)}`;
}

/* ---------- Shared pieces ---------- */

/** The Wild card in play. `hero` is the full-size version shown when it is first flipped. */
function wildCard(s: GameState, hero = false): Safe | null {
  const wild = currentWild(s);
  return wild && html`
    <article class="wild ${hero ? 'is-hero' : ''}">
      <span class="label">Wild card</span>
      <h2 class="wild-name">${wild.name}</h2>
      <p class="wild-rule">${wild.rule}</p>
    </article>`;
}

/** The same card face down while the timer runs: hold to peek. */
function secretCard(s: GameState): Safe {
  const tier = s.turn!.tier as Tier;
  return html`
    <div class="secret ${tier}" id="secret" tabindex="0" role="button" aria-label="Hold to peek at the card">
      <span class="label"><i class="dot"></i>${TIERS[tier].label} · ${plural(TIERS[tier].points, 'point')}</span>
      <span class="secret-hint">Hold to peek<small>Drawer's eyes only</small></span>
      <span class="card-text">${cardText(s)}</span>
    </div>`;
}

/** The drawer's card face up, for the moment they are choosing whether to keep it. */
function openCard(s: GameState): Safe {
  const tier = s.turn!.tier as Tier;
  return html`
    <div class="card ${tier}">
      <span class="label">${TIERS[tier].label} · ${plural(TIERS[tier].points, 'point')}</span>
      <span class="card-text">${cardText(s)}</span>
    </div>`;
}

/** "Skip card", then a running count once the first swap has been used. */
function skipLabel(s: GameState): string {
  const left = swapsLeft(s);
  if (left === MAX_SWAPS) return 'Skip card';
  return left === 0 ? 'No skips left' : `Skip card · ${left} left`;
}

function swapButtons(s: GameState): Safe {
  const shot = wildFx(s) === 'drinkOrDraw' && !s.turn!.shotUsed;
  return html`
    <button class="btn" data-action="skip" ${swapsLeft(s) === 0 ? 'disabled' : ''}>${skipLabel(s)}</button>
    ${shot && html`<button class="btn" data-action="shot">Take a shot, new card</button>`}`;
}

export function settingsForm(s: GameState): Safe {
  const { names, target, timer, wildEvery } = s.settings;
  const frequencies = ['Off', 'Every turn', 'Every 2nd turn', 'Every 3rd turn', 'Every 4th turn', 'Every 5th turn', 'Every 6th turn'];
  return html`
    <div class="form">
      <div class="form-row">
        <label>Team 1<input data-setting="name0" maxlength="18" value="${names[0]}" autocomplete="off"></label>
        <label>Team 2<input data-setting="name1" maxlength="18" value="${names[1]}" autocomplete="off"></label>
      </div>
      <div class="form-row">
        <label>Play to<input data-setting="target" type="number" inputmode="numeric" min="${LIMITS.target.min}" max="${LIMITS.target.max}" value="${target}"></label>
        <label>Seconds per turn<input data-setting="timer" type="number" inputmode="numeric" min="${LIMITS.timer.min}" max="${LIMITS.timer.max}" step="5" value="${timer}"></label>
      </div>
      <label>Wild cards<select data-setting="wildEvery">
        ${frequencies.map((label, n) => html`<option value="${n}" ${n === wildEvery ? 'selected' : ''}>${label}</option>`)}
      </select></label>
    </div>`;
}

/* ---------- One screen per phase ---------- */

const screens: Record<Phase, (s: GameState) => Safe> = {
  setup: (s) => html`
    <div class="view">
      <header class="masthead">
        <h1 class="title">${GAME_NAME}</h1>
        <p class="lede">Two teams, one iPad, no dignity.</p>
      </header>
      ${settingsForm(s)}
      <button class="btn primary large" data-action="start">Start game</button>
    </div>`,

  wild: (s) => html`
    <div class="view split">
      <div class="col wide">${wildCard(s, true)}</div>
      <div class="col">
        <p class="kicker">${team(s, s.team)} is drawing. This turn only.</p>
        <button class="btn primary large" data-action="ackWild">Got it</button>
      </div>
    </div>`,

  pick: (s) => {
    const poison = wildFx(s) === 'poison';
    const pile = (tier: Tier) => html`
      <button class="pile ${tier}" data-action="pick" data-tier="${tier}">
        <span class="pile-name">${TIERS[tier].label}</span>
        <span class="pile-meta">${plural(TIERS[tier].points, 'point')} · ${cardsLeft(s, tier)} left</span>
      </button>`;
    return html`
      <div class="view">
        <header class="masthead">
          <p class="kicker">${team(s, s.team)} is drawing</p>
          <h2 class="heading">${poison ? `${team(s, otherTeam(s.team))}, choose their pile` : 'Pick a pile'}</h2>
        </header>
        <div class="piles">${TIER_ORDER.map(pile)}</div>
      </div>`;
  },

  enemyPick: (s) => html`
    <div class="view">
      <header class="masthead">
        <p class="kicker">${team(s, s.team)}, look away</p>
        <h2 class="heading">${team(s, otherTeam(s.team))}, choose their card</h2>
      </header>
      <div class="options">
        ${s.turn!.options!.map((card, i) => html`
          <button class="option unhinged" data-action="option" data-index="${i}">${TIERS.unhinged.cards[card]}</button>`)}
      </div>
    </div>`,

  reveal: (s) => html`
    <div class="view split">
      <div class="col">
        <p class="kicker">${team(s, s.team)}'s drawer, this is your card</p>
        ${openCard(s)}
      </div>
      <div class="col">
        <button class="btn primary large" data-action="startTimer">Start ${turnSeconds(s)}s timer</button>
        <div class="btn-row">${swapButtons(s)}</div>
        ${canSwitchTier(s) && html`
          <div class="btn-row">
            ${TIER_ORDER.filter((tier) => tier !== s.turn!.tier).map((tier) => html`
              <button class="btn switch ${tier}" data-action="switchTier" data-tier="${tier}" ${swapsLeft(s) === 0 ? 'disabled' : ''}><i class="dot"></i>Switch to ${TIERS[tier].label}</button>`)}
          </div>`}
      </div>
    </div>`,

  draw: (s) => {
    const paused = !isRunning(s);
    const anyone = wildFx(s) === 'steal';
    const who = anyone ? 'Everyone guesses'
      : guessers(s) === s.team ? `${team(s, s.team)} draws and guesses`
      : `${team(s, s.team)} draws, ${team(s, guessers(s))} guesses`;
    return html`
      <div class="view split">
        <div class="col">
          <p class="kicker center">${who}</p>
          <div class="timer ${paused ? 'is-paused' : ''}" id="timer">
            <div class="timer-value" id="timer-value" role="timer">0</div>
            <div class="timer-track"><div class="timer-fill" id="timer-fill"></div></div>
          </div>
        </div>
        <div class="col">
          ${secretCard(s)}
          ${anyone
            ? html`<div class="btn-row">
                <button class="btn primary large" data-action="got" data-team="0">${team(s, 0)} got it</button>
                <button class="btn primary large" data-action="got" data-team="1">${team(s, 1)} got it</button>
              </div>`
            : html`<button class="btn primary large" data-action="got" data-team="${guessers(s)}">Got it</button>`}
          <div class="btn-row">
            <button class="btn" data-action="pause">${paused ? 'Resume' : 'Pause'}</button>
            ${swapButtons(s)}
            <button class="btn" data-action="giveUp" data-confirm="End the turn?">Give up</button>
          </div>
        </div>
      </div>`;
  },

  steal: (s) => {
    const anyone = wildFx(s) === 'steal';
    return html`
      <div class="view split">
        <header class="col masthead">
          <p class="kicker alert">Time's up</p>
          ${anyone
            ? html`<h2 class="heading">Did anyone get it at the buzzer?</h2>`
            : html`<h2 class="heading">${team(s, stealers(s))} gets one steal guess</h2>
                   <p class="lede">Worth ${plural(pointsFor(s, 'stolen'), 'point')}. One guess only.</p>`}
        </header>
        <div class="col">
          ${anyone
            ? html`<div class="btn-row">
                <button class="btn primary large" data-action="got" data-team="0">${team(s, 0)}</button>
                <button class="btn primary large" data-action="got" data-team="1">${team(s, 1)}</button>
              </div>
              <button class="btn large" data-action="nope">Nobody</button>`
            : html`<div class="btn-row">
                <button class="btn primary large" data-action="stolen">Stolen</button>
                <button class="btn large" data-action="nope">Nope</button>
              </div>
              <button class="btn" data-action="got" data-team="${guessers(s)}">${team(s, guessers(s))} got it at the buzzer</button>`}
        </div>
      </div>`;
  },

  result: (s) => {
    const entry = lastResult(s);
    if (!entry) return screens.pick(s);
    if (leader(s) != null) return gameOver(s, entry);
    return html`
      <div class="view split">
        <div class="col">
          <header class="masthead">
            <h2 class="heading">${resultHeadline(s, entry)}</h2>
          </header>
          <div class="card ${entry.tier}">
            <span class="label">${TIERS[entry.tier].label} · the card was</span>
            <span class="card-text">${entry.card}</span>
          </div>
        </div>
        <div class="col">
          ${resultNotes(s, entry).map((note) => html`<p class="note"><span class="label">${entry.wild}</span>${note}</p>`)}
          <button class="btn primary large" data-action="next">Next turn</button>
          ${canUndo(s) && html`<button class="btn quiet" data-action="undo" data-confirm="Undo this result?">Undo</button>`}
        </div>
      </div>`;
  },
};

/** The game has been won: the result screen becomes a finale. */
function gameOver(s: GameState, entry: HistoryEntry): Safe {
  const winner = leader(s) as TeamId;
  const side = (id: TeamId) => html`
    <div class="final-side ${id === winner ? 'is-winner' : ''}">
      <span class="final-score">${s.scores[id]}</span>
      <span class="final-name">${team(s, id)}</span>
    </div>`;
  return html`
    <div class="view gameover">
      <header class="masthead">
        <p class="label">Game over</p>
        <h1 class="title">${team(s, winner)} wins</h1>
      </header>
      <div class="final">${side(0)}<span class="final-dash">–</span>${side(1)}</div>
      <p class="muted">Winning card: ${entry.card}. ${plural(s.history.length, 'turn')} played.</p>
      <div class="gameover-actions">
        <button class="btn primary large" data-action="newGame">Play again</button>
        <div class="btn-row">
          <button class="btn" data-action="next">Keep playing</button>
          ${canUndo(s) && html`<button class="btn" data-action="undo" data-confirm="Undo this result?">Undo</button>`}
        </div>
      </div>
    </div>`;
}

function resultHeadline(s: GameState, e: HistoryEntry): string {
  if (e.winner == null) return 'Nobody scores';
  const gain = `${team(s, e.winner)} +${e.points}`;
  return e.outcome === 'stolen' ? `Stolen. ${gain}` : gain;
}

/** Reminders about what the Wild card means now that the turn is over. */
function resultNotes(s: GameState, e: HistoryEntry): string[] {
  const us = team(s, e.team);
  const them = team(s, otherTeam(e.team));
  const failed = !e.scored;
  switch (e.fx) {
    case 'lefty': return e.scored ? ['Includes the +1 bonus.'] : [];
    case 'double': return e.winner != null ? ['Points doubled.'] : [];
    case 'traitor': return e.outcome === 'got' ? [`The points go to ${them}.`] : [];
    case 'encore': return e.scored ? [`${us} goes again right away.`] : [];
    case 'stripTax': return failed ? ['The drawer loses one item. Shoe, sock, hat, or dignity.'] : [];
    case 'truthOrDare': return failed ? [`${them} gives the drawer a truth or a dare.`] : [];
    case 'shotClock': return failed ? ['The drawer takes a shot. A sip is fine.'] : [];
    case 'hostage': return [`${us} steals one player from ${them} for the next round.`];
    case 'dealersChoice': return [`${us} invents one rule for ${them}'s next turn.`];
    case 'whisper': return ['If anyone raised their voice, take a point off with the − button.'];
    default: return [];
  }
}

/** Phases where the Wild card stays pinned to the top of the screen. */
const WILD_PINNED: readonly Phase[] = ['pick', 'enemyPick', 'reveal', 'draw', 'steal'];

export function stage(s: GameState): Safe {
  return html`
    <div class="screen">
      ${WILD_PINNED.includes(s.phase) && wildCard(s)}
      ${screens[s.phase](s)}
    </div>`;
}

/* ---------- Age gate, dialogs, error screen ---------- */

export function ageGate(): Safe {
  return html`
    <div class="screen">
      <div class="view split">
        <header class="col masthead">
          <p class="kicker alert">Adults only · 18+</p>
          <h1 class="title">${GAME_NAME}</h1>
        </header>
        <div class="col">
          <p class="lede">A drawing game for grown-ups. The cards are crude and explicit. If that isn't for you, or you're under 18, this is your exit.</p>
          <button class="btn primary large" data-action="confirmAdult">I'm 18+</button>
          <a class="exit" href="/">Leave</a>
        </div>
      </div>
    </div>`;
}

function dialog(title: string, body: Safe): Safe {
  return html`
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${title}">
      <header class="sheet-head">
        <h2 class="sheet-title">${title}</h2>
        <button class="btn quiet" data-action="close">Close</button>
      </header>
      ${body}
    </div>`;
}

export function historyDialog(s: GameState): Safe {
  const outcome = (e: HistoryEntry) =>
    e.winner == null ? 'Nobody scored'
    : `${e.outcome === 'stolen' ? 'Stolen by ' : ''}${team(s, e.winner)} +${e.points}`;
  const rows = [...s.history].reverse().map((e) => html`
    <li class="${e.tier}">
      <span class="log-meta">Turn ${e.turnNo} · ${team(s, e.team)}${e.wild && ` · ${e.wild}`}</span>
      <span class="log-card"><i class="dot"></i>${e.card}</span>
      <span class="log-meta">${outcome(e)}</span>
    </li>`);
  return dialog('History', s.history.length
    ? html`${canUndo(s) && html`<button class="btn" data-action="undo" data-confirm="Tap again to undo">Undo last turn</button>`}
           <ol class="log">${rows}</ol>`
    : html`<p class="muted">No turns played yet.</p>`);
}

export function rulesDialog(s: GameState): Safe {
  return dialog('Rules', html`
    <ol class="rules">
      <li>Teams take turns. Each team rotates who draws.</li>
      <li>The drawer picks a pile: Regular and Spicy are worth 2 points, Unhinged is worth 3.</li>
      <li>Only the drawer sees the card. Hold it to peek, then start the timer.</li>
      <li>If the team guesses it in time, they score the card's points.</li>
      <li>If time runs out, the other team gets one steal guess for 1 point.</li>
      <li>Wild cards change the rules for a single turn.</li>
      <li>First team to ${s.settings.target} wins.</li>
    </ol>`);
}

export function settingsDialog(s: GameState): Safe {
  return dialog('Settings', html`
    ${settingsForm(s)}
    <p class="muted">Changes save as you go. A new timer length applies from the next turn.</p>
    <button class="btn primary" data-action="close">Done</button>`);
}

export function errorScreen(): Safe {
  return html`
    <div class="screen">
      <div class="view">
        <h2 class="heading">Something went wrong</h2>
        <p class="lede">The game hit an error it couldn't recover from. Your settings are safe; the current game needs a restart.</p>
        <button class="btn primary large" data-action="reset">Restart the game</button>
      </div>
    </div>`;
}
