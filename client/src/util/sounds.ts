const getAudioContext = () => {
  return new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
};

const playTone = (frequency: number, duration: number, type: OscillatorType = 'sine', volume = 0.3) => {
  try {
    const ctx = getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = frequency;
    osc.type = type;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  } catch (e) {
    console.error("Audio play failed:", e);
  }
};

export const playLikeSound = () => {
  playTone(880, 0.15);
};

export const playUnlikeSound = () => {
  playTone(440, 0.1, 'triangle');
};

export const playCommentSound = () => {
  playTone(660, 0.08, 'sine', 0.2);
  setTimeout(() => playTone(880, 0.1, 'sine', 0.2), 80);
};

export const playPostSound = () => {
  playTone(523, 0.1, 'sine', 0.25);
  setTimeout(() => playTone(659, 0.1, 'sine', 0.25), 100);
  setTimeout(() => playTone(784, 0.15, 'sine', 0.25), 200);
};
