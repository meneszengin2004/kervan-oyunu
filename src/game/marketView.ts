import type { CityEconProfile } from "./economy.ts";
import type { CargoManifestEntry, QuickDispatchTarget, SeenEntry, SmartCargoPlan } from "./mechanics.ts";
import type { GoodRouteOpportunity } from "./tradeAnalysis.ts";
import type { City, GameState, Good, StateInfo, TaxInfo } from "./types.ts";
import type { WarDef, WorkshopDef } from "./worldData.ts";
import { escapeHtml } from "./html.ts";

export type GoodCategoryDef = { id: string; n: string; e: string; g: ReadonlySet<number> | null };

export interface MarketViewDependencies {
  S: GameState;
  C: City[];
  G: Good[];
  effectiveCap: () => number;
  simpleUI: () => boolean;
  warAt: (city: number) => WarDef | undefined;
  calcMarketProfits: () => { totalQty: number; totalGain: number };
  ensureStock: () => void;
  logHtml: () => string;
  worldEventsStripHtml: () => string;
  ic: (name: string) => string;
  goalCardHtml: () => string;
  hanCardHtml: () => string;
  day: () => number;
  fmt: (n: number) => string;
  tellalBest: () =>
    | { kind: "sell"; to: number; g: number; gain: number; txt: string }
    | { kind: "buy"; to: number; g: number; qty: number; gain: number; txt: string }
    | null;
  L: () => number;
  sp: (c: number, g: number) => number;
  totalWeight: () => number;
  maxWeight: () => number;
  getSmartPlan: () => SmartCargoPlan | null;
  isAlcohol: (g: number) => boolean;
  isMuslimCity: (ci: number) => boolean;
  pr: (c: number, g: number) => number;
  cityProfile: (ci: number) => CityEconProfile;
  WS: WorkshopDef[];
  cityProdCap: (ci: number) => number;
  mktQuery: string;
  mktSort: string;
  mktFilter: string;
  mktInStock: boolean;
  mktCat: string;
  G_CATS: ReadonlyArray<GoodCategoryDef>;
  render: () => void;
  stockPressure: (ci: number, gi: number) => number;
  evm: (c: number, g: number) => number;
  ssnMult: (g: number) => number;
  routeAnalyzeForGood: (gi: number) => GoodRouteOpportunity | null;
  gCatObj: (i: number) => GoodCategoryDef | undefined;
  demandLabel: (r: number) => string;
  goodWeight: (i: number) => number;
  isPerishable: (i: number) => boolean;
  sparkSvg: (c: number, g: number, w?: number, h?: number, x?: number, y?: number) => string;
  buy: (g: number, n: number) => void;
  sell: (g: number, n: number) => void;
  openQty: (i: number, maxBuy?: number) => void;
  buildCargoManifest: (params: {
    at: number;
    inv: number[];
    avg: number[];
    localSellPrices: number[];
    cityCount: number;
    seen: Record<string, SeenEntry | 1 | undefined>;
    alc?: boolean[];
    mus?: boolean[];
  }) => CargoManifestEntry[];
  cityDisplayName: (name: string) => string;
  kcOpen: number;
  kcHtml: () => string;
  STATES: Record<string, StateInfo>;
  TAXS: Record<string, TaxInfo>;
  lv: (ci: number) => number;
  tax: (c?: number, g?: number) => number;
  news: () => string;
  cityTraitLine: (i: number) => string;
  smugHtml: () => string;
  showBoard: boolean;
  boardHtml: () => string;
  mktInfoOpen: boolean;
  mktStripOpen: boolean;
  mktAssist: boolean;
  getQuickDispatchTargets: (maxTargets?: number) => QuickDispatchTarget[];
  getSpoilageRisk?: (toCity: number, tripSecs: number) => { pct: number; level: string; label: string; seasonNote: string; warehouseProtected: boolean };
  toggleBoard?: () => void;
  save?: () => void;
}

/** Renders the market workspace from the current game snapshot and UI helpers. */
export function createMarketView(readDeps: () => MarketViewDependencies) {
  return function marketHtml() {
    const {
      S,C,G,effectiveCap,simpleUI,warAt,calcMarketProfits,ensureStock,logHtml,
      worldEventsStripHtml,ic,goalCardHtml,hanCardHtml,day,fmt,tellalBest,L,sp,
      totalWeight,maxWeight,getSmartPlan,isAlcohol,isMuslimCity,pr,cityProfile,WS,
      cityProdCap,mktQuery,mktSort,mktFilter,mktInStock,mktCat,G_CATS,render,
      stockPressure,evm,ssnMult,routeAnalyzeForGood,gCatObj,demandLabel,goodWeight,
      isPerishable,sparkSvg,buy,sell,openQty,buildCargoManifest,cityDisplayName,
      kcOpen,kcHtml,STATES,TAXS,lv,tax,news,cityTraitLine,smugHtml,showBoard,boardHtml,
      mktInfoOpen,mktStripOpen,mktAssist,getQuickDispatchTargets,getSpoilageRisk,
    } = readDeps();

  const cap=effectiveCap(),curCity=C[S.at],simple=simpleUI();
  const w=warAt(S.at);
  const ordSet=new Set((S.od?S.od.l:[]).filter(x=>!x.done).map(x=>x.g));
  const wkG=S.wk&&!S.wk.done?S.wk.g:-1;
  const pInfo=calcMarketProfits();
  ensureStock();

  // Şehir & Olaylar Şeridi içeriği (tek açılır şeritte toplanır)
  const activeTenders=(S.tenders||[]).filter(td=>td.untilDay>=day());
  const localTender=activeTenders.find(td=>td.city===S.at);
  const hasLocalDeal=!!(S.deal&&!S.deal.done&&S.deal.d===day()&&S.deal.c===S.at);
  const hasAnyDeal=!!(S.deal&&!S.deal.done&&S.deal.d===day());
  const activeWorldEvs=(S.worldEv||[]).filter(e=>e.untilDay>=day());
  const tll=tellalBest();
  const _prof=cityProfile(S.at);
  const _stalledWs=(S.ws||[]).filter(w=>w.c===S.at&&WS[w.k]?.in&&(w.in||0)<0.1).length;
  const _specs=G.map((g,i)=>({i,m:curCity.m[i]||1})).filter(x=>x.m<=0.85&&!(isAlcohol(x.i)&&isMuslimCity(S.at))).sort((a,b)=>a.m-b.m).slice(0,3).map(x=>G[x.i][1]+" "+G[x.i][0]);
  const _needs=G.map((g,i)=>({i,m:curCity.m[i]||1})).filter(x=>x.m>=1.18&&!(isAlcohol(x.i)&&isMuslimCity(S.at))).sort((a,b)=>b.m-a.m).slice(0,2).map(x=>G[x.i][0]);

  let stripBody="";
  stripBody+=worldEventsStripHtml();
  if(w)stripBody+=`<p class="key news war">${ic("swords")} <b>${w.n}:</b> buğday, tuz, demir, deri ve koyun %25 pahalı.</p>`;
  stripBody+=hanCardHtml();
  activeTenders.forEach(td=>{
    const rem=Math.max(1,td.untilDay-day()+1),here=td.city===S.at,hasQty=(S.inv[td.good]||0)>=td.qty;
    stripBody+=here
      ?`<div class="card gold-b alert"><div><b>📜 Tedarik İhalesi (${rem} gün)</b><small>${td.qty} ${G[td.good][1]} ${G[td.good][0]} teslim et → <b>+${fmt(td.reward)} 🪙</b> &amp; +${td.rep} itibar</small></div><button class="btn gold"${hasQty?"":` disabled title="Kervanda ${td.qty} adet olmalı"`} data-action="deliverTender" data-arg="${td.id}">Teslim Et</button></div>`
      :`<p class="key news">📜 <b>İhale (${rem} gün):</b> ${C[td.city].n} → ${td.qty} ${G[td.good][0]} için <b>+${fmt(td.reward)} 🪙</b> <a href="#" data-action="tellalGo" data-arg="${td.city}">Haritada gör</a></p>`;
  });
  const dl=S.deal;
  if(dl&&!dl.done&&dl.d===day()&&dl.c!=null&&dl.g!=null&&dl.qty!=null&&dl.price!=null){
    stripBody+=dl.c===S.at
      ?`<div class="card gold-b alert"><div><b>🏺 Nadir Fırsatçı</b><small>${G[dl.g][1]} ${G[dl.g][0]} • ${dl.qty} adet, tanesi ${dl.price} 🪙 (%32 indirim, toplam ${dl.qty*dl.price} 🪙)</small></div><button class="btn gold" data-action="buyDeal">Satın Al</button></div>`
      :`<p class="key news">🏺 Fırsat: Bugün ${C[dl.c].n} pazarında %32 indirimli ${dl.qty} ${G[dl.g][0]} teklifi var.</p>`;
  }
  if(tll){
    stripBody+=`<div class="card tq-b alert"><div><b>📣 Tellal Tavsiyesi</b><small>${tll.txt}</small></div><div class="alert-acts">${tll.kind==="buy"?`<button class="btn pri" data-action="tellalBuyAndGo" data-arg="${tll.g}" data-arg2="${tll.qty}" data-arg3="${tll.to}">Al &amp; Git</button>`:""}<button class="btn" data-action="tellalGo" data-arg="${tll.to}">Haritada</button></div></div>`;
  }
  stripBody+=`<div class="city-brief-bar"><span>🏭 <b>Kapasite:</b> %${Math.round(cityProdCap(S.at)*100)}</span>${!_prof.isEstimate?`<span><b>Profil:</b> ${_prof.specialtyLabel}</span>`:""}${_specs.length?`<span><b>Uzmanlık:</b> ${_specs.join(", ")}</span>`:""}${_needs.length?`<span><b>İhtiyaç:</b> ${_needs.join(", ")}</span>`:""}${isMuslimCity(S.at)?`<span class="tag bad">🔒 Alkol yasak</span>`:""}${_stalledWs?`<span class="neg">⚠️ ${_stalledWs} atölye hammadde bekliyor</span>`:""}</div>`;

  const stripFlags:string[]=[];
  if(w)stripFlags.push(`<span class="ces-flag bad">⚔️ Savaş</span>`);
  if(localTender)stripFlags.push(`<span class="ces-flag gold">📜 Teslimat Burada</span>`);
  else if(activeTenders.length)stripFlags.push(`<span class="ces-flag">${activeTenders.length} İhale</span>`);
  if(hasLocalDeal)stripFlags.push(`<span class="ces-flag gold">🏺 %32 Fırsat</span>`);
  if(activeWorldEvs.length)stripFlags.push(`<span class="ces-flag">🌍 ${activeWorldEvs.length} Olay</span>`);
  if(_stalledWs)stripFlags.push(`<span class="ces-flag bad">⚠️ ${_stalledWs} Atölye</span>`);

  const stripSummary=`<summary class="ces-sum">
    <span class="ces-title"><b>${cityDisplayName(curCity.n)}</b> <small>%${Math.round(cityProdCap(S.at)*100)} kap.${!_prof.isEstimate?` · ${_prof.specialtyLabel}`:""}</small></span>
    <span class="ces-flags">${stripFlags.join("")}${!stripFlags.length?`<span class="ces-hint">Han, haberler ve şehir özeti</span>`:""}</span>
  </summary>`;

  let main=logHtml();
  main+=`<details class="city-events-strip${(localTender||hasLocalDeal||w)?" has-urgent":""}" id="mktCityStrip"${mktStripOpen?" open":""} data-action="setMktStripOpen">${stripSummary}<div class="ces-body">${stripBody}</div></details>`;
  main+=goalCardHtml();

  if(pInfo.totalQty>0){
    main+=`<div class="profit-bar slim"><div><b>${ic("sale")} +${fmt(pInfo.totalGain)} 🪙 kâr fırsatı</b><small>${pInfo.totalQty} adet mal kârla satılabilir${S.smug?" (kaçak)":""}</small></div><button class="btn pri sm" data-action="sellAllProfitable">Kârlıları Sat</button></div>`;
  }
  if(L()>0){
    const curVal=Math.round(S.inv.reduce((a,n,idx)=>a+n*sp(S.at,idx),0));
    const curCost=Math.round(S.inv.reduce((a,n,idx)=>a+n*S.avg[idx],0));
    const net=curVal-curCost;
    main+=`<div class="kpis"><div class="kpi"><small>Yük / Ağırlık</small><b>${L()}/${cap} <span class="kpi-sub">(${Math.round(totalWeight())}/${maxWeight()}kg)</span></b></div><div class="kpi"><small>Pazar değeri</small><b>${fmt(curVal)} 🪙</b></div><div class="kpi ${net>=0?"pos":"neg"}"><small>Tahmini net kâr</small><b>${net>=0?"+":""}${fmt(net)}</b></div></div>`;
  }

  const haggleUsed=S.haggleDay===day()&&S.haggleAt===S.at;
  const haggleStatus=haggleUsed?(S.haggleWin?"Bugün %10 indirim aktif":"Bugün pazarlık denendi"):"Günde 1 kez %10 alış indirimi dene";

  // arama + sıralama + pazarlık + süzgeçler (Pazar Defteri hemen görünür)
  main+=`<div class="mkt-tools"><label class="search">${ic("search")}<input id="mktSearchInp" type="search" placeholder="Mal ara (ipek, baharat, tuz…)" value="${escapeHtml(mktQuery)}" data-action="setMktQuery" aria-label="Pazarda mal ara"></label>
    <select aria-label="Sıralama" data-action="setMktSort"><option value="def"${mktSort==="def"?" selected":""}>Varsayılan</option><option value="cheap"${mktSort==="cheap"?" selected":""}>En ucuz</option><option value="profit"${mktSort==="profit"?" selected":""}>En kârlı satış</option><option value="high"${mktSort==="high"?" selected":""}>En pahalı</option><option value="route"${mktSort==="route"?" selected":""}>En kârlı rota</option></select>
    <button class="btn sm gold mkt-haggle-btn"${haggleUsed?` disabled title="Bugün pazarlık hakkı kullanıldı"`:` title="${haggleStatus}"`} data-action="haggleMarket">${ic("sale")} <span>${haggleUsed?(S.haggleWin?"-%10 Aktif":"Pazarlık Bitti"):"Pazarlık"}</span></button></div>
    <div class="filter-bar">${[["all","Tümü"],["inv","Elimdekiler ("+L()+")"],["profit","Kârlı ("+pInfo.totalQty+")"],["cheap","Ucuz"],["high","Pahalı"],["rare","Nadir ("+G.filter(x=>x[3]).length+")"]].map(([k,l])=>`<button class="${mktFilter===k?"on":""}" data-action="setMktFilter" data-arg="${k}">${l}</button>`).join("")}<button class="${mktInStock?"on":""}" data-action="toggleMktInStock">Stokta Var</button></div>`;
  main+=`<div class="filter-bar sub">${G_CATS.map(ct=>`<button class="${mktCat===ct.id?"on":""}" data-action="setMktCat" data-arg="${ct.id}">${ct.e} ${ct.n}</button>`).join("")}</div>`;

  // mal listesi (Pazar Defteri)
  const _q=mktQuery.trim().toLocaleLowerCase("tr-TR");
  const list=G.map((g,i)=>{
    const r=C[S.at].m[i]*S.dr[S.at][i]*stockPressure(S.at,i)*evm(S.at,i)*ssnMult(i);
    const sellP=sp(S.at,i),rtA=mktSort==="route"?routeAnalyzeForGood(i):null;
    return{g,i,r,c:r<.92?"lo":r>1.12?"hi":"",sellP,profNet:S.inv[i]>0?(sellP-S.avg[i])*S.inv[i]:-999999,rtScore:rtA?rtA.unitNet:-999999};
  });
  if(mktSort==="cheap")list.sort((a,b)=>a.r-b.r);
  else if(mktSort==="high")list.sort((a,b)=>b.r-a.r);
  else if(mktSort==="profit")list.sort((a,b)=>b.profNet-a.profNet);
  else if(mktSort==="route")list.sort((a,b)=>b.rtScore-a.rtScore);
  let rows="";
  list.forEach(({g,i,r,c,sellP})=>{
    if(mktFilter==="cheap"&&c!=="lo")return;
    if(mktFilter==="high"&&c!=="hi")return;
    if(mktFilter==="profit"&&!(S.inv[i]>0&&sellP>S.avg[i]))return;
    if(mktFilter==="rare"&&!g[3])return;
    if(mktFilter==="inv"&&!S.inv[i])return;
    if(mktInStock&&S.stock[S.at][i]<=0)return;
    if(mktCat!=="all"){const gc=gCatObj(i);if(!gc||gc.id!==mktCat)return}
    if(_q&&!g[0].toLocaleLowerCase("tr-TR").includes(_q))return;
    const stQty=S.stock[S.at][i],buyP=pr(S.at,i),pct=Math.round((r-1)*100);
    const alcBanned=isAlcohol(i)&&isMuslimCity(S.at);
    const diff=S.inv[i]?Math.round(sellP-S.avg[i]):0;
    const maxBuy=alcBanned?0:Math.max(0,Math.min(stQty,cap-L(),Math.floor(S.gold/Math.max(1,buyP))));
    const canBuy=maxBuy>=1;
    const disBuyWhy=alcBanned?"Müslüman şehirlerde alkol ticareti yasaktır":(stQty<=0?"Bu pazarda stok tükendi":(L()>=cap?"Kargo kapasitesi dolu":"Altın yetersiz"));
    const bd:string[]=[];
    if(Math.abs(pct)>=8)bd.push(`<span class="tag ${pct<0?"lo":"hi"}">${pct>0?"+":""}${pct}%</span>`);
    if(g[3])bd.push(`<span class="tag rare">Nadir</span>`);
    if(alcBanned)bd.push(`<span class="tag bad" title="Müslüman şehirlerde alkol ticareti yasaktır">🔒 Yasak</span>`);
    if(ordSet.has(i))bd.push(`<span class="tag muted">📜 Sipariş</span>`);
    if(wkG===i)bd.push(`<span class="tag muted">🚩 Sefer</span>`);
    rows+=`<div class="gd ${c}${S.inv[i]?" own":""}"><div class="gd-ico" aria-hidden="true">${g[1]}</div>
      <div class="gd-main"><div class="gd-name"><b>${g[0]}</b>${bd.join("")}</div></div>
      <div class="gd-sub">Stok <b>${stQty}</b> · Talep: <b>${alcBanned?"Yasak":demandLabel(r)}</b> · ${goodWeight(i)} kg${isPerishable(i)?` · <span class="perish-tag low" title="Uzun ve sıcak rotalarda bozulabilir; Tuz veya hedef şehirde Ambar korur">⏳ Bozulabilir</span>`:""}${S.inv[i]?` · Elde <b>${S.inv[i]}</b> <small>(Ort. ${Math.round(S.avg[i])} · ${diff>=0?"+":""}${diff})</small>`:""}</div>
      <div class="gd-px"><div><small>AL</small><b>${buyP}</b></div><div class="s"><small>SAT</small><b>${sellP}</b>${sparkSvg(S.at,i)}</div></div>
      <div class="gd-act"><button class="btn sm pri"${canBuy?"":` disabled title="${disBuyWhy}"`} data-action="buy" data-arg="${i}" data-arg2="1" aria-label="${g[0]} 1 adet al">+1</button><button class="btn sm ghost"${maxBuy>=5?"":` disabled title="${maxBuy>0?"En fazla "+maxBuy+" adet alınabilir":disBuyWhy}"`} data-action="buy" data-arg="${i}" data-arg2="5" aria-label="${g[0]} 5 adet al">+5</button><button class="btn sm ghost"${maxBuy>0?` title="Alınabilecek en fazla miktarı al"`:` disabled title="${disBuyWhy}"`} data-action="buy" data-arg="${i}" data-arg2="${Math.max(1,maxBuy)}">Maks</button>${S.inv[i]>0?`<button class="btn sm"${alcBanned?` disabled title="Müslüman şehirlerde alkol satışı yasaktır"`:""} data-action="sell" data-arg="${i}" data-arg2="1" aria-label="${g[0]} 1 adet sat">Sat</button><button class="btn sm gold"${alcBanned?` disabled title="Müslüman şehirlerde alkol satışı yasaktır"`:` title="Elimdeki tüm ${g[0]} stoğunu sat"`} data-action="sell" data-arg="${i}" data-arg2="-1" aria-label="Elimdeki tüm ${g[0]} stoğunu sat">Tümü</button>`:""}<button class="btn sm ghost" data-action="openQty" data-arg="${i}" data-arg2="${maxBuy}" aria-label="Miktar seç" title="Özel miktar seç">${ic("filter")}</button></div></div>`;
  });
  const ledgerHead=rows?`<div class="gd-head" aria-hidden="true"><span>Emtia</span><span>Al / Sat</span><span>İşlemler</span></div>`:"";
  main+=`<div class="gd-list">${ledgerHead}${rows||`<p class="key">Bu süzgece uyan mal bulunamadı.</p>`}</div>`;

  // En Yakın Kârlı Seferler (yük varken tek tıkla sefer seçimi)
  const dispatchTargets=L()>0&&typeof getQuickDispatchTargets==="function"?getQuickDispatchTargets(3):[];
  if(dispatchTargets.length){
    main+=`<div class="card dispatch-card" aria-label="En Yakın Kârlı Seferler">
      <h4><span>${ic("route")} En Yakın Kârlı Seferler</span><small>Mevcut yükünle karşılaştır ve yola çık</small></h4>
      <div class="dispatch-grid">${dispatchTargets.map(dt=>{
        const targetCity=C[dt.cityIdx];
        const st=STATES[targetCity.st];
        const rkCls=dt.riskPct>=26?"bad":dt.riskPct>=14?"mid":"good";
        const profStr=(dt.estProfit>=0?"+":"")+fmt(dt.estProfit)+" 🪙";
        const spWarn=getSpoilageRisk?getSpoilageRisk(dt.cityIdx,dt.secs):null;
        return `<div class="dispatch-item">
          <div class="dispatch-top">
            <div><b>${cityDisplayName(targetCity.n)}</b><small>${st?st.sn+" · ":""}${dt.hasSea?"⛵ Deniz":"🐪 Kara"} · ${dt.secs} sn (~${dt.days} gün)</small></div>
            <div class="dispatch-prof ${dt.estProfit>=0?"pos":"neg"}"><b>${profStr}</b><small>${dt.known?"bilinen fiyat":"tahmini kâr"}</small></div>
          </div>
          <div class="dispatch-meta">
            <span class="dispatch-risk ${rkCls}">%${dt.riskPct} risk</span>
            ${spWarn&&spWarn.pct>0?`<span class="perish-tag ${spWarn.level}" title="${escapeHtml(spWarn.seasonNote+(spWarn.warehouseProtected?" · Hedef ambar koruması aktif":" · Tuz veya hedef ambar riski düşürür"))}">🔥 %${spWarn.pct} bozulma</span>`:""}
            <span class="dispatch-topgood">${G[dt.topGoodIdx][1]} ${G[dt.topGoodIdx][0]}</span>
          </div>
          <div class="dispatch-acts">
            <button class="btn sm pri" data-action="go" data-arg="${dt.cityIdx}">${ic("route")} Sefere Çık</button>
            <button class="btn sm ghost" data-action="tellalGo" data-arg="${dt.cityIdx}" title="Haritada gör" aria-label="${cityDisplayName(targetCity.n)} haritada gör">${ic("map")}</button>
          </div>
        </div>`;
      }).join("")}</div>
    </div>`;
  }

  // Sağ sütun: Önce Kargo Manifestosu, sonra isteğe bağlı Tüccar Asistanı
  const manifest=buildCargoManifest({
    at:S.at,
    inv:S.inv,
    avg:S.avg,
    localSellPrices:G.map((_,gi)=>sp(S.at,gi)),
    cityCount:C.length,
    seen:S.seen||{},
    alc:G.map((_,gi)=>isAlcohol(gi)),
    mus:C.map((_,ci)=>isMuslimCity(ci)),
  });
  let side=`<div class="card"><h4><span>📦 Kargo Manifestosu</span><small class="tabnum">${L()}/${cap} yük</small></h4>`+
    (manifest.length
      ?manifest.slice(0,6).map(m=>{
        const bestCi=m.bestCityIdx;
        const dest=bestCi===null?cityDisplayName(curCity.n):cityDisplayName(C[bestCi].n);
        const gain=m.bestUnitGain*m.qty;
        const alcBanHere=isAlcohol(m.goodIdx)&&isMuslimCity(S.at);
        const hereBadge=bestCi===null
          ?(m.localDiff>0?`<span class="tag good">Burada Sat</span>`:(m.localDiff<0?`<span class="tag bad">Zararlı</span>`:`<span class="tag muted">Başabaş</span>`))
          :`<span class="tag">${dest}</span>`;
        const pBadge=isPerishable(m.goodIdx)?`<span class="perish-tag low" title="Uzun ve sıcak rotalarda bozulabilir">⏳</span>`:"";
        return `<div class="manifest-row"><div><b>${G[m.goodIdx][1]} ${G[m.goodIdx][0]} ×${m.qty}</b> ${hereBadge} ${pBadge}<small>Ort. ${m.avgCost} 🪙 • Yerel ${m.localSell} 🪙${bestCi!==null?` • En iyi ${m.bestSell} 🪙`:""}</small></div><div class="manifest-act"><span class="${gain>=0?"pos":"neg"}">${gain>=0?"+":""}${fmt(gain)}</span>${bestCi===null?(!alcBanHere?`<button class="btn sm pri" data-action="sell" data-arg="${m.goodIdx}" data-arg2="-1">Sat</button>`:""):`<button class="btn sm ghost" data-action="tellalGo" data-arg="${bestCi}" aria-label="Haritada gör" title="${dest} haritada gör">${ic("map")}</button>`}</div></div>`;
      }).join("")
      :`<div class="manifest-empty">Kervan ambarı boş. Pazardan kârlı yük alarak başlayabilirsin.</div>`)+`</div>`;

  // İsteğe bağlı Tüccar Asistanı (varsayılan kapalı — oyuncu kendi kararını verir)
  const plan=mktAssist?getSmartPlan():null;
  const freeCap=Math.max(0,cap-L());
  const availBuyPrices=mktAssist?G.map((_,gi)=>((isAlcohol(gi)&&isMuslimCity(S.at))||(S.stock[S.at][gi]||0)<=0)?Infinity:pr(S.at,gi)).filter(Number.isFinite):[];
  const minBuyP=availBuyPrices.length?Math.min(...availBuyPrices):Infinity;
  const planReason=freeCap<=0?"Kargo kapasitesi dolu (yük boşalt veya kapasite artır).":(!availBuyPrices.length?"Bu pazarda alınabilecek stok kalmadı.":(S.gold<minBuyP?`Altın (${fmt(S.gold)} 🪙) stoktaki en ucuz ürünü (${fmt(minBuyP)} 🪙) almaya yetmiyor.`:"Bu şehirde kârlı arbitraj fırsatı bulunamadı."));

  side+=`<div class="card assist-card${mktAssist?" tq-b":""}">
    <div class="assist-head">
      <div><b>🧭 Tüccar Asistanı</b><small>${mktAssist?"Otomatik kargo önerisi açık":"İsteğe bağlı rota & arbitraj önerisi"}</small></div>
      <button class="btn sm ${mktAssist?"pri":"ghost"}" aria-pressed="${!!mktAssist}" data-action="toggleMktAssist">${mktAssist?"Kapat":"Aç"}</button>
    </div>`+
    (mktAssist
      ?(plan
        ?`<div class="qdesc" style="margin-top:8px"><b>${G[plan.goodIdx][1]} ${G[plan.goodIdx][0]} ×${plan.qty}</b> → <b>${cityDisplayName(C[plan.targetCityIdx].n)}</b></div>
          <div class="smart-plan-grid">
            <div class="smart-plan-cell"><small>Maliyet</small><b>${fmt(plan.totalCost)} 🪙</b></div>
            <div class="smart-plan-cell"><small>Birim Al/Sat</small><b>${plan.unitBuy}→${plan.unitSell}</b></div>
            <div class="smart-plan-cell pos"><small>Tahmini Kâr</small><b>+${fmt(plan.estProfit)} 🪙</b></div>
          </div>
          <div class="bt">
            <button class="btn sm pri" data-action="smartBuyBest">${ic("trend")} Planı Uygula</button>
            <button class="btn sm" data-action="buyAndGo" data-arg="${plan.targetCityIdx}" data-arg2="${plan.goodIdx}" data-arg3="${plan.qty}">Al &amp; Git</button>
          </div>`
        :`<div class="smart-plan-empty" style="margin-top:8px">${planReason}</div>`)
      :"")+`</div>`;

  side+=`<button class="btn block ghost kc-btn" aria-expanded="${!!kcOpen}" data-action="toggleKcOpen">${ic("target")} Kâr Hesaplayıcı <span>${kcOpen?"▲":"▼"}</span></button>`+(kcOpen?kcHtml():"");

  const st=STATES[curCity.st];
  let info=`<p class="key"><b>${st.n}</b>${st.r?` <span class="mut">(👑 ${st.r})</span>`:""} • Refah ${lv(S.at)}/5 (+%${lv(S.at)*2}) • ${TAXS[curCity.st].n} %${Math.round(tax()*100)} • Toplam kâr: ${fmt(S.profit)} 🪙</p>${news()}${cityTraitLine(S.at)}`;
  if(!simple){
    info+=smugHtml();
    info+=`<div class="pad"><button class="btn block" data-action="toggleBoard">${showBoard?"Piyasa panosunu gizle":"Emtia &amp; piyasa panosu"}</button></div>`+boardHtml();
  }else{
    info+=`<div class="pad"><button class="btn block ghost" data-action="enableFullUI">Tüm panelleri göster</button></div>`;
  }
  side+=`<details class="acc" id="mktInfo"${mktInfoOpen?" open":""} data-action="setMktInfoOpen"><summary>${ic("scroll")} Şehir bilgisi<span class="am"></span></summary><div class="accb">${info}</div></details>`;

  return `<div class="mkt-workspace"><div class="mkt-main">${main}</div><aside class="mkt-side" aria-label="Tüccar araçları">${side}</aside></div>`;
  };
}
