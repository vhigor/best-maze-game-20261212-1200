// The Ember Maze — sound, synthesized with WebAudio. No audio files, no
// network: every effect is a short oscillator blip. Audio starts only after
// the player's first gesture, so browsers never block it.

export function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!ctx) {
      try {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        ctx = new AudioContext();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const audio = ensure();
    if (!audio || !enabled) return;
    const t0 = audio.currentTime + when;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    /** Call from a user gesture so the context may start. */
    unlock() {
      ensure();
    },
    step() {
      tone(520, 0.05, 'sine', 0.05);
    },
    key() {
      tone(880, 0.12, 'triangle', 0.12);
      tone(1318, 0.16, 'triangle', 0.08, 0.07);
    },
    torch() {
      tone(392, 0.1, 'sine', 0.1);
      tone(587, 0.14, 'sine', 0.08, 0.06);
    },
    door() {
      tone(220, 0.18, 'sawtooth', 0.06);
      tone(330, 0.2, 'sawtooth', 0.05, 0.09);
    },
    trap() {
      tone(180, 0.25, 'square', 0.08);
      tone(120, 0.3, 'square', 0.07, 0.08);
    },
    exit() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, i * 0.09));
    },
    timeout() {
      tone(262, 0.3, 'sawtooth', 0.07);
      tone(196, 0.4, 'sawtooth', 0.06, 0.15);
    },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
  };
}
