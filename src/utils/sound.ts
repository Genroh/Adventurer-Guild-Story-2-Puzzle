let audioCtx: AudioContext | null = null;
let muted = false;

export function setSoundMuted(value: boolean) {
  muted = value;
}

export function isSoundMuted(): boolean {
  return muted;
}

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq: number, startOffset: number, duration: number, type: OscillatorType, gainPeak: number, slideTo?: number) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playEquipSound() {
  tone(320, 0, 0.09, 'triangle', 0.08, 480);
  tone(640, 0.02, 0.11, 'sine', 0.05);
}

export function playUnequipSound() {
  tone(360, 0, 0.08, 'triangle', 0.05, 220);
}

export function playTitleSound() {
  tone(523.25, 0, 0.11, 'sine', 0.06);
  tone(783.99, 0.05, 0.16, 'triangle', 0.05);
}

export function playSuperRareSound() {
  tone(523.25, 0, 0.22, 'sine', 0.07);
  tone(659.25, 0.06, 0.26, 'sine', 0.07);
  tone(1046.5, 0.12, 0.36, 'triangle', 0.06);
}

export function playErrorSound() {
  tone(190, 0, 0.12, 'sawtooth', 0.04, 150);
}

export function playObjectiveTick() {
  tone(698.46, 0, 0.09, 'sine', 0.05);
  tone(932.33, 0.06, 0.14, 'sine', 0.05);
}

export function playVictoryFanfare() {
  const notes = [392.0, 493.88, 587.33, 783.99];
  notes.forEach((n, idx) => {
    tone(n, idx * 0.09, idx === notes.length - 1 ? 0.55 : 0.2, 'triangle', 0.08);
    tone(n * 2, idx * 0.09, idx === notes.length - 1 ? 0.5 : 0.16, 'sine', 0.025);
  });
}
