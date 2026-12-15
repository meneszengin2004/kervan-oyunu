import type { CaravanViewDependencies } from "./types.ts";

/** Caravan management screen template. */
export function createCaravanView(readDeps: () => CaravanViewDependencies) {
  return function cvTab() {
    const { cvSub,S,FLEET_MAX,fleetTab,TY,ren,escapeHtml,C,G,render,opts,hA,hB } = readDeps();

  const sw=`<div class="filter-bar"><button class="${cvSub==="land"?"on":""}" onclick="setCvSub('land')">🐪 Kara Kervanları (${(S.cv||[]).length}/6)</button><button class="${cvSub==="sea"?"on":""}" onclick="setCvSub('sea')">⛵ Deniz Filosu &amp; Tersane (${(S.fleet||[]).length}/${FLEET_MAX})</button></div>`;
  if(cvSub==="sea")return sw+fleetTab();
  const res=S.cvRes||0;
  let h=`<p class="key">Kervanlar kara ve deniz ağını takip ederek kendiliğinden ticaret yapar. Kasa koruması Ayarlar'dan da değiştirilebilir.</p>`;
  h+=`<div class="desk-grid">`;
  if(S.cv.length>1){
    h+=`<div class="row"><div class="nm"><b>Toplu Kervan Kontrolü</b><small>${S.cv.filter(c=>!c.paused).length}/${S.cv.length} kervan aktif</small></div><button class="btn sm" onclick="cvToggleAll()">${S.cv.some(c=>!c.paused)?"⏸️ Tümünü Duraklat":"▶️ Tümünü Başlat"}</button></div>`;
  }
  h+=`<div class="row"><div class="nm"><b>Kasa koruması</b><small>Kervanlar kasada en az ${res} altın bırakır</small></div><div class="px"><select aria-label="Kasa koruması" onchange="setCvRes(this.value)">${[0,500,1000,2000,3500].map(v=>`<option value="${v}"${v===res?" selected":""}>${v} altın</option>`).join("")}</select></div></div>`;
  h+=`</div>`;
  if(S.cv.length){
    h+=`<h3>Aktif Kervanlar (${S.cv.length}/6)</h3><div class="desk-grid">`;
    S.cv.forEach((c,i)=>{const T=TY[c.y]||TY[0],[g,n]=c.cargo;
      h+=`<div class="row"><div class="nm">${T.e} ${ren===i?`<input class="cv-nm" maxlength="22" value="${escapeHtml(c.name||"")}" placeholder="${T.n}" onchange="cvName(${i},this.value)" onblur="cvName(${i},this.value)" aria-label="Kervan adı">`:`<b>${escapeHtml(c.name||T.n)}</b><button class="cv-ed" onclick="ren=${i};render()" aria-label="Adlandır">✎</button><button class="cv-ed" onclick="cvShow(${i})" aria-label="Haritada göster">📍</button>`} <span class="tag muted">${C[c.a].n} – ${C[c.b].n}</span><small>${c.paused?"Beklemede":(n?n+" "+G[g][0]+" taşıyor":"boş gidiyor")+" · varış: "+C[c.to].n+" · kalan <span data-end=\""+escapeHtml(c.end)+"\"></span>"}</small></div><div class="px tabnum"><span>${Math.round(c.earned)} 🪙</span><small>${c.runs>0?("Ort. "+Math.round(c.earned/c.runs)+"/sefer"):"İlk sefer"}</small></div><div class="bt cvb"><button onclick="cvStrat(${i})">Strateji: ${["Dengeli","Nadir/Emtia","Güvenli"][c.strat||0]}</button>${c.upCap?"":`<button onclick="cvUp(${i},'cap')">+5 Yük (600)</button>`}${c.upEsc?"":`<button onclick="cvUp(${i},'esc')">🛡️ Eskort (800)</button>`}<button onclick="cvToggle(${i})">${c.paused?"Devam et":"Duraklat"}</button><button onclick="cvSell(${i})">Sat (+${Math.round(T.pr*.5)})</button></div></div>`});
    h+=`</div>`;
  }
  h+=`<h3>Yeni Kervan Kur</h3><div class="card gold-b"><div class="row" style="border:0;padding:0;background:transparent"><div class="nm"><b>Hat Seçimi</b><small>Aktif filo kapasitesi: ${S.cv.length}/6 kervan</small></div><div class="px" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><select aria-label="Başlangıç" onchange="hA=+this.value">${opts(hA)}</select><select aria-label="Varış" onchange="hB=+this.value">${opts(hB)}</select></div><div class="bt" style="margin-top:8px">${TY.map((t,i)=>`<button onclick="hire(${i})">${t.e} ${t.n} · ${t.pr} 🪙</button>`).join("")}</div></div></div>`;
  return sw+h;
  };
}
