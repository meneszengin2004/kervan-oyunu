import type { City, GameState, Good, StateInfo } from "./types.ts";
import type { CityEconProfile } from "./economy.ts";
import type { SeljukStarFn } from "./profileViews.ts";

export interface AnalyticsViewsDependencies {
  ensureStock: () => void;
  C: City[];
  cityProfile: (city: number) => CityEconProfile;
  S: GameState;
  cityMaxStock: (city: number, good: number) => number;
  G: Good[];
  isAlcohol: (good: number) => boolean;
  isMuslimCity: (city: number) => boolean;
  sp: (city: number, good: number) => number;
  day: () => number;
  STATES: Record<string, StateInfo>;
  seljukStarSvg: SeljukStarFn;
  nw: () => number;
  RN: readonly string[];
  rl: () => number;
  IQTA_MAX: number;
  ecoReportHtml: () => string;
  dynHtml: () => string;
  skHtml: () => string;
  rivHtml: () => string;
  taxHtml: () => string;
  histHtml: () => string;
  achHtml: () => string;
  encHtml: () => string;
}

/** Economy report and player statistics screen templates. */
export function createAnalyticsViews(readDeps: () => AnalyticsViewsDependencies) {
  return {
    ecoReportHtml() {
      const { ensureStock,C,cityProfile,S,cityMaxStock,G,isAlcohol,isMuslimCity,sp,day } = readDeps();

  ensureStock();
  const cityPower=C.map((c,ci)=>{
    const prof=cityProfile(ci),vol=(S.vol||{})[ci]||0;
    const totStk=(S.stock[ci]||[]).reduce((a,v)=>a+v,0);
    const score=Math.round(prof.prodCap*100+prof.population/2200+vol*2+totStk*0.15);
    return {ci,n:c.n,score,cap:Math.round(prof.prodCap*100),pop:prof.population,spec:prof.specialtyLabel};
  }).sort((a,b)=>b.score-a.score);
  const topCities=cityPower.slice(0,6),maxSc=Math.max(1,topCities[0]?.score||1);

  // Scarcity & surplus regions
  const scarcities:Array<{ci:number;n:string;sc:number}>=[],surpluses:Array<{ci:number;n:string;spCnt:number}>=[];
  for(let ci=0;ci<C.length;ci++){
    let sc=0,spCnt=0;
    for(let gi=0;gi<G.length;gi++){
      const mx=cityMaxStock(ci,gi);if(!mx)continue;
      const ratio=(S.stock[ci][gi]||0)/mx;
      if(ratio<0.22)sc++;else if(ratio>0.95)spCnt++;
    }
    if(sc>0)scarcities.push({ci,n:C[ci].n,sc});
    if(spCnt>0)surpluses.push({ci,n:C[ci].n,spCnt});
  }
  scarcities.sort((a,b)=>b.sc-a.sc);surpluses.sort((a,b)=>b.spCnt-a.spCnt);

  // Expensive & cheap goods across known markets (or sample)
  const goodStats=G.map((g,gi)=>{
    let sum=0,cnt=0,minP=1e9,maxP=0,minC="",maxC="";
    for(let ci=0;ci<C.length;ci+=3){
      if(isAlcohol(gi)&&isMuslimCity(ci))continue;
      const p=sp(ci,gi);sum+=p;cnt++;
      if(p<minP){minP=p;minC=C[ci].n}
      if(p>maxP){maxP=p;maxC=C[ci].n}
    }
    const avg=cnt?Math.round(sum/cnt):g[2];
    return {gi,name:g[0],e:g[1],avg,minP,maxP,minC,maxC,spread:maxP-minP};
  });
  const expensive=[...goodStats].sort((a,b)=>b.maxP-a.maxP).slice(0,4);
  const cheap=[...goodStats].sort((a,b)=>a.minP/Math.max(1,G[a.gi][2])-b.minP/Math.max(1,G[b.gi][2])).slice(0,4);
  const topRoutes=[...goodStats].sort((a,b)=>b.spread-a.spread).slice(0,4);

  // Aggregate production/consumption/trade volume
  let totProd=0,totCons=0;
  for(let ci=0;ci<C.length;ci++){const p=cityProfile(ci);totProd+=Math.round(p.prodCap*100);totCons+=Math.round(p.popDemandFactor*100);}
  const activeEvs=(S.worldEv||[]).filter(e=>e.untilDay>=day());

  const barsSvg=`<svg viewBox="0 0 345 118" class="eco-bars-svg">`+topCities.map((c,idx)=>{
    const y=idx*19+4,w=Math.round(c.score/maxSc*155);
    return `<text x="2" y="${y+11}" font-size="10" fill="currentColor">${c.n.slice(0,14)}</text><rect x="106" y="${y+2}" width="${w}" height="11" rx="3" fill="var(--gold,#d4a22c)" opacity="0.85"/><text x="${110+w}" y="${y+11}" font-size="9.5" fill="currentColor">${c.score} (%${c.cap})</text>`;
  }).join("")+`</svg>`;

  return `<h3>📊 Gelişmiş Ekonomi Raporu</h3>
  <div class="card">
    <div class="dyn-grid" style="margin-top:0">
      <div class="dyn-stat"><small>Üretim Endeksi</small><b>${totProd.toLocaleString("tr-TR")}</b></div>
      <div class="dyn-stat"><small>Tüketim Endeksi</small><b>${totCons.toLocaleString("tr-TR")}</b></div>
      <div class="dyn-stat"><small>İhracat / Alım</small><b>${S.nSell||0} / ${S.nBuy||0}</b></div>
      <div class="dyn-stat"><small>Aktif Temsilci</small><b>${(S.agents||[]).length} şehir</b></div>
    </div>
    <small style="color:var(--mut);display:block;margin-top:8px"><b>Şehir Ekonomik Güç Sıralaması</b></small>
    ${barsSvg}
  </div>
  <div class="card">
    <div class="eco-highlights">
      <div class="eco-hl-item"><b>🔥 En Pahalı Mallar:</b> ${expensive.map(x=>`${x.e}${x.name} (${x.maxC}: ${x.maxP}🪙)`).join(" · ")}</div>
      <div class="eco-hl-item"><b>📉 En Ucuz Fırsatlar:</b> ${cheap.map(x=>`${x.e}${x.name} (${x.minC}: ${x.minP}🪙)`).join(" · ")}</div>
      <div class="eco-hl-item"><b>🧭 Kârlı Ticaret Rotaları:</b> ${topRoutes.map(x=>`${x.e}${x.name}: ${x.minC}→${x.maxC} (+${x.spread}🪙)`).join(" · ")}</div>
      <div class="eco-hl-item"><b>⚠️ Kıtlık Bölgeleri:</b> ${scarcities.slice(0,4).map(x=>`${x.n} (${x.sc})`).join(", ")||"Yok"}</div>
      <div class="eco-hl-item"><b>🟢 Üretim Fazlası:</b> ${surpluses.slice(0,4).map(x=>`${x.n} (${x.spCnt})`).join(", ")||"Dengeli"}</div>
    </div>
  </div>`+(activeEvs.length?`<div class="card"><h4><span>🌍 Aktif Dünya Olayları</span></h4><div class="eco-highlights">${activeEvs.map(e=>`<div class="eco-hl-item"><b>${e.title}</b> <span class="tag">${e.untilDay-day()+1} gün</span><br><small style="color:var(--mut)">${e.desc}</small></div>`).join("")}</div></div>`:"");
    },
    stats() {
      const { S,sp,STATES,C,G,seljukStarSvg,nw,RN,rl,IQTA_MAX,day,ecoReportHtml,dynHtml,skHtml,rivHtml,taxHtml,histHtml,achHtml,encHtml } = readDeps();

  const v=S.inv.reduce((a,n,i)=>a+n*sp(S.at,i),0);
  const seenCities=new Set(Object.keys(S.seen||{}).map(k=>k.split("-")[0])).size;
  const visStates=Object.keys(S.vs||{}).length;
  const totalStates=Object.keys(STATES).length;
  const cityPct=Math.min(100,Math.round(seenCities/C.length*100));
  const topVol=Object.entries(S.vol||{}).filter(([,q])=>Number(q)>0).sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,4);
  const kpiHtml=`<h3>Tüccar Karnesi</h3>
  <div class="eco-kpi-grid">
    <div class="card slj-card">${seljukStarSvg("#d4a22c")}<small class="mut">Net Varlık</small><b class="eco-kpi-val" style="color:var(--gold)">${nw().toLocaleString("tr-TR")} 🪙</b><small class="mut">Nakit: ${S.gold.toLocaleString("tr-TR")} · Yük: ${v.toLocaleString("tr-TR")}</small></div>
    <div class="card"><small class="mut">Toplam Kâr</small><b class="eco-kpi-val" style="color:var(--tq)">${(S.profit||0).toLocaleString("tr-TR")} 🪙</b><small class="mut">Rekor satış: ${(S.best||0).toLocaleString("tr-TR")} 🪙</small></div>
    <div class="card"><small class="mut">Keşif &amp; İstihbarat</small><b class="eco-kpi-val">${seenCities}/${C.length} Şehir (%${cityPct})</b><div class="pb sm"><i style="width:${cityPct}%"></i></div><small class="mut">${visStates}/${totalStates} Devlet ziyaret edildi</small></div>
    <div class="card"><small class="mut">Ticaret Hacmi</small><b class="eco-kpi-val">${S.trips||0} Sefer</b><small class="mut">${S.nBuy||0} alış · ${S.nSell||0} satış · ${RN[rl()]}</small></div>
  </div>`+(topVol.length?`<div class="card"><h4><span>📦 En Çok İşlem Gören Mallar</span></h4><div style="display:flex;flex-wrap:wrap;gap:6px">${topVol.map(([gi,q])=>G[+gi]?`<span class="tag">${G[+gi][1]} ${G[+gi][0]}: <b>${q}</b></span>`:"").join("")}</div></div>`:"");
  const R=[["Gün",day()],["İtibar",RN[rl()]+" ("+Math.floor(S.rep||0)+")"],["Kervan sayısı",S.cv.length],["İkta sayısı",Object.keys(S.iqta||{}).length+" / "+IQTA_MAX],["Ödenen zekât",(S.zakatTot||0).toLocaleString("tr-TR")+" 🪙"]];
  return kpiHtml+ecoReportHtml()+dynHtml()+skHtml()+`<h3>Detaylı Kayıtlar</h3><div class="desk-grid">`+R.map(r=>`<div class="row"><div class="nm">${r[0]}</div><div class="px tabnum">${r[1]}</div></div>`).join("")+`</div>`+rivHtml()+taxHtml()+histHtml()+achHtml()+encHtml();
    },
  };
}
