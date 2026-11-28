/** Saves the game to localStorage so a refresh or a locked phone doesn't wipe it. */
import { restore, type GameState } from './engine.ts';

const KEY = 'draw-or-die:v2';

export function loadGame(): GameState {
  try {
    return restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return restore(null);
  }
}

/** Returns false if the save failed (private browsing, storage full). */
export function saveGame(state: GameState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearGame(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
