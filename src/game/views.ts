/**
 * Screens. Each function takes the game state and returns markup; none of
 * them touch the DOM or change the game. Buttons carry a `data-action` that
 * app.ts maps to a game transition.
 */
import { TIERS, type Tier } from './cards.ts';
import {
  canUndo, cardsLeft, cardText, currentWild, drawerName, guessers, isRunning, lastResult, leader,
  otherTeam, pointsFor, stealers, turnSeconds, wildFx, LIMITS,
  type GameState, type HistoryEntry, type Phase, type TeamId,
} from './engine.ts';
import { html, type Safe } from './html.ts';

const team = (s: GameState, id: TeamId) => s.settings.names[id];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Maya (Team A)" when rosters are filled in, otherwise just the team. */
function drawerLabel(s: GameState): string {
  const name = drawerName(s);
  return name ? `${name} (${team(s, s.team)})` : team(s, s.team);
}

/* ---------- Scoreboard ---------- */

export function board(s: GameState): Safe {
  const playing = s.phase !== 'setup';
  const side = (id: TeamId) => html`
    <section class="team ${playing && s.team === id ? 'is-up' : ''}">
      <button class="step" data-action="adjust" data-team="${id}" data-delta="-1" aria-label="${team(s, id)}: take away a point">−</button>
      <div class="team-main">
        <div class="team-name">${team(s, id)}</div>
        <div class="team-score" aria-live="polite">${s.scores[id]}</div>
      </div>
      <button class="step" data-action="adjust" data-team="${id}" data-delta="1" aria-label="${team(s, id)}: add a point">+</button>
    </section>`;
  return html`${side(0)}
    <div class="board-mid">
      <span>First to</span><strong>${s.settings.target}</strong>
      <span>${playing ? `Turn ${s.turnNo}` : ''}</span>
    </div>
    ${side(1)}`;
}

/* ---------- Shared pieces ---------- */

function wildNote(s: GameState): Safe | null {
  const wild = currentWild(s);
  return wild && html`<p class="wild-note"><strong>Wild: ${wild.name.replace(/[.!?]$/, '')}.</strong> ${wild.rule}</p>`;
}

function secretCard(s: GameState): Safe {
  const tier = s.turn!.tier as Tier;
  return html`
    <div class="secret ${tier}" id="secret" tabindex="0" role="button" aria-label="Hold to peek at the card">
      <span class="card-label">${TIERS[tier].label} · ${plural(TIERS[tier].points, 'pt')}</span>
      <span class="secret-hint">Hold to peek<small>Drawer's eyes only</small></span>
      <span class="card-text">${cardText(s)}</span>
    </div>`;
}

function swapButtons(s: GameState): Safe {
  const shot = wildFx(s) === 'drinkOrDraw' && !s.turn!.shotUsed;
  return html`
    <button class="btn" data-action="skip">Skip card</button>
    ${shot && html`<button class="btn" data-action="shot">Take a shot, new card</button>`}`;
}

export function settingsForm(s: GameState): Safe {
  const { names, rosters, target, timer, wildEvery } = s.settings;
  const frequencies = ['Off', 'Every turn', 'Every 2nd turn', 'Every 3rd turn', 'Every 4th turn', 'Every 5th turn', 'Every 6th turn'];
  return html`
    <div class="form">
      <div class="form-row">
        <label>Team 1<input data-setting="name0" maxlength="18" value="${names[0]}" autocomplete="off"></label>
        <label>Team 2<input data-setting="name1" maxlength="18" value="${names[1]}" autocomplete="off"></label>
      </div>
      <div class="form-row">
        <label>Team 1 players<textarea data-setting="roster0" placeholder="Optional. Names, separated by commas">${rosters[0].join(', ')}</textarea></label>
        <label>Team 2 players<textarea data-setting="roster1" placeholder="Optional. Names, separated by commas">${rosters[1].join(', ')}</textarea></label>
      </div>
      <div class="form-row thirds">
        <label>Play to<input data-setting="target" type="number" inputmode="numeric" min="${LIMITS.target.min}" max="${LIMITS.target.max}" value="${target}"></label>
        <label>Seconds<input data-setting="timer" type="number" inputmode="numeric" min="${LIMITS.timer.min}" max="${LIMITS.timer.max}" step="5" value="${timer}"></label>
        <label>Wild cards<select data-setting="wildEvery">
          ${frequencies.map((label, n) => html`<option value="${n}" ${n === wildEvery ? 'selected' : ''}>${label}</option>`)}
        </select></label>
      </div>
    </div>`;
}

/* ---------- One screen per phase ---------- */

const screens: Record<Phase, (s: GameState) => Safe> = {
  setup: (s) => html`
    <div class="view">
      <header class="masthead">
        <h1 class="title">Louvre After Dark</h1>
        <p class="lede">Two teams, one iPad, no dignity.</p>
      </header>
      ${settingsForm(s)}
      <button class="btn primary large" data-action="start">Start game</button>
    </div>`,

  wild: (s) => {
    const wild = currentWild(s)!;
    return html`
      <div class="view split">
        <div class="col wide">
          <article class="wild-card">
            <span class="card-label">Wild card</span>
            <h2 class="display">${wild.name}</h2>
            <p>${wild.rule}</p>
          </article>
        </div>
        <div class="col">
          <p class="kicker">This turn only. ${drawerLabel(s)} is drawing.</p>
          <button class="btn primary large" data-action="ackWild">Got it</button>
        </div>
      </div>`;
  },

  pick: (s) => {
    const poison = wildFx(s) === 'poison';
    const pile = (tier: Tier) => html`
      <button class="pile ${tier}" data-action="pick" data-tier="${tier}">
        <span class="display">${TIERS[tier].label}</span>
        <span class="pile-points">${plural(TIERS[tier].points, 'point')}</span>
        <span class="pile-left">${cardsLeft(s, tier)} left</span>
      </button>`;
    return html`
      <div class="view">
        <p class="kicker">${drawerLabel(s)} is drawing</p>
        <h2 class="heading">${poison ? `${team(s, otherTeam(s.team))}, choose their pile` : 'Pick a pile'}</h2>
        ${wildNote(s)}
        <div class="piles">${pile('spicy')}${pile('unhinged')}</div>
        <p class="fine">No letters, numbers or symbols. No talking, mouthing or pointing at real things.</p>
      </div>`;
  },

  enemyPick: (s) => html`
    <div class="view">
      <p class="kicker">${team(s, s.team)}, look away</p>
      <h2 class="heading">${team(s, otherTeam(s.team))}, choose their card</h2>
      ${wildNote(s)}
      <div class="options">
        ${s.turn!.options!.map((card, i) => html`
          <button class="option unhinged" data-action="option" data-index="${i}">${TIERS.unhinged.cards[card]}</button>`)}
      </div>
    </div>`,

  reveal: (s) => html`
    <div class="view split">
      <div class="col">
        <p class="kicker">Pass the phone to ${drawerLabel(s)}</p>
        ${secretCard(s)}
        ${wildNote(s)}
      </div>
      <div class="col">
        <button class="btn primary large" data-action="startTimer">Start ${turnSeconds(s)}s timer</button>
        <div class="btn-row">${swapButtons(s)}</div>
      </div>
    </div>`,

  draw: (s) => {
    const paused = !isRunning(s);
    const anyone = wildFx(s) === 'steal';
    return html`
      <div class="view split">
        <div class="col">
          <p class="kicker">${drawerLabel(s)} draws. ${anyone ? 'Everyone guesses.' : `${team(s, guessers(s))} guesses.`}</p>
          <div class="timer ${paused ? 'is-paused' : ''}" id="timer">
            <div class="timer-value" id="timer-value" role="timer">0</div>
            <div class="timer-track"><div class="timer-fill" id="timer-fill"></div></div>
          </div>
          ${wildNote(s)}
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
        <div class="col">
          <p class="kicker alert">Time's up</p>
          ${anyone
            ? html`<h2 class="heading">Did anyone get it at the buzzer?</h2>`
            : html`<h2 class="heading">${team(s, stealers(s))} gets one steal guess</h2>
                   <p class="lede">Worth ${plural(pointsFor(s, 'stolen'), 'point')}. One guess only.</p>`}
          ${wildNote(s)}
        </div>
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
              </div>`}
        </div>
      </div>`;
  },

  result: (s) => {
    const entry = lastResult(s);
    if (!entry) return screens.pick(s);
    const winner = leader(s);
    return html`
      <div class="view split">
        <div class="col">
          ${winner != null && html`<p class="kicker gold">${team(s, winner)} wins the game</p>`}
          <h2 class="heading">${resultHeadline(s, entry)}</h2>
          <div class="card ${entry.tier}">
            <span class="card-label">${TIERS[entry.tier].label} · the card was</span>
            <span class="card-text">${entry.card}</span>
          </div>
        </div>
        <div class="col">
          ${resultNotes(s, entry).map((note) => html`<p class="wild-note">${note}</p>`)}
          ${winner != null
            ? html`<button class="btn primary large" data-action="newGame" data-confirm="Start over?">New game</button>
                   <button class="btn" data-action="next">Keep playing</button>`
            : html`<button class="btn primary large" data-action="next">Next turn</button>`}
          ${canUndo(s) && html`<button class="btn quiet" data-action="undo" data-confirm="Undo this result?">Undo</button>`}
        </div>
      </div>`;
  },
};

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
    case 'lefty': return e.scored ? ['Lefty Loosey: includes the +1 bonus.'] : [];
    case 'double': return e.winner != null ? ['Double Down: points doubled.'] : [];
    case 'traitor': return e.outcome === 'got' ? [`Traitor: the points go to ${them}.`] : [];
    case 'encore': return e.scored ? [`Encore: ${us} goes again right away.`] : [];
    case 'stripTax': return failed ? ['Strip Tax: the drawer loses one item. Shoe, sock, hat, or dignity.'] : [];
    case 'truthOrDare': return failed ? [`Truth or Dare: ${them} gives the drawer a truth or a dare.`] : [];
    case 'shotClock': return failed ? ['Shot Clock: the drawer takes a shot. A sip is fine.'] : [];
    case 'hostage': return [`Hostage: ${us} steals one player from ${them} for the next round.`];
    case 'dealersChoice': return [`Dealer's Choice: ${us} invents one rule for ${them}'s next turn.`];
    case 'whisper': return ['Whisper Round: if anyone raised their voice, take a point off with the − button.'];
    default: return [];
  }
}

export function stage(s: GameState): Safe {
  return screens[s.phase](s);
}

/* ---------- Age gate, dialogs, error screen ---------- */

export function ageGate(): Safe {
  return html`
    <div class="view split">
      <header class="col masthead">
        <p class="kicker alert">Adults only · 18+</p>
        <h1 class="title">Louvre After Dark</h1>
      </header>
      <div class="col">
        <p class="lede">A drawing game for grown-ups. The cards are crude and explicit. If that isn't for you, or you're under 18, this is your exit.</p>
        <button class="btn primary large" data-action="confirmAdult">I'm 18+</button>
        <a class="exit" href="/">Leave</a>
      </div>
    </div>`;
}

function dialog(title: string, body: Safe): Safe {
  return html`
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${title}">
      <header class="sheet-head">
        <h2 class="heading small">${title}</h2>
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
    <li>
      <span class="log-meta">Turn ${e.turnNo} · ${e.drawer ? `${e.drawer}, ` : ''}${team(s, e.team)}${e.wild && ` · Wild: ${e.wild}`}</span>
      <span class="log-card"><i class="dot ${e.tier}"></i>${e.card}</span>
      <span class="log-result">${outcome(e)}</span>
    </li>`);
  return dialog('Turn history', s.history.length
    ? html`${canUndo(s) && html`<button class="btn" data-action="undo" data-confirm="Tap again to undo">Undo last turn</button>`}
           <ol class="log">${rows}</ol>`
    : html`<p class="muted">No turns played yet.</p>`);
}

export function rulesDialog(s: GameState): Safe {
  return dialog('Rules', html`
    <ol class="rules">
      <li>Teams take turns. Each team rotates who draws.</li>
      <li>The drawer picks a pile: Spicy is worth 2 points, Unhinged is worth 3.</li>
      <li>Only the drawer sees the card. Hold it to peek, then start the timer.</li>
      <li>If the team guesses it in time, they score the card's points.</li>
      <li>If time runs out, the other team gets one steal guess for 1 point.</li>
      <li>Wild cards change the rules for a single turn.</li>
      <li>First team to ${s.settings.target} wins.</li>
    </ol>
    <h3 class="subhead">Rules of the pen</h3>
    <ul class="rules">
      <li>No letters, numbers or symbols.</li>
      <li>No talking, mouthing, or pointing at real objects or people.</li>
      <li>Gestures at the drawing are fine.</li>
    </ul>`);
}

export function settingsDialog(s: GameState): Safe {
  return dialog('Settings', html`
    ${settingsForm(s)}
    <p class="muted">Changes are saved as you type. A new timer length applies from the next turn.</p>
    <button class="btn primary" data-action="close">Done</button>`);
}

export function errorScreen(): Safe {
  return html`
    <div class="view">
      <h2 class="heading">Something went wrong</h2>
      <p class="lede">The game hit an error it couldn't recover from. Your settings are safe; the current game needs a restart.</p>
      <button class="btn primary large" data-action="reset">Restart the game</button>
    </div>`;
}
