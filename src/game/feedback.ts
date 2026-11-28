/**
 * Beeps, vibration and keeping the screen awake. All of it is best-effort:
 * every call is safe on browsers that lack the feature or block it.
 */

type AudioCtor = typeof AudioContext;
let ctx: AudioContext | null = null;

/** Browsers only allow sound after a tap, so call this from tap handlers. */
export function unlockAudio(): void {
  try {
    const Ctor: AudioCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function beep(freq: number, seconds: number, delay = 0, type: OscillatorType = 'square', volume = 0.2): void {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  } catch {
    /* audio is a nice-to-have */
  }
}

function vibrate(pattern: number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported (iOS) or not allowed yet */
  }
}

export const cues = {
  /** Ten seconds left. */
  warn(): void {
    beep(880, 0.14);
    beep(880, 0.14, 0.22);
    vibrate([160, 90, 160]);
  },
  /** Time's up. */
  end(): void {
    beep(196, 0.9, 0, 'sawtooth', 0.28);
    beep(147, 0.9, 0, 'square', 0.16);
    vibrate([500, 120, 500]);
  },
  /** Final three seconds. */
  tick(): void {
    beep(660, 0.06, 0, 'square', 0.1);
  },
  /** Points awarded. */
  score(): void {
    beep(523, 0.1);
    beep(659, 0.1, 0.1);
    beep(784, 0.2, 0.2);
  },
};

let lock: WakeLockSentinel | null = null;

/** Stop the phone dimming or locking while a turn is being timed. */
export async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on && !lock && 'wakeLock' in navigator) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
    } else if (!on && lock) {
      await lock.release();
      lock = null;
    }
  } catch {
    lock = null;
  }
}
