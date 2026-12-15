import { useEffect, useRef } from "react";
import type { CallState } from "./VideoCallProvider";

type RingNodes = {
  master: GainNode;
  oscillators: OscillatorNode[];
};

/**
 * Âm thanh đổ chuông cuộc gọi.
 * Mỗi lần bắt đầu sẽ tạo một phiên (session) mới; khi callState đổi khỏi
 * calling/ringing, toàn bộ oscillator + gain + AudioContext của phiên cũ
 * bị dừng và giải phóng ngay để không còn tiếng ringtone sót lại.
 */
export function useCallSound(callState: CallState) {
  const ctxRef = useRef<AudioContext | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const nodesRef = useRef<RingNodes | null>(null);
  const sessionRef = useRef(0);

  useEffect(() => {
    if (callState === "calling" || callState === "ringing") {
      startRing();
    } else {
      stopRing();
    }

    return () => stopRing();
  }, [callState]);

  const startRing = () => {
    if (typeof window === "undefined") return;
    stopRing();

    const session = ++sessionRef.current;
    const Ctor = window.AudioContext
      || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      return;
    }
    ctxRef.current = ctx;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    playPattern(ctx, session);
  };

  const playPattern = (ctx: AudioContext, session: number) => {
    if (sessionRef.current !== session || ctx.state === "closed") return;

    try {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(1, now);
      master.connect(ctx.destination);

      const oscillators: OscillatorNode[] = [];

      const playTone = (frequency: number, startAt: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(frequency, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.3, startAt + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(startAt);
        osc.stop(startAt + duration + 0.02);
        oscillators.push(osc);
      };

      // Chuông: 440Hz 0.4s, nghỉ 0.2s, 480Hz 0.4s
      playTone(440, now, 0.4);
      playTone(480, now + 0.6, 0.4);
      nodesRef.current = { master, oscillators };

      timeoutRef.current = window.setTimeout(() => {
        if (sessionRef.current !== session) return;
        const current = nodesRef.current;
        if (current) {
          current.oscillators.forEach((osc) => {
            try { osc.stop(); } catch { /* đã dừng */ }
            try { osc.disconnect(); } catch { /* ignore */ }
          });
          try { current.master.disconnect(); } catch { /* ignore */ }
          nodesRef.current = null;
        }
        if (ctx.state !== "closed") {
          playPattern(ctx, session);
        }
      }, 3000);
    } catch {
      stopRing();
    }
  };

  const stopRing = () => {
    // Tăng session để vô hiệu hoá mọi callback/timeout còn treo của phiên cũ.
    sessionRef.current += 1;
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    const nodes = nodesRef.current;
    nodesRef.current = null;
    if (nodes) {
      try {
        nodes.master.gain.cancelScheduledValues(0);
        nodes.master.gain.setValueAtTime(0, 0);
      } catch { /* ignore */ }
      nodes.oscillators.forEach((osc) => {
        try { osc.stop(); } catch { /* đã dừng */ }
        try { osc.disconnect(); } catch { /* ignore */ }
      });
      try { nodes.master.disconnect(); } catch { /* ignore */ }
    }
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx) {
      try {
        if (ctx.state !== "closed") {
          ctx.close().catch(() => {});
        }
      } catch { /* ignore */ }
    }
  };
}
