import type { GameState, SfxKind } from "./types.ts";

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

export interface AudioEngineDependencies {
  getState: () => GameState | null | undefined;
  C: ReadonlyArray<{ st: string }>;
  getMuslimStates: () => ReadonlyArray<string>;
}

const VOL = [0.45, 1, 1.7] as const;
const HIC = [0, 1, 4, 5, 7, 8, 10, 12] as const;
const DOR = [0, 2, 3, 5, 7, 9, 10, 12] as const;
const ISF = [0, 2, 3, 6, 7, 8, 11, 12] as const;

export function createAudioEngine(deps: AudioEngineDependencies) {
  let AC: AudioContext | null = null;
  let muT: ReturnType<typeof setTimeout> | null = null;
  let muI = 3;
  let muC = 0;
  let pointerGuardAttached = false;

  function ensureContext(): AudioContext | null {
    if (AC) return AC;
    if (typeof window === "undefined") return null;
    const w = window as WindowWithWebkitAudio;
    const Ctor = window.AudioContext || w.webkitAudioContext;
    if (!Ctor) return null;
    AC = new Ctor();
    return AC;
  }

  function hapOn(): boolean {
    const S = deps.getState();
    if (!S) return false;
    return S.hap === undefined ? S.snd !== 0 : S.hap !== 0;
  }

  function playTone(
    freq: number,
    dur: number,
    delay = 0,
    type: OscillatorType = "triangle",
    gainPeak = 0.045,
  ): void {
    const S = deps.getState();
    if (!S || S.snd === 0) return;
    try {
      const ctx = ensureContext();
      if (!ctx) return;
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        ctx.resume().catch(() => {});
      }
      const t0 = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2100, t0);
      const svIdx = typeof S.sv === "number" ? S.sv : 1;
      const v = Math.min(0.14, gainPeak * (VOL[svIdx] ?? 1));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.06, dur));
      o.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + Math.max(0.07, dur) + 0.02);
    } catch {
      // Ignore audio hardware/policy errors
    }
  }

  function playSfx(kind: SfxKind | string): void {
    const S = deps.getState();
    if (!S) return;
    if (hapOn()) {
      try {
        if (navigator.vibrate) {
          if (kind === "warn" || kind === "alert") navigator.vibrate([25, 35, 25]);
          else if (kind === "milestone" || kind === "arrive" || kind === "coin") navigator.vibrate(18);
          else navigator.vibrate(10);
        }
      } catch {
        // Ignore vibrate permission/policy errors
      }
    }
    if (S.snd === 0) return;
    if (kind === "coin") {
      playTone(587.33, 0.11, 0, "triangle", 0.048);
      playTone(880, 0.16, 0.065, "sine", 0.045);
    } else if (kind === "buy") {
      playTone(440, 0.08, 0, "triangle", 0.042);
      playTone(554.37, 0.10, 0.045, "sine", 0.036);
    } else if (kind === "depart") {
      playTone(329.63, 0.11, 0, "triangle", 0.042);
      playTone(440, 0.13, 0.06, "triangle", 0.04);
      playTone(587.33, 0.18, 0.12, "sine", 0.038);
    } else if (kind === "arrive") {
      playTone(440, 0.12, 0, "triangle", 0.042);
      playTone(554.37, 0.14, 0.07, "triangle", 0.042);
      playTone(659.25, 0.22, 0.14, "sine", 0.048);
    } else if (kind === "milestone") {
      playTone(523.25, 0.12, 0, "triangle", 0.046);
      playTone(659.25, 0.14, 0.07, "triangle", 0.046);
      playTone(783.99, 0.24, 0.14, "sine", 0.05);
    } else if (kind === "rest") {
      playTone(392, 0.14, 0, "sine", 0.04);
      playTone(493.88, 0.20, 0.08, "sine", 0.038);
    } else if (kind === "alert") {
      playTone(493.88, 0.11, 0, "triangle", 0.045);
      playTone(587.33, 0.14, 0.09, "triangle", 0.042);
    } else {
      playTone(293.66, 0.13, 0, "triangle", 0.038);
      playTone(246.94, 0.16, 0.08, "sine", 0.034);
    }
  }

  function beep(f: number, d: number): void {
    const S = deps.getState();
    if (!S) return;
    if (f >= 640) playSfx("coin");
    else if (f <= 320) playSfx("warn");
    else if (f >= 520 && d >= 0.16) playSfx("arrive");
    else if (f >= 480 && f <= 510) playSfx("alert");
    else {
      if (hapOn()) {
        try {
          if (navigator.vibrate) navigator.vibrate(10);
        } catch {
          // Ignore vibrate errors
        }
      }
      playTone(f, Math.max(0.08, d), 0, "triangle", 0.042);
    }
  }

  function muNote(f: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = AC;
    if (!ctx) return;
    const S = deps.getState();
    const mvIdx = S && typeof S.mv === "number" ? S.mv : 1;
    const scaledVol = vol * (VOL[mvIdx] ?? 1);
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    o.type = type;
    o.frequency.value = f;
    lp.type = "lowpass";
    lp.frequency.value = type === "triangle" ? 2200 : 1400;
    g.gain.setValueAtTime(0.0001, t);
    if (type === "triangle") {
      g.gain.exponentialRampToValueAtTime(scaledVol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    } else {
      g.gain.exponentialRampToValueAtTime(scaledVol, t + 0.35);
      g.gain.setValueAtTime(scaledVol, t + Math.max(0.4, dur - 0.7));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const l = ctx.createOscillator();
      const lg = ctx.createGain();
      l.frequency.value = 5;
      lg.gain.value = 3;
      l.connect(lg);
      lg.connect(o.frequency);
      l.start(t);
      l.stop(t + dur + 0.05);
    }
    o.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  function muStep(): void {
    muT = null;
    const S = deps.getState();
    if (!S || !S.mus) return;
    try {
      if (!document.hidden && AC && AC.state === "running") {
        const stNow = deps.C[S.at]?.st ?? "seljuk";
        const sc =
          stNow === "khwarazm" || stNow === "ilkhanate" || stNow === "mongol"
            ? ISF
            : deps.getMuslimStates().includes(stNow)
              ? HIC
              : DOR;
        if (muC++ % 5 === 0) {
          muNote(73.42, 7, "sine", 0.03);
          muNote(110, 7, "sine", 0.015);
        }
        muI = Math.max(0, Math.min(sc.length - 1, muI + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
        const f = 146.83 * Math.pow(2, sc[muI] / 12) * (Math.random() < 0.25 ? 2 : 1);
        if (Math.random() < 0.3) {
          muNote(f, 3.4, "sine", 0.04);
        } else {
          muNote(f, 1.5, "triangle", 0.05);
          if (Math.random() < 0.25) {
            muNote(f * Math.pow(2, (sc[Math.max(0, muI - 1)] - sc[muI]) / 12), 1.2, "triangle", 0.04);
          }
        }
      }
    } catch {
      // Ignore ambient audio scheduling errors
    }
    muT = setTimeout(muStep, 1100 + Math.random() * 1700);
  }

  function musSync(): void {
    const S = deps.getState();
    if (S && S.mus) {
      try {
        const ctx = ensureContext();
        if (ctx && ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore resume failure
      }
      if (!muT) muT = setTimeout(muStep, 300);
    } else if (muT) {
      clearTimeout(muT);
      muT = null;
    }
  }

  function initAutoplayGuard(): void {
    if (pointerGuardAttached || typeof document === "undefined") return;
    pointerGuardAttached = true;
    document.addEventListener("pointerdown", () => {
      const S = deps.getState();
      if (S && S.mus) musSync();
    });
  }

  return {
    hapOn,
    playTone,
    playSfx,
    beep,
    muStep,
    musSync,
    initAutoplayGuard,
  };
}
