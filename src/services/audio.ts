// Lightweight Web Audio API sound effects (no voice/TTS, zero external audio assets).

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = 'triangle',
  volume = 0.08,
  endFrequency?: number,
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency) {
    osc.frequency.exponentialRampToValueAtTime(endFrequency, now + durationMs / 1000);
  }
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.01);
}

export type SoundKind = 'move' | 'capture' | 'check' | 'success' | 'error' | 'victory';

export function playSound(kind: SoundKind, enabled: boolean) {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'move':
        playTone(320, 65, 'triangle', 0.07, 190);
        break;
      case 'capture':
        playTone(260, 85, 'sawtooth', 0.06, 110);
        setTimeout(() => playTone(180, 60, 'triangle', 0.05, 90), 25);
        break;
      case 'check':
        playTone(540, 100, 'triangle', 0.08, 480);
        setTimeout(() => playTone(680, 120, 'triangle', 0.08, 620), 90);
        break;
      case 'success':
        playTone(440, 95, 'sine', 0.07);
        setTimeout(() => playTone(554, 110, 'sine', 0.07), 85);
        setTimeout(() => playTone(659, 150, 'sine', 0.08), 175);
        break;
      case 'error':
        playTone(220, 130, 'sawtooth', 0.045, 160);
        break;
      case 'victory':
        playTone(392, 120, 'triangle', 0.08);
        setTimeout(() => playTone(494, 120, 'triangle', 0.08), 120);
        setTimeout(() => playTone(587, 140, 'triangle', 0.08), 240);
        setTimeout(() => playTone(784, 280, 'sine', 0.09), 380);
        break;
    }
  } catch {
    // Ignore autoplay errors before user gesture
  }
}

export function triggerHaptic(pattern: number | number[], enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported vibration errors
  }
}
