type Tone = {
  freq: number;
  start?: number;
  duration?: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
};

type SoundPreset = {
  tones: Tone[];
  volume?: number;
};

let sharedCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
};

export const primeAudio = () => {
  getAudioContext();
};

const playSequence = (tones: Tone[], volume = 0.18) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    let maxEnd = 0;

    tones.forEach((tone) => {
      const start = now + (tone.start ?? 0);
      const duration = tone.duration ?? 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type ?? "sine";
      osc.frequency.setValueAtTime(Math.max(20, tone.freq), start);
      if (tone.slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, tone.slideTo), start + duration);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, tone.gain ?? 1), start + Math.min(0.018, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + duration + 0.03);
      maxEnd = Math.max(maxEnd, (tone.start ?? 0) + duration);
    });

    window.setTimeout(() => {
      try {
        master.disconnect();
      } catch {
        /* ignore */
      }
    }, (maxEnd + 0.2) * 1000);
  } catch (error) {
    console.warn("Audio play failed:", error);
  }
};

const SOUND_PRESETS: Record<string, SoundPreset> = {
  chatMessage: {
    volume: 0.16,
    tones: [
      { freq: 659.25, duration: 0.09, type: "triangle", gain: 0.8 },
      { freq: 987.77, start: 0.075, duration: 0.2, type: "sine", gain: 0.9 },
    ],
  },
  mention: {
    volume: 0.17,
    tones: [
      { freq: 1174.66, duration: 0.09, type: "sine" },
      { freq: 880, start: 0.09, duration: 0.09, type: "triangle" },
      { freq: 1174.66, start: 0.18, duration: 0.18, type: "sine", gain: 0.7 },
    ],
  },
  like: {
    volume: 0.15,
    tones: [
      { freq: 783.99, duration: 0.09, type: "triangle" },
      { freq: 1046.5, start: 0.075, duration: 0.15, type: "sine" },
      { freq: 1318.51, start: 0.15, duration: 0.2, type: "sine", gain: 0.65 },
    ],
  },
  comment: {
    volume: 0.15,
    tones: [
      { freq: 520, duration: 0.09, type: "triangle", slideTo: 700 },
      { freq: 880, start: 0.075, duration: 0.16, type: "sine", gain: 0.85 },
    ],
  },
  friendRequest: {
    volume: 0.16,
    tones: [
      { freq: 659.25, duration: 0.18, type: "sine" },
      { freq: 783.99, start: 0.16, duration: 0.26, type: "sine" },
      { freq: 987.77, start: 0.32, duration: 0.24, type: "triangle", gain: 0.45 },
    ],
  },
  friendAccepted: {
    volume: 0.17,
    tones: [
      { freq: 523.25, duration: 0.11, type: "triangle" },
      { freq: 659.25, start: 0.1, duration: 0.11, type: "triangle" },
      { freq: 783.99, start: 0.2, duration: 0.11, type: "triangle" },
      { freq: 1046.5, start: 0.3, duration: 0.28, type: "sine" },
    ],
  },
  newPost: {
    volume: 0.14,
    tones: [
      { freq: 440, duration: 0.11, type: "sine", gain: 0.8 },
      { freq: 554.37, start: 0.1, duration: 0.11, type: "sine", gain: 0.85 },
      { freq: 659.25, start: 0.2, duration: 0.22, type: "triangle", gain: 0.75 },
    ],
  },
  unlike: {
    volume: 0.12,
    tones: [
      { freq: 520, duration: 0.1, type: "triangle", slideTo: 330 },
    ],
  },
};

const normalizeEventType = (eventType: string): string => {
  switch (eventType) {
    case "like":
    case "reaction":
      return "like";
    case "comment":
      return "comment";
    case "friend_request":
    case "friendRequest":
      return "friendRequest";
    case "friend_accepted":
    case "friendAccepted":
      return "friendAccepted";
    case "new_post":
    case "newPost":
      return "newPost";
    case "mention":
      return "mention";
    case "chatMessage":
    case "CHAT_MSG":
      return "chatMessage";
    default:
      return "chatMessage";
  }
};

export const playEventSound = (eventType: string) => {
  const preset = SOUND_PRESETS[normalizeEventType(eventType)] ?? SOUND_PRESETS.chatMessage;
  playSequence(preset.tones, preset.volume ?? 0.16);
};

export const playLikeSound = () => playEventSound("like");
export const playUnlikeSound = () => playEventSound("unlike");
export const playCommentSound = () => playEventSound("comment");
export const playPostSound = () => playEventSound("newPost");
