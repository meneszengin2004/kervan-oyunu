import type { CaravanViewDependencies } from "./types.ts";

/** Caravan management screen template. */
export function createCaravanView(readDeps: () => CaravanViewDependencies) {
  return function cvTab() {
    const { cvSub,S,FLEET_MAX,fleetTab,TY,ren,escapeHtml,C,G,render,opts,hA,hB } = readDeps();

  const sw=`<div class="filter-bar" style="margin-bottom:8px"><button class="${cvSub==="land"?"on":""}" onclick="setCvSub('land')">🐪 Kara Kervanları (${(S.cv||[]).length}/6)</button><button class="${cvSub==="sea"?"on":""}" onclick="setCvSub('sea')">⛵ Deniz Filosu &amp; Tersane (${(S.fleet||[]).length}/${FLEET_MAX})</button></div>`;
  if(cvSub==="sea")return sw+fleetTab();
  const res=S.cvRes||0;
  let h=`<p class="key">Kervanlar kara ve deniz ağını takip ederek kendiliğinden ticaret yapar. Kasa koruması Ayarlar'dan da değiştirilebilir.</p>`;
  h+=`${S.cv.length>1?`<div class="row"><div class="nm"><b>Toplu Kervan Kontrolü</b><small>${S.cv.filter(c=>!c.paused).length}/${S.cv.length} kervan aktif</small></div><button onclick="cvToggleAll()">${S.cv.some(c=>!c.paused)?"⏸️ Tümünü Duraklat":"▶️ Tümünü Başlat"}</button></div>`:""}
  <div class="row"><div class="nm"><b>Kasa koruması</b><small>Kervanlar kasada en az ${res} altın bırakır</small></div><div class="px"><select aria-label="Kasa koruması" onchange="setCvRes(this.value)">${[0,500,1000,2000,3500].map(v=>`<option value="${v}"${v===res?" selected":""}>${v} altın</option>`).join("")}</select></div></div>`;
  S.cv.forEach((c,i)=>{const T=TY[c.y]||TY[0],[g,n]=c.cargo;
    h+=`<div class="row"><div class="nm">${T.e} ${ren===i?`<input class="cv-nm" maxlength="22" value="${escapeHtml(c.name||"")}" placeholder="${T.n}" onchange="cvName(${i},this.value)" onblur="cvName(${i},this.value)" aria-label="Kervan adı">`:`<b>${escapeHtml(c.name||T.n)}</b><button class="cv-ed" onclick="ren=${i};render()" aria-label="Adlandır">✎</button><button class="cv-ed" onclick="cvShow(${i})" aria-label="Haritada göster">📍</button>`} ${C[c.a].n} – ${C[c.b].n}<small>${c.paused?"Beklemede":(n?n+" "+G[g][0]+" taşıyor":"boş gidiyor")+", varış: "+C[c.to].n+", kalan <span data-end=\""+escapeHtml(c.end)+"\"></span>"}</small></div><div class="px"><span>Kazanç</span><span>${Math.round(c.earned)}</span><small style="font-size:11px;color:var(--mut)">${c.runs>0?("Ort. "+Math.round(c.earned/c.runs)+"/sefer"):"İlk sefer"}</small></div><div class="bt cvb"><button onclick="cvStrat(${i})">Strateji: ${["Dengeli","Nadir/Emtia","Güvenli"][c.strat||0]}</button>${c.upCap?"":`<button onclick="cvUp(${i},'cap')">+5 Yük (600)</button>`}${c.upEsc?"":`<button onclick="cvUp(${i},'esc')">🛡️ Eskort (800)</button>`}<button onclick="cvToggle(${i})">${c.paused?"Devam et":"Duraklat"}</button><button onclick="cvSell(${i})">Sat (+${Math.round(T.pr*.5)})</button></div></div>`});
  h+=`<div class="row"><div class="nm">Yeni kervan<small>Hattı seç (${S.cv.length}/6)</small></div><div class="px"><select aria-label="Başlangıç" onchange="hA=+this.value">${opts(hA)}</select> <select aria-label="Varış" onchange="hB=+this.value">${opts(hB)}</select></div><div class="bt">${TY.map((t,i)=>`<button onclick="hire(${i})">${t.e} ${t.n} ${t.pr}</button>`).join("")}</div></div>`;
  return sw+h;
  };
}
