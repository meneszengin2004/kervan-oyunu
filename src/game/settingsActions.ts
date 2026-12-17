import type { GameState } from "./types.ts";

export interface SettingsActionsDependencies {
  getState: () => GameState | null | undefined;
  setTab: (tab: string) => void;
  getPaused: () => boolean;
  setPaused: (paused: boolean) => void;
  hasDynastySummary: () => boolean;
  clearDynastySummary: () => void;
  setFull: (full: boolean) => void;
  setMapZoom: (zoom: number) => void;
  setMapInited: (inited: boolean) => void;
  clearConfirmFlags: () => void;
  beep: (freq: number, dur: number) => void;
  save: () => void;
  render: () => void;
}

export function createSettingsActions(deps: SettingsActionsDependencies) {
  function applyTheme(): void {
    const S = deps.getState();
    const t = (S && S.theme) || "auto";
    if (t === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
  }

  function cycTheme(): void {
    const S = deps.getState();
    if (!S) return;
    const o = ["auto", "light", "dark"] as const;
    const current = S.theme || "auto";
    const idx = o.indexOf(current as (typeof o)[number]);
    S.theme = o[(idx + 1) % 3];
    applyTheme();
    deps.save();
    deps.render();
  }

  function setVol(k: "sv" | "mv" | string, v: string | number): void {
    const S = deps.getState();
    if (!S) return;
    if (k === "sv") {
      S.sv = +v;
      deps.beep(600, 0.1);
    } else if (k === "mv") {
      S.mv = +v;
    }
    deps.save();
    deps.render();
  }

  function setFx(v: string | number): void {
    const S = deps.getState();
    if (!S) return;
    S.fx = +v;
    deps.save();
    deps.render();
  }

  function setDefZoom(v: string | number): void {
    const S = deps.getState();
    if (!S) return;
    S.defZoom = Math.max(1, +v || 2.65);
    deps.setMapZoom(S.defZoom);
    deps.setMapInited(false);
    deps.save();
    deps.render();
  }

  function openSettings(): void {
    deps.setFull(false);
    deps.setPaused(false);
    deps.setTab("a");
    deps.clearConfirmFlags();
    deps.render();
  }

  function openTutorial(): void {
    const S = deps.getState();
    deps.setPaused(false);
    if (S) S.tut = 0;
    deps.save();
    deps.render();
  }

  function togglePause(): void {
    const S = deps.getState();
    if (!S || !S.tut || deps.hasDynastySummary()) return;
    deps.setPaused(!deps.getPaused());
    deps.render();
  }

  function resumeGame(): void {
    if (!deps.getPaused()) return;
    deps.setPaused(false);
    deps.render();
  }

  function goTitleScreen(): void {
    const S = deps.getState();
    deps.setPaused(false);
    deps.clearDynastySummary();
    deps.setFull(false);
    if (S) S.tut = 0;
    deps.save();
    deps.render();
  }

  function closeDynastyModal(): void {
    deps.clearDynastySummary();
    deps.render();
  }

  return {
    applyTheme,
    cycTheme,
    setVol,
    setFx,
    setDefZoom,
    openSettings,
    openTutorial,
    togglePause,
    resumeGame,
    goTitleScreen,
    closeDynastyModal,
  };
}
