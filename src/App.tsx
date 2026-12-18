import { useEffect, useState } from "react";
import { actions, bootKervanGame } from "./game/runtime.ts";
import { C, G, STATES } from "./game/geoData.ts";
import { HISTORICAL_POP } from "./game/economy.ts";
import { CNOTE, ENS } from "./game/loreData.ts";
import { isAlcohol, isMuslimCity } from "./game/goods.ts";

interface CityPreview {
  name: string;
  stateName: string;
  stateColor: string;
  ruler: string;
  specialty: string | null;
  populationLabel: string | null;
  localGoods: Array<{ idx: number; name: string; icon: string }>;
  note: string;
}

function buildCityPreview(cityIdx: number): CityPreview {
  const safeIdx = cityIdx >= 0 && cityIdx < C.length ? cityIdx : 0;
  const city = C[safeIdx];
  const stInfo = (STATES as Record<string, { n: string; sn: string; c?: string; r?: string }>)[city.st] ?? {
    n: city.st,
    sn: city.st,
    c: "#14949e",
    r: "",
  };
  const hist = HISTORICAL_POP[city.n];
  const muslim = isMuslimCity(safeIdx);
  const localGoods = G.map((good, idx) => ({
    idx,
    name: good[0],
    icon: good[1],
    mult: city.m?.[idx] ?? 1,
  }))
    .filter((item) => !(muslim && isAlcohol(item.idx)))
    .sort((a, b) => a.mult - b.mult)
    .slice(0, 4)
    .map(({ idx, name, icon }) => ({ idx, name, icon }));

  const stateLore = (ENS as Record<string, string[]>)[city.st]?.[1];
  const note =
    CNOTE[city.n] ||
    hist?.note ||
    stateLore ||
    "1229 yılında Anadolu ve İpek Yolu kervanlarının uğrak ticaret merkezlerinden biri.";

  return {
    name: city.n,
    stateName: stInfo.n,
    stateColor: stInfo.c || "#14949e",
    ruler: stInfo.r || "",
    specialty: hist?.spec ?? null,
    populationLabel: hist?.pop ? `~${hist.pop.toLocaleString("tr-TR")} nüfus` : null,
    localGoods,
    note,
  };
}

export default function App() {
  const [selectedCityIdx, setSelectedCityIdx] = useState<number>(0);

  useEffect(() => {
    bootKervanGame();

    const syncSelectedCity = () => {
      const ctEl = document.getElementById("startCity") as HTMLSelectElement | null;
      if (!ctEl) return;
      const parsed = Number(ctEl.value);
      if (!Number.isNaN(parsed) && C[parsed]) {
        setSelectedCityIdx(parsed);
      }
    };

    syncSelectedCity();

    const ctEl = document.getElementById("startCity");
    const tutEl = document.getElementById("tut");
    const observers: MutationObserver[] = [];

    if (ctEl) {
      const cityObs = new MutationObserver(syncSelectedCity);
      cityObs.observe(ctEl, { childList: true });
      observers.push(cityObs);
    }

    if (tutEl) {
      const tutObs = new MutationObserver(syncSelectedCity);
      tutObs.observe(tutEl, { attributes: true, attributeFilter: ["style"] });
      observers.push(tutObs);
    }

    return () => {
      observers.forEach((obs) => obs.disconnect());
    };
  }, []);

  const preview = buildCityPreview(selectedCityIdx);

  return (
    <>
      <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <symbol id="i-market" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"></path><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"></path><path d="M2 7h20"></path><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"></path></symbol>
        <symbol id="i-map" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"></path><path d="M15 5.764v15"></path><path d="M9 3.236v15"></path></symbol>
        <symbol id="i-caravan" viewBox="0 0 512 512" fill="currentColor"><path d="M420.8 26.91c-11.4.76-23.7 4.65-33.6 10.29-5.3-4.86-13.5-10.52-19.3-6.11-12.5 9.46-2.4 20.76 6.8 27.94 5.5 35.86 20.7 93.17-9.8 105.97C317 183.1 308.4 36.14 241 37.94c-40.4 1.08-22.6 59.65-62.6 61.65-29.5 1.51-27.3-54.51-51.9-55.36-25.9-.9-44.62 18.9-57.71 86.97-25.63-.1-35.73 20.1-47.42 59.2-11.686 39-3 115.6 1.2 162.4l7.87-76.3c2.43 12 6.19 24.1 11.91 36.7 3.91 18.7 5.44 37.4 5.81 56-8.2 10.2-8.8 26.2-.42 35.5-.92 26.8-2.67 53.5-1.68 80.3 34.48.5 66.04-1 99.54 0 1.8-11.9-14.9-20.4-34.3-30.3.3-13.7.2-30.5 0-47.5 8.8-10.2 9-28.1-.2-36.8.1-21.3.8-38.6 3.3-43.9 8-17.1 20.6-31.9 29.1-47.2 28.7 5.3 59.7 2.9 91.9-4.7l.7 85.5c-7.7 11.3-8 27.7.3 37.8 4.7 29 .6 58.1.8 87.1h58c2.3-15-22.5-23.1-34.6-30.1 0-22.1-3.9-38.8-.4-60.3 5-9.9 5.3-21.5.4-30.8.9-33 3.3-66 10.7-99 1.6-.6 7.9-3.7 9.3-5.3l10.9 98.4c-5.6 11.9-4.4 27.3 4 36.7 6.6 30.1 4.5 59.5 7.9 89.6l61.2.8c.3-12.3-29.1-20-40.3-25.5-6.4-21.4-5.7-43.1-6.7-64.9 8-12.1 7.6-28.9-1.1-39.5.5-38.3 5.5-76.8 18.4-114.6 106.6-5.9 96.2-72 99.3-133.2 1.4-27.24 55.5 1.7 60-11.61 2.4-6.92 3.6-13.89 0-21.84-8.6-19.29-23.9-20.32-36.7-20.63-12.3-7.36-22.6-25.96-35.5-26.31zm6.7 19.58c4.9 2.64 3.8 7.47 2.7 10.11-6.6 1.96-16.3-1.08-20.8-4.59 3.9-2.99 12.2-5.39 18.1-5.52zM80.6 302.3c3.05 7.8 5.74 15.6 7.35 23.2 3.22 15.3 4.91 30.7 5.72 46.2-7.48 10.3-7.78 26.1.59 35-.25 21.6-1.3 43.2-1.52 64.7-4.54-7.5-12.92-14-24.94-17.1.16-14.4-.44-32.4-1.08-50.6 6.91-10.2 7.01-25.6-1.11-34.3-.67-27-.34-49.4 3.78-54.1 3.95-4.5 7.67-8.8 11.21-13z"></path></symbol>
        <symbol id="i-invest" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" x2="21" y1="22" y2="22"></line><line x1="6" x2="6" y1="18" y2="11"></line><line x1="10" x2="10" y1="18" y2="11"></line><line x1="14" x2="14" y1="18" y2="11"></line><line x1="18" x2="18" y1="18" y2="11"></line><polygon points="12 2 20 7 4 7"></polygon></symbol>
        <symbol id="i-guild" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"></path><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"></path><path d="M7 21h10"></path><path d="M12 3v18"></path><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"></path></symbol>
        <symbol id="i-book" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 7v14"></path><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path></symbol>
        <symbol id="i-settings" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle></symbol>
        <symbol id="i-pause" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></symbol>
        <symbol id="i-coin" viewBox="0 0 512 512" fill="currentColor"><path d="M264.4 95.01c-35.6-.06-80.2 11.19-124.2 34.09C96.27 152 61.45 182 41.01 211.3c-20.45 29.2-25.98 56.4-15.92 75.8 10.07 19.3 35.53 30.4 71.22 30.4 35.69.1 80.29-11.2 124.19-34 44-22.9 78.8-53 99.2-82.2 20.5-29.2 25.9-56.4 15.9-75.8-10.1-19.3-35.5-30.49-71.2-30.49zm91.9 70.29c-3.5 15.3-11.1 31-21.8 46.3-22.6 32.3-59.5 63.8-105.7 87.8-46.2 24.1-93.1 36.2-132.5 36.2-18.6 0-35.84-2.8-50.37-8.7l10.59 20.4c10.08 19.4 35.47 30.5 71.18 30.5 35.7 0 80.3-11.2 124.2-34.1 44-22.8 78.8-52.9 99.2-82.2 20.4-29.2 26-56.4 15.9-75.7zm28.8 16.8c11.2 26.7 2.2 59.2-19.2 89.7-18.9 27.1-47.8 53.4-83.6 75.4 11.1 1.2 22.7 1.8 34.5 1.8 49.5 0 94.3-10.6 125.9-27.1 31.7-16.5 49.1-38.1 49.1-59.9 0-21.8-17.4-43.4-49.1-59.9-16.1-8.4-35.7-15.3-57.6-20zm106.7 124.8c-10.2 11.9-24.2 22.4-40.7 31-35 18.2-82.2 29.1-134.3 29.1-21.2 0-41.6-1.8-60.7-5.2-23.2 11.7-46.5 20.4-68.9 26.1 1.2.7 2.4 1.3 3.7 2 31.6 16.5 76.4 27.1 125.9 27.1s94.3-10.6 125.9-27.1c31.7-16.5 49.1-38.1 49.1-59.9z"></path></symbol>
        <symbol id="i-pack" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"></path><path d="M12 22V12"></path><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"></path><path d="m7.5 4.27 9 5.15"></path></symbol>
        <symbol id="i-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"></path><path d="M12 5v14"></path></symbol>
        <symbol id="i-minus" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"></path></symbol>
        <symbol id="i-locate" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="2" x2="5" y1="12" y2="12"></line><line x1="19" x2="22" y1="12" y2="12"></line><line x1="12" x2="12" y1="2" y2="5"></line><line x1="12" x2="12" y1="19" y2="22"></line><circle cx="12" cy="12" r="7"></circle><circle cx="12" cy="12" r="3"></circle></symbol>
        <symbol id="i-full" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"></path><path d="M21 8V5a2 2 0 0 0-2-2h-3"></path><path d="M3 16v3a2 2 0 0 0 2 2h3"></path><path d="M16 21h3a2 2 0 0 0 2-2v-3"></path></symbol>
        <symbol id="i-fullx" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"></path><path d="M21 8h-3a2 2 0 0 1-2-2V3"></path><path d="M3 16h3a2 2 0 0 1 2 2v3"></path><path d="M16 21v-3a2 2 0 0 1 2-2h3"></path></symbol>
        <symbol id="i-layers" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"></path><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"></path><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"></path></symbol>
        <symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></symbol>
        <symbol id="i-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></symbol>
        <symbol id="i-ship" viewBox="0 0 512 512" fill="currentColor"><path d="M199.256 74.5v285H27.744l25.998 78H380.255l104-78h-267v-285h-18zm18 18c36.787 88.85 64.94 216 0 250h208c22-34-11.905-164.76-208-250zm-36 0c-33.046 69.333-50 200-144 250h144v-250z"></path></symbol>
        <symbol id="i-swords" viewBox="0 0 512 512" fill="currentColor"><path d="M19.75 14.438c59.538 112.29 142.51 202.35 232.28 292.718l3.626 3.75.063-.062c21.827 21.93 44.04 43.923 66.405 66.25-18.856 14.813-38.974 28.2-59.938 40.312l28.532 28.53 68.717-68.717c42.337 27.636 76.286 63.646 104.094 105.81l28.064-28.06c-42.47-27.493-79.74-60.206-106.03-103.876l68.936-68.938-28.53-28.53c-11.115 21.853-24.413 42.015-39.47 60.593-43.852-43.8-86.462-85.842-130.125-125.47-.224-.203-.432-.422-.656-.625C183.624 122.75 108.515 63.91 19.75 14.437zm471.875 0c-83.038 46.28-154.122 100.78-221.97 161.156l22.814 21.562 56.81-56.812 13.22 13.187-56.438 56.44 24.594 23.186c61.802-66.92 117.6-136.92 160.97-218.72zm-329.53 125.906l200.56 200.53c-4.36 4.443-8.84 8.793-13.405 13.032L148.875 153.53l13.22-13.186zm-76.69 113.28l-28.5 28.532 68.907 68.906c-26.29 43.673-63.53 76.414-106 103.907l28.063 28.06c27.807-42.164 61.758-78.174 104.094-105.81l68.718 68.717 28.53-28.53c-20.962-12.113-41.08-25.5-59.937-40.313 17.865-17.83 35.61-35.433 53.157-52.97l-24.843-25.655-55.47 55.467c-4.565-4.238-9.014-8.62-13.374-13.062l55.844-55.844-24.53-25.374c-18.28 17.856-36.602 36.06-55.158 54.594-15.068-18.587-28.38-38.758-39.5-60.625z"></path></symbol>
        <symbol id="i-skull" viewBox="0 0 512 512" fill="currentColor"><path d="M425.344 22.22c-9.027.085-18.7 5.826-24.344 19.405-11.143 26.803-31.93 59.156-58.563 93.47 10.57 8.694 19.85 18.92 27.5 30.31 35.1-26.57 68.882-46.81 98.125-56.75 44.6-15.16 12.02-69.72-35.343-35.343 26.91-27.842 11.107-51.27-7.376-51.093zm-341.22.03c-18.5.378-37.604 23.962-16.343 49.875C31.523 38.635-.802 85.48 37.095 102.813c28.085 12.844 62.54 35.66 99.062 64.343 8.125-12.5 18.207-23.61 29.78-32.937-26.782-35.743-48.44-69.835-61.78-98.47-4.515-9.69-12.22-13.66-20.03-13.5zm169.5 99.688c-67.104 0-121.31 54.21-121.31 121.312 0 44.676 24.04 83.613 59.905 104.656v56.406h18.718v-47.468c5.203 1.95 10.576 3.552 16.093 4.78v42.688h18.69v-40.03c2.614.167 5.247.25 7.905.25 2.637 0 5.25-.086 7.844-.25v40.03h18.686v-42.687c5.52-1.226 10.89-2.834 16.094-4.78v47.467h18.688V347.97c35.92-21.03 60-60.003 60-104.72 0-67.105-54.208-121.313-121.313-121.313zm-66.874 88.218c19.88 0 36 16.12 36 36s-16.12 36-36 36-36-16.12-36-36 16.12-36 36-36zm133.563 0c19.878 0 36 16.12 36 36s-16.122 36-36 36c-19.88 0-36-16.12-36-36s16.12-36 36-36zm-66.72 52.344l29.938 48.188h-59.874l29.938-48.188zm-107.28 70.563c-40.263 32.472-78.546 58.41-109.22 72.437-37.896 17.334-5.57 64.146 30.688 30.656-30.237 36.854 21.167 69.05 36.376 36.406 15.072-32.352 40.727-71.7 72.438-112.5-11.352-7.506-21.564-16.603-30.28-27zm213.156 1.718c-8.155 9.415-17.542 17.72-27.908 24.69 31.846 39.39 56.82 76.862 69.438 107.217 17.203 41.383 71.774 9.722 31.72-31.718 47.363 34.376 79.94-20.185 35.342-35.345-32.146-10.926-69.758-34.3-108.593-64.844z"></path></symbol>
        <symbol id="i-star" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"></path></symbol>
        <symbol id="i-shield" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path><path d="m9 12 2 2 4-4"></path></symbol>
        <symbol id="i-route" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="19" r="3"></circle><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"></path><circle cx="18" cy="5" r="3"></circle></symbol>
        <symbol id="i-flag" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" x2="4" y1="22" y2="15"></line></symbol>
        <symbol id="i-info" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></symbol>
        <symbol id="i-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></symbol>
        <symbol id="i-trend" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline><polyline points="16 7 22 7 22 13"></polyline></symbol>
        <symbol id="i-filter" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="21" x2="14" y1="4" y2="4"></line><line x1="10" x2="3" y1="4" y2="4"></line><line x1="21" x2="12" y1="12" y2="12"></line><line x1="8" x2="3" y1="12" y2="12"></line><line x1="21" x2="16" y1="20" y2="20"></line><line x1="12" x2="3" y1="20" y2="20"></line><line x1="14" x2="14" y1="2" y2="6"></line><line x1="8" x2="8" y1="10" y2="14"></line><line x1="16" x2="16" y1="18" y2="22"></line></symbol>
        <symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></symbol>
        <symbol id="i-save" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"></path><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"></path><path d="M7 3v4a1 1 0 0 0 1 1h7"></path></symbol>
        <symbol id="i-scroll" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 12h-5"></path><path d="M15 8h-5"></path><path d="M19 17V5a2 2 0 0 0-2-2H4"></path><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"></path></symbol>
        <symbol id="i-hourglass" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 22h14"></path><path d="M5 2h14"></path><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"></path><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"></path></symbol>
        <symbol id="i-map2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"></path><circle cx="12" cy="10" r="3"></circle></symbol>
        <symbol id="i-tax" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" x2="5" y1="5" y2="19"></line><circle cx="6.5" cy="6.5" r="2.5"></circle><circle cx="17.5" cy="17.5" r="2.5"></circle></symbol>
        <symbol id="i-warn" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></symbol>
        <symbol id="i-play" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="6 3 20 12 6 21 6 3"></polygon></symbol>
        <symbol id="i-user" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></symbol>
        <symbol id="i-mosque" viewBox="0 0 512 512" fill="currentColor"><path d="M269 54.7l-28 4.87v34.12l28-5.7V54.7zm16.5 48.3L225 115.4v33.1l60.5-15.1V103zm25.5 42.5L201 173v31.1l110-18.4v-40.2zm32 53.1l-174 29v46.2l174-21.7v-53.5zm32 67.6l-238 29.7v59l238-23.8v-64.9zm32 79.7l-302 30.2V439h302v-93.1zM41 457v30h78v-30H41zm96 0v30h110v-30H137zm128 0v30h110v-30H265zm128 0v30h78v-30h-78z"></path></symbol>
        <symbol id="i-sale" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"></path><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"></path><path d="M12 18V6"></path></symbol>
        <symbol id="i-more" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle></symbol>
      </svg>

      <header id="top">
        <div className="top-row">
          <div className="brand">
            <svg className="brand-crest" viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#d9aa43" strokeOpacity="0.45" strokeWidth="1" />
              <polygon points="18,3 21.5,14.5 33,18 21.5,21.5 18,33 14.5,21.5 3,18 14.5,14.5" fill="none" stroke="#e5ba56" strokeWidth="1.4" strokeLinejoin="miter" />
              <rect x="9.5" y="9.5" width="17" height="17" fill="none" stroke="#45cbd3" strokeOpacity="0.7" strokeWidth="1.1" transform="rotate(45 18 18)" />
              <polygon points="18,12.5 23.5,18 18,23.5 12.5,18" fill="#179aa3" stroke="#f4d98a" strokeWidth="1" />
              <circle cx="18" cy="18" r="2.1" fill="#f7e7b4" />
            </svg>
            <span className="brand-word"><b>KERVAN</b><small id="eraLbl">1 Mart 1229</small></span>
          </div>
          <div className="top-r">
            <span id="ssnLbl"></span>
            <button id="pauseBtn" onClick={() => actions.togglePause()} aria-label="Duraklat" title="Duraklat (Esc)"><svg className="ic" aria-hidden="true"><use href="#i-pause" /></svg></button>
            <button id="setBtn" onClick={() => actions.openSettings()} aria-label="Ayarlar" title="Ayarlar"><svg className="ic" aria-hidden="true"><use href="#i-settings" /></svg></button>
          </div>
        </div>
        <div id="st" aria-live="off"></div>
      </header>

      <main id="app" tabIndex={-1}></main>

      <nav id="tabs" aria-label="Ana gezinme">
        <button data-t="m" aria-label="Pazar"><svg className="ic" aria-hidden="true"><use href="#i-market" /></svg><span>Pazar</span></button>
        <button data-t="t" aria-label="Harita"><svg className="ic" aria-hidden="true"><use href="#i-map" /></svg><span>Harita</span></button>
        <button data-t="k" aria-label="Kervan"><svg className="ic" aria-hidden="true"><use href="#i-caravan" /></svg><span>Kervan</span></button>
        <button data-t="h" aria-label="Yatırım"><svg className="ic" aria-hidden="true"><use href="#i-invest" /></svg><span>Yatırım</span></button>
        <button data-t="l" aria-label="Lonca"><svg className="ic" aria-hidden="true"><use href="#i-guild" /></svg><span>Lonca</span></button>
        <button data-t="s" aria-label="Defter"><svg className="ic" aria-hidden="true"><use href="#i-book" /></svg><span>Defter</span></button>
      </nav>

      <div id="ovl"></div>
      <div id="toasts" aria-live="polite"></div>

      <div id="tut" role="dialog" aria-modal="true" aria-label="Kervan Giriş Ekranı">
        <div className="tut-lantern-glow" aria-hidden="true" />
        <svg className="tut-bg" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <radialGradient id="tutGlow" cx="30%" cy="38%" r="58%">
              <stop offset="0%" stopColor="#17949e" stopOpacity="0.22" />
              <stop offset="48%" stopColor="#c89228" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#07101f" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="tutAmberGlow" cx="76%" cy="54%" r="48%">
              <stop offset="0%" stopColor="#e5a93c" stopOpacity="0.18" />
              <stop offset="55%" stopColor="#9c5c16" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#07101f" stopOpacity="0" />
            </radialGradient>
            <pattern id="seljukLattice" width="120" height="120" patternUnits="userSpaceOnUse">
              <g fill="none" stroke="#e5ba56" strokeWidth="0.65" strokeOpacity="0.11">
                <rect x="28" y="28" width="64" height="64" />
                <rect x="28" y="28" width="64" height="64" transform="rotate(45 60 60)" />
                <circle cx="60" cy="60" r="16" stroke="#45cbd3" strokeOpacity="0.14" />
                <polygon points="60,20 72,48 100,60 72,72 60,100 48,72 20,60 48,48" strokeOpacity="0.1" />
                <path d="M0,0 L28,28 M120,0 L92,28 M0,120 L28,92 M120,120 L92,92" stroke="#45cbd3" strokeOpacity="0.09" />
              </g>
            </pattern>
            <linearGradient id="ridgeFar" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#10233f" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#081222" stopOpacity="0.96" />
            </linearGradient>
            <linearGradient id="ridgeNear" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#0a1629" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#050c17" stopOpacity="1" />
            </linearGradient>
          </defs>

          <rect width="1440" height="900" fill="url(#seljukLattice)" />
          <rect width="1440" height="900" fill="url(#tutGlow)" />
          <rect width="1440" height="900" fill="url(#tutAmberGlow)" />

          {/* Astrolabe & Seljuk Geometric Compass Aura */}
          <g className="tut-astrolabe" transform="translate(270 380)" fill="none" stroke="#e5ba56">
            <circle cx="0" cy="0" r="290" strokeOpacity="0.09" strokeWidth="1" />
            <circle cx="0" cy="0" r="236" strokeOpacity="0.12" strokeWidth="1.2" strokeDasharray="3 8" />
            <circle cx="0" cy="0" r="180" stroke="#45cbd3" strokeOpacity="0.1" strokeWidth="1" />
            <polygon points="0,-250 24,-24 250,0 24,24 0,250 -24,24 -250,0 -24,-24" strokeOpacity="0.1" strokeWidth="1.2" />
            <rect x="-142" y="-142" width="284" height="284" transform="rotate(45)" strokeOpacity="0.08" strokeWidth="1.1" />
          </g>

          {/* Silk Road Trade Arcs */}
          <g fill="none">
            <path className="tut-route-arc" d="M-40 620 Q 220 480 480 530 T 980 430 T 1490 300" stroke="#e5ba56" strokeOpacity="0.26" strokeWidth="1.75" strokeDasharray="7 7" />
            <path className="tut-route-arc alt" d="M60 720 Q 340 595 620 635 T 1140 520 T 1480 450" stroke="#45cbd3" strokeOpacity="0.2" strokeWidth="1.4" strokeDasharray="3 7" />
            <g fill="#f0c561" fillOpacity="0.45">
              <circle cx="245" cy="522" r="3.2" />
              <circle cx="480" cy="530" r="4" />
              <circle cx="762" cy="482" r="3.2" />
              <circle cx="980" cy="430" r="4.2" />
              <circle cx="1235" cy="366" r="3.2" />
            </g>
          </g>

          {/* Distant Anatolian Mountain Horizons */}
          <path d="M0 725 L140 682 L290 704 L465 656 L640 698 L830 648 L1020 686 L1210 642 L1360 676 L1440 660 L1440 900 L0 900 Z" fill="url(#ridgeFar)" />
          <path d="M0 786 Q 190 754 380 774 T 790 760 T 1180 778 T 1440 766 L1440 900 L0 900 Z" fill="url(#ridgeNear)" />

          {/* Seljuk Caravanserai Silhouette (Right Horizon) */}
          <g transform="translate(1155 712)" fill="#071120" stroke="#e5ba56" strokeOpacity="0.2" strokeWidth="0.9">
            <path d="M0 64 L0 26 L18 26 L18 14 L52 14 L52 26 L124 26 L124 12 L152 0 L180 12 L180 26 L216 26 L216 64 Z" />
            <path d="M138 64 L138 30 Q 152 16 166 30 L166 64 Z" fill="#c89228" fillOpacity="0.16" stroke="none" />
            <ellipse cx="35" cy="14" rx="13" ry="7" />
          </g>

          {/* Silk Road Camel Caravan Silhouette (Lower Horizon Ridge) */}
          <g className="tut-caravan-silhouette" transform="translate(150 742)" fill="#050b15">
            {/* Camel 1 */}
            <path d="M0 30 L4 18 L12 15 Q16 5 22 6 Q26 7 28 14 L38 14 Q42 8 46 8 L50 10 L47 16 L47 20 L42 22 L42 36 L39 36 L38 25 L26 25 L24 36 L21 36 L22 25 L11 25 L9 36 L6 36 L8 24 L2 24 Z" />
            {/* Camel 2 */}
            <path d="M58 32 L62 20 L70 17 Q74 7 80 8 Q84 9 86 16 L96 16 Q100 10 104 10 L108 12 L105 18 L105 22 L100 24 L100 38 L97 38 L96 27 L84 27 L82 38 L79 38 L80 27 L69 27 L67 38 L64 38 L66 26 L60 26 Z" />
            {/* Camel 3 */}
            <path d="M118 33 L122 21 L130 18 Q134 8 140 9 Q144 10 146 17 L156 17 Q160 11 164 11 L168 13 L165 19 L165 23 L160 25 L160 39 L157 39 L156 28 L144 28 L142 39 L139 39 L140 28 L129 28 L127 39 L124 39 L126 27 L120 27 Z" />
            {/* Camel 4 */}
            <path d="M178 34 L182 22 L190 19 Q194 9 200 10 Q204 11 206 18 L216 18 Q220 12 224 12 L228 14 L225 20 L225 24 L220 26 L220 40 L217 40 L216 29 L204 29 L202 40 L199 40 L200 29 L189 29 L187 40 L184 40 L186 28 L180 28 Z" />
            {/* Lead ropes */}
            <path d="M46 16 Q54 20 62 20 M104 18 Q112 22 122 21 M164 19 Q172 23 182 22" fill="none" stroke="#e5ba56" strokeOpacity="0.22" strokeWidth="0.9" />
          </g>
        </svg>

        <div className="tb">
          {/* Ornate Seljuk Corner Filigree */}
          <svg className="tb-corner tl" viewBox="0 0 44 44" aria-hidden="true">
            <path d="M2 38 L2 8 Q2 2 8 2 L38 2" fill="none" stroke="#e5ba56" strokeWidth="1.5" />
            <path d="M7 28 L7 10 Q7 7 10 7 L28 7" fill="none" stroke="#45cbd3" strokeOpacity="0.65" strokeWidth="1" />
            <polygon points="10,4 13,10 10,16 7,10" fill="#e5ba56" fillOpacity="0.7" />
          </svg>
          <svg className="tb-corner tr" viewBox="0 0 44 44" aria-hidden="true">
            <path d="M2 38 L2 8 Q2 2 8 2 L38 2" fill="none" stroke="#e5ba56" strokeWidth="1.5" />
            <path d="M7 28 L7 10 Q7 7 10 7 L28 7" fill="none" stroke="#45cbd3" strokeOpacity="0.65" strokeWidth="1" />
            <polygon points="10,4 13,10 10,16 7,10" fill="#e5ba56" fillOpacity="0.7" />
          </svg>
          <svg className="tb-corner bl" viewBox="0 0 44 44" aria-hidden="true">
            <path d="M2 38 L2 8 Q2 2 8 2 L38 2" fill="none" stroke="#e5ba56" strokeWidth="1.5" />
            <path d="M7 28 L7 10 Q7 7 10 7 L28 7" fill="none" stroke="#45cbd3" strokeOpacity="0.65" strokeWidth="1" />
            <polygon points="10,4 13,10 10,16 7,10" fill="#e5ba56" fillOpacity="0.7" />
          </svg>
          <svg className="tb-corner br" viewBox="0 0 44 44" aria-hidden="true">
            <path d="M2 38 L2 8 Q2 2 8 2 L38 2" fill="none" stroke="#e5ba56" strokeWidth="1.5" />
            <path d="M7 28 L7 10 Q7 7 10 7 L28 7" fill="none" stroke="#45cbd3" strokeOpacity="0.65" strokeWidth="1" />
            <polygon points="10,4 13,10 10,16 7,10" fill="#e5ba56" fillOpacity="0.7" />
          </svg>

          <div className="tb-grid">
            <div className="tb-hero">
              <div className="tb-brand-head">
                <div className="crest">
                  <svg className="ic" viewBox="0 0 56 56" aria-hidden="true">
                    <circle cx="28" cy="28" r="24" fill="none" stroke="#e5ba56" strokeOpacity="0.38" strokeWidth="1.1" />
                    <circle cx="28" cy="28" r="20.5" fill="none" stroke="#45cbd3" strokeOpacity="0.28" strokeWidth="0.9" strokeDasharray="2 3" />
                    <polygon points="28,5 33.4,22.6 51,28 33.4,33.4 28,51 22.6,33.4 5,28 22.6,22.6" fill="none" stroke="#f0c561" strokeWidth="1.7" strokeLinejoin="miter" />
                    <rect x="15.5" y="15.5" width="25" height="25" fill="none" stroke="#45cbd3" strokeOpacity="0.82" strokeWidth="1.35" transform="rotate(45 28 28)" />
                    <polygon points="28,19 37,28 28,37 19,28" fill="#12858e" stroke="#f7e7b4" strokeWidth="1.2" />
                    <circle cx="28" cy="28" r="3" fill="#f7e7b4" />
                  </svg>
                </div>
                <div className="tb-title-wrap">
                  <div className="tb-kicker">
                    <span>İpek Yolu Atlası</span>
                    <span aria-hidden="true">·</span>
                    <span>Hicrî 626</span>
                    <span aria-hidden="true">·</span>
                    <span>1229</span>
                  </div>
                  <h2>KERVAN</h2>
                </div>
              </div>

              <p className="lead">I. Alâeddin Keykubad’ın Anadolu’su ve Doğu Akdeniz’den Semerkant’a uzanan kadim ticaret yolları.</p>

              <div className="tb-rule" aria-hidden="true">
                <span />
                <svg viewBox="0 0 24 24"><polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" fill="currentColor" /></svg>
                <span />
              </div>

              <div className="tb-features">
                <article className="tb-feat">
                  <div className="tb-feat-ico"><svg className="ic" aria-hidden="true"><use href="#i-market" /></svg></div>
                  <div className="tb-feat-txt">
                    <b>Ucuza al, pahalıya sat</b>
                    <span id="tutN1">Yüzlerce şehirde onlarca mal ticareti yap.</span>
                  </div>
                </article>
                <article className="tb-feat">
                  <div className="tb-feat-ico"><svg className="ic" aria-hidden="true"><use href="#i-map" /></svg></div>
                  <div className="tb-feat-txt">
                    <b>Canlı ticaret haritası</b>
                    <span>Kervan yollarını ve liman hatlarını keşfet, kârlı seferlere çık.</span>
                  </div>
                </article>
                <article className="tb-feat">
                  <div className="tb-feat-ico"><svg className="ic" aria-hidden="true"><use href="#i-caravan" /></svg></div>
                  <div className="tb-feat-txt">
                    <b>Ticaret ağı kur</b>
                    <span>Otomatik kervanlar, atölyeler ve Lonca kontratlarıyla büyü.</span>
                  </div>
                </article>
                <article className="tb-feat">
                  <div className="tb-feat-ico"><svg className="ic" aria-hidden="true"><use href="#i-swords" /></svg></div>
                  <div className="tb-feat-txt">
                    <b>Tarihin dönüm noktaları</b>
                    <span>1243 Kösedağ ve yeni çağlar gelmeden hanedanını güçlendir.</span>
                  </div>
                </article>
              </div>
            </div>

            <div className="tb-panel">
              <div className="tb-panel-head">
                <div>
                  <span className="tb-panel-h">Sefer Hazırlığı</span>
                  <span className="tb-panel-sub"> · 1 Mart 1229</span>
                </div>
                <button
                  id="tutSkipBtn"
                  type="button"
                  className="tb-skip"
                  onClick={() => actions.tutOk(true)}
                  aria-label="Rehberi atla ve doğrudan oyuna başla"
                >
                  Rehberi Atla →
                </button>
              </div>

              <div className="tb-form">
                <label className="tb-field">
                  <span className="tb-field-lbl">Tüccar Adın</span>
                  <input id="startName" type="text" maxLength={24} placeholder="Örn. Hacı Kemal" autoComplete="off" />
                </label>

                <label className="tb-field">
                  <span className="tb-field-lbl">Başlangıç Şehri</span>
                  <div className="tb-select-wrap">
                    <select
                      id="startCity"
                      onChange={(e) => {
                        const nextIdx = Number(e.target.value);
                        if (!Number.isNaN(nextIdx)) setSelectedCityIdx(nextIdx);
                      }}
                    ></select>
                    <svg className="tb-select-chev" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </label>
              </div>

              <section className="city-preview" aria-live="polite" aria-label="Seçilen şehir önizlemesi">
                <div className="city-preview-top">
                  <div className="city-preview-title">
                    <span className="city-swatch" style={{ backgroundColor: preview.stateColor }} aria-hidden="true" />
                    <div>
                      <h4>{preview.name}</h4>
                      <div className="city-preview-meta">
                        <span>{preview.stateName}</span>
                        {preview.ruler && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{preview.ruler}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  {(preview.populationLabel || preview.specialty) && (
                    <div className="city-preview-spec">
                      {preview.specialty && <span>{preview.specialty}</span>}
                      {preview.specialty && preview.populationLabel && <span aria-hidden="true">·</span>}
                      {preview.populationLabel && <span className="tabular-nums">{preview.populationLabel}</span>}
                    </div>
                  )}
                </div>

                <div className="city-preview-goods">
                  <span className="city-preview-label">Öne çıkan yerel mallar</span>
                  <div className="city-goods-grid">
                    {preview.localGoods.map((good) => (
                      <span key={good.idx} className="city-good-item">
                        <span className="city-good-ico" aria-hidden="true">{good.icon}</span>
                        <span>{good.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <p className="city-preview-note">{preview.note}</p>
              </section>

              <button id="tutOkBtn" data-start="true" className="btn pri block tb-cta" onClick={() => actions.tutOk()}>
                <svg className="ic" aria-hidden="true"><use href="#i-play" /></svg>
                <span>Kervanı Yola Çıkar</span>
              </button>
              <p className="tb-hint">Başlamak için Enter veya Boşluk · Haritada WASD/Oklar · Esc ile duraklat</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
