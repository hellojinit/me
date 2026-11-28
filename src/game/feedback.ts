/**
 * Sound, vibration, confetti and keeping the screen awake. All of it is
 * best-effort: every call is safe on browsers that lack the feature or block it.
 */
import confetti from 'canvas-confetti';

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

/* Notes used by the cues, in Hz. */
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5;

/**
 * A soft chime: a pure tone that fades in over a few milliseconds (so there
 * is no click) and then rings out.
 */
function chime(freq: number, seconds: number, delay = 0, volume = 0.16): void {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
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
  /** Ten seconds left: two gentle notes. */
  warn(): void {
    chime(E5, 0.5);
    chime(E5, 0.5, 0.35);
    vibrate([120, 100, 120]);
  },
  /** Final three seconds: a quiet tap each second. */
  tick(): void {
    chime(C5, 0.2, 0, 0.1);
  },
  /** Time's up: three notes falling away. */
  end(): void {
    chime(G5, 0.6);
    chime(E5, 0.6, 0.2);
    chime(C5, 1.2, 0.4);
    vibrate([300, 120, 300]);
  },
  /** Points awarded: two notes rising. */
  score(): void {
    chime(C5, 0.4);
    chime(G5, 0.7, 0.14);
  },
  /** Game won: a rising arpeggio that rings out. */
  win(): void {
    [C5, E5, G5, C6].forEach((note, i) => chime(note, 1.4, i * 0.14));
    chime(C6, 2.2, 0.7, 0.12);
    vibrate([120, 80, 120, 80, 400]);
  },
};

const CONFETTI_COLORS = ['#facc15', '#c2410c', '#a21caf', '#f1f1f2'];
const CONFETTI_MS = 2600;

/** Confetti from both bottom corners for a couple of seconds. */
export function celebrate(): void {
  try {
    const until = Date.now() + CONFETTI_MS;
    const burst = () => {
      for (const x of [0, 1]) {
        void confetti({
          particleCount: 5,
          angle: x === 0 ? 60 : 120,
          spread: 62,
          startVelocity: 58,
          origin: { x, y: 0.95 },
          colors: CONFETTI_COLORS,
          disableForReducedMotion: true,
        });
      }
      if (Date.now() < until) requestAnimationFrame(burst);
    };
    burst();
  } catch {
    /* the win screen works without it */
  }
}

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
