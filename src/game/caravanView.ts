import type { CaravanViewDependencies } from "./types.ts";
import { CARAVAN_PRESETS, getCaravanPresetDef } from "./mechanics.ts";

/** Caravan management screen template. */
export function createCaravanView(readDeps: () => CaravanViewDependencies) {
  return function cvTab() {
    const { cvSub,S,FLEET_MAX,fleetTab,TY,ren,escapeHtml,C,G,opts,hA,hB,lastPreset } = readDeps();

  const sw=`<div class="filter-bar"><button class="${cvSub==="land"?"on":""}" data-action="setCvSub" data-arg="land">🐪 Kara Kervanları (${(S.cv||[]).length}/6)</button><button class="${cvSub==="sea"?"on":""}" data-action="setCvSub" data-arg="sea">⛵ Deniz Filosu &amp; Tersane (${(S.fleet||[]).length}/${FLEET_MAX})</button></div>`;
  if(cvSub==="sea")return sw+fleetTab();
  const res=S.cvRes||0;
  let h=`<p class="key">Kervanlar kara ve deniz ağını takip ederek kendiliğinden ticaret yapar. Kasa koruması Ayarlar'dan da değiştirilebilir.</p>`;
  h+=`<div class="desk-grid">`;
  if(S.cv.length>1){
    h+=`<div class="row"><div class="nm"><b>Toplu Kervan Kontrolü</b><small>${S.cv.filter(c=>!c.paused).length}/${S.cv.length} kervan aktif</small></div><button class="btn sm" data-action="cvToggleAll">${S.cv.some(c=>!c.paused)?"⏸️ Tümünü Duraklat":"▶️ Tümünü Başlat"}</button></div>`;
  }
  h+=`<div class="row"><div class="nm"><b>Kasa koruması</b><small>Kervanlar kasada en az ${res} altın bırakır</small></div><div class="px"><select aria-label="Kasa koruması" data-action="setCvRes">${[0,500,1000,2000,3500].map(v=>`<option value="${v}"${v===res?" selected":""}>${v} altın</option>`).join("")}</select></div></div>`;
  h+=`</div>`;
  if(S.cv.length){
    h+=`<div class="cv-presets" role="group" aria-label="Hızlı kervan strateji şablonları"><small class="cv-presets-lbl">Hızlı Şablon (${S.cv.length} kervan):</small><div class="cv-presets-row">${CARAVAN_PRESETS.map(p=>`<button type="button" class="btn sm cv-preset-btn${lastPreset===p.id?" on":""}" data-action="applyCaravanPreset" data-arg="${p.id}" title="${escapeHtml(p.desc)}">${p.icon} ${escapeHtml(p.label)}</button>`).join("")}</div></div>`;
    h+=`<h3>Aktif Kervanlar (${S.cv.length}/6)</h3><div class="desk-grid">`;
    S.cv.forEach((c,i)=>{
      const T=TY[c.y]||TY[0],[g,n]=c.cargo;
      const pDef=getCaravanPresetDef(c.preset);
      const stratLbl=["Dengeli","İpek/Nadir","Güvenli Gıda"][c.strat||0];
      const presetTag=pDef?`<span class="tag muted">${pDef.icon} ${escapeHtml(pDef.shortLabel)}</span>`:"";
      h+=`<div class="row"><div class="nm">${T.e} ${ren===i?`<input class="cv-nm" maxlength="22" value="${escapeHtml(c.name||"")}" placeholder="${T.n}" data-action="cvName" data-blur-action="cvName" data-arg="${i}" aria-label="Kervan adı">`:`<b>${escapeHtml(c.name||T.n)}</b><button class="cv-ed" data-action="cvStartRen" data-arg="${i}" aria-label="Kervanı adlandır" title="Adlandır">✎</button><button class="cv-ed" data-action="cvShow" data-arg="${i}" aria-label="Kervanı haritada göster" title="Haritada göster">📍</button>`} <span class="tag muted">${C[c.a].n} – ${C[c.b].n}</span> ${presetTag}<small>${c.paused?"Beklemede":(n?n+" "+G[g][0]+" taşıyor":"boş gidiyor")+" · varış: "+C[c.to].n+" · kalan <span data-end=\""+escapeHtml(c.end)+"\"></span>"}</small></div><div class="px tabnum"><span>${Math.round(c.earned)} 🪙</span><small>${c.runs>0?("Ort. "+Math.round(c.earned/c.runs)+"/sefer"):"İlk sefer"}</small></div><div class="bt cvb"><button data-action="cvStrat" data-arg="${i}">Strateji: ${stratLbl}</button>${c.upCap?"":`<button data-action="cvUp" data-arg="${i}" data-arg2="cap">+5 Yük (600)</button>`}${c.upEsc?"":`<button data-action="cvUp" data-arg="${i}" data-arg2="esc">🛡️ Eskort (800)</button>`}<button data-action="cvToggle" data-arg="${i}">${c.paused?"Devam et":"Duraklat"}</button><button data-action="cvSell" data-arg="${i}">Sat (+${Math.round(T.pr*.5)})</button></div></div>`;
    });
    h+=`</div>`;
  }
  h+=`<h3>Yeni Kervan Kur</h3><div class="card gold-b"><div class="row" style="border:0;padding:0;background:transparent"><div class="nm"><b>Hat Seçimi</b><small>Aktif filo kapasitesi: ${S.cv.length}/6 kervan</small></div><div class="px" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><select aria-label="Başlangıç" data-action="setHa">${opts(hA)}</select><select aria-label="Varış" data-action="setHb">${opts(hB)}</select></div><div class="bt" style="margin-top:8px">${TY.map((t,i)=>`<button data-action="hire" data-arg="${i}">${t.e} ${t.n} · ${t.pr} 🪙</button>`).join("")}</div></div></div>`;
  return sw+h;
  };
}

