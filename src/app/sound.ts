import { getDevice } from './view';

/** 2 soft wooden notes, made in code. Off until someone turns it on. */
let context: AudioContext | null = null;

export function playCheck(on: boolean) {
  if (!getDevice().sound) return;
  try {
    context ??= new AudioContext();
    void context.resume();
    const now = context.currentTime;
    for (const [delay, pitch] of on ? ([[0, 392], [0.07, 587]] as const) : ([[0, 330]] as const)) {
      const tone = context.createOscillator();
      const level = context.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(pitch * 1.02, now + delay);
      tone.frequency.exponentialRampToValueAtTime(pitch, now + delay + 0.05);
      level.gain.setValueAtTime(0, now + delay);
      level.gain.linearRampToValueAtTime(0.16, now + delay + 0.008);
      level.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.32);
      tone.connect(level).connect(context.destination);
      tone.start(now + delay);
      tone.stop(now + delay + 0.35);
    }
  } catch {
    // No audio here; the ink says enough.
  }
}
