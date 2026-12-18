export const IQTA_MAX = 5;
import type { GameState, InvestmentDependencies, PropertyState } from "./types.ts";
import {
  PORT_CONCESSION_NAMES,
  PORT_MAX,
  PROP_MAX,
  PROPERTY_TYPES,
  WAREHOUSE_MAX,
  WAREHOUSE_NAMES,
  computePropertyDailyRent,
  portConcessionCost,
  portConcessionDaily,
  portTaxDiscount,
  warehouseCap,
  warehouseCost,
  warehouseDailyUpkeep,
} from "./mechanics.ts";

export interface InvestmentUiState {
  iqtaSel: number;
  portSel: number;
  whSel: number;
}

/** State-bound investment actions and panels, kept behind a runtime dependency boundary. */
export function createInvestmentSystem(deps: InvestmentDependencies) {
  const ui: InvestmentUiState = deps.ui;
  const { getState } = deps;
  const S = new Proxy({} as GameState, {
    get: (_target, key) => Reflect.get(getState(), key),
    set: (_target, key, value) => Reflect.set(getState(), key, value),
  });
  const {
    C, G, CAPS, PORTS, PORTS_SET, SILK, MAJOR_HUBS, SHIP_TYPES,
    FLEET_MAX,
    setLog, render, beep, save, stateBadgeHtml, sp, effectiveCap, L,
    worldEvFor, isFair, warAt, cityProdCap, ssnIdx,
    computeShipEffectiveCap,
  } = deps;

const IQTA_NAMES=["","Nahiye İktası","Sancak İktası","Has İktası"];
function iqtaCost(ci: number, lv: number){
  const hub=CAPS.has(C[ci].n)?150000:(PORTS.includes(ci)||SILK.includes(C[ci].n))?125000:100000;
  return lv===0?hub:lv===1?Math.round(hub*1.8):Math.round(hub*3.0);
}
function iqtaDaily(ci: number, lv: number){
  if(!lv)return 0;
  const b=(CAPS.has(C[ci].n)||PORTS.includes(ci)||SILK.includes(C[ci].n))?1:0;
  return lv===1?(1500+b*350):lv===2?(3400+b*750):(6500+b*1500);
}
function iqtaDayIncome(){
  let sum=0;
  Object.entries(S.iqta||{}).forEach(([ci,lv])=>{sum+=iqtaDaily(+ci,lv)});
  return sum;
}
function iqtaTotalValue(){
  let sum=0;
  Object.entries(S.iqta||{}).forEach(([ci,lv])=>{
    for(let l=0;l<lv;l++)sum+=iqtaCost(+ci,l)*0.7;
  });
  return Math.round(sum);
}
function buyIqta(ci: number){
  S.iqta=S.iqta||{};
  const lv=S.iqta[ci]||0;
  if(lv>=3){setLog(C[ci].n+" iktası zaten en yüksek seviyede.","info");render();return}
  if(!lv&&Object.keys(S.iqta).length>=IQTA_MAX){setLog("En fazla "+IQTA_MAX+" şehirde ikta sahibi olabilirsin.","warn");render();return}
  const cost=iqtaCost(ci,lv);
  if(S.gold<cost){setLog("İkta bedeli için "+cost.toLocaleString("tr-TR")+" altın gerekiyor.","warn");render();return}
  S.gold-=cost;
  S.iqta[ci]=lv+1;
  beep(640,.14);
  setLog("📜 "+C[ci].n+" için "+IQTA_NAMES[lv+1]+" alındı! Günlük +"+iqtaDaily(ci,lv+1)+" altın öşür geliri.","good");
  save();render();
}
function iqtaHtml(){
  S.iqta=S.iqta||{};
  const owned=Object.entries(S.iqta).filter(([,lv])=>lv>0);
  const daily=iqtaDayIncome();
  const curLv=S.iqta[S.at]||0;
  const curCost=curLv<3?iqtaCost(S.at,curLv):0;
  let h=`<p class="key">Yüksek bedeller karşılığında Sultan veya Emirlerden şehir iktası al. Her ikta günlük sabit öşür geliri, o şehirde gümrük indirimi (-%2/%4/%6) ve satış bonusu (+%3/%6/%10) sağlar. Günlük toplam öşür: <b>+${daily.toLocaleString("tr-TR")} 🪙/gün</b>.</p>`;
  h+=`<div class="row"><div class="nm"><b>📜 ${C[S.at].n}</b> ${stateBadgeHtml(C[S.at].st)}<small>${curLv?IQTA_NAMES[curLv]+" (Sv."+curLv+"/3) • +"+iqtaDaily(S.at,curLv)+" 🪙/gün":"Henüz iktan yok • +"+iqtaDaily(S.at,1)+" 🪙/gün"}</small></div>${curLv>=3?`<span class="px">Has İkta</span>`:`<button data-action="buyIqta" data-arg="${S.at}">${curLv?"Yükselt":"İkta Al"} (${curCost.toLocaleString("tr-TR")})</button>`}</div>`;
  owned.forEach(([ciStr,lv])=>{
    const ci=+ciStr;
    if(ci===S.at)return;
    const c=C[ci],nc=lv<3?iqtaCost(ci,lv):0;
    h+=`<div class="row"><div class="nm"><b>${c.n}</b> ${stateBadgeHtml(c.st)}<small>${IQTA_NAMES[lv]} (Sv.${lv}/3) • +${iqtaDaily(ci,lv)} 🪙/gün • -%${lv*2} gümrük</small></div>${lv>=3?`<span class="px">Has</span>`:`<button data-action="buyIqta" data-arg="${ci}">Yükselt (${nc.toLocaleString("tr-TR")})</button>`}</div>`;
  });
  if(owned.length<IQTA_MAX){
    const opts=C.map((c,i)=>`<option value="${i}"${i===ui.iqtaSel?" selected":""}>${c.n} (${iqtaCost(i,(S.iqta[i]||0)).toLocaleString("tr-TR")} 🪙)</option>`).join("");
    const selLv=S.iqta[ui.iqtaSel]||0;
    h+=`<div class="row"><div class="nm">Başka şehirde ikta<small>Seçili şehir: ${C[ui.iqtaSel].n} (+${iqtaDaily(ui.iqtaSel,Math.min(3,selLv+1))} 🪙/gün)</small></div><div class="px"><select aria-label="İkta şehri" data-action="setIqtaSel">${opts}</select></div>${selLv>=3?`<span class="px">Tam</span>`:`<button data-action="buyIqta" data-arg="${ui.iqtaSel}">${selLv?"Yükselt":"İkta Al"}</button>`}</div>`;
  }
  return h;
}

// ---- Liman İmtiyazları, Tersane ve Deniz Filosu ----
let shipA=PORTS[0],shipB=PORTS[3],shipRen=-1;
function isPortHub(ci: number){return CAPS.has(C[ci].n)||SILK.includes(C[ci].n)||MAJOR_HUBS.has(C[ci].n)}
function portDayIncome(){
  let sum=0;
  Object.entries((S&&S.ports)||{}).forEach(([ci,lv])=>{if(PORTS_SET.has(+ci)&&lv>0)sum+=portConcessionDaily(isPortHub(+ci),lv)});
  return sum;
}
function portsTotalValue(){
  let sum=0;
  Object.entries((S&&S.ports)||{}).forEach(([ci,lv])=>{
    for(let l=0;l<lv;l++)sum+=portConcessionCost(isPortHub(+ci),l)*0.7;
  });
  return Math.round(sum);
}
function fleetTotalValue(){
  return (S&&Array.isArray(S.fleet)?S.fleet:[]).reduce((a,s)=>a+Math.round((SHIP_TYPES[s.y]||SHIP_TYPES[0]).price*0.65),0);
}
function fleetDayUpkeep(){
  return (S&&Array.isArray(S.fleet)?S.fleet:[]).reduce((a,s)=>a+(s.paused?Math.round(((SHIP_TYPES[s.y]||SHIP_TYPES[0]).upkeep)*0.3):((SHIP_TYPES[s.y]||SHIP_TYPES[0]).upkeep)),0);
}
function buyPortConcession(ci: number){
  if(!PORTS_SET.has(ci)){setLog("Yalnızca liman şehirlerinde iskele ve tersane imtiyazı alınabilir.","warn");render();return}
  S.ports=S.ports||{};
  const lv=S.ports[ci]||0;
  if(lv>=3){setLog(C[ci].n+" limanı zaten Büyük Tersane seviyesinde.","info");render();return}
  if(!lv&&Object.keys(S.ports).length>=PORT_MAX){setLog("En fazla "+PORT_MAX+" limanda imtiyaz sahibi olabilirsin.","warn");render();return}
  const cost=portConcessionCost(isPortHub(ci),lv);
  if(S.gold<cost){setLog("Liman imtiyazı için "+cost.toLocaleString("tr-TR")+" altın gerekiyor.","warn");render();return}
  S.gold-=cost;
  S.ports[ci]=lv+1;
  beep(640,.14);
  setLog("⚓ "+C[ci].n+" için "+PORT_CONCESSION_NAMES[lv+1]+" kuruldu! Günlük +"+portConcessionDaily(isPortHub(ci),lv+1)+" 🪙.","good");
  save();render();
}
function portsHtml(){
  S.ports=S.ports||{};
  const owned=Object.entries(S.ports).filter(([,lv])=>lv>0);
  const daily=portDayIncome();
  const herePort=PORTS_SET.has(S.at);
  const curLv=herePort?(S.ports[S.at]||0):0;
  let h=`<p class="key">Liman şehirlerinde <b>İskele</b>, <b>Antrepo</b> ve <b>Büyük Tersane</b> imtiyazı alarak günlük palamar/liman harcı kazan, gümrüğü (-%3/%6/%10) düşür ve gemilerini ucuza inşa edip onar. Günlük liman geliri: <b>+${daily.toLocaleString("tr-TR")} 🪙/gün</b>.</p>`;
  if(herePort){
    const nc=curLv<3?portConcessionCost(isPortHub(S.at),curLv):0;
    h+=`<div class="row"><div class="nm"><b>⚓ ${C[S.at].n}</b> ${stateBadgeHtml(C[S.at].st)}<small>${curLv?PORT_CONCESSION_NAMES[curLv]+" (Sv."+curLv+"/3) • +"+portConcessionDaily(isPortHub(S.at),curLv)+" 🪙/gün":"Henüz liman imtiyazın yok • +"+portConcessionDaily(isPortHub(S.at),1)+" 🪙/gün"}</small></div>${curLv>=3?`<span class="px">Tersane</span>`:`<button data-action="buyPortConcession" data-arg="${S.at}">${curLv?"Yükselt":"İmtiyaz Al"} (${nc.toLocaleString("tr-TR")})</button>`}</div>`;
  }
  owned.forEach(([ciStr,lv])=>{
    const ci=+ciStr;
    if(ci===S.at)return;
    const c=C[ci],nc=lv<3?portConcessionCost(isPortHub(ci),lv):0;
    h+=`<div class="row"><div class="nm"><b>⚓ ${c.n}</b> ${stateBadgeHtml(c.st)}<small>${PORT_CONCESSION_NAMES[lv]} (Sv.${lv}/3) • +${portConcessionDaily(isPortHub(ci),lv)} 🪙/gün • -%${Math.round(portTaxDiscount(lv)*100)} gümrük</small></div>${lv>=3?`<span class="px">Tersane</span>`:`<button data-action="buyPortConcession" data-arg="${ci}">Yükselt (${nc.toLocaleString("tr-TR")})</button>`}</div>`;
  });
  if(owned.length<PORT_MAX){
    if(!PORTS_SET.has(ui.portSel))ui.portSel=PORTS[0];const ownedPorts=S.ports||{};
    const optsP=PORTS.map(i=>`<option value="${i}"${i===ui.portSel?" selected":""}>${C[i].n} (${portConcessionCost(isPortHub(i),(ownedPorts[i]||0)).toLocaleString("tr-TR")} 🪙)</option>`).join("");
    const selLv=ownedPorts[ui.portSel]||0;
    h+=`<div class="row"><div class="nm">Başka limanda imtiyaz<small>Seçili: ${C[ui.portSel].n} (+${portConcessionDaily(isPortHub(ui.portSel),Math.min(3,selLv+1))} 🪙/gün)</small></div><div class="px"><select aria-label="Liman şehri" data-action="setPortSel">${optsP}</select></div>${selLv>=3?`<span class="px">Tam</span>`:`<button data-action="buyPortConcession" data-arg="${ui.portSel}">${selLv?"Yükselt":"İmtiyaz Al"}</button>`}</div>`;
  }
  return h;
}

// ---- Şehir Ambarı (Depo) ve Ticari Mülkler ----
function getWh(ci: number){return (S&&S.wh&&S.wh[ci])||null}
function whUsed(ci: number){
  const w=getWh(ci);if(!w||!w.inv)return 0;
  return Object.values(w.inv).reduce((a,n)=>a+(+n||0),0);
}
function whFree(ci: number){
  const w=getWh(ci);if(!w||!w.lv)return 0;
  return Math.max(0,warehouseCap(w.lv)-whUsed(ci));
}
function whDayUpkeep(){
  return Object.values((S&&S.wh)||{}).reduce((a,w)=>a+warehouseDailyUpkeep((w&&w.lv)||0),0);
}
function whTotalValue(){
  let sum=0;
  Object.entries((S&&S.wh)||{}).forEach(([ci,w])=>{
    if(!w||!w.lv)return;
    for(let l=0;l<w.lv;l++)sum+=warehouseCost(l)*0.65;
    if(w.inv){
      Object.entries(w.inv).forEach(([gi,n])=>{
        const q=+n||0;if(q>0)sum+=q*(G[+gi]?G[+gi][2]:0);
      });
    }
  });
  return Math.round(sum);
}
function buyWarehouse(ci: number){
  S.wh=S.wh||{};
  const w=S.wh[ci]||{lv:0,inv:{},avg:{}};
  if(w.lv>=3){setLog(C[ci].n+" ambarı zaten Büyük Antrepo seviyesinde.","info");render();return}
  if(!w.lv&&Object.values(S.wh).filter(x=>x&&x.lv>0).length>=WAREHOUSE_MAX){setLog("En fazla "+WAREHOUSE_MAX+" şehirde ambar sahibi olabilirsin.","warn");render();return}
  const cost=warehouseCost(w.lv);
  if(S.gold<cost){setLog("Ambar için "+cost.toLocaleString("tr-TR")+" altın gerekiyor.","warn");render();return}
  S.gold-=cost;w.lv++;w.inv=w.inv||{};w.avg=w.avg||{};S.wh[ci]=w;
  beep(600,.12);
  setLog("📦 "+C[ci].n+" şehrinde "+WAREHOUSE_NAMES[w.lv]+" açıldı ("+warehouseCap(w.lv)+" yük).","good");
  save();render();
}
function whDeposit(gi: number, qty: number){
  if(S.trip)return;
  const w=getWh(S.at);if(!w||!w.lv){setLog("Bu şehirde ambarın yok.","warn");render();return}
  const avail=S.inv[gi]||0,free=whFree(S.at);
  const n=Math.min(qty<0?avail:qty,avail,free);
  if(n<=0){setLog(avail<=0?"Kervanda bu maldan yok.":"Ambar kapasitesi dolu.","warn");render();return}
  w.inv=w.inv||{};w.avg=w.avg||{};
  const oldQ=w.inv[gi]||0,oldAvg=w.avg[gi]||0,carAvg=S.avg[gi]||G[gi][2];
  w.avg[gi]=(oldAvg*oldQ+carAvg*n)/(oldQ+n);
  w.inv[gi]=oldQ+n;
  S.inv[gi]-=n;if(!S.inv[gi])S.avg[gi]=0;
  beep(480,.08);setLog("📦 "+n+" "+G[gi][0]+" "+C[S.at].n+" ambarına konuldu.","good");
  save();render();
}
function whWithdraw(gi: number, qty: number){
  if(S.trip)return;
  const w=getWh(S.at);if(!w||!w.lv||!w.inv||!(w.inv[gi]>0)){setLog("Ambarda bu maldan yok.","warn");render();return}
  const freeCar=Math.max(0,effectiveCap()-L());
  const avail=w.inv[gi]||0;
  const n=Math.min(qty<0?avail:qty,avail,freeCar);
  if(n<=0){setLog("Kervan yük kapasitesi dolu.","warn");render();return}
  const oldQ=S.inv[gi]||0,whAvg=w.avg[gi]||G[gi][2];
  S.avg[gi]=(S.avg[gi]*oldQ+whAvg*n)/(oldQ+n);
  S.inv[gi]=oldQ+n;
  w.inv[gi]-=n;if(w.inv[gi]<=0){delete w.inv[gi];delete w.avg[gi]}
  beep(520,.08);setLog("🐪 "+n+" "+G[gi][0]+" ambardan kervana yüklendi.","good");
  save();render();
}
function whHtml(){
  S.wh=S.wh||{};
  const owned=Object.entries(S.wh).filter(([,w])=>w&&w.lv>0);
  const curW=getWh(S.at),curLv=(curW&&curW.lv)||0;
  let h=`<p class="key">Şehirlerde ambar açarak ucuzken aldığın malları depola; fiyat fırladığında kendin sat ya da <b>Ticaret Temsilcin</b> senin yerine otomatik satsın. Günlük ambar bakımı: <b>-${whDayUpkeep()} 🪙/gün</b>.</p>`;
  const curCost=curLv<3?warehouseCost(curLv):0;
  h+=`<div class="row"><div class="nm"><b>📦 ${C[S.at].n} Ambarı</b><small>${curLv?WAREHOUSE_NAMES[curLv]+" (Sv."+curLv+"/3) • "+whUsed(S.at)+"/"+warehouseCap(curLv)+" yük":"Henüz ambarın yok • Kapasite 40 yük"}</small></div>${curLv>=3?`<span class="px">Antrepo</span>`:`<button data-action="buyWarehouse" data-arg="${S.at}">${curLv?"Yükselt":"Ambar Aç"} (${curCost.toLocaleString("tr-TR")})</button>`}</div>`;
  if(curW&&curLv>0){
    const carGoods=G.map((g,i)=>({g,i,n:S.inv[i]||0})).filter(x=>x.n>0);
    if(carGoods.length){
      h+=`<div class="row"><div class="nm"><b>Kervandan Ambara Aktar</b><small>Boş ambar yeri: ${whFree(S.at)} yük</small></div><div class="bt">${carGoods.map(x=>`<button data-action="whDeposit" data-arg="${x.i}" data-arg2="5">${x.g[1]} ${x.g[0]} (${x.n}) → Depo</button><button data-action="whDeposit" data-arg="${x.i}" data-arg2="-1">Tümü</button>`).join("")}</div></div>`;
    }
    const stored=Object.entries(curW.inv||{}).filter(([,n])=>n>0);
    if(stored.length){
      stored.forEach(([giStr,n])=>{
        const gi=+giStr,avg=Math.round((curW.avg&&curW.avg[gi])||G[gi][2]),curSp=sp(S.at,gi),diff=curSp-avg;
        h+=`<div class="row"><div class="nm">${G[gi][1]} <b>${G[gi][0]} ×${n}</b><small>Ort. ${avg} 🪙 • Şu an ${curSp} 🪙 (${diff>=0?"+":""}${diff})</small></div><div class="bt"><button data-action="whWithdraw" data-arg="${gi}" data-arg2="5">+5 Çek</button><button data-action="whWithdraw" data-arg="${gi}" data-arg2="-1">Tümünü Çek</button></div></div>`;
      });
    }else{
      h+=`<p class="key">Bu ambarda şu an mal yok.</p>`;
    }
  }
  owned.forEach(([ciStr,w])=>{
    if(!w)return;
    const ci=+ciStr;if(ci===S.at)return;
    const stCount=whUsed(ci),hasAg=(S.agents||[]).some(a=>a.c===ci&&a.auto);
    const itemsTxt=Object.entries(w.inv||{}).filter(([,n])=>n>0).map(([gi,n])=>`${G[+gi][1]}${n}`).join(" ");
    h+=`<div class="row"><div class="nm"><b>📦 ${C[ci].n}</b><small>${WAREHOUSE_NAMES[w.lv]} • ${stCount}/${warehouseCap(w.lv)} yük${hasAg?" • 🤖 Temsilci aktif":""}${itemsTxt?" • "+itemsTxt:""}</small></div>${w.lv<3?`<button data-action="buyWarehouse" data-arg="${ci}">Yükselt (${warehouseCost(w.lv)})</button>`:`<span class="px">Antrepo</span>`}</div>`;
  });
  if(owned.length<WAREHOUSE_MAX){
    const optsW=C.map((c,i)=>`<option value="${i}"${i===ui.whSel?" selected":""}>${c.n}</option>`).join("");
    const selectedWh=getWh(ui.whSel),selLv=selectedWh?.lv||0;
    if(ui.whSel!==S.at)h+=`<div class="row"><div class="nm">Başka şehirde ambar<small>${C[ui.whSel].n} • ${selLv?WAREHOUSE_NAMES[selLv]:"Yeni ambar"}</small></div><div class="px"><select aria-label="Ambar şehri" data-action="setWhSel">${optsW}</select></div>${selLv>=3?`<span class="px">Tam</span>`:`<button data-action="buyWarehouse" data-arg="${ui.whSel}">${selLv?"Yükselt":"Ambar Aç"} (${warehouseCost(selLv)})</button>`}</div>`;
  }
  return h;
}

function propRentInfo(pr: PropertyState){
  const evs=worldEvFor(pr.c);
  const hasGood=evs.some(e=>e.kind==="revival"||e.kind==="privilege")||isFair(pr.c);
  const hasBad=evs.some(e=>e.kind==="siege"||e.kind==="blockade"||e.kind==="insecurity");
  const isWar=!!warAt(pr.c);
  const cap=cityProdCap(pr.c);
  const rent=computePropertyDailyRent({typeIdx:pr.k,cityProdCap:cap,hasGoodEvent:hasGood,hasBadEvent:hasBad,isWar,seasonIdx:ssnIdx()});
  const tags:string[]=[];
  if(cap>=1.1)tags.push("Üretim +%"+Math.round((cap-1)*100));
  else if(cap<=0.85)tags.push("Üretim -%"+Math.round((1-cap)*100));
  if(hasGood)tags.push("Şenlik/İmtiyaz");
  if(hasBad)tags.push("Kriz/Abluka");
  if(isWar)tags.push("Savaş");
  return {rent,tags};
}
function propsDayIncome(){
  return (S&&Array.isArray(S.props)?S.props:[]).reduce((a,p)=>a+propRentInfo(p).rent,0);
}
function propsTotalValue(){
  return (S&&Array.isArray(S.props)?S.props:[]).reduce((a,p)=>a+Math.round((PROPERTY_TYPES[p.k]||PROPERTY_TYPES[0]).price*0.65),0);
}
function buyProperty(k: number){
  S.props=S.props||[];
  if(S.props.length>=PROP_MAX){setLog("En fazla "+PROP_MAX+" ticari mülkün olabilir.","warn");render();return}
  const T=PROPERTY_TYPES[k];if(!T)return;
  if(S.gold<T.price){setLog(T.name+" için "+T.price.toLocaleString("tr-TR")+" altın gerekiyor.","warn");render();return}
  S.gold-=T.price;
  S.props.push({c:S.at,k,earned:0});
  beep(640,.14);
  setLog(T.emoji+" "+C[S.at].n+" şehrinde "+T.name+" satın alındı!","good");
  save();render();
}
function sellProperty(i: number){
  const p=(S.props||[])[i];if(!p)return;
  const T=PROPERTY_TYPES[p.k]||PROPERTY_TYPES[0];
  const ref=Math.round(T.price*0.6);
  S.gold+=ref;S.props?.splice(i,1);
  setLog(C[p.c].n+" — "+T.name+" "+ref.toLocaleString("tr-TR")+" altına satıldı.","info");
  save();render();
}
function propsHtml(){
  S.props=S.props||[];
  const daily=propsDayIncome();
  let h=`<p class="key">Şehirlerde <b>Bedesten Dükkânı</b>, <b>Boyahane</b> ve <b>Çiftlik</b> satın al. Kiralar sabit değildir: şehrin üretim kapasitesine, barış/şenlik veya savaş/kuşatma olaylarına göre her gün değişir; yılda bir kez bakım masrafı kesilir. Bugünkü kira geliri: <b>+${daily.toLocaleString("tr-TR")} 🪙/gün</b>.</p>`;
  h+=`<div class="row"><div class="nm"><b>${C[S.at].n} Mülk Piyasası (${S.props.length}/${PROP_MAX})</b><small>Şehir üretim kapasitesi: %${Math.round(cityProdCap(S.at)*100)}</small></div><div class="bt">${PROPERTY_TYPES.map((t,k)=>`<button data-action="buyProperty" data-arg="${k}">${t.emoji} ${t.name} (${t.price.toLocaleString("tr-TR")})</button>`).join("")}</div></div>`;
  S.props!.forEach((p,i)=>{
    const T=PROPERTY_TYPES[p.k]||PROPERTY_TYPES[0],info=propRentInfo(p);
    h+=`<div class="row"><div class="nm">${T.emoji} <b>${T.name}</b> — ${C[p.c].n} <small>+${info.rent} 🪙/gün • Bakım ${T.annualUpkeep} 🪙/yıl${info.tags.length?" • "+info.tags.join(", "):""}</small></div><div class="px"><span>Toplam</span><span>${Math.round(p.earned||0)} 🪙</span></div><button data-action="sellProperty" data-arg="${i}">Sat (+${Math.round(T.price*0.6)})</button></div>`;
  });
  return h;
}


  return {
    iqtaCost, iqtaDaily, iqtaDayIncome, iqtaTotalValue, buyIqta, iqtaHtml,
    isPortHub, portDayIncome, portsTotalValue, fleetTotalValue, fleetDayUpkeep,
    buyPortConcession, portsHtml,
    getWh, whUsed, whFree, whDayUpkeep, whTotalValue, buyWarehouse,
    whDeposit, whWithdraw, whHtml,
    propRentInfo, propsDayIncome, propsTotalValue, buyProperty, sellProperty, propsHtml,
  };
}
