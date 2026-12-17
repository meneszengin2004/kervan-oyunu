import type { City, GameState, Good } from "./types.ts";
import type { EmpireTier } from "./economy.ts";
import type { DynastyGrade } from "./mechanics.ts";

export type SeljukStarFn = (color?: string) => string;

export interface AchievementDef {
  id: string;
  e: string;
  n: string;
  d: string;
  v: () => number;
  g: number;
  r: number;
}

export interface ProfileViewsDependencies {
  curEmpireTier: () => EmpireTier;
  EMPIRE_TIERS: EmpireTier[];
  S: GameState;
  nw: () => number;
  seenCities: () => number;
  computeDynastyGrade: (params: {
    netWorth: number;
    profit: number;
    trips: number;
    seenCities: number;
    legacyPoints: number;
    waqfCount: number;
  }) => DynastyGrade;
  C: City[];
  fmt: (n: number) => string;
  yr: () => number;
  era: () => number;
  escapeHtml: (value: unknown) => string;
  gain: () => number;
  volRow: (k: "sv" | "mv", l: string) => string;
  hapOn: () => boolean;
  day: () => number;
  G: Good[];
  rs: number;
  ACH: AchievementDef[];
}

/** Dynasty, settings and achievement view templates. */
export function createProfileViews(readDeps: () => ProfileViewsDependencies) {
  return {
    dynHtml() {
      const { curEmpireTier,EMPIRE_TIERS,S,nw,seenCities,computeDynastyGrade,C,fmt,yr,era,escapeHtml,gain } = readDeps();

  const tier=curEmpireTier(),next=EMPIRE_TIERS.find(t=>t.level===tier.level+1);
  const vis=Object.keys(S.vs||{}).length,netW=nw(),seenCnt=seenCities();
  const pct=next?Math.min(100,Math.round(Math.min(netW/next.minNetWorth,vis/next.minCities)*100)):100;
  const grade=computeDynastyGrade({
    netWorth:netW,
    profit:S.profit||0,
    trips:S.trips||0,
    seenCities:seenCnt,
    legacyPoints:S.leg||0,
    waqfCount:(S.vk||[]).length,
  });
  const gradeTargets=[{t:"C",min:160},{t:"B",min:420},{t:"A",min:850},{t:"S",min:1600}];
  const nextG=gradeTargets.find(g=>grade.score<g.min);
  const gPct=nextG?Math.min(100,Math.round((grade.score/nextG.min)*100)):100;
  const tierHtml=`<div class="card dyn-card">
    <div class="dyn-head"><b>👑 ${tier.title}</b><span class="tag">${tier.level}/6 • Gümrük -%${(tier.taxDiscount*100).toFixed(1)}</span></div>
    <small style="color:var(--mut);display:block;margin:4px 0">Temsilci Hakkı: ${(S.agents||[]).length}/${tier.maxAgents}${next?` • Sonraki: <b>${next.title}</b> (${next.minNetWorth.toLocaleString("tr-TR")} 🪙, ${next.minCities} şehir)`:" • En üst ticaret gücü!"}</small>
    <div class="pb sm"><i style="width:${pct}%"></i></div>
    <div class="dyn-head" style="margin-top:10px"><b>🏛️ Hanedan Derecesi: ${grade.tier} — ${grade.title}</b><span class="tag rare tabnum">${grade.score} puan</span></div>
    <small style="color:var(--mut);display:block;margin:4px 0">${nextG?`Sonraki derece (${nextG.t}) için ${nextG.min-grade.score} puan daha`:"En yüksek hanedan derecesine ulaşıldı!"}</small>
    <div class="pb sm"><i style="width:${gPct}%"></i></div>
    <div class="dyn-grid">
      <div class="dyn-stat"><small>Net Servet</small><b>${fmt(netW)} 🪙</b></div>
      <div class="dyn-stat"><small>Toplam Kâr</small><b>${fmt(S.profit||0)} 🪙</b></div>
      <div class="dyn-stat"><small>Sefer</small><b>${S.trips||0}</b></div>
      <div class="dyn-stat"><small>Keşfedilen</small><b>${seenCnt}/${C.length}</b></div>
      <div class="dyn-stat"><small>Vakıf</small><b>${(S.vk||[]).length}</b></div>
      <div class="dyn-stat"><small>Miras Puanı</small><b>${S.leg||0}</b></div>
    </div>
  </div>`;
  return `<h3>Ticaret İmparatorluğu ve Hanedan</h3>${tierHtml}<p class="key">${yr()}, ${era()?"Moğol dönemi":"Keykubad dönemi, Selçuklu ticaretinin altın çağı"}. ${S.playerName?`Tüccar <b>${escapeHtml(S.playerName)}</b> · `:""}Nesil ${S.gen||1}, miras puanı ${S.leg||0}: her puan satışlara +%1 ve başlangıç altınına +150 verir.</p><div class="desk-grid"><div class="row"><div class="nm"><b>Nesil devri</b><small>Şimdi devredersen ${gain()} miras puanı kazanırsın. Altın, mal, han, kervan ve atölyeler sıfırlanır; beceriler ve lonca avantajları kalır.</small></div><button class="btn sm gold" onclick="heir()">Devret</button></div><div class="row"><div class="nm"><b>Oyun ayarları &amp; sıfırlama</b><small>Tema, ses, harita yakınlaştırma ve kayıt sıfırlama seçenekleri</small></div><button class="btn sm" onclick="openSettings()">⚙️ Ayarlar</button></div></div>`;
    },
    settingsTab() {
      const { S,volRow,hapOn,day,C,G,nw,rs } = readDeps();

  const thMap: Record<string, string> = { auto: "Sistem", light: "Açık", dark: "Koyu" };
  const thL=thMap[S.theme||"auto"]||"Sistem";
  const dz=S.defZoom||2.65;
  const res=S.cvRes||0;
  return `
    <h3>Görünüm ve Ses</h3>
    <div class="desk-grid">
      <div class="row"><div class="nm"><b>Görünüm teması</b><small>Mevcut tema: ${thL}</small></div><button class="btn sm" onclick="cycTheme()">Değiştir</button></div>
      <div class="row"><div class="nm"><b>Titreşim</b><small>${hapOn()?"Açık: alım satımda hafif titreşim":"Kapalı"}</small></div><button class="btn sm" onclick="S.hap=hapOn()?0:1;if(S.hap)beep(600,.1);save();render()">${hapOn()?"Kapat":"Aç"}</button></div>
      <div class="row"><div class="nm"><b>Müzik</b><small>${S.mus?"Açık: ney ve saz tınılı ambiyans":"Kapalı"}</small></div><button class="btn sm" onclick="S.mus=S.mus?0:1;musSync();save();render()">${S.mus?"Kapat":"Aç"}</button></div>
      <div class="row"><div class="nm"><b>Ses efektleri</b><small>${S.snd===0?"Kapalı":"Açık"}</small></div><button class="btn sm" onclick="S.snd=S.snd===0?1:0;if(S.snd)beep(600,.1);save();render()">${S.snd===0?"Aç":"Kapat"}</button></div>
      ${S.mus?volRow("mv","Müzik ses düzeyi"):""}
      ${S.snd===0?"":volRow("sv","Efekt ses düzeyi")}
      <div class="row"><div class="nm"><b>Atmosfer efektleri</b><small>Gece-gündüz tonu; Tam seçeneği mevsim havasını (kar, yağmur) da ekler</small></div><div class="px"><select aria-label="Atmosfer efektleri" onchange="setFx(this.value)">${[[0,"Kapalı"],[2,"Gece-gündüz"],[1,"Tam"]].map(([v,n])=>`<option value="${v}"${(S.fx===0?0:S.fx===2?2:1)===v?" selected":""}>${n}</option>`).join("")}</select></div></div>
      <div class="row"><div class="nm"><b>Varsayılan harita yakınlaştırma</b><small>Harita açılışındaki odak düzeyi</small></div><div class="px"><select aria-label="Varsayılan harita yakınlaştırma" onchange="setDefZoom(this.value)">${[[1,"1.0x Genel"],[1.35,"1.35x Bölgesel"],[1.75,"1.75x Yakın"],[2.65,"2.65x Şehir (önerilen)"],[4,"4.0x Sokak"]].map(([v,t])=>`<option value="${v}"${dz===v?" selected":""}>${t}</option>`).join("")}</select></div></div>
    </div>

    <h3>Oynanış ve Rehber</h3>
    <div class="desk-grid">
      <div class="row"><div class="nm"><b>Otomatik kervan kasa koruması</b><small>Kervanlar kasada en az ${res} altın bırakır</small></div><div class="px"><select aria-label="Kasa koruması" onchange="setCvRes(this.value)">${[0,500,1000,2000,3500].map(v=>`<option value="${v}"${v===res?" selected":""}>${v} altın</option>`).join("")}</select></div></div>
      <div class="row"><div class="nm"><b>Oyun rehberi</b><small>Başlangıç ipuçlarını ve kuralları tekrar görüntüle</small></div><button class="btn sm" onclick="openTutorial()">Rehberi Aç</button></div>
    </div>

    <h3>Kayıt Yedekleme</h3>
    <div class="card">
      <div class="nm"><b>Kayıt Dışa / İçe Aktar</b><small>Hanedan ilerlemeni .json dosyası olarak yedekle veya tekil çevrimdışı HTML dosyasını indir</small></div>
      <div class="bt" style="margin-top:8px">
        <button onclick="exportSave()">⬇️ Yedek İndir</button>
        <button onclick="document.getElementById('impFile').click()">⬆️ Yedek Yükle</button>
        <button onclick="copySaveCode()">📋 Kodu Kopyala</button>
        ${location.protocol!=="file:"?`<button onclick="exportHtml()">📄 HTML İndir</button>`:""}
      </div>
      <div class="bt" style="margin-top:8px">
        <input id="saveCodeInp" type="text" placeholder="Kayıt kodunu buraya yapıştır..." style="flex:1;min-width:180px">
        <button class="btn pri" onclick="loadSaveCode()">📥 Koddan Yükle</button>
        <input id="impFile" type="file" accept=".json,application/json" style="display:none" onchange="importSave(this)">
      </div>
    </div>

    <h3>Kayıt ve Tehlikeli Bölge</h3>
    <div class="card danger-card">
      <h4><span>💾 Yerel Kayıt Durumu</span><small>Nesil ${S.gen||1} · Gün ${day()}</small></h4>
      <div class="qdesc">${C.length} şehir, ${G.length} ticaret malı · Bulunulan şehir: <b>${C[S.at].n}</b> · Net varlık: <b>${Math.round(nw())} 🪙</b></div>
      <div class="qdesc">Oyunu sıfırladığında altın, tüm şehirler, hanlar, kervanlar, atölyeler ve nesil ilerlemen kalıcı olarak silinir.</div>
      <button class="rs" onclick="reset()">${rs?"⚠️ Emin misin? Sıfırlamak için tekrar dokun":"🗑️ Oyunu Sıfırla"}</button>
    </div>
    <p class="key" style="margin-top:18px">Kervan v45 · Tamamen çevrimdışı, veri toplamaz.<br>Simgeler: Lucide (ISC) ve Game-icons.net (CC BY 3.0 — Lorc, Delapouite ve katkıda bulunanlar). Yazı tipleri: Fira Sans ve Cardo (SIL OFL).</p>
   `;


    },
    achHtml() {
      const { S,ACH } = readDeps();

  S.ach=S.ach||[];
  return `<h3>Başarımlar (${S.ach.length}/${ACH.length})</h3><div class="desk-grid">`+ACH.map(a=>{const ok=S.ach.includes(a.id);
    return `<div class="row ach${ok?"":" lock"}"><div class="nm">${a.e} <b>${a.n}</b><small>${a.d}</small></div><div class="px tabnum">${ok?`<span class="tag good">✓ Açıldı</span>`:Math.min(a.v(),a.g).toLocaleString("tr-TR")+"/"+a.g.toLocaleString("tr-TR")}<small>+${a.r} 🪙</small></div></div>`}).join("")+`</div>`;
    },
  };
}
