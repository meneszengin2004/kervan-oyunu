import type { City, GameState, Good, StateInfo, TaxInfo } from "./types.ts";
import type { DiplomacyPerk, EmpireTier } from "./economy.ts";
import type { RivalDef, TraitDef } from "./worldData.ts";
import { escapeHtml } from "./html.ts";

export interface EncyclopediaItem {
  id: string;
  c: number;
  n: string;
  e: string;
  t: string;
  h: string;
}

export interface ContextViewsDependencies {
  S: GameState;
  day: () => number;
  RIV: RivalDef[];
  curEmpireTier: () => EmpireTier;
  nw: () => number;
  ENCL: EncyclopediaItem[];
  encTab: number;
  render: () => void;
  C: City[];
  STATES: Record<string, StateInfo>;
  ctT: (city: number) => TraitDef[];
  CNOTE: Record<string, string>;
  G: Good[];
  CAPS: ReadonlySet<string>;
  TAXS: Record<string, TaxInfo>;
  tax: (city?: number, good?: number) => number;
  loanType: (city: number) => "mud" | "faiz";
  yr: () => number;
  EV: Array<{ y: number; t: string; m: string }>;
  syncTaxYear: () => void;
  stateAnnualCustoms: (stateKey: string) => number;
  taxSt: (stateKey: string, good?: number) => number;
  dipPerkInfo?: (cityIdx: number) => DiplomacyPerk;
}

/** Context, historical, rival, encyclopedia and tax view templates. */
export function createContextViews(readDeps: () => ContextViewsDependencies) {
  return {
    worldEventsStripHtml() {
      const { S,day } = readDeps();

  const evs=(S&&S.worldEv||[]).filter(e=>e.untilDay>=day());
  if(!evs.length)return"";
  return `<div class="world-ev-strip" aria-label="Küresel ekonomik olaylar">${evs.map(e=>{
    const rem=Math.max(1,e.untilDay-day()+1);
    const cls=e.kind==="revival"||e.kind==="privilege"?"good":"warn";
    const fx:string[]=[];
    if(e.taxMod)fx.push(`Gümrük ${e.taxMod>0?"+":""}${Math.round(e.taxMod*100)}%`);
    if(e.riskMod)fx.push(`Risk ${e.riskMod>0?"+":""}${Math.round(e.riskMod*100)}%`);
    if(e.capMod)fx.push(`Kapasite ${e.capMod>0?"+":""}${Math.round(e.capMod*100)}%`);
    if(e.portMod)fx.push(`Liman ${e.portMod>0?"+":""}${Math.round(e.portMod*100)}%`);
    return `<div class="world-ev-pill ${cls}"><div><b>${e.kind==="revival"||e.kind==="privilege"?"📈":"🌍"} ${escapeHtml(e.title)}</b> <span class="tag">${rem} gün</span>${fx.length?` <span class="tag">${fx.join(" · ")}</span>`:""}<small>${escapeHtml(e.desc)}</small></div></div>`;
  }).join("")}</div>`;
    },
    rivHtml() {
      const { S,RIV,curEmpireTier,nw } = readDeps();

  S.riv=S.riv||[];
  const rows: Array<{ n: string; e: string; c: string; d: string; w: number; me?: number }> = RIV.map((r,i)=>{
    const rv=S.riv![i]||{w:0,ws:0,cv:1,bankrupt:0,lastGain:0};
    const st=rv.bankrupt?"İflas":(rv.lastGain>80?"Büyüyor":(rv.lastGain<0?"Daralıyor":"Dengeli"));
    return{n:r.n,e:r.e,c:r.c,d:`${r.tr} · ${rv.cv||0} kervan · ${rv.ws||0} atölye (${st})`,w:rv.w||0};
  });
  const L=rows.concat([{n:"Sen",e:"⭐",c:"#e0a928",d:`${curEmpireTier().title} · ${S.cv.length} kervan · ${S.ws.length} atölye`,w:nw(),me:1}]).sort((a,b)=>b.w-a.w);
  const feed=(S.rivFeed||[]).slice(-5).reverse();
  const feedHtml=feed.length?`<div class="card riv-feed"><h4><span>📰 Son Rakip Hamleleri</span><small>${feed.length} olay</small></h4><div class="chron-list">${feed.map(item=>`<div class="chron-item ${item.tone||"info"}"><span class="chron-dot" aria-hidden="true"></span><span>${escapeHtml(item.txt)}</span></div>`).join("")}</div></div>`:"";
  return `<h3>Rakip Tüccarlar ve Ticaret Hanedanları</h3><p class="key">Rakipler gerçek pazar stoğundan alıp satar, panayırlara katılır, fiyat kırar ve yatırımlarına tepki verir. Yılbaşında ilk 3 sıra ödül alır.</p>${feedHtml}<div class="desk-grid">`+L.map((x,i)=>`<div class="row ach"><div class="nm"><i class="st-dot" style="background:${x.c}"></i> <span class="riv-rank">${["🥇","🥈","🥉"][i]||(i+1)+"."}</span> ${x.e} <b>${x.n}</b>${x.me?` <span class="tag good">Sen</span>`:""}<small>${x.d}</small></div><div class="px tabnum">${x.w.toLocaleString("tr-TR")} 🪙<small>servet</small></div></div>`).join("")+`</div>`;
    },
    encHtml() {
      const { S,ENCL,encTab } = readDeps();

  S.ency=S.ency||[];
  let h=`<h3>Ansiklopedi (${S.ency.length}/${ENCL.length})</h3><p class="key">Malları ticaret ettikçe ve devletleri ziyaret ettikçe maddeler açılır; her madde +20 altın verir.</p><div class="filter-bar"><button class="${encTab===0?"on":""}" data-action="toggleEncTab" data-arg="0">📦 Mallar</button><button class="${encTab===1?"on":""}" data-action="toggleEncTab" data-arg="1">🏛️ Devletler</button></div>`;
  if(encTab>=0)h+=`<div class="desk-grid">`+ENCL.filter(e=>e.c===encTab).map(e=>{const ok=S.ency.includes(e.id);return `<div class="row ach${ok?"":" lock"}"><div class="nm">${ok?e.e+" <b>"+e.n+"</b>":"🔒 <b>???</b>"}<small>${ok?e.t:e.h}</small></div></div>`}).join("")+`</div>`;
  return h;
    },
    cityInfoHtml(i: number) {
      const { C,STATES,ctT,CNOTE,G,S,CAPS,TAXS,tax,loanType,dipPerkInfo } = readDeps();

  const c=C[i],st=STATES[c.st],T=ctT(i),n=CNOTE[c.n];
  const ord: Array<[number, number]>=G.map((_,k): [number, number]=>[k,c.m[k]*(S.dr[i]?S.dr[i][k]:1)]).sort((a,b)=>a[1]-b[1]);
  const gn=(x: [number, number])=>G[x[0]][1]+" "+G[x[0]][0];
  const dp=dipPerkInfo?dipPerkInfo(i):null;
  const dpLine=dp?`<br><b>Diplomasi:</b> <span class="tag ${dp.tone==="good"?"good":dp.tone==="bad"?"bad":"muted"}">${escapeHtml(dp.label)}</span> <small>${escapeHtml(dp.perkText)}</small>`:"";
  return `<div class="card cityinfo"><h4><span>${c.n}</span><small>${st.sn}${CAPS.has(c.n)?" · başkent":""}${st.r?` · 👑 ${st.r}`:""}</small></h4>${n?`<div class="qdesc">${n}</div>`:""}<div class="qdesc">${T.length?T.map(t=>`<span class="tag">${t.e} ${t.n}</span>`).join(" ")+"<br><small>"+T.map(t=>t.d).join(" · ")+"</small>":"Özel bir özelliği yok."}</div><div class="qdesc"><b>Ucuz:</b> ${ord.slice(0,3).map(gn).join(", ")}<br><b>Pahalı:</b> ${ord.slice(-3).reverse().map(gn).join(", ")}<br><b>Gümrük:</b> ${(TAXS[c.st]||{}).n||""} %${Math.round(tax(i)*100)} · ${loanType(i)==="mud"?"Ortaklık sarrafı":"Faizli banker"}${dpLine}</div></div>`;
    },
    histHtml() {
      const { yr,EV } = readDeps();

  const y=yr();
  return `<h3>Tarih Defteri</h3>
  <div class="card tq-b">
    <h4><span>⏳ Çağ Zaman Çizelgesi</span><small class="tabnum">${y} / 1261</small></h4>
    <div class="pb sm"><i style="width:${Math.min(100,Math.max(4,Math.round((y-1229)/32*100)))}%"></i></div>
    <div class="qdesc" style="margin-top:8px;margin-bottom:2px">1229 Keykubad → 1230 Yassıçemen → 1243 Kösedağ → 1258 Bağdat → 1261 Bizans</div><div class="qdesc" style="font-size:11.5px;margin-bottom:0">Olayların yılları tarihî kayıtlara dayanır; gümrük oranı ve fiyat etkileri oyun dengesi için kurgudur.</div>
  </div>
  <p class="key">Şu an ${y}. Olaylar zamanı gelince sınırları, devletleri ve vergileri değiştirir.</p><div class="desk-grid">`+EV.map(e=>{const d=y>=e.y;return `<div class="row ach${d?"":" lock"}"><div class="nm"><b>${e.y}</b> ${d?e.t:"???"}<small>${d?e.m:"Henüz yaşanmadı"}</small></div><div class="px">${d?`<span class="tag good">✓</span>`:"🔒"}</div></div>`}).join("")+`</div>`;
    },
    taxHtml() {
      const { syncTaxYear,C,stateAnnualCustoms,yr,TAXS,STATES,S,taxSt } = readDeps();

  syncTaxYear();
  const used:string[]=[...new Set<string>(C.map(c=>c.st))].sort((a,b)=>stateAnnualCustoms(b)-stateAnnualCustoms(a));
  const tot=used.reduce<number>((s,k)=>s+stateAnnualCustoms(k),0);
  return `<h3>Devlet Vergi ve Yıllık Gümrük Geliri (${yr()})</h3><p class="key">Şehirlerin ticaret hacmi, gümrük oranı ve senin ödediğin vergilerden oluşan yıllık devlet gümrük gelirleri. Toplam bölge geliri: <b>${tot.toLocaleString("tr-TR")} altın/yıl</b>.</p><div class="desk-grid">`+used.map(k=>{
    const T=TAXS[k],st=STATES[k],cnt=C.filter(c=>c.st===k).length,rev=stateAnnualCustoms(k),pYr=(S.stTaxYr&&S.stTaxYr[k])||0;
    return `<div class="row ach"><div class="nm"><i class="st-dot" style="background:${st.c}"></i> <b>${st.sn}</b><small>${T.n} (${cnt} şehir) · %${Math.round(taxSt(k)*100)} / lüks %${Math.round(taxSt(k,0)*100)}${pYr?` · senden +${pYr.toLocaleString("tr-TR")}`:""}</small></div><div class="px tabnum">${rev.toLocaleString("tr-TR")} 🪙<small>yıllık gelir</small></div></div>`;
  }).join("")+`</div>`;
    },
  };
}
