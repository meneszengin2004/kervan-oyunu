import type { ScreenViewDependencies } from "./types.ts";
import { escapeHtml } from "./html.ts";
import { describePathWeather } from "./weather.ts";

/** Screen-level HTML templates; game state and actions stay owned by runtime. */
export function createScreenViews(readDeps: () => ScreenViewDependencies) {
  return {
    tripPanelHtml() {
      const { S,C,G,ic,ssn,ssnIdx,isSeaEdge,terrainOf,nearHanSpot } = readDeps();

  const T=S.trip;if(!T)return"";const path=T.path||[T.from,T.to];
  const curNode=path[T.passed||0]??T.from;
  const nextNode=path[Math.min(path.length-1,(T.passed||0)+1)]??T.to;
  const morale=Math.round(T.morale??84);
  const fatigue=Math.round(T.fatigue??12);
  const moraleLbl=morale>=80?"Yüksek":morale>=55?"Dengeli":"Düşük";
  const fatigueLbl=fatigue>=70?"Yorgun":fatigue>=40?"Orta":"Dinç";
  const riskPct=T.riskPct??12;
  const riskLbl=T.noRaid?"Korunaklı (%0)":`%${riskPct} yol riski`;
  const curSsn=typeof ssn==="function"?ssn():{e:"🧭",n:"Mevsim"};
  const wxSegs=[];
  for(let k=0;k<path.length-1;k++){
    const u=path[k],v=path[k+1];
    const t=terrainOf(u,v);
    wxSegs.push({sea:isSeaEdge(u,v),terrainKind:t.z?t.z[7]:null,passName:t.pass?t.pass[0]:null});
  }
  const wxHint=describePathWeather(ssnIdx(),wxSegs);
  const hasHanHere=(S.ks&&S.ks[curNode]>0)||0;
  const nearSpot=typeof nearHanSpot==="function"?nearHanSpot(T):false;
  const molaCost=hasHanHere?0:(nearSpot?18:35);
  const molaLbl=hasHanHere?"Ücretsiz Han":(nearSpot?`${molaCost} 🪙 · İndirimli`:`${molaCost} 🪙`);
  const curPass=terrainOf(curNode,nextNode).pass;
  const canEscort=!T.noRaid&&!T.escortUsed&&!S.enc&&riskPct>0;
  const canDetour=!T.detourUsed&&!S.enc&&(riskPct>=14||!!curPass||wxHint.tone==="bad");

  const chips=path.map((i,k)=>`<span class="rt-chip${k<=(T.passed||0)?" done":""}${k===path.length-1?" dest":""}">${C[i].n}</span>`).join(`<i class="rt-sep">›</i>`);
  const logs=(T.chronicle&&T.chronicle.length?T.chronicle:[{t:T.start,txt:`${C[T.from].n} → ${C[T.to].n} seferi sürüyor.`,tone:"info"}])
    .slice(-5).reverse()
    .map(entry=>`<div class="chron-item ${entry.tone||"info"}"><span class="chron-dot" aria-hidden="true"></span><span>${escapeHtml(entry.txt)}</span></div>`).join("");

  let h=`<div class="card trip-card">
    <div class="trip-h">
      ${ic(T.hasSea?"ship":"caravan")}
      <div>
        <b>${T.hasSea?"Deniz & Kara Seferi":"Kara Kervanı Seferi"}</b>
        <small>${C[T.from].n} → ${C[T.to].n} · Etap ${(T.passed||0)+1}/${Math.max(1,path.length-1)} (${C[nextNode].n})</small>
      </div>
      <div class="trip-eta"><small>Kalan</small><b id="left"></b></div>
    </div>
    <div class="pb"><i id="bar"></i></div>
    <div class="rt-chips">${chips}</div>
    <div class="trip-metrics">
      <div class="trip-met">
        <small>Moral · ${moraleLbl}</small>
        <b><span id="tripMorale">${morale}%</span></b>
        <div class="pb sm"><i style="width:${morale}%"></i></div>
      </div>
      <div class="trip-met ${fatigue>=70?"warn":""}">
        <small>Yorgunluk · ${fatigueLbl}</small>
        <b><span id="tripFatigue">${fatigue}%</span></b>
        <div class="pb sm"><i style="width:${fatigue}%"></i></div>
      </div>
      <div class="trip-met${wxHint.tone==="bad"?" warn":""}">
        <small>İklim &amp; Güvenlik</small>
        <b>${curSsn.e} ${curSsn.n}</b>
        <span class="trip-sub trip-wx ${wxHint.tone}">${wxHint.icon} ${escapeHtml(wxHint.fullText)}</span>
        <span class="trip-sub">${riskLbl}${T.perishRiskPct?` · <span class="perish-tag ${T.perishRiskPct>=28?"high":"mid"}">🔥 %${T.perishRiskPct} bozulma</span>`:""}</span>
      </div>
    </div>
    <div class="trip-chronicle" aria-label="Sefer Günlüğü">
      <div class="chron-head"><span>📜 Sefer Günlüğü</span><small>${T.evCount||0} olay</small></div>
      <div class="chron-list">${logs}</div>
    </div>
    <div class="trip-acts">
      ${(!T.molaUsed&&!S.enc)?`<button class="btn" data-action="restOnTrip">🕌 Kervansaray Mola (${molaLbl})</button>`:`<button class="btn" disabled>🕌 Mola Verildi</button>`}
      ${canEscort?`<button class="btn" data-action="hireTripEscort">🛡️ Muhafız Tut (75 🪙)</button>`:(T.escortUsed?`<button class="btn" disabled>🛡️ Muhafız Aktif</button>`:"")}
      ${canDetour?`<button class="btn" data-action="detourTripPass">↩️ Güvenli Çevre Yolu (+5 sn)</button>`:(T.detourUsed?`<button class="btn" disabled>↩️ Çevre Yolu</button>`:"")}
      ${(!T.hasSea&&!T.boosted&&!S.enc)?`<button class="btn gold" data-action="boostTrip">${ic("trend")} Hızlan · Menzil Atı (120 🪙)</button>`:""}
      <button class="btn pri" data-action="goMapTab">${ic("map")} Haritada İzle</button>
    </div>
  </div>`;
  const items=G.map((g,i)=>S.inv[i]?`<div class="row"><div class="nm">${g[1]} <b>${g[0]}</b></div><div class="px tabnum"><b>${S.inv[i]}</b> <small>adet</small></div></div>`:"").join("");
  h+=`<h3 class="sec">Kervan Yükü</h3>`+(items?`<div class="desk-grid">${items}</div>`:`<p class="key">Kervanın boş.</p>`);
  return h;
    },
    bodyHtml() {
      const { tab,S,ic,logHtml,cvTab,hanTab,loncaTab,stats,settingsTab,bkList,bkRestore,errLogHtml,tripPanelHtml,marketHtml } = readDeps();

  switch(tab){
    case"k":return logHtml()+cvTab();
    case"h":return logHtml()+hanTab();
    case"l":return logHtml()+loncaTab();
    case"s":return logHtml()+stats();
    case"a":{
      const l=bkList();
      return logHtml()+settingsTab()+`<div class="card"><h4><span>${ic("save")} Otomatik Yedekler</span><small>5 dk aralıkla son 3 kayıt</small></h4>${l.length?`<div class="desk-grid" style="margin:6px 0 0">${l.map((b,i)=>`<div class="row"><div class="nm"><b>${new Date(b.t).toLocaleString("tr-TR")}</b><small>Yıl ${+b.y} · ${+b.g} altın</small></div><div class="px"><button class="btn sm" data-action="bkRestore" data-arg="${i}">Geri yükle</button></div></div>`).join("")}</div>`:'<div class="qdesc">Henüz yedek yok.</div>'}</div>`+errLogHtml();
    }
    default:return S.trip?logHtml()+tripPanelHtml():marketHtml();
  }
    },
  };
}
