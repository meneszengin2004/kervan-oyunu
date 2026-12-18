import type { CityEconProfile, DiplomacyPerk } from "./economy.ts";
import type { CityArbitrageReport, SeenEntry } from "./mechanics.ts";
import type { City, GameState, Good, RoutePlan, StateInfo, TaxInfo, WorldEconomyEvent } from "./types.ts";
import type { MountainPass, TerrainZone, TraitDef, WarDef, WorkshopDef } from "./worldData.ts";
import type { PerishableSpoilageRisk } from "./goods.ts";
import { escapeHtml } from "./html.ts";
import {
  chainMultiStopRoute,
  compareRouteProfiles,
  MAX_ROUTE_STOPS,
  type RouteProfile,
} from "./routing.ts";
import { describePathWeather, type RouteWeatherSegment } from "./weather.ts";

export type MapSearchFilter = "all" | "ports" | "owned" | "guild" | "profit";

export interface MapViewEngine {
  resize(force?: boolean): void;
  mount(cv: HTMLCanvasElement, wrap: HTMLElement): void;
  mountMini(cv: HTMLCanvasElement | null): void;
  unmount(): void;
  sync(): void;
  flyTo(wx: number, wy: number, z: number, dur?: number): void;
}

export interface MapViewDependencies {
  S: GameState;
  C: City[];
  G: Good[];
  STATES: Record<string, StateInfo>;
  CAPS: ReadonlySet<string>;
  ADJ: Array<Array<{ to: number }>>;
  WS: WorkshopDef[];
  HISTORICAL_POP: Record<string, { pop: number; spec: string; note: string }>;
  cityProfile: (ci: number) => CityEconProfile;
  edgeRisk: (a: number, b: number) => number;
  worldEvFor: (ci: number) => WorldEconomyEvent[];
  mapGood: number;
  mapFull: boolean;
  showMinimap: boolean;
  mapLegend: boolean;
  mapToolsOpen: boolean;
  mapPillsOpen: boolean;
  mapZoom: number;
  mapInited: boolean;
  defaultZoomForViewport: (w: number, h: number, saved?: number) => number;
  XY: (ci: number) => [number, number];
  MapEng: MapViewEngine;
  activeWars: () => WarDef[];
  ssn: () => { n: string; e: string };
  yr: () => number;
  day: () => number;
  cityDisplayName: (name: string) => string;
  sel: number | null;
  selRoad: [number, number] | null;
  isSeaEdge: (a: number, b: number) => boolean;
  terrainOf: (a: number, b: number) => { z: TerrainZone | null; pass: MountainPass | null };
  km: (a: number, b: number) => number;
  edgeSecs: (a: number, b: number, overland?: boolean) => number;
  SILK: string[];
  tax: (c?: number, g?: number) => number;
  TAXS: Record<string, TaxInfo>;
  ssnIdx: () => number;
  go: (to: number, mode?: string) => void;
  ic: (name: string) => string;
  ctT: (c: number) => TraitDef[];
  seenFreshnessInfo: (ci: number) => { known: boolean; ageDays: number; label: string; cls: string };
  stateBadgeHtml: (st: string) => string;
  lv: (ci: number) => number;
  tab: string;
  setFull: (value: boolean) => void;
  render: () => void;
  findPath: (from: number, to: number, allowSea: boolean, mode?: string) => RoutePlan;
  routeMode: string;
  routeWaypoints: number[];
  mapSearchFilter: MapSearchFilter;
  mapSheetCollapsed: boolean;
  edgeToll: (a: number, b: number) => number;
  ensureStock: () => void;
  evaluateCityArbitrage: (params: {
    fromCityIdx: number;
    targetCityIdx: number;
    inv: number[];
    avg: number[];
    gold: number;
    freeCap: number;
    fromBuyPrices: number[];
    fromStock: number[];
    seen: Record<string, SeenEntry | 1 | undefined>;
  }) => CityArbitrageReport;
  totalCap: () => number;
  L: () => number;
  pr: (city: number, good: number) => number;
  isAlcohol: (good: number) => boolean;
  isMuslimCity: (city: number) => boolean;
  countCorridorEdges: (path: number[], hanLevels: number[]) => number;
  fmt: (n: number) => string;
  setMapZoom: (v: number) => void;
  setMapCenter: (v: [number, number]) => void;
  setMapInited: (v: boolean) => void;
  getSpoilageRisk?: (toCity: number, tripSecs: number) => PerishableSpoilageRisk;
  dipPerkInfo?: (cityIdx: number) => DiplomacyPerk;
}

/** Map shell, city cards and route details. State stays owned by runtime. */
export function createMapUI(readDeps: () => MapViewDependencies) {
  const MAP_MODES=[
    {v:-1,l:"Siyasi",i:"flag"},{v:-5,l:"Coğrafi",i:"layers"},{v:-3,l:"Ticari",i:"trend"},{v:-4,l:"Tehlike",i:"skull"},{v:-2,l:"Vergi",i:"tax"},{v:-6,l:"Ekonomi",i:"coin"},{v:-9,l:"Ticaret Akışı",i:"route"},{v:-7,l:"İklim",i:"sun"},{v:-8,l:"Mülklerim",i:"invest"}
  ];
  function collectWeatherSegs(path: number[]): RouteWeatherSegment[] {
    const { isSeaEdge, terrainOf } = readDeps();
    const segs: RouteWeatherSegment[] = [];
    for (let k = 0; k < path.length - 1; k++) {
      const u = path[k];
      const v = path[k + 1];
      const t = terrainOf(u, v);
      segs.push({
        sea: isSeaEdge(u, v),
        terrainKind: t.z ? t.z[7] : null,
        passName: t.pass ? t.pass[0] : null,
      });
    }
    return segs;
  }
  function cityEcon(i: number) {
    const { cityProfile,G,ADJ,edgeRisk,S,WS,worldEvFor,HISTORICAL_POP,C } = readDeps();
const prof=cityProfile(i),gn=(k: number)=>G[k]?G[k][1]+G[k][0]:"";
  const ad=ADJ[i]||[],avg=ad.length?ad.reduce((s,e)=>s+edgeRisk(i,e.to),0)/ad.length:.2;
  const sec=Math.max(0,Math.min(100,Math.round(100-avg*220))),vol=Math.round((S.vol||{})[i]||0);
  const wsList=prof.workshopAffinities.map(k=>WS[k]?.e+WS[k]?.n.split(" ")[0]).join(", ");
  const evs=worldEvFor(i).map(e=>`<span class="tag">${escapeHtml(e.title)}</span>`).join(" ");
  const histNote=!prof.isEstimate&&HISTORICAL_POP[C[i].n]?.note?`<div class="sh-econ-cell wide">📜 ${HISTORICAL_POP[C[i].n].note}</div>`:"";
  return `<div class="sh-econ-grid">
    <div class="sh-econ-cell"><small>Uzmanlık &amp; Nüfus</small><b>${prof.specialtyLabel}</b> · ~${prof.population.toLocaleString("tr-TR")}${prof.isEstimate?" <small style=\"display:inline;color:var(--mut);text-transform:none\">(tahmin)</small>":""}</div>
    <div class="sh-econ-cell"><small>Kapasite · Güvenlik</small><b>%${Math.round(prof.prodCap*100)}</b> kap. · <b>%${sec}</b> güv. · ${vol} hacim</div>
    <div class="sh-econ-cell"><small>Ana &amp; İkincil Üretim</small><b>${prof.primaryGoods.map(gn).join(" ")}</b>${prof.secondaryGoods.length?` · ${prof.secondaryGoods.slice(0,2).map(gn).join(" ")}`:""}</div>
    <div class="sh-econ-cell"><small>İhtiyaç${prof.importDeps.length?" &amp; İthalat":""}</small><b>${prof.consumptionNeeds.slice(0,3).map(gn).join(" ")}</b>${prof.importDeps.length?` · ${prof.importDeps.slice(0,2).map(gn).join(" ")}`:""}</div>
    ${wsList?`<div class="sh-econ-cell wide"><small>Uygun Atölyeler</small>${wsList}</div>`:""}
    ${histNote}
    ${evs?`<div class="sh-econ-cell wide">${evs}</div>`:""}
  </div>`;
}
  const mapUI={
  shellHtml(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapToolsOpen,mapPillsOpen,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    const modes=MAP_MODES.map(m=>`<button class="mx-chip${mapGood===m.v?" on":""}" data-mv="${m.v}" data-action="setMapGood" data-arg="${m.v}">${ic(m.i)}<span>${m.l}</span></button>`).join("");
    const goodSel=`<label class="mx-chip mx-sel${mapGood>=0?" on":""}">${ic("coin")}<select id="mxGood" aria-label="Mal fiyat katmanı" data-action="setMapGood"><option value="-1"${mapGood<0?" selected":""}>Mal fiyatı…</option>${G.map((g,i)=>`<option value="${i}"${mapGood===i?" selected":""}>${g[1]} ${g[0]}</option>`).join("")}</select></label>`;
    return `<section class="mapx${mapFull?" fs":""}" id="mapShell">
  <div class="mx-stage" id="mapWrap">
    <canvas id="mapc" role="img" aria-label="1229 ticaret haritası"></canvas>
    <div class="mx-vig" aria-hidden="true"></div>
    <div class="mx-top">
      <div class="mx-modes" id="mxModes">${modes}${goodSel}</div>
      <div class="mx-pills${mapPillsOpen?" open":""}" id="mxPills"></div>
    </div>
    <div class="mx-ctrl${mapToolsOpen?" tools-open":""}" id="mxCtrl">
      <button data-action="toggleMapSearch" aria-label="Şehir ara" title="Şehir ara" id="mxSearchBtn">${ic("search")}</button>
      <button data-action="zoomMap" data-arg="0.6" aria-label="Yakınlaştır" title="Yakınlaştır">${ic("plus")}</button>
      <button data-action="zoomMap" data-arg="-0.6" aria-label="Uzaklaştır" title="Uzaklaştır">${ic("minus")}</button>
      <button data-action="focusCity" aria-label="Konumuma odakla" title="Konumuma odakla">${ic("locate")}</button>
      <button data-action="toggleMapTools" id="mxMoreBtn" class="mx-more-btn${mapToolsOpen?" on":""}" aria-label="Diğer harita araçları" aria-expanded="${mapToolsOpen?"true":"false"}">${ic("more")}</button>
      <div class="mx-ctrl-extra" id="mxCtrlExtra">
        <button data-action="toggleFull" id="mxFull" aria-label="Tam ekran" title="Tam ekran">${ic(mapFull?"fullx":"full")}</button>
        <button data-action="toggleMinimap" id="mxMiniBtn" aria-label="Mini harita" title="Mini harita" class="${showMinimap?"on":""}">${ic("map2")}</button>
        <button data-action="toggleLegend" id="mxLegBtn" aria-label="Lejant" title="Lejant" class="${mapLegend?"on":""}">${ic("info")}</button>
      </div>
    </div>
    <div class="mx-zoom" id="mapZoomLbl">${mapZoom.toFixed(1)}×</div>
    <div class="mx-search" id="mxSearch" hidden>
      <div class="mx-search-in">${ic("search")}<input id="mxSearchInp" type="search" placeholder="Şehir ara…" autocomplete="off" data-action="onMapSearch" aria-label="Şehir ara"><button data-action="closeMapSearch" aria-label="Aramayı kapat">${ic("close")}</button></div>
      <div class="mx-sfilters" id="mxSearchFilters" role="tablist" aria-label="Şehir filtreleri">
        <button type="button" class="mx-sfilter on" data-action="setMapSearchFilter" data-arg="all">Tümü</button>
        <button type="button" class="mx-sfilter" data-action="setMapSearchFilter" data-arg="ports">Limanlar</button>
        <button type="button" class="mx-sfilter" data-action="setMapSearchFilter" data-arg="owned">Ambar/Mülk</button>
        <button type="button" class="mx-sfilter" data-action="setMapSearchFilter" data-arg="guild">Lonca Görevi</button>
        <button type="button" class="mx-sfilter" data-action="setMapSearchFilter" data-arg="profit">Kârlı Pazar</button>
      </div>
      <div id="mapSearchRes" class="mx-search-res"></div>
    </div>
    <canvas id="mapmini" class="mx-mini" aria-label="Mini harita"></canvas>
    <div class="mx-legend" id="mxLegend" hidden></div>
  </div>
  <aside class="mx-sheet" id="mxSheet" aria-label="Şehir bilgisi"></aside>
</section>`;
  },

  /* render() çağırır: kabuk yoksa kurar, varsa yalnızca eşitler */
  show(app: HTMLElement){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    let shell=document.getElementById("mapShell");
    if(!shell){
      app.innerHTML=this.shellHtml();
      this.mount();
    }else{
      this.syncHud();
      requestAnimationFrame(()=>{
        if(shell&&shell.isConnected)MapEng.resize();
      });
    }
    MapEng.sync();
    this.refresh();
  },
  mount(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    const cv=document.getElementById("mapc"),wrap=document.getElementById("mapWrap");
    if(!(cv instanceof HTMLCanvasElement)||!wrap)return;
    const rect=wrap.getBoundingClientRect();
    const hasSize=rect.width>=1&&rect.height>=1;
    if(hasSize&&!mapInited){
      const W=Math.max(120,Math.round(rect.width)),H=Math.max(120,Math.round(rect.height));
      setMapZoom(defaultZoomForViewport(W,H,S.defZoom));setMapCenter(XY(S.trip?S.trip.from:S.at));setMapInited(true);
    }
    MapEng.mount(cv,wrap);
    const miniEl=document.getElementById("mapmini");
    const mini=miniEl instanceof HTMLCanvasElement?miniEl:null;
    MapEng.mountMini(mini);
    if(mini)mini.style.display=showMinimap?"":"none";
    this.syncHud();
    requestAnimationFrame(()=>{
      if(!wrap.isConnected)return;
      const r2=wrap.getBoundingClientRect();
      if(r2.width>=1&&r2.height>=1&&!readDeps().mapInited){
        const W2=Math.max(120,Math.round(r2.width)),H2=Math.max(120,Math.round(r2.height));
        setMapZoom(defaultZoomForViewport(W2,H2,S.defZoom));setMapCenter(XY(S.trip?S.trip.from:S.at));setMapInited(true);
      }
      MapEng.resize(true);
    });
  },
  unmount(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();
    MapEng.unmount();
  },

  syncHud(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapToolsOpen,mapPillsOpen,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    const $$=(id:string)=>document.getElementById(id);
    document.querySelectorAll<HTMLElement>("#mxModes .mx-chip[data-mv]").forEach(b=>b.classList.toggle("on",+(b.dataset.mv??"-1")===mapGood));
    const gs=$$("mxGood") as HTMLSelectElement | null;if(gs){gs.value=mapGood>=0?String(mapGood):"-1";gs.parentElement?.classList.toggle("on",mapGood>=0)}
    const sh=$$("mapShell");if(sh)sh.classList.toggle("fs",!!mapFull);
    const ct=$$("mxCtrl");if(ct)ct.classList.toggle("tools-open",!!mapToolsOpen);
    const mrb=$$("mxMoreBtn");if(mrb){mrb.classList.toggle("on",!!mapToolsOpen);mrb.setAttribute("aria-expanded",mapToolsOpen?"true":"false")}
    const fb=$$("mxFull");if(fb){fb.innerHTML=ic(mapFull?"fullx":"full");fb.setAttribute("aria-label",mapFull?"Tam ekrandan çık":"Tam ekran")}
    const mb=$$("mxMiniBtn");if(mb)mb.classList.toggle("on",showMinimap);
    const mn=$$("mapmini");if(mn)mn.style.display=showMinimap?"":"none";
    const lb=$$("mxLegBtn");if(lb)lb.classList.toggle("on",!!mapLegend);
    const lg=$$("mxLegend");if(lg){lg.hidden=!mapLegend;if(mapLegend)lg.innerHTML=this.legendHtml()}
    const { mapSearchFilter } = readDeps();
    document.querySelectorAll<HTMLElement>("#mxSearchFilters .mx-sfilter").forEach(b=>{
      b.classList.toggle("on", (b.dataset.arg || "all") === mapSearchFilter);
    });
    // üst bilgi hapları
    const wars=activeWars();
    const activeWorldEvs=(S.worldEv||[]).filter(e=>e.untilDay>=day()).slice(0,2);
    const fair=S.fair;
    const hasFair=!!(fair&&fair.until>=day());
    const pills=mapFull?[`<span class="mx-pill">${ssn().e} ${ssn().n} • ${yr()}</span>`]:[];
    if(wars.length)pills.push(`<span class="mx-pill war">${ic("swords")} ${wars.length} savaş</span>`);
    if(fair&&fair.until>=day())pills.push(`<span class="mx-pill gold">✦ ${cityDisplayName(C[fair.c].n)} panayırı</span>`);
    activeWorldEvs.forEach(e=>{const rem=Math.max(1,e.untilDay-day()+1);pills.push(`<span class="mx-pill${e.kind==="revival"||e.kind==="privilege"?" gold":" war"}" title="${escapeHtml(e.desc||"")}">🌍 ${escapeHtml(e.title)} (${rem}g)</span>`);});
    const sumParts:string[]=[];
    if(wars.length)sumParts.push(`${ic("swords")} ${wars.length}`);
    if(hasFair)sumParts.push("✦ Panayır");
    if(activeWorldEvs.length)sumParts.push(`🌍 ${activeWorldEvs.length} olay`);
    if(!sumParts.length&&mapFull)sumParts.push(`${ssn().e} ${yr()}`);
    const pe=$$("mxPills");
    if(pe){
      pe.classList.toggle("open",!!mapPillsOpen);
      if(!pills.length){pe.innerHTML="";}
      else{
        const hasWarTone=wars.length>0||activeWorldEvs.some(e=>!(e.kind==="revival"||e.kind==="privilege"));
        pe.innerHTML=`<button type="button" class="mx-pill mx-pills-sum${hasWarTone?" war":" gold"}${mapPillsOpen?" on":""}" id="mxPillsToggle" data-action="toggleMapPills" aria-label="Harita olay özetleri" aria-expanded="${mapPillsOpen?"true":"false"}">${sumParts.join(" · ")} <span class="mx-pills-chev">${mapPillsOpen?"▴":"▾"}</span></button><div class="mx-pills-list">${pills.join("")}</div>`;
      }
    }
  },
  legendHtml(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    const ow_=mapGood===-8?`<div><i class="lg-dot" style="background:#d4a22c"></i>Mülk, İkta, Liman, Ambar veya Han bulunan şehirler</div><div><span>⛵</span>Otonom ticaret gemisi • <span>🐪</span>Kervan</div>`:"";
    const pr_=mapGood===-3?`<div><i class="lg-dot" style="background:#4a7a5c"></i>Elindeki mal kârla satılır</div><div><i class="lg-dot" style="background:#9a6b1c"></i>Pazar fırsatı</div>`:"";
    const fl_=mapGood===-9?`<div><i class="lg-line flow"></i>Yoğun ticaret akışı &amp; yüksek kâr koridoru</div><div><i class="lg-line"></i>Düşük/soğuk ticaret hattı</div>`:"";
    return `<h4>1229 İpek Yolu Atlası</h4><div class="lg-grid">
      <div><i class="lg-dot cur"></i>Bulunduğun şehir</div><div><i class="lg-dot dest"></i>Seçili hedef</div>
      <div><i class="lg-line silk"></i>İpek Yolu ana hattı</div><div><i class="lg-line sea"></i>Deniz yolu</div>
      <div><i class="lg-line gold"></i>Kara yolu</div><div><i class="lg-han"></i>Taş kervansaray</div>
      <div><i class="lg-star"></i>Başkent (Selçuklu yıldızı)</div><div><i class="lg-hub"></i>Büyük ticaret merkezi</div>
      <div><i class="lg-port"></i>Liman şehri</div><div><i class="lg-micro war"></i>Savaş bölgesi</div>
      <div><i class="lg-micro fair"></i>Açık panayır</div><div><i class="lg-micro hold"></i>Ambar / Liman / İkta mülkü</div>
      <div><i class="lg-micro risk"></i>Yüksek baskın/fırtına riski</div><div>★ Han seviyesi • ! Olay • ⚑ Sefer</div>${ow_}${pr_}${fl_}
    </div>
    <p>Katmanlar: Siyasi, Coğrafi, Ticari, Tehlike, Vergi, Ekonomi (refah halkaları ve ticaret hatları), Ticaret Akışı (fiyat farkı ve kervan/filo yoğunluğu ısı haritası), İklim (dağ, çöl, ova) ve Mülklerim. Yanıp sönen halkalar aktif panayır, kıtlık/bolluk veya cephe hatlarını gösterir; hedef seçildiğinde kesikli hayalet hat alternatif hızlı/güvenli rotayı karşılaştırır.</p><p>Yola dokun: mesafe, süre, vergi, han, iklim koşulu ve baskın riski. Şehir, kervan veya gemiye dokunup odaklan ve canlı yük/süre bilgisini izle; ok tuşları/WASD veya sürüklemeyle gez, tekerlekle yakınlaştır.</p>`;
  },

  /* durum değişince: şehir kartı / sefer paneli + motor */
  refresh(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    const { mapSheetCollapsed } = readDeps();
    const sheet=document.getElementById("mxSheet");
    if(sheet){const mapSheet=sheet as HTMLElement & {_h?:string};const h=this.sheetHtml();if(mapSheet._h!==h){mapSheet.innerHTML=h;mapSheet._h=h}mapSheet.classList.toggle("open",!!h);mapSheet.classList.toggle("collapsed",!!h&&!!mapSheetCollapsed);const w=document.getElementById("mapWrap");if(w){w.classList.toggle("has-sheet",!!h);w.classList.toggle("sheet-collapsed",!!h&&!!mapSheetCollapsed)}}
    MapEng.sync();
  },

  sheetHtml(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    const { mapSheetCollapsed } = readDeps();
    const mobBar=(label:string)=>`<button type="button" class="sh-mob-bar" data-action="toggleMapSheetCollapsed" aria-expanded="${mapSheetCollapsed?"false":"true"}" aria-label="${mapSheetCollapsed?"Alt paneli genişlet":"Alt paneli küçült"}"><span class="sh-mob-grip"></span><span class="sh-mob-lbl">${escapeHtml(label)}</span><span class="sh-mob-chev">${mapSheetCollapsed?"▴":"▾"}</span></button>`;
    if(selRoad&&!S.trip)return mobBar(`${C[selRoad[0]].n} ⇄ ${C[selRoad[1]].n}`)+this.roadCard();
    const T=S.trip;
    if(T){
      const path=T.path||[T.from,T.to];
      const names=path.map(i=>C[i].n);
      const mid=names.length>4?[names[0],"…",names[names.length-1]]:names;
      const curNode=path[T.passed||0]??T.from;
      const molaFree=(S.ks&&S.ks[curNode]>0)||0;
      const wxHint=describePathWeather(ssnIdx(),collectWeatherSegs(path));
      let h=mobBar(mid.join(" → "))+`<div class="sh-trip">
        <div class="sh-row"><div class="sh-ico trip">${ic(T.hasSea?"ship":"caravan")}</div>
        <div class="sh-main"><b>${mid.join(" → ")}</b><small>${T.hasSea?"Deniz & kara":"Kara"} · Moral %${Math.round(T.morale??84)} · kalan <span id="left" data-eta="1"></span></small></div>
        ${(!T.molaUsed&&!S.enc)?`<button class="btn sm" data-action="restOnTrip" title="Kervansarayda dinlen">🕌 Mola <em>${molaFree?"0":"35"}</em></button>`:""}
        ${(!T.hasSea&&!T.boosted&&!S.enc)?`<button class="btn sm gold" data-action="boostTrip">${ic("trend")} Hızlan <em>120</em></button>`:""}</div>
        <div class="sh-weather ${wxHint.tone}"><span class="sh-wx-ico">${wxHint.icon}</span><span><b>${escapeHtml(wxHint.title)}:</b> ${escapeHtml(wxHint.detail)}</span></div>
        <div class="pb"><i id="bar"></i></div></div>`;
      if(sel!==null&&sel!==undefined&&C[sel])h+=this.cityCard(sel,true);
      return h;
    }
    if(sel===null||sel===undefined||!C[sel])return "";
    return mobBar(cityDisplayName(C[sel].n))+this.cityCard(sel,false);
  },

  roadCard(){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited } = readDeps();

    if(!selRoad)return "";
    const [a,b]=selRoad,sea=isSeaEdge(a,b),t=terrainOf(a,b);
    const k=Math.round(km(a,b)),secs=edgeSecs(a,b,true),rk=Math.round(edgeRisk(a,b)*100),rkc=rk>=28?"bad":rk>=16?"mid":"good";
    const han=(S.ks[a]||0)+(S.ks[b]||0);
    const main=typeof SILK!=="undefined"&&SILK.includes(C[a].n)&&SILK.includes(C[b].n);
    const kind=sea?"Deniz yolu":(main?"İpek Yolu ana hattı":"Kara yolu");
    const tr=t.z?t.z[0]+(t.z[5]>1.02?" (yavaş)":t.z[5]<.98?" (hızlı)":""):(sea?"Açık deniz":"Açık arazi");
    const wxHint=describePathWeather(ssnIdx(),[{sea,terrainKind:t.z?t.z[7]:null,passName:t.pass?t.pass[0]:null}]);
    const stat=(l:string,v:string|number,cl="")=>`<div class="sh-stat ${cl}"><small>${l}</small><b>${v}</b></div>`;
    return `<div class="sh-city"><div class="sh-head"><div class="sh-title"><b>${C[a].n} ⇄ ${C[b].n}</b></div><button class="sh-x" data-action="clearSelRoad" aria-label="Yol kartını kapat">${ic("close")}</button></div>
      <div class="sh-sub">${kind} • ${tr}${t.pass?` • ${t.pass[0]}`:""}</div>
      <div class="sh-stats">${stat("Mesafe",k+" km")}${stat("Süre",secs+" sn")}${stat("Baskın riski","%"+rk,rkc)}${stat("Han",han+" seviye")}</div>
      <div class="sh-weather ${wxHint.tone}"><span class="sh-wx-ico">${wxHint.icon}</span><span><b>${escapeHtml(wxHint.title)}:</b> ${escapeHtml(wxHint.detail)}</span></div>
      <div class="sh-econ">${ic("tax")} Vergi: ${C[a].n} %${Math.round(tax(a)*100)} • ${C[b].n} %${Math.round(tax(b)*100)}<br>${ic("warn")} Sefer ücretsizdir; maliyet, baskında yük kaybı riskidir (%${rk}).</div>
      <div class="sh-act"><button class="btn pri" data-action="go" data-arg="${b}">${ic("route")} Sefer: ${C[b].n}</button><button class="btn" data-action="go" data-arg="${a}" aria-label="Ters yön: ${C[a].n}" title="Ters yön: ${C[a].n}">⇄</button></div></div>`;
  },

  cityCard(i: number, noTravel: boolean){
    const { S,C,G,STATES,CAPS,ADJ,WS,HISTORICAL_POP,cityProfile,edgeRisk,worldEvFor,
      mapGood,mapFull,showMinimap,mapLegend,mapZoom,mapInited,defaultZoomForViewport,XY,MapEng,
      activeWars,ssn,yr,day,cityDisplayName,sel,selRoad,isSeaEdge,terrainOf,km,edgeSecs,SILK,tax,TAXS,
      ssnIdx,go,ic,ctT,seenFreshnessInfo,stateBadgeHtml,lv,tab,setFull,render,findPath,
      routeMode,routeWaypoints,edgeToll,ensureStock,evaluateCityArbitrage,totalCap,L,pr,isAlcohol,isMuslimCity,
      countCorridorEdges,fmt,setMapZoom,setMapCenter,setMapInited,getSpoilageRisk,dipPerkInfo } = readDeps();

    const c=C[i],st=STATES[c.st],cap=CAPS.has(c.n)||i===0;
    const here=i===S.at;
    const T=ctT(i);
    const fresh=seenFreshnessInfo(i);
    const head=`<div class="sh-head"><div class="sh-title"><b>${cityDisplayName(c.n)}</b>${stateBadgeHtml(c.st)}${cap?`<span class="tag cap">başkent</span>`:""}<span class="sh-fresh ${fresh.cls}">${fresh.label}</span></div>
      <button class="sh-x" data-action="clearSel" aria-label="Şehir kartını kapat">${ic("close")}</button></div>`;
    const sub=`<div class="sh-sub">${st.r?`${ic("user")} ${st.r} • `:""}${TAXS[c.st]?`${TAXS[c.st].n} %${Math.round(tax(i)*100)}`:""} • Refah ${lv(i)}/5${(S.ks[i]||0)?` • Han ${S.ks[i]}/3`:""}${isMuslimCity(i)?" • 🔒 Alkol yasak":""}</div>`;
    let trait="";
    if(T.length)trait=`<div class="sh-tags">${T.map(t=>`<span class="tag">${t.e} ${t.n}</span>`).join("")}</div>`;
    if(here){
      return `<div class="sh-city">${head}${sub}${trait}${cityEcon(i)}<div class="sh-act"><button class="btn pri" data-action="goMarketFromMap">${ic("market")} Pazara git</button></div></div>`;
    }
    const activeProfile: RouteProfile = routeMode === "safe" || routeMode === "cheap" ? routeMode : "fast";
    const rt=findPath(S.at,i,true,activeProfile);
    const profiles=compareRouteProfiles({
      from:S.at,
      to:i,
      findByMode:(a,b,m)=>findPath(a,b,true,m),
      edgeToll,
    });
    const activeProfOpt=profiles.find(p=>p.mode===activeProfile)||profiles[0];
    const rk=Math.round(rt.risk*100);
    const rkc=rk>=28?"bad":rk>=16?"mid":"good";
    const evs=(S.ev||[]).filter(e=>e.c===i&&e.until>=day()).map(e=>`${G[e.g][0]} ${e.m>1?"kıtlığı":"bolluğu"}`);
    ensureStock();
    const arb=evaluateCityArbitrage({
      fromCityIdx:S.at,
      targetCityIdx:i,
      inv:S.inv,
      avg:S.avg,
      gold:S.gold,
      freeCap:Math.max(0,totalCap()-L()),
      fromBuyPrices:G.map((_,gi)=>pr(S.at,gi)),
      fromStock:S.stock[S.at]||[],
      seen:S.seen||{},
    });
    const lossLeads=G.map((g,gi)=>{
      const q=S.inv[gi]||0;
      if(q<=0)return null;
      if(isAlcohol(gi)&&isMuslimCity(i))return `${g[0]} (🔒 Yasak)`;
      const snRaw=(S.seen||{})[`${i}-${gi}`];
      const sn=typeof snRaw==="object"&&snRaw!==null?snRaw:null;
      if(!sn)return null;
      const diff=Math.round(sn.p-(S.avg[gi]||0));
      return diff<0?`${g[0]} (${diff} 🪙)`:null;
    }).filter(Boolean);
    const safeSellLeads=arb.sellLeads.filter(l=>!(isAlcohol(l.goodIdx)&&isMuslimCity(i)));
    const safeHoldProfit=safeSellLeads.reduce((a,l)=>a+l.totalProfit,0);
    const sellBlock=safeSellLeads.length
      ?`<div class="sh-arb-block good"><div class="sh-arb-title"><span>📦 Elindeki Kârlı Satışlar</span><span class="pos">+${fmt(safeHoldProfit)} 🪙</span></div>${safeSellLeads.slice(0,3).map(l=>`${G[l.goodIdx][1]} ${G[l.goodIdx][0]} ×${l.qty} <b class="pos">+${l.unitProfit}/br</b>`).join(" · ")}</div>`
      :(L()>0&&!fresh.known?`<div class="sh-arb-block">Elde ${L()} yük var ancak ${cityDisplayName(c.n)} fiyatları henüz bilinmiyor.</div>`:"");
    const lossBlock=lossLeads.length?`<div class="sh-arb-block loss"><div class="sh-arb-title"><span>⚠️ Zarar / Kısıtlı Mallar</span></div>${lossLeads.slice(0,3).join(" · ")}</div>`:"";
    const buyBlock=arb.bestBuyLead
      ?`<div class="sh-lead"><div><b>🛒 Buradan Alıp Götür:</b> ${arb.bestBuyLead.qty} ${G[arb.bestBuyLead.goodIdx][0]} (${arb.bestBuyLead.unitBuy} → ${arb.bestBuyLead.targetSell} 🪙, <b class="pos">+${fmt(arb.bestBuyLead.totalProfit)} 🪙</b>)</div>${noTravel?`<button class="btn sm pri" disabled title="Sefer sürerken alım yapılamaz">Yükle &amp; Git</button>`:`<button class="btn sm pri" data-action="buyAndGo" data-arg="${i}" data-arg2="${arb.bestBuyLead.goodIdx}" data-arg3="${arb.bestBuyLead.qty}">Yükle &amp; Git</button>`}</div>`
      :(fresh.known?`<div class="sh-arb-block">Bu şehir için kârlı alış arbitrajı görünmüyor.</div>`:"");
    const arbSection=`<div class="sh-arb">${sellBlock}${lossBlock}${buyBlock}</div>`;
    const inWp=routeWaypoints.includes(i);
    const wpFull=routeWaypoints.length>=MAX_ROUTE_STOPS&&!inWp;
    let wpBox="";
    if(routeWaypoints.length>0&&!noTravel){
      const wpSummary=chainMultiStopRoute({
        from:S.at,
        waypoints:routeWaypoints,
        secsPerDay:24,
        findLeg:(a,b)=>findPath(a,b,true,activeProfile),
        edgeKm:(a,b)=>km(a,b),
        edgePass:(a,b)=>{
          const p=terrainOf(a,b).pass;
          return p?{name:p[0],tollPct:p[3]}:null;
        },
        edgeToll,
        legProfit:(a,b)=>{
          const rArb=evaluateCityArbitrage({
            fromCityIdx:a,
            targetCityIdx:b,
            inv:a===S.at?S.inv:G.map(()=>0),
            avg:S.avg,
            gold:S.gold,
            freeCap:Math.max(0,totalCap()-L()),
            fromBuyPrices:G.map((_,gi)=>pr(a,gi)),
            fromStock:(S.stock[a]||[]),
            seen:S.seen||{},
          });
          return a===S.at?rArb.totalHoldProfit+(rArb.bestBuyLead?.totalProfit||0):(rArb.bestBuyLead?.totalProfit||0);
        },
      });
      const chips=wpSummary.waypoints.map((wi,idx)=>`<span class="sh-wp-chip"><b>${idx+1}</b> ${escapeHtml(cityDisplayName(C[wi].n))} <button type="button" data-action="removeWaypoint" data-arg="${wi}" aria-label="${escapeHtml(cityDisplayName(C[wi].n))} durağını çıkar">×</button></span>`).join(`<span class="sh-wp-arr">→</span>`);
      const passLine=wpSummary.passes.length?`<div class="sh-wp-meta">⛰️ Geçitler: ${escapeHtml(wpSummary.passes.join(", "))}</div>`:"";
      const firstWp=wpSummary.waypoints[0];
      wpBox=`<div class="sh-wp-box">
        <div class="sh-wp-head"><span>Çoklu Durak Planı (${wpSummary.waypoints.length}/${MAX_ROUTE_STOPS})</span><button type="button" class="sh-wp-clr" data-action="clearWaypoints">Temizle</button></div>
        <div class="sh-wp-list">${chips}</div>
        <div class="sh-wp-metrics"><span>~${wpSummary.totalDays} gün</span><span>${wpSummary.totalKm} km</span><span>%${Math.round(wpSummary.combinedRisk*100)} risk</span><span>${wpSummary.totalTollCost} 🪙 masraf</span>${wpSummary.estimatedProfit>0?`<span class="pos">+${fmt(wpSummary.estimatedProfit)} 🪙</span>`:""}</div>
        ${passLine}
        ${wpSummary.reachable&&firstWp!==undefined?`<button type="button" class="btn sm gold sh-wp-go" data-action="go" data-arg="${firstWp}">${ic("route")} İlk Durağa Çık (${escapeHtml(cityDisplayName(C[firstWp].n))})</button>`:`<div class="sh-wp-meta bad">Seçili durakların birine ulaşılamıyor.</div>`}
      </div>`;
    }
    const modeBtns=profiles.map(p=>{
      const ico=p.mode==="fast"?"hourglass":p.mode==="safe"?"shield":"coin";
      return `<button type="button" class="seg${activeProfile===p.mode?" on":""}" data-action="setRouteMode" data-arg="${p.mode}" title="${escapeHtml(p.summary)}">${ic(ico)}<span>${p.label}</span><small>${escapeHtml(p.deltaLabel)}</small></button>`;
    }).join("");
    const wxHint=describePathWeather(ssnIdx(),collectWeatherSegs(rt.path));
    const spWarn=L()>0&&getSpoilageRisk?getSpoilageRisk(i,rt.secs):null;
    const spLine=spWarn&&spWarn.pct>0?`<div class="sh-note sh-perish"><span class="perish-tag ${spWarn.level}">🔥 %${spWarn.pct} bozulma</span> <span>${escapeHtml(spWarn.seasonNote)}${spWarn.warehouseProtected?" · Hedef ambar koruması aktif":" · Tuz veya hedef ambar riski düşürür"}</span></div>`:"";
    const dp=dipPerkInfo?dipPerkInfo(i):null;
    const dpLine=dp?`<div class="sh-note sh-dip"><span class="tag ${dp.tone==="good"?"good":dp.tone==="bad"?"bad":"muted"}">${escapeHtml(dp.label)}</span> <span>${escapeHtml(dp.perkText)}</span></div>`:"";
    const stat=(l:string,v:string|number,cl="")=>`<div class="sh-stat ${cl}"><small>${l}</small><b>${v}</b></div>`;
    const wpBtn=noTravel?"":(inWp
      ?`<button type="button" class="btn sm sh-wp-btn on" data-action="removeWaypoint" data-arg="${i}" title="Rotadan çıkar">✓ Durak</button>`
      :`<button type="button" class="btn sm sh-wp-btn" data-action="addWaypoint" data-arg="${i}"${wpFull?" disabled":""} title="Çoklu durak rotasına ekle">+ Durak</button>`);
    return `<div class="sh-city">${head}${sub}${trait}${cityEcon(i)}
      <div class="sh-stats">${stat("Süre",rt.secs+" sn")}${stat("Baskın riski","%"+rk,rkc)}${stat("Masraf",activeProfOpt.tollCost+" 🪙")}${stat("Yol",rt.hasSea?"Deniz+kara":"Kara")}${countCorridorEdges(rt.path,S.ks||[])?stat("Koridor",countCorridorEdges(rt.path,S.ks||[])+" hat","pos"):""}</div>
      ${dpLine}
      <div class="sh-weather ${wxHint.tone}"><span class="sh-wx-ico">${wxHint.icon}</span><span><b>${escapeHtml(wxHint.title)}:</b> ${escapeHtml(wxHint.detail)}</span></div>
      ${spLine}
      ${rt.path.length>2?`<div class="sh-route">${rt.path.map(k=>cityDisplayName(C[k].n)).join(" → ")}</div>`:""}
      ${evs.length?`<div class="sh-note">${ic("scroll")} ${evs.join(" • ")}</div>`:""}
      ${arbSection}
      <div class="sh-modes sh-modes-3">${modeBtns}</div>
      ${wpBox}
      <div class="sh-act">${noTravel?`<span class="sh-dis">Sefer sürüyor</span>`:`<button class="btn pri" data-action="go" data-arg="${i}">${ic("route")} Sefere çık</button>`}${wpBtn}<button class="btn" data-action="flyToCity" data-arg="${i}" aria-label="Şehre odaklan" title="Şehre odaklan">${ic("target")}</button></div></div>`;
  }
};
  return mapUI;
}
