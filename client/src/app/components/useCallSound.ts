import { useEffect, useRef } from "react";
import type { CallState } from "./VideoCallProvider";

export function useCallSound(callState: CallState) {
  const ctxRef = useRef<AudioContext | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);

  useEffect(() => {
    if (callState === "calling" || callState === "ringing") {
      stoppedRef.current = false;
      startRing();
    } else {
      stopRing();
    }

    return () => stopRing();
  }, [callState]);

  function startRing() {
    if (typeof window === "undefined") return;
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    playPattern(ctx);
  }

  function playPattern(ctx: AudioContext) {
    if (stoppedRef.current || ctx.state === "closed") return;

    const now = ctx.currentTime;

    // Tone 1: 440Hz, 0.4s
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.value = 440;
    gain1.gain.setValueAtTime(0.3, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc1.connect(gain1).connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.4);

    // Pause 0.2s

    // Tone 2: 480Hz, 0.4s
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.value = 480;
    gain2.gain.setValueAtTime(0.3, now + 0.6);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    osc2.connect(gain2).connect(ctx.destination);
    osc2.start(now + 0.6);
    osc2.stop(now + 1.0);

    // Schedule next ring after 3s (1s ring + 2s pause)
    timeoutRef.current = window.setTimeout(() => {
      if (!stoppedRef.current && ctx.state !== "closed") {
        playPattern(ctx);
      }
    }, 3000);
  }

  function stopRing() {
    stoppedRef.current = true;
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
  }
}
