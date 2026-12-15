import type { ScreenViewDependencies } from "./types.ts";

/** Screen-level HTML templates; game state and actions stay owned by runtime. */
export function createScreenViews(readDeps: () => ScreenViewDependencies) {
  return {
    tripPanelHtml() {
      const { S,C,G,ic,boostTrip,tab,render } = readDeps();

  const T=S.trip;if(!T)return"";const path=T.path||[T.from,T.to];
  const chips=path.map((i,k)=>`<span class="rt-chip${k<=T.passed?" done":""}${k===path.length-1?" dest":""}">${C[i].n}</span>`).join(`<i class="rt-sep">›</i>`);
  let h=`<div class="card trip-card"><div class="trip-h">${ic(T.hasSea?"ship":"caravan")}<div><b>${T.hasSea?"Deniz & kara seferi":"Kara seferi"}</b><small>${C[T.from].n} → ${C[T.to].n}</small></div><div class="trip-eta"><small>Kalan</small><b id="left"></b></div></div>
    <div class="pb"><i id="bar"></i></div><div class="rt-chips">${chips}</div>
    <div class="trip-acts">${(!T.hasSea&&!T.boosted&&!S.enc)?`<button class="btn gold" onclick="boostTrip()">${ic("trend")} Menzil Atı (120 🪙)</button>`:""}<button class="btn pri" onclick="tab='t';render()">${ic("map")} Haritada izle</button></div></div>`;
  const items=G.map((g,i)=>S.inv[i]?`<div class="row"><div class="nm">${g[1]} <b>${g[0]}</b></div><div class="px tabnum"><b>${S.inv[i]}</b> <small>adet</small></div></div>`:"").join("");
  h+=`<h3 class="sec">Yükün</h3>`+(items?`<div class="desk-grid">${items}</div>`:`<p class="key">Kervanın boş.</p>`);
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
      return logHtml()+settingsTab()+`<div class="card"><h4><span>${ic("save")} Otomatik Yedekler</span><small>5 dk aralıkla son 3 kayıt</small></h4>${l.length?`<div class="desk-grid" style="margin:6px 0 0">${l.map((b,i)=>`<div class="row"><div class="nm"><b>${new Date(b.t).toLocaleString("tr-TR")}</b><small>Yıl ${+b.y} · ${+b.g} altın</small></div><div class="px"><button class="btn sm" onclick="bkRestore(${i})">Geri yükle</button></div></div>`).join("")}</div>`:'<div class="qdesc">Henüz yedek yok.</div>'}</div>`+errLogHtml();
    }
    default:return S.trip?logHtml()+tripPanelHtml():marketHtml();
  }
    },
  };
}
