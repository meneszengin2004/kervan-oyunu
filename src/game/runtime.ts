// @ts-nocheck
import {
  AEGEAN_ISLS,
  BLACK_SEA,
  C,
  CASPIAN_SEA,
  CYPRUS_POLY,
  DESERT_DUNES,
  G,
  G_CATS,
  HAN_SPOTS,
  lakes,
  LAND_E,
  LAND_MID,
  LAND_POLY,
  MAJOR_HUBS,
  MARMARA_SEA,
  MTN,
  PERSIAN_GULF,
  RIVER_LABELS,
  RIVERS,
  SEA_E,
  SEA_MID,
  SHIPS,
  SILK,
  STATES,
  TERR,
} from "./geoData.ts";
import {
  EMPIRE_TIERS,
  HISTORICAL_POP,
  getEmpireTier,
  computeCityProdCap,
  getCityEconProfile,
  rollWorldEconEvent,
  stepTradeNetwork,
} from "./economy.ts";
import { createMapEngine } from "../map/MapEngine.ts";
import {
  defaultZoomForViewport,
  MAP_H,
  MAP_W,
  polyPtsD,
  smoothPolyD,
  smoothRiverD,
  XYp,
} from "../map/projection.ts";
import { escapeHtml } from "./html.ts";
import { isSaveEnvelope } from "./saveValidation.ts";
import { advanceFixedSteps } from "./simulationClock.ts";
import {
  buildCargoManifest,
  computeDynastyGrade,
  computeShipEffectiveCap,
  computeShipSpeedMult,
  computeSmartCargoPlan,
  evaluateCityArbitrage,
  FLEET_MAX,
  PORT_CONCESSION_NAMES,
  PORT_MAX,
  portConcessionCost,
  portConcessionDaily,
  portTaxDiscount,
  SHIP_TYPES,
  shipBuildCost,
  shipRepairCost,
  WAREHOUSE_MAX,
  WAREHOUSE_NAMES,
  warehouseCap,
  warehouseCost,
  warehouseDailyUpkeep,
  PROP_MAX,
  PROPERTY_TYPES,
  computePropertyDailyRent,
  isCaravanseraiCorridorEdge,
  countCorridorEdges,
  computeGameDate,
} from "./mechanics.ts";

// Fallback dummy reference if anything touches ADJ directly before init — defined below cleanly


const $=s=>document.querySelector(s);

const gCatObj=i=>G_CATS.find(c=>c.g&&c.g.has(i));
let mktCat="all";

// ---- Orta Çağ Ticaret Ekonomisi Meta Verileri (0..86) ----
const G_META=(()=>{
  const wMap={
    0:1.2,1:0.5,2:0.4,3:1.8,4:1.2,5:1.0,6:0.9,7:1.0,8:1.4,9:1.0,
    10:1.1,11:0.2,12:0.3,13:0.6,14:1.1,15:1.3,16:0.8,17:0.9,18:0.3,19:0.9,
    20:1.2,21:1.1,22:0.4,23:0.5,24:1.8,25:1.4,26:0.7,27:0.2,28:2.2,29:0.2,
    30:0.9,31:0.8,32:0.5,33:1.0,34:0.9,35:0.8,36:0.8,37:2.4,38:2.8,39:1.6,
    40:1.5,41:1.0,42:0.9,43:1.0,44:0.8,45:0.7,46:0.6,47:1.3,48:2.2,
    49:1.0,50:1.0,51:1.0,52:1.0,53:1.0,54:0.9,55:0.8,56:1.2,57:1.0,
    58:2.5,59:0.9,60:1.0,61:0.8,62:1.1,
    63:0.9,64:0.8,65:1.1,66:1.2,67:0.8,68:0.6,
    69:2.2,70:1.6,71:1.4,
    72:0.4,73:0.4,74:0.3,75:0.5,76:0.4,77:0.5,78:0.4,
    79:1.5,80:0.2,81:0.5,
    82:1.6,83:0.7,84:1.5,85:0.5,86:0.5,87:1.0,88:0.9,89:1.1,90:1.0,91:1.0
  };
  const perishSet=new Set([6,9,17,37,38,39,40,43,53,57,62,86,88]);
  const origByCat={
    food:"Anadolu, Mısır ve Mezopotamya ovaları",
    liv:"Türkmen yaylaları, Bozkır ve Gürcistan",
    tex:"Konya, Kayseri, Çukurova, Şam ve Gucerat",
    raw:"Erzincan, Toroslar, Karadeniz ve Bakü",
    sp:"Hindistan, Yemen, Suriye ve Baharat Yolu",
    lux:"Semerkant, Bağdat, Şam, Hint ve İpek Yolu"
  };
  const demByCat={
    food:"Büyük şehirler, çöl vahaları ve kuşatma bölgeleri",
    liv:"Liman şehirleri, saray merkezleri ve adalar",
    tex:"Venedik, Balkanlar, İstanbul ve kuzey pazarları",
    raw:"Zanaat atölyeleri, tersaneler ve kaleler",
    sp:"Anadolu, Bizans, Macaristan ve Akdeniz limanları",
    lux:"Saray başkentleri, Venedik ve zengin ticaret merkezleri"
  };
  const alcO={
    20:"Kıbrıs (Nikosia) bağları",
    87:"İznik, Trabzon, Epir ve Akdeniz bağları",
    88:"Deşt-i Kıpçak bozkırları",
    89:"Macaristan, Bulgaristan, Gürcistan ve Kilikya",
    90:"Macaristan, Bulgaristan, Gürcistan ve Habeşistan",
    91:"Gucerat ve Yadava (Hindu) kıyıları"
  };
  const alcD={
    20:"Venedik, Konstantinopolis ve saray ziyafetleri (Müslüman ülkelerde yasak)",
    87:"Bizans, Venedik ve Hristiyan limanları (Müslüman ülkelerde yasak)",
    88:"Kıpçak obaları ve kuzey pazarları (Müslüman ülkelerde yasak)",
    89:"Hristiyan hanları ve Balkan şehirleri (Müslüman ülkelerde yasak)",
    90:"Avrupa sarayları ve manastırlar (Müslüman ülkelerde yasak)",
    91:"Hint limanları ve Hristiyan merkezleri (Müslüman ülkelerde yasak)"
  };
  return G.map((g,i)=>{
    const cat=(G_CATS.find(c=>c.g&&c.g.has(i))||{}).id||"raw";
    return {
      w:wMap[i]||1.0,
      perish:perishSet.has(i)?1:0,
      rar:i===20?"Aşırı Nadir":(g[3]?(g[2]>=400?"Çok Nadir":"Nadir"):(g[2]>=120?"Bölgesel":"Yaygın")),
      orig:alcO[i]||origByCat[cat]||"Bölgesel üretim",
      dem:alcD[i]||demByCat[cat]||"Genel pazar talebi"
    };
  });
})();
const ALCOHOL_SET=new Set([20,87,88,89,90,91]);
const MUSLIM_ST=new Set(["seljuk","artuqid","ayyubid","abbasid","khwarazm","rasulid","uyunid","oman","arab","delhi","kilwa","almohad","hafsid"]);
const isAlcohol=i=>ALCOHOL_SET.has(i);
const isMuslimCity=ci=>!!(C[ci]&&MUSLIM_ST.has(C[ci].st));
const goodWeight=i=>(G_META[i]&&G_META[i].w)||1;
const isPerishable=i=>!!(G_META[i]&&G_META[i].perish);
const totalWeight=()=>S.inv.reduce((a,n,i)=>a+(+n||0)*goodWeight(i),0);
const maxWeight=()=>Math.max(10,Math.round(effectiveCap()*1.15));
const demandLabel=r=>r>=1.30?"🔥 Aşırı Kıtlık":r>=1.16?"⚠️ Kıtlık":r>=1.06?"📈 Yüksek":r<=0.74?"🟢 Aşırı Bolluk":r<=0.88?"📉 Bol":"Normal";
const worldEvFor=ci=>{const c=C[ci];if(!c||!S||!Array.isArray(S.worldEv))return[];const d=day();return S.worldEv.filter(e=>e.untilDay>=d&&(e.city===ci||(e.city==null&&e.state===c.st)));};
const worldCapMod=ci=>{const m=worldEvFor(ci).reduce((a,e)=>a+(e.capMod||0),0);return Math.max(0.55,Math.min(1.35,1+m));};
const worldTaxMod=(st,ci)=>{if(!S||!Array.isArray(S.worldEv))return 0;const d=day();return S.worldEv.filter(e=>e.untilDay>=d&&(e.city===ci||(e.city==null&&e.state===st))).reduce((a,e)=>a+(e.taxMod||0),0);};
const worldRiskMod=(a,b)=>{if(!S||!Array.isArray(S.worldEv))return 0;const d=day(),sa=C[a]?.st,sb=C[b]?.st;return S.worldEv.filter(e=>e.untilDay>=d&&(e.city===a||e.city===b||(e.city==null&&(e.state===sa||e.state===sb)))).reduce((s,e)=>s+(e.riskMod||0),0);};
const cityProdCap=ci=>Math.round(computeCityProdCap(ci,CAPS,PORTS_SET,CTR)*worldCapMod(ci)*100)/100;
const cityProfile=ci=>getCityEconProfile(ci,CAPS,PORTS_SET,CTR,WS);
const stockPressure=(ci,gi)=>{const stk=(S.stock&&S.stock[ci])?S.stock[ci][gi]:null;if(stk===null||stk===undefined)return 1;const mx=Math.max(6,cityMaxStock(ci,gi));const ratio=stk/mx;if(ratio<0.25)return 1+(0.25-ratio)*1.05;if(ratio>1.0)return Math.max(0.75,1-(ratio-1.0)*0.45);return 1;};
function routeAnalyzeForGood(gi){
  const buyP=pr(S.at,gi),st=S.stock[S.at]?S.stock[S.at][gi]:0;
  if(!buyP||st<=0)return null;
  let best=null;
  for(let ci=0;ci<C.length;ci++){
    if(ci===S.at||(isAlcohol(gi)&&isMuslimCity(ci)))continue;
    const sn=S.seen&&S.seen[ci+"-"+gi];
    const estSell=sn?sn.p:Math.floor(G[gi][2]*(C[ci].m[gi]||1)*0.90);
    const unitNet=estSell-buyP;
    if(unitNet<=0)continue;
    const d=km(S.at,ci);
    const score=unitNet/Math.max(1,d*0.02);
    if(!best||score>best.score)best={ci,estSell,unitNet,score,known:!!sn,km:Math.round(d)};
  }
  return best;
}



const WARS=[
  {y1:1230,y2:1231,a:"seljuk",b:"khwarazm",n:"Yassıçemen Savaşı"},
  {y1:1243,y2:1245,a:"seljuk",b:"mongol",n:"Kösedağ Harbi"},
  {y1:1249,y2:1251,a:"jerusalem",b:"ayyubid",n:"7. Haçlı Seferi"},
  {y1:1249,y2:1251,a:"cyprus",b:"ayyubid",n:"7. Haçlı Seferi"},
  {y1:1258,y2:1260,a:"abbasid",b:"ilkhanate",n:"Bağdat Kuşatması"},
  {y1:1260,y2:1261,a:"ayyubid",b:"ilkhanate",n:"Ayn Calut Harbi"}
];

const FAIR_HUBS=[0,1,2,12,16,23,26,32,33,36,37,62,72,73,111,112,120];
const isFair=c=>S.fair&&S.fair.c===c&&S.fair.until>=day();

function genDeal(){
  const rares=G.map((g,i)=>g[3]&&i!==20?i:-1).filter(i=>i>=0);
  const gi=rares[rnd(rares.length)];
  let c=rnd(C.length);
  if(isAlcohol(gi)&&isMuslimCity(c)){const nm=C.map((_,i)=>i).filter(i=>!isMuslimCity(i));c=nm[rnd(nm.length)]}
  const qty=2+rnd(3);
  const price=Math.round(G[gi][2]*0.68);
  S.deal={c,g:gi,qty,price,d:day(),done:0};
}
function buyDeal(){
  const dl=S.deal;if(!dl||dl.done||dl.c!==S.at||S.trip)return;
  const cost=dl.qty*dl.price;
  if(L()+dl.qty>totalCap()){setLog("Yük yerin yetmiyor ("+dl.qty+" boş yer gerekir).","warn");render();return}
  if(S.gold<cost){setLog("Yetersiz altın: "+cost+" gerekiyor.","warn");render();return}
  S.gold-=cost;
  const o=S.inv[dl.g];
  S.avg[dl.g]=(S.avg[dl.g]*o+cost)/(o+dl.qty);
  S.inv[dl.g]=o+dl.qty;
  dl.done=1;(S.tg=S.tg||{})[dl.g]=1;
  setLog("🏺 Fırsatçıdan "+dl.qty+" "+G[dl.g][0]+" %32 indirimle alındı!","good");
  beep(640,.14);save();render();
}

function boostTrip(){
  const t=S.trip;if(!t||t.boosted||S.enc)return;
  const cost=120;
  if(S.gold<cost){setLog("Menzil atı değişimi için 120 altın gerekiyor.","warn");render();return}
  S.gold-=cost;t.boosted=1;
  const now=Date.now(),rem=Math.max(1500,t.end-now);
  rescaleTripLegs(t,now,now+Math.round(rem*0.65));
  setLog("🐎 Menzil Teşkilatı: Taze atlarla kalan yolculuk %35 kısaltıldı!","good");
  beep(620,.12);save();render();
}

function activeWars(){const y=yr();return WARS.filter(w=>y>=w.y1&&y<=w.y2)}
function isWarEdge(u,v){
  const su=C[u].st, sv=C[v].st;
  if(su===sv)return false;
  return activeWars().some(w=>(w.a===su&&w.b===sv)||(w.a===sv&&w.b===su));
}

const isSeaEdge=(u,v)=>SEA_E.some(([a,b])=>(a===u&&b===v)||(a===v&&b===u));
const ADJ=C.map(()=>[]);
LAND_E.forEach(([u,v])=>{ADJ[u].push({to:v,sea:0});ADJ[v].push({to:u,sea:0})});
SEA_E.forEach(([u,v])=>{ADJ[u].push({to:v,sea:1});ADJ[v].push({to:u,sea:1})});

const PORTS=[133,134,135,3,4,5,12,15,18,21,23,25,26,28,36,40,42,43,44,55,59,60,61,67,71,72,73,74,75,76,83,84,85,87,88,90,91,95,97,99,100,110,114,120,121,131,137,140,141,144,145,147,148,151,153,154,165,166,167,168,174,175,176,177,179,180];
const PORTS_SET=new Set(PORTS);
const KEY="kervan_selcuklu_v8";

let S,tab="m",cvSub="land",rs=0,hc=0,cfT=0,sel=null,dd=0,mapGood=-1,hanOpen=0,mktFilter="all",mktInStock=false,mktQuery="",mktSort="def",mktOpen=-1,mktQty=1,mapLegend=false,isPaused=false,dynastySummary=null,_pauseAt=0;
const cityDisplayName=name=>name==="Nikaia"?"Nikaia (İznik)":name;
function seenFreshnessInfo(ci){
  if(S&&ci===S.at)return{known:true,ageDays:0,label:"Canlı piyasa",cls:"live"};
  const seen=(S&&S.seen)||{};let maxT=0;
  const prefix=ci+"-";
  for(const k in seen){if(k.startsWith(prefix)&&seen[k]&&seen[k].t>maxT)maxT=seen[k].t;}
  if(!maxT)return{known:false,ageDays:999,label:"Piyasa bilinmiyor",cls:""};
  const ageDays=Math.max(0,Math.floor((Date.now()-maxT)/CF.day));
  if(ageDays===0)return{known:true,ageDays:0,label:"Bugün güncellendi",cls:"live"};
  if(ageDays<=3)return{known:true,ageDays,label:ageDays+" gün önce",cls:"live"};
  return{known:true,ageDays,label:ageDays+" gün önce (eski)",cls:"stale"};
}
function worldEventsStripHtml(){
  const evs=(S&&S.worldEv||[]).filter(e=>e.untilDay>=day());
  if(!evs.length)return"";
  return `<div class="world-ev-strip" aria-label="Küresel ekonomik olaylar">${evs.map(e=>{
    const rem=Math.max(1,e.untilDay-day()+1);
    const cls=e.kind==="revival"||e.kind==="privilege"?"good":"warn";
    const fx=[];
    if(e.taxMod)fx.push(`Gümrük ${e.taxMod>0?"+":""}${Math.round(e.taxMod*100)}%`);
    if(e.riskMod)fx.push(`Risk ${e.riskMod>0?"+":""}${Math.round(e.riskMod*100)}%`);
    if(e.capMod)fx.push(`Kapasite ${e.capMod>0?"+":""}${Math.round(e.capMod*100)}%`);
    if(e.portMod)fx.push(`Liman ${e.portMod>0?"+":""}${Math.round(e.portMod*100)}%`);
    return `<div class="world-ev-pill ${cls}"><div><b>${e.kind==="revival"||e.kind==="privilege"?"📈":"🌍"} ${e.title}</b> <span class="tag">${rem} gün</span>${fx.length?` <span class="tag">${fx.join(" · ")}</span>`:""}<small>${e.desc}</small></div></div>`;
  }).join("")}</div>`;
}
const seljukStarSvg=(col="#d4a22c")=>`<svg class="slj-orn" viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="${col}" stroke-width="1.3"><rect x="10" y="10" width="20" height="20" rx="1"/><rect x="10" y="10" width="20" height="20" rx="1" transform="rotate(45 20 20)"/><circle cx="20" cy="20" r="4.2"/></g></svg>`;
let mapFull=false,mapZoom=2.65,mapCenter=[1400,980],mapInited=false,mapDragged=false,mapRO=null;

const CF={gold:500,cap:30,spread:.92,impact:.012,speed:.09,day:60000};
const day=(st=S)=>Math.max(1,Math.floor((Date.now()-((st&&st.t0)||Date.now()))/CF.day)+1);
const rnd=n=>Math.floor(Math.random()*n);
const KSC=[500,1100,2200],GDC=[500,1200,2500],INSC=900;

// Mevsimsel Döngü (Her yıl 8 gün -> her mevsim 2 gün)
const SSN=[
  {n:"Bahar",e:"🌸",sp:1,rk:1,port:0,tip:"Bal, Gülsuyu, Safran ve Zeytinyağı bol (%15 ucuz)"},
  {n:"Yaz",e:"☀️",sp:.9,rk:1,port:.08,tip:"Liman satışları +%8, seferler %10 hızlı; Tuz, Üzüm & Kuru İncir bol"},
  {n:"Güz",e:"🍂",sp:1,rk:1.15,port:0,tip:"Hasat mevsimi (Buğday, Üzüm, Deri, Halı, Şeker Kamışı bol), baskın +%15"},
  {n:"Kış",e:"❄️",sp:1.25,rk:.8,port:0,tip:"Kereste, Halı, Deri, Baharat ve Sof Kumaşı +%22 pahalı; yollar %25 yavaş"}
];
const gameDate=(st=S)=>computeGameDate(day(st),(st&&st.y0)||1229);
const gameDateStr=(st=S)=>gameDate(st).formatted;
const yr=(st=S)=>gameDate(st).year,era=()=>yr()>=1243?1:0;
const ssnIdx=()=>gameDate().seasonIdx,ssn=()=>SSN[ssnIdx()];
const ssnMult=g=>{
  const s=ssnIdx();
  if(s===0&&(g===6||g===13||g===11||g===14))return .85;
  if(s===1&&(g===4||g===9||g===17))return .85;
  if(s===2&&(g===5||g===9||g===7||g===0||g===21||g===36))return .85;
  if(s===3&&(g===3||g===0||g===7||g===2||g===16))return 1.22;
  return 1;
};

// Lonca Kontratları
const GUILD_Q=[
  {id:"q1",t:"İpek Yolu Çırağı",d:"Toplam 10 adet İpek sat.",stat:"silk",goal:10,rGold:450,rRep:12,perk:"+2 Yük Kapasitesi"},
  {id:"q2",t:"Nadir Taş & Esans",d:"Çini, Safran, Lapis, Gülsuyu veya Kehribar'dan 8 adet sat.",stat:"rare",goal:8,rGold:900,rRep:20,perk:"Gümrük Vergisi -%1"},
  {id:"q3",t:"Kış Tedarikçisi",d:"Kış mevsiminde Kereste, Halı, Deri, Baharat veya Sof Kumaşından 15 adet sat.",stat:"winter",goal:15,rGold:1200,rRep:25,perk:"Kış hız cezası yarıya iner"},
  {id:"q4",t:"Akdeniz & Karadeniz Kaptanı",d:"Deniz yoluyla (Kıbrıs, İzmir, Antalya, Alanya, Sinop, Samsun, Trabzon) 4 sefer tamamla.",stat:"sea",goal:4,rGold:1600,rRep:30,perk:"+4 Yük Kapasitesi"},
  {id:"q5",t:"Doğu İpek Kervanı",d:"Erzurum, Diyarbakır, Malatya, Meyyafarikin, Ahlat veya doğu şehirlerinde 20 adet mal sat.",stat:"east",goal:20,rGold:2100,rRep:35,perk:"Doğu şehirlerinde satış +%4"},
  {id:"q6",t:"Nadir Eserler Üstadı",d:"Nadir mallardan toplam 25 adet sat.",stat:"rare",goal:25,rGold:2800,rRep:45,perk:"Tüm satışlara +%3"},
  {id:"q7",t:"Büyük Lonca Kervanı",d:"Toplam 35 adet İpek sat.",stat:"silk",goal:35,rGold:3600,rRep:60,perk:"+6 Yük Kapasitesi"},
  {id:"q8",t:"Kervansaraylar Hamisi",d:"Anadolu ve Kıbrıs genelinde toplam 15 han seviyesi inşa et.",stat:"hans",goal:15,rGold:5000,rRep:90,perk:"Gümrük Vergisi -%2 & Tüm satışlara +%4"}
];

const EAST_CITIES=[10,16,17,19,20,30,31,32,33,34,35,37,38,39,45,46,47,48,49,51,52,53,54,55,56,57,58,62,63,64,65,66,67,68,69,70,71,79,80,81,82,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,100,101,102,103,104,105,106,107,108,109,110,126];
const hasPerk=id=>(S.gqClaimed||[]).includes(id);
const gqCapBonus=()=>(hasPerk("q1")?2:0)+(hasPerk("q4")?4:0)+(hasPerk("q7")?6:0);
const gqTaxBonus=()=>(hasPerk("q2")?0.01:0)+(hasPerk("q8")?0.02:0);
const gqSaleBonus=c=>(hasPerk("q6")?0.03:0)+(hasPerk("q8")?0.04:0)+(hasPerk("q5")&&EAST_CITIES.includes(c)?0.04:0);
const totalCap=()=>(S.cap||30)+gqCapBonus();
const activeFlagship=()=>(S&&Array.isArray(S.fleet)?S.fleet.find(s=>s&&s.mode==="flagship"):null);
const hasAnyTersane=()=>Object.values((S&&S.ports)||{}).some(lv=>lv>=3);
const flagshipCapBonus=()=>{const fl=activeFlagship();if(!fl)return 0;return computeShipEffectiveCap(fl.y,fl.hull)};
const effectiveCap=()=>totalCap()+(((S&&S.trip)?S.trip.hasSea:PORTS_SET.has(S?S.at:0))?flagshipCapBonus():0);
const gqVal=q=>q.stat==="hans"?(S.ks||[]).reduce((a,b)=>a+b,0):((S.gq||{})[q.stat]||0);
const readyQuests=()=>GUILD_Q.filter(q=>!hasPerk(q.id)&&gqVal(q)>=q.goal).length;

function claimQuest(id){
  const q=GUILD_Q.find(x=>x.id===id);
  if(!q||hasPerk(id)||gqVal(q)<q.goal)return;
  S.gqClaimed.push(id);
  S.gold+=q.rGold;
  S.rep=(S.rep||0)+q.rRep;
  S.xp=(S.xp||0)+25;
  beep(740,.2);
  setLog(`Lonca kontratı tamamlandı: ${q.t} (+${q.rGold} altın, ${q.perk}).`,"good");
  save();render();
}

const wx=()=>S.wx&&S.wx.until>=day()?S.wx.m:1;
const km=(a,b)=>Math.hypot((C[a].p[0]-C[b].p[0])*86,(C[a].p[1]-C[b].p[1])*111);
// ---- v44: Arazi, geçit ve mevsim etkileri ----
const TZ=[
  ["Toros Dağları",29.5,37.0,36.6,38.4,1.25,.04,"mtn"],
  ["Kuzey Anadolu Dağları",31.5,42.0,40.3,41.6,1.20,.03,"mtn"],
  ["Doğu Anadolu Yaylası",38.5,44.5,38.3,40.2,1.22,.03,"mtn"],
  ["Zagros Dağları",44.5,51.5,32.0,37.5,1.30,.05,"mtn"],
  ["Kafkasya",42.0,48.0,41.2,43.2,1.30,.05,"mtn"],
  ["Elburz Dağları",50.0,57.0,35.6,37.0,1.20,.03,"mtn"],
  ["Suriye Çölü",37.0,43.0,31.5,35.2,1.15,.04,"des"],
  ["Arap Çölü",36.0,50.0,22.0,31.5,1.30,.06,"des"],
  ["İran Çölleri",52.0,62.0,29.5,36.0,1.15,.04,"des"],
  ["Thar Çölü",69.5,73.8,25.5,29.5,1.25,.05,"des"],
  ["Aravalli Dağları",72.8,75.0,23.8,26.0,1.2,.03,"mtn"],
  ["Batı Gatlar",72.8,76.5,12.5,19.5,1.25,.03,"mtn"],
  ["Hindukuş",66.5,72.0,34.0,37.0,1.30,.05,"mtn"],
  ["Mezopotamya Ovası",40.0,47.5,31.0,36.8,.90,.01,"plain"],
  ["İç Anadolu Platosu",30.8,36.0,38.2,40.0,1.05,0,"plt"]
];
const PASSES=[["Kilikya Kapıları",34.7,37.3,.05],["Zagros Geçidi",48.5,34.8,.05],["Daryal Geçidi",44.7,42.7,.06],["Hazar Kapısı",51.4,35.7,.05],["Hayber Geçidi",71.1,34.1,.06]];
const _tzC=new Map();
function terrainOf(a,b){
  const k=a*1000+b;let r=_tzC.get(k);if(r!==undefined)return r;
  r={z:null,pass:null};
  if(!isSeaEdge(a,b)){
    const lo=(C[a].p[0]+C[b].p[0])/2,la=(C[a].p[1]+C[b].p[1])/2;
    r.z=TZ.find(z=>lo>=z[1]&&lo<=z[2]&&la>=z[3]&&la<=z[4])||null;
    r.pass=PASSES.find(p=>Math.hypot(lo-p[1],la-p[2])<1.1)||null;
  }
  _tzC.set(k,r);_tzC.set(b*1000+a,r);return r;
}
function terrSpd(a,b){
  if(isSeaEdge(a,b)){const w=ssnIdx();return w===3?1.10:w===2?1.04:1}  // kış ve güz fırtınaları
  const z=terrainOf(a,b).z;if(!z)return 1;
  let m=z[5];const w=ssnIdx();
  if(z[7]==="mtn"&&w===3)m*=1.12;   // kışın geçitler kapanır
  if(z[7]==="des"&&w===1)m*=1.06;   // yazın çöl yorucu
  if(z[7]==="plain"&&w===0)m*=1.05; // bahar çamuru
  return m;
}
function terrRisk(a,b){
  if(isSeaEdge(a,b)){const w=ssnIdx();return w===3?.03:w===2?.015:0}
  const t=terrainOf(a,b);if(!t.z&&!t.pass)return 0;
  let r=(t.z?t.z[6]:0)+(t.pass?t.pass[3]:0);const w=ssnIdx();
  if(t.z&&t.z[7]==="mtn"&&w===3)r+=.02;
  if(t.pass&&w===3)r+=t.pass[3]*.6;   // kar basan geçit
  if(t.z&&t.z[7]==="des"&&w===1)r+=.02;
  return r;
}
const edgeSecs=(a,b,useRest)=>{
  const sea=isSeaEdge(a,b);
  const sSp=ssnIdx()===3&&hasPerk("q3")?1.12:ssn().sp;
  const restM=(useRest&&S.rested)?0.85:1;
  const fl=sea?activeFlagship():null;
  const seaM=sea?(fl?computeShipSpeedMult(fl.y,fl.hull,hasAnyTersane()):0.82):1;
  const wLoad=typeof totalWeight==="function"?Math.max(0,totalWeight()/maxWeight()-0.75):0;
  const corM=(!sea&&isCaravanseraiCorridorEdge((S.ks&&S.ks[a])||0,(S.ks&&S.ks[b])||0))?0.80:1;
  return Math.max(4,Math.round(km(a,b)*CF.speed*wx()*sSp*restM*seaM*corM*terrSpd(a,b)*(1+Math.min(0.22,wLoad*0.65))*(1-.03*((S.ks[a]||0)+(S.ks[b]||0)))*(1-.04*(S.sk[1]||0))));
};
const edgeRisk=(a,b)=>{
  const sea=isSeaEdge(a,b);
  const fl=sea?activeFlagship():null;
  const warB=isWarEdge(a,b)?.12:0;const base=(sea?(0.17*(fl?(SHIP_TYPES[fl.y]||SHIP_TYPES[0]).riskMult:1)):.21)+warB;
  const corR=(!sea&&isCaravanseraiCorridorEdge((S.ks&&S.ks[a])||0,(S.ks&&S.ks[b])||0))?0.25:1;
  return Math.max(.01,Math.max(.02,base-.04*((S.ks[a]||0)+(S.ks[b]||0)))*(1-.2*(S.gd||0))*(S.fm?0.8:1)*(era()?1.2:1)*ssn().rk*corR+terrRisk(a,b)*corR+Math.max(-0.05,worldRiskMod(a,b)));
};

// Dijkstra En Kısa Kara + Deniz Yolu
let routeMode="fast";
let findPath=function(a,b,useRest,mode){
  if(a===b)return{path:[a],secs:0,risk:0,hasSea:false};
  const safe=mode==="safe";
  const dist=C.map(()=>Infinity),realSec=C.map(()=>0),prev=C.map(()=>-1),vis=C.map(()=>0);
  dist[a]=0;
  for(let step=0;step<C.length;step++){
    let u=-1;
    for(let i=0;i<C.length;i++)if(!vis[i]&&(u===-1||dist[i]<dist[u]))u=i;
    if(u===-1||u===b)break;
    vis[u]=1;
    ADJ[u].forEach(ed=>{
      const v=ed.to, secs=edgeSecs(u,v,useRest);
      const rk=edgeRisk(u,v);
      const w=safe?(secs*(1+rk*7)+(ed.sea?8:0)-(S.ks[v]||0)*3):secs;
      if(dist[u]+w<dist[v]){dist[v]=dist[u]+w;realSec[v]=realSec[u]+secs;prev[v]=u}
    });
  }
  const path=[];let cur=b;
  while(cur!==-1){path.unshift(cur);cur=prev[cur]}
  let rSum=0,hasSea=false;
  for(let i=0;i<path.length-1;i++){
    rSum+=edgeRisk(path[i],path[i+1]);
    if(isSeaEdge(path[i],path[i+1]))hasSea=true;
  }
  const avgR=rSum/Math.max(1,path.length-1);
  const hanBonus=path.slice(1,-1).reduce((acc,m)=>acc+0.025*(S.ks[m]||0),0);
  const totalR=Math.min(.65,Math.max(.02,avgR*(1+(path.length-2)*.10)-hanBonus));
  return{path,secs:realSec[b],risk:totalR,hasSea};
}

function applyTheme(){
  const t=(S&&S.theme)||"auto";
  if(t==="auto")document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme",t);
}
function cycTheme(){
  const o=["auto","light","dark"];
  S.theme=o[(o.indexOf(S.theme||"auto")+1)%3];
  applyTheme();save();render();
}
function armConfirm(type){
  clearTimeout(cfT);
  if(type==="rs"){rs=1;hc=0}else{hc=1;rs=0}
  cfT=setTimeout(()=>{rs=0;hc=0;render()},5000);
}
function stateBadgeHtml(stKey){
  const st=STATES[stKey]||STATES.seljuk;
  return `<span class="st-badge"><i class="st-dot" style="background:${st.c}"></i>${st.sn}</span>`;
}

// Kervansaray Konaklama
const lodgeKey=()=>day()+"-"+S.at;
const lodgeDone=()=>S.lodgeKey===lodgeKey();
const sofraBonus=c=>(S.sofra&&S.sofra.c===c&&S.sofra.until>=day())?0.04:0;

function stayHan(opt){
  if(S.trip||lodgeDone())return;
  const hanLv=S.ks[S.at]||0;
  const cost=hanLv>=2?0:Math.max(15,35-hanLv*10);
  if(S.gold<cost){setLog("Konaklama için "+cost+" altın gerekiyor.","warn");save();render();return}
  S.gold-=cost;
  S.lodgeKey=lodgeKey();
  if(opt===0){
    for(let k=0;k<4;k++)recAt(rnd(C.length));
    S.xp=(S.xp||0)+3;
    setLog("Kervansarayda tüccarlarla sohbet ettin: 4 şehrin güncel pazar fiyatları öğrenildi.","good");
  }else if(opt===1){
    S.rested=1;
    S.xp=(S.xp||0)+3;
    setLog("Hayvanlar dinlendi ve teçhizat onarıldı: bir sonraki seferin %15 daha hızlı olacak.","good");
  }else{
    S.sofra={c:S.at,until:day()+1};
    S.rep=(S.rep||0)+4;
    S.xp=(S.xp||0)+4;
    setLog(C[S.at].n+" Ahi sofrasına katıldın: +4 itibar ve bu şehirde satışlara +%4.","good");
  }
  hanOpen=0;beep(580,.12);save();render();
}

function hanCardHtml(){
  const hanLv=S.ks[S.at]||0,done=lodgeDone();
  const cost=hanLv>=2?0:Math.max(15,35-hanLv*10);
  const costTxt=cost===0?"Ücretsiz (Han Sv."+hanLv+")":cost+" altın";
  if(done){
    return `<div class="card tq-b slj-card">${seljukStarSvg("#0b7a84")}<h4><span>🕌 ${C[S.at].n} Kervansarayı</span><small>Bugün konaklandı ✓</small></h4><div class="qdesc">${S.rested?"Kervan dinç (sonraki yolculuk %15 hızlı). ":""}${sofraBonus(S.at)>0?"Ahi sofrası bereketi aktif (+%4 satış). ":""}Yarın veya başka bir şehirde yeniden konaklayabilirsin.</div></div>`;
  }
  if(!hanOpen){
    return `<div class="card gold-b slj-card" style="display:flex;justify-content:space-between;align-items:center;gap:10px">${seljukStarSvg("#d4a22c")}<div><b>🕌 ${C[S.at].n} Kervansarayı</b><small style="display:block;color:var(--mut);font-size:13px">Konakla: istihbarat, dinç kervan veya Ahi itibarı (${costTxt})</small></div><button onclick="hanOpen=1;render()">Konakla</button></div>`;
  }
  return `<div class="card gold-b slj-card">${seljukStarSvg("#d4a22c")}
    <h4><span>🕌 ${C[S.at].n} Kervansarayı</span><small>Ücret: ${costTxt}</small></h4>
    <div class="qdesc">Yol yorgunluğunu at ve kervansaray imkânlarından birini seç:</div>
    <div class="bt">
      <button onclick="stayHan(0)">📜 İstihbarat (4 şehir)</button>
      <button onclick="stayHan(1)">🐎 Kervan Bakımı (+%15 hız)</button>
      <button onclick="stayHan(2)">🍲 Ahi Sofrası (+4 itibar)</button>
    </div>
  </div>`;
}

function raidP(path,noRaid,hasSea){
  if(noRaid||!L())return;
  const rk=findPath(path[0],path[path.length-1],false).risk;
  if(Math.random()>=rk)return;
  const f=.26+Math.random()*.26;let v=0,n=0;
  S.inv.forEach((q,i)=>{const l=Math.ceil(q*f);if(l){S.inv[i]-=l;n+=l;v+=l*S.avg[i];if(!S.inv[i])S.avg[i]=0}});
  if(S.ins)S.gold+=Math.round(v/2);
  beep(260,.2);
  setLog((hasSea?"Deniz korsanları":"Haydutlar")+" kervanını bastı: "+n+" mal kaybettin"+(S.ins?", sigorta "+Math.round(v/2)+" altın ödedi.":"."),"bad");
}

function up(k,i){
  let c;if(k==="ks"){if(S.ks[i]>=3)return;c=KSC[S.ks[i]]}else if(k==="gd"){if(S.gd>=3)return;c=GDC[S.gd]}else{if(S.ins)return;c=INSC}
  if(S.gold<c)setLog("Yetersiz altın: "+c+" gerekiyor.","warn");
  else{S.gold-=c;if(k==="ks"){S.ks[i]++;setLog(C[i].n+" hanı gelişti.","good")}else if(k==="gd"){S.gd++;setLog("Muhafız birliği güçlendi.","good")}else{S.ins=1;setLog("Sigorta yapıldı.","good")}beep(580,.1)}
  save();render();
}


const IQTA_MAX=5,IQTA_NAMES=["","Nahiye İktası","Sancak İktası","Has İktası"];
function iqtaCost(ci,lv){
  const hub=CAPS.has(C[ci].n)?150000:(PORTS.includes(ci)||SILK.includes(C[ci].n))?125000:100000;
  return lv===0?hub:lv===1?Math.round(hub*1.8):Math.round(hub*3.0);
}
function iqtaDaily(ci,lv){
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
let iqtaSel=0;
function buyIqta(ci){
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
  h+=`<div class="row"><div class="nm"><b>📜 ${C[S.at].n}</b> ${stateBadgeHtml(C[S.at].st)}<small>${curLv?IQTA_NAMES[curLv]+" (Sv."+curLv+"/3) • +"+iqtaDaily(S.at,curLv)+" 🪙/gün":"Henüz iktan yok • +"+iqtaDaily(S.at,1)+" 🪙/gün"}</small></div>${curLv>=3?`<span class="px">Has İkta</span>`:`<button onclick="buyIqta(${S.at})">${curLv?"Yükselt":"İkta Al"} (${curCost.toLocaleString("tr-TR")})</button>`}</div>`;
  owned.forEach(([ciStr,lv])=>{
    const ci=+ciStr;
    if(ci===S.at)return;
    const c=C[ci],nc=lv<3?iqtaCost(ci,lv):0;
    h+=`<div class="row"><div class="nm"><b>${c.n}</b> ${stateBadgeHtml(c.st)}<small>${IQTA_NAMES[lv]} (Sv.${lv}/3) • +${iqtaDaily(ci,lv)} 🪙/gün • -%${lv*2} gümrük</small></div>${lv>=3?`<span class="px">Has</span>`:`<button onclick="buyIqta(${ci})">Yükselt (${nc.toLocaleString("tr-TR")})</button>`}</div>`;
  });
  if(owned.length<IQTA_MAX){
    const opts=C.map((c,i)=>`<option value="${i}"${i===iqtaSel?" selected":""}>${c.n} (${iqtaCost(i,(S.iqta[i]||0)).toLocaleString("tr-TR")} 🪙)</option>`).join("");
    const selLv=S.iqta[iqtaSel]||0;
    h+=`<div class="row"><div class="nm">Başka şehirde ikta<small>Seçili şehir: ${C[iqtaSel].n} (+${iqtaDaily(iqtaSel,Math.min(3,selLv+1))} 🪙/gün)</small></div><div class="px"><select aria-label="İkta şehri" onchange="iqtaSel=+this.value;render()">${opts}</select></div>${selLv>=3?`<span class="px">Tam</span>`:`<button onclick="buyIqta(${iqtaSel})">${selLv?"Yükselt":"İkta Al"}</button>`}</div>`;
  }
  return h;
}

// ---- Liman İmtiyazları, Tersane ve Deniz Filosu ----
let portSel=PORTS[0],shipA=PORTS[0],shipB=PORTS[3],shipRen=-1;
function isPortHub(ci){return CAPS.has(C[ci].n)||SILK.includes(C[ci].n)||MAJOR_HUBS.has(C[ci].n)}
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
function buyPortConcession(ci){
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
    h+=`<div class="row"><div class="nm"><b>⚓ ${C[S.at].n}</b> ${stateBadgeHtml(C[S.at].st)}<small>${curLv?PORT_CONCESSION_NAMES[curLv]+" (Sv."+curLv+"/3) • +"+portConcessionDaily(isPortHub(S.at),curLv)+" 🪙/gün":"Henüz liman imtiyazın yok • +"+portConcessionDaily(isPortHub(S.at),1)+" 🪙/gün"}</small></div>${curLv>=3?`<span class="px">Tersane</span>`:`<button onclick="buyPortConcession(${S.at})">${curLv?"Yükselt":"İmtiyaz Al"} (${nc.toLocaleString("tr-TR")})</button>`}</div>`;
  }
  owned.forEach(([ciStr,lv])=>{
    const ci=+ciStr;
    if(ci===S.at)return;
    const c=C[ci],nc=lv<3?portConcessionCost(isPortHub(ci),lv):0;
    h+=`<div class="row"><div class="nm"><b>⚓ ${c.n}</b> ${stateBadgeHtml(c.st)}<small>${PORT_CONCESSION_NAMES[lv]} (Sv.${lv}/3) • +${portConcessionDaily(isPortHub(ci),lv)} 🪙/gün • -%${Math.round(portTaxDiscount(lv)*100)} gümrük</small></div>${lv>=3?`<span class="px">Tersane</span>`:`<button onclick="buyPortConcession(${ci})">Yükselt (${nc.toLocaleString("tr-TR")})</button>`}</div>`;
  });
  if(owned.length<PORT_MAX){
    if(!PORTS_SET.has(portSel))portSel=PORTS[0];
    const optsP=PORTS.map(i=>`<option value="${i}"${i===portSel?" selected":""}>${C[i].n} (${portConcessionCost(isPortHub(i),(S.ports[i]||0)).toLocaleString("tr-TR")} 🪙)</option>`).join("");
    const selLv=S.ports[portSel]||0;
    h+=`<div class="row"><div class="nm">Başka limanda imtiyaz<small>Seçili: ${C[portSel].n} (+${portConcessionDaily(isPortHub(portSel),Math.min(3,selLv+1))} 🪙/gün)</small></div><div class="px"><select aria-label="Liman şehri" onchange="portSel=+this.value;render()">${optsP}</select></div>${selLv>=3?`<span class="px">Tam</span>`:`<button onclick="buyPortConcession(${portSel})">${selLv?"Yükselt":"İmtiyaz Al"}</button>`}</div>`;
  }
  return h;
}

// Sadece deniz kenarları üzerinden iki liman arası rota bulur
function findSeaPath(a,b){
  if(a===b)return{path:[a],secs:0,risk:0};
  const dist=C.map(()=>Infinity),realSec=C.map(()=>0),prev=C.map(()=>-1),vis=C.map(()=>0);
  dist[a]=0;
  for(let step=0;step<C.length;step++){
    let u=-1;
    for(let i=0;i<C.length;i++)if(!vis[i]&&(u===-1||dist[i]<dist[u]))u=i;
    if(u===-1||u===b)break;
    vis[u]=1;
    ADJ[u].forEach(ed=>{
      if(!ed.sea)return;
      const v=ed.to,secs=edgeSecs(u,v,false);
      if(dist[u]+secs<dist[v]){dist[v]=dist[u]+secs;realSec[v]=realSec[u]+secs;prev[v]=u}
    });
  }
  if(!Number.isFinite(dist[b]))return null;
  const path=[];let cur=b;
  while(cur!==-1){path.unshift(cur);cur=prev[cur]}
  let rSum=0;
  for(let i=0;i<path.length-1;i++)rSum+=edgeRisk(path[i],path[i+1]);
  return{path,secs:realSec[b],risk:Math.min(.55,rSum/Math.max(1,path.length-1))};
}
function shipPlan(sh,t){
  if(sh.mode==="flagship")return;
  if(!PORTS_SET.has(sh.a))sh.a=PORTS[0];
  if(!PORTS_SET.has(sh.b)||sh.b===sh.a)sh.b=PORTS.find(p=>p!==sh.a&&findSeaPath(sh.a,p))||PORTS[1];
  if(!PORTS_SET.has(sh.at))sh.at=sh.a;
  const x=sh.at,y=sh.at===sh.a?sh.b:sh.a,T=SHIP_TYPES[sh.y]||SHIP_TYPES[0],res=S.cvRes||0;
  const rt=findSeaPath(x,y);
  if(!rt){sh.paused=1;sh.cargo=[-1,0];sh.cost=0;sh.to=y;sh.start=t;sh.end=t+10000;return}
  sh.path=rt.path;
  if(sh.paused){sh.cargo=[-1,0];sh.cost=0;sh.to=y;sh.start=t;sh.end=t+10000;return}
  let best=-1,bm=0;const stg=sh.strat||0;
  G.forEach((g,i)=>{
    if(stg===1&&!g[3])return;
    if(isAlcohol(i)&&(isMuslimCity(x)||isMuslimCity(y)))return;
    const m=g[2]*(((C[y]&&C[y].m&&C[y].m[i])||1)*CF.spread-((C[x]&&C[x].m&&C[x].m[i])||1));
    if(m>bm){bm=m;best=i}
  });
  if(best<0){
    G.forEach((g,i)=>{
      if(isAlcohol(i)&&(isMuslimCity(x)||isMuslimCity(y)))return;
      const m=g[2]*(((C[y]&&C[y].m&&C[y].m[i])||1)*CF.spread-((C[x]&&C[x].m&&C[x].m[i])||1));
      if(m>bm){bm=m;best=i}
    });
  }
  sh.cargo=[best,0];sh.cost=0;
  const capMax=computeShipEffectiveCap(sh.y,sh.hull);
  if(best>=0){
    const d=S.dr[x];let n=0;
    while(n<capMax&&S.gold-res>=pr(x,best)){const p=pr(x,best);S.gold-=p;sh.cost+=p;n++;d[best]=Math.min(1.35,d[best]+CF.impact)}
    sh.cargo[1]=n;
  }
  const spM=computeShipSpeedMult(sh.y,sh.hull,hasAnyTersane());
  sh.to=y;sh.start=t;sh.end=t+Math.max(8,rt.secs)*spM*1000;
}
function shipArrive(sh){
  if(sh.paused||sh.mode==="flagship")return;
  const y=PORTS_SET.has(sh.to)?sh.to:sh.at,rt=findSeaPath(sh.at,y);
  const T=SHIP_TYPES[sh.y]||SHIP_TYPES[0];
  let r=0;
  const rk=(rt?rt.risk:0.12)*T.riskMult;
  if(sh.cargo[1]>0&&Math.random()<rk){
    const o=sh.cargo[1],l=Math.ceil(o*(.25+Math.random()*.25));
    sh.cargo[1]=o-l;
    if(S.ins)S.gold+=Math.round(sh.cost/o*l/2);
    sh.hull=Math.max(0,(sh.hull??T.maxHull)-10);
    setLog("🏴‍☠️ Korsanlar "+ (sh.name||T.name) +" gemisine saldırdı: "+l+" "+G[sh.cargo[0]][0]+" kayıp.","bad");
  }else{
    sh.hull=Math.max(0,(sh.hull??T.maxHull)-2);
  }
  const[g,n]=sh.cargo;
  if(g>=0&&n>0){
    const d=S.dr[y];
    const hasBlock=worldEvFor(y).some(e=>e.kind==="blockade");
    const blkMult=hasBlock?1.18:1;
    for(let k=0;k<n;k++){const p=Math.round(sp(y,g)*blkMult);S.vol[y]=(S.vol[y]||0)+1;S.rep=(S.rep||0)+.06;S.gold+=p;r+=p;d[g]=Math.max(.7,d[g]-CF.impact)}
  }
  const f=r-sh.cost;
  sh.earned+=f;S.profit+=f;S.xp=(S.xp||0)+Math.max(0,f)*.05;sh.runs++;sh.at=y;
}
function shipStep(){
  let k=0;
  (S.fleet||[]).forEach(sh=>{
    if(sh.mode==="flagship")return;
    let i=0;
    while(sh.end<=Date.now()&&i++<20){const e=sh.end;shipArrive(sh);shipPlan(sh,e);k=1}
  });
  return k;
}
function buyShip(y){
  S.fleet=S.fleet||[];
  if(!PORTS_SET.has(S.at)){setLog("Gemi yalnızca bir liman şehrinde satın alınabilir.","warn");render();return}
  if(S.fleet.length>=FLEET_MAX){setLog("Filoda en fazla "+FLEET_MAX+" gemin olabilir.","warn");render();return}
  const T=SHIP_TYPES[y];if(!T)return;
  const portLv=(S.ports&&S.ports[S.at])||0;
  const cost=shipBuildCost(y,portLv);
  if(S.gold<cost){setLog(T.name+" inşası için "+cost.toLocaleString("tr-TR")+" altın gerekiyor.","warn");render();return}
  S.gold-=cost;
  const hasFlag=!!activeFlagship();
  const mode=hasFlag?"trade":"flagship";
  let a=S.at,b=shipB;
  if(!PORTS_SET.has(b)||b===a||!findSeaPath(a,b))b=PORTS.find(p=>p!==a&&findSeaPath(a,p))||a;
  const sh={id:Date.now()+Math.floor(Math.random()*999),y,hull:T.maxHull,mode,a,b,at:a,to:b,start:0,end:0,path:[a],cargo:[-1,0],cost:0,earned:0,runs:0,paused:0,strat:0};
  if(mode==="trade")shipPlan(sh,Date.now());
  S.fleet.push(sh);
  beep(560,.15);
  setLog(T.emoji+" "+T.name+" "+C[S.at].n+" tersanesinden denize indirildi ("+(mode==="flagship"?"Bayrak Gemin":"Ticaret Gemisi")+").","good");
  save();render();
}
function setFlagship(i){
  const sh=(S.fleet||[])[i];if(!sh)return;
  if(sh.mode==="flagship"){
    if(!PORTS_SET.has(sh.a)||!PORTS_SET.has(sh.b)||sh.a===sh.b||!findSeaPath(sh.a,sh.b)){
      sh.a=PORTS_SET.has(S.at)?S.at:PORTS[0];
      sh.b=PORTS.find(p=>p!==sh.a&&findSeaPath(sh.a,p))||PORTS[1];
      sh.at=sh.a;
    }
    sh.mode="trade";sh.paused=0;shipPlan(sh,Date.now());
    setLog("⛵ "+(sh.name||SHIP_TYPES[sh.y].name)+" otonom ticaret seferine ayrıldı.","info");
  }else{
    (S.fleet||[]).forEach((x,idx)=>{if(idx!==i&&x.mode==="flagship"){x.mode="trade";x.paused=1;x.cargo=[-1,0]}});
    sh.mode="flagship";sh.paused=0;sh.cargo=[-1,0];
    setLog("⚓ "+(sh.name||SHIP_TYPES[sh.y].name)+" artık Bayrak Gemin! Limanlarda +"+computeShipEffectiveCap(sh.y,sh.hull)+" yük sağlar.","good");
  }
  save();render();
}
function repairShip(i){
  const sh=(S.fleet||[])[i];if(!sh)return;
  const T=SHIP_TYPES[sh.y]||SHIP_TYPES[0];
  const portLv=PORTS_SET.has(S.at)?((S.ports&&S.ports[S.at])||0):0;
  const cost=shipRepairCost(sh.y,sh.hull,T.maxHull,portLv);
  if(cost<=0){setLog("Gemi gövdesi zaten tam sağlam.","info");render();return}
  if(S.gold<cost){setLog("Tersane onarımı için "+cost+" altın gerekiyor.","warn");render();return}
  S.gold-=cost;sh.hull=T.maxHull;
  beep(620,.12);
  setLog("🔧 "+(sh.name||T.name)+" onarıldı ("+cost+" 🪙).","good");
  save();render();
}
function shipToggle(i){
  const sh=(S.fleet||[])[i];if(!sh||sh.mode==="flagship")return;
  sh.paused=sh.paused?0:1;
  if(!sh.paused)shipPlan(sh,Date.now());
  setLog(sh.paused?"Ticaret gemisi limana bağlandı.":"Ticaret gemisi tekrar yelken açtı.","info");
  save();render();
}
function shipStrat(i){
  const sh=(S.fleet||[])[i];if(!sh)return;
  sh.strat=((sh.strat||0)+1)%2;
  setLog("Gemi rotası stratejisi: "+(sh.strat?"Nadir/Yüksek Kâr":"Dengeli"),"info");
  save();render();
}
function shipName(i,v){
  const sh=(S.fleet||[])[i];if(!sh)return;
  v=String(v||"").trim().slice(0,22);
  if(v)sh.name=v;else delete sh.name;
  shipRen=-1;save();render();
}
function shipShow(i){
  const sh=(S.fleet||[])[i];if(!sh)return;
  sel=null;selRoad=null;tab="t";render();
  try{MapEng.flyTo(...XY(sh.mode==="flagship"?S.at:sh.at),Math.max(mapZoom,3.2),420)}catch(e){}
}
function sellShip(i){
  const sh=(S.fleet||[])[i];if(!sh)return;
  const T=SHIP_TYPES[sh.y]||SHIP_TYPES[0];
  const ref=Math.round(T.price*0.5*(0.5+0.5*((sh.hull??T.maxHull)/T.maxHull)));
  S.gold+=ref;S.fleet.splice(i,1);
  setLog(T.name+" "+ref+" altına satıldı.","info");
  save();render();
}
function shipLaunchTrade(i){
  const sh=(S.fleet||[])[i];if(!sh)return;
  if(shipA===shipB){setLog("Başlangıç ve varış limanı farklı olmalı.","warn");render();return}
  const rt=findSeaPath(shipA,shipB);
  if(!rt){setLog("Bu iki liman arasında kesintisiz deniz yolu yok.","warn");render();return}
  sh.mode="trade";sh.a=shipA;sh.b=shipB;sh.at=shipA;sh.paused=0;
  shipPlan(sh,Date.now());
  setLog("⛵ "+(sh.name||SHIP_TYPES[sh.y].name)+" "+C[shipA].n+" ↔ "+C[shipB].n+" hattına açıldı.","good");
  save();render();
}
function setCvSub(v){cvSub=v==="sea"?"sea":"land";render()}
function fleetTab(){
  S.fleet=S.fleet||[];
  const herePort=PORTS_SET.has(S.at),portLv=herePort?((S.ports&&S.ports[S.at])||0):0;
  const optsP=s=>PORTS.map(i=>`<option value="${i}"${i===s?" selected":""}>${C[i].n}</option>`).join("");
  let h=`<p class="key">Liman şehirlerinde gemi inşa et. <b>Bayrak Gemin</b> liman ticaretinde yük kapasiteni artırır ve deniz seferlerini hızlandırır; diğer gemiler ise limanlar arası otonom deniz ticareti yapar. Günlük filo gideri: <b>-${fleetDayUpkeep()} 🪙/gün</b>.</p>`;
  S.fleet.forEach((sh,i)=>{
    const T=SHIP_TYPES[sh.y]||SHIP_TYPES[0],isFlag=sh.mode==="flagship";
    const repCost=shipRepairCost(sh.y,sh.hull??T.maxHull,T.maxHull,portLv);
    const [g,n]=sh.cargo||[-1,0];
    const sub=isFlag
      ?`Bayrak Gemisi • Gövde ${Math.round(sh.hull??T.maxHull)}/${T.maxHull} • Deniz yükü +${computeShipEffectiveCap(sh.y,sh.hull??T.maxHull)}`
      :`${C[sh.a].n} ↔ ${C[sh.b].n} • ${sh.paused?"Limanda":(n>0?n+" "+G[g][0]+" taşıyor":"Boş")+" → "+C[sh.to].n+" (<span data-end=\""+sh.end+"\"></span>)"} • Gövde ${Math.round(sh.hull??T.maxHull)}/${T.maxHull}`;
    h+=`<div class="row"><div class="nm">${T.emoji} ${shipRen===i?`<input class="cv-nm" maxlength="22" value="${(sh.name||"").replace(/"/g,"&quot;")}" placeholder="${T.name}" onchange="shipName(${i},this.value)" onblur="shipName(${i},this.value)" aria-label="Gemi adı">`:`<b>${sh.name||T.name}</b><button class="cv-ed" onclick="shipRen=${i};render()" aria-label="Adlandır">✎</button>${!isFlag?`<button class="cv-ed" onclick="shipShow(${i})" aria-label="Haritada göster">📍</button>`:""}`}<small>${sub}</small></div><div class="px"><span>${isFlag?"Bayrak":"Kazanç"}</span><span>${isFlag?"+ "+computeShipEffectiveCap(sh.y,sh.hull??T.maxHull)+" yük":Math.round(sh.earned||0)}</span></div><div class="bt cvb"><button onclick="setFlagship(${i})">${isFlag?"Ticaret Hattına Al":"⚓ Bayrak Gemisi Yap"}</button>${repCost>0?`<button onclick="repairShip(${i})">🔧 Onar (${repCost})</button>`:""}${!isFlag?`<button onclick="shipStrat(${i})">Strateji: ${sh.strat?"Nadir":"Dengeli"}</button><button onclick="shipToggle(${i})">${sh.paused?"Yelken Aç":"Limana Bağla"}</button><button onclick="shipLaunchTrade(${i})">Hat Güncelle</button>`:""}<button onclick="sellShip(${i})">Sat</button></div></div>`;
  });
  h+=`<div class="row"><div class="nm"><b>Ticaret Gemisi Hattı</b><small>Yeni hat atamak veya güncellemek için başlangıç/varış limanı seç</small></div><div class="px"><select aria-label="Başlangıç limanı" onchange="shipA=+this.value">${optsP(shipA)}</select> <select aria-label="Varış limanı" onchange="shipB=+this.value">${optsP(shipB)}</select></div></div>`;
  h+=`<div class="row"><div class="nm"><b>Tersane: Yeni Gemi İnşası (${S.fleet.length}/${FLEET_MAX})</b><small>${herePort?C[S.at].n+" tersanesi"+(portLv>=3?" (%15 imtiyaz indirimi)":portLv===2?" (%6 indirim)":""):"Gemi inşası için bir liman şehrinde olmalısın"}</small></div><div class="bt">${SHIP_TYPES.map((t,idx)=>`<button${herePort?"":` disabled title="Liman şehrinde olmalısın"`} onclick="buyShip(${idx})">${t.emoji} ${t.name} (+${t.cap} yük) · ${shipBuildCost(idx,portLv).toLocaleString("tr-TR")} 🪙</button>`).join("")}</div></div>`;
  return h;
}

// ---- Şehir Ambarı (Depo) ve Ticari Mülkler ----
let whSel=0;
function getWh(ci){return (S&&S.wh&&S.wh[ci])||null}
function whUsed(ci){
  const w=getWh(ci);if(!w||!w.inv)return 0;
  return Object.values(w.inv).reduce((a,n)=>a+(+n||0),0);
}
function whFree(ci){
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
        const q=+n||0;if(q>0)sum+=q*sp(+ci,+gi);
      });
    }
  });
  return Math.round(sum);
}
function buyWarehouse(ci){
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
function whDeposit(gi,qty){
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
function whWithdraw(gi,qty){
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
  h+=`<div class="row"><div class="nm"><b>📦 ${C[S.at].n} Ambarı</b><small>${curLv?WAREHOUSE_NAMES[curLv]+" (Sv."+curLv+"/3) • "+whUsed(S.at)+"/"+warehouseCap(curLv)+" yük":"Henüz ambarın yok • Kapasite 40 yük"}</small></div>${curLv>=3?`<span class="px">Antrepo</span>`:`<button onclick="buyWarehouse(${S.at})">${curLv?"Yükselt":"Ambar Aç"} (${curCost.toLocaleString("tr-TR")})</button>`}</div>`;
  if(curLv>0){
    const carGoods=G.map((g,i)=>({g,i,n:S.inv[i]||0})).filter(x=>x.n>0);
    if(carGoods.length){
      h+=`<div class="row"><div class="nm"><b>Kervandan Ambara Aktar</b><small>Boş ambar yeri: ${whFree(S.at)} yük</small></div><div class="bt">${carGoods.map(x=>`<button onclick="whDeposit(${x.i},5)">${x.g[1]} ${x.g[0]} (${x.n}) → Depo</button><button onclick="whDeposit(${x.i},-1)">Tümü</button>`).join("")}</div></div>`;
    }
    const stored=Object.entries(curW.inv||{}).filter(([,n])=>n>0);
    if(stored.length){
      stored.forEach(([giStr,n])=>{
        const gi=+giStr,avg=Math.round((curW.avg&&curW.avg[gi])||G[gi][2]),curSp=sp(S.at,gi),diff=curSp-avg;
        h+=`<div class="row"><div class="nm">${G[gi][1]} <b>${G[gi][0]} ×${n}</b><small>Ort. ${avg} 🪙 • Şu an ${curSp} 🪙 (${diff>=0?"+":""}${diff})</small></div><div class="bt"><button onclick="whWithdraw(${gi},5)">+5 Çek</button><button onclick="whWithdraw(${gi},-1)">Tümünü Çek</button></div></div>`;
      });
    }else{
      h+=`<p class="key">Bu ambarda şu an mal yok.</p>`;
    }
  }
  owned.forEach(([ciStr,w])=>{
    const ci=+ciStr;if(ci===S.at)return;
    const stCount=whUsed(ci),hasAg=(S.agents||[]).some(a=>a.c===ci&&a.auto);
    const itemsTxt=Object.entries(w.inv||{}).filter(([,n])=>n>0).map(([gi,n])=>`${G[+gi][1]}${n}`).join(" ");
    h+=`<div class="row"><div class="nm"><b>📦 ${C[ci].n}</b><small>${WAREHOUSE_NAMES[w.lv]} • ${stCount}/${warehouseCap(w.lv)} yük${hasAg?" • 🤖 Temsilci aktif":""}${itemsTxt?" • "+itemsTxt:""}</small></div>${w.lv<3?`<button onclick="buyWarehouse(${ci})">Yükselt (${warehouseCost(w.lv)})</button>`:`<span class="px">Antrepo</span>`}</div>`;
  });
  if(owned.length<WAREHOUSE_MAX){
    const optsW=C.map((c,i)=>`<option value="${i}"${i===whSel?" selected":""}>${c.n}</option>`).join("");
    const selLv=(getWh(whSel)&&getWh(whSel).lv)||0;
    if(whSel!==S.at)h+=`<div class="row"><div class="nm">Başka şehirde ambar<small>${C[whSel].n} • ${selLv?WAREHOUSE_NAMES[selLv]:"Yeni ambar"}</small></div><div class="px"><select aria-label="Ambar şehri" onchange="whSel=+this.value;render()">${optsW}</select></div>${selLv>=3?`<span class="px">Tam</span>`:`<button onclick="buyWarehouse(${whSel})">${selLv?"Yükselt":"Ambar Aç"} (${warehouseCost(selLv)})</button>`}</div>`;
  }
  return h;
}

function propRentInfo(pr){
  const evs=worldEvFor(pr.c);
  const hasGood=evs.some(e=>e.kind==="revival"||e.kind==="privilege")||isFair(pr.c);
  const hasBad=evs.some(e=>e.kind==="siege"||e.kind==="blockade"||e.kind==="insecurity");
  const isWar=!!warAt(pr.c);
  const cap=cityProdCap(pr.c);
  const rent=computePropertyDailyRent({typeIdx:pr.k,cityProdCap:cap,hasGoodEvent:hasGood,hasBadEvent:hasBad,isWar,seasonIdx:ssnIdx()});
  const tags=[];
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
function buyProperty(k){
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
function sellProperty(i){
  const p=(S.props||[])[i];if(!p)return;
  const T=PROPERTY_TYPES[p.k]||PROPERTY_TYPES[0];
  const ref=Math.round(T.price*0.6);
  S.gold+=ref;S.props.splice(i,1);
  setLog(C[p.c].n+" — "+T.name+" "+ref.toLocaleString("tr-TR")+" altına satıldı.","info");
  save();render();
}
function propsHtml(){
  S.props=S.props||[];
  const daily=propsDayIncome();
  let h=`<p class="key">Şehirlerde <b>Bedesten Dükkânı</b>, <b>Boyahane</b> ve <b>Çiftlik</b> satın al. Kiralar sabit değildir: şehrin üretim kapasitesine, barış/şenlik veya savaş/kuşatma olaylarına göre her gün değişir; yılda bir kez bakım masrafı kesilir. Bugünkü kira geliri: <b>+${daily.toLocaleString("tr-TR")} 🪙/gün</b>.</p>`;
  h+=`<div class="row"><div class="nm"><b>${C[S.at].n} Mülk Piyasası (${S.props.length}/${PROP_MAX})</b><small>Şehir üretim kapasitesi: %${Math.round(cityProdCap(S.at)*100)}</small></div><div class="bt">${PROPERTY_TYPES.map((t,k)=>`<button onclick="buyProperty(${k})">${t.emoji} ${t.name} (${t.price.toLocaleString("tr-TR")})</button>`).join("")}</div></div>`;
  S.props.forEach((p,i)=>{
    const T=PROPERTY_TYPES[p.k]||PROPERTY_TYPES[0],info=propRentInfo(p);
    h+=`<div class="row"><div class="nm">${T.emoji} <b>${T.name}</b> — ${C[p.c].n} <small>+${info.rent} 🪙/gün • Bakım ${T.annualUpkeep} 🪙/yıl${info.tags.length?" • "+info.tags.join(", "):""}</small></div><div class="px"><span>Toplam</span><span>${Math.round(p.earned||0)} 🪙</span></div><button onclick="sellProperty(${i})">Sat (+${Math.round(T.price*0.6)})</button></div>`;
  });
  return h;
}

const accOpen={};
function accSet(k,o){accOpen[k]=o}
function accW(k,t,html,meta){html=String(html);if(t==null){const m=html.match(/^\s*<h3>([\s\S]*?)<\/h3>/);if(m){t=m[1];html=html.slice(m[0].length)}else t="Bölüm"}
  return `<details class="acc"${accOpen[k]?" open":""} ontoggle="accSet('${k}',this.open)"><summary><span>${t}</span><span class="am">${meta||""}</span></summary><div class="accb">${html}</div></details>`}
function corridorEdgeTotal(){
  let n=0;const ks=(S&&S.ks)||[];
  LAND_E.forEach(([u,v])=>{if(isCaravanseraiCorridorEdge(ks[u]||0,ks[v]||0))n++});
  return n;
}
function hanTab(){
  const corTot=corridorEdgeTotal();
  let h=`<p class="key">Han, kara ve deniz kervanlarına konaklama ve güvenlik sağlar (Sv.2+ ücretsiz). Ardışık iki şehirde han kurduğunda <b>Kervansaray Koridoru</b> oluşur: o hatta <b>+%20 hız</b> ve <b>-%75 baskın riski</b>! Aktif koridor hattı: <b>${corTot}</b>.</p>`;
  C.forEach((c,i)=>{
    const l=S.ks[i]||0;
    h+=`<div class="row"><div class="nm"><b>${c.n}</b> hanı ${stateBadgeHtml(c.st)}<small>Seviye ${l}/3</small></div>${l<3?`<button onclick="up('ks',${i})">${KSC[l]} altın</button>`:`<span class="px">Tam</span>`}</div>`;
  });
  const sHan=h;h="";
  h+=`<div class="row"><div class="nm"><b>Muhafız birliği</b><small>Seviye ${S.gd}/3, kara ve deniz riski azalır</small></div>${S.gd<3?`<button onclick="up('gd',0)">${GDC[S.gd]} altın</button>`:`<span class="px">Tam</span>`}</div>`;
  h+=`<div class="row"><div class="nm"><b>Sigorta</b><small>Haydut ve korsan kaybının yarısını öder</small></div>${S.ins?`<span class="px">Var</span>`:`<button onclick="up('ins',0)">${INSC} altın</button>`}</div>`;
  const sGd=h;h="";
  h+=`<p class="key">Ahi itibarın: ${RN[rl()]}. Gümrük vergisi %${Math.round(tax()*100)}.</p>`;
  h+=`<div class="row"><div class="nm"><b>Sultan fermanı</b><small>Usta itibarı gerekir. Gümrük %3 düşer, baskın riski azalır</small></div>${S.fm?`<span class="px">Var</span>`:`<button onclick="dl('fm',0)">2500 altın</button>`}</div>`;
  TR.forEach((t,i)=>{h+=`<div class="row"><div class="nm"><b>${t.n} anlaşması</b><small>Kalfa itibarı gerekir. ${t.c.map(j=>C[j].n).join(", ")} şehirlerinde lüks mallar +%8</small></div>${S.tr[i]?`<span class="px">Var</span>`:`<button onclick="dl('tr',${i})">1200 altın</button>`}</div>`});
  const sImt=h;h="";
  const sDip=dipHtml(),sLoan=loanHtml(),sVk=vkHtml();
  h+=`<p class="key">Atölyelerin üretim hızı ve depo kapasitesi <b>işçi sayısına</b>, <b>zamana</b> ve <b>şehrin üretim kapasitesine</b> bağlıdır. İşleme atölyelerine hammadde yükledikçe mamul üretilir ve ek ücret ödemeden alınır; Tuzla ve madenlerde ise stoğu alırken temel fiyatın %40’ını ödersin. İpek atölyen varsa Halı atölyesi %30 hızlanır. Bulunduğun şehir: ${C[S.at].n}.</p><div class="row"><div class="bt bws">${WS.map((t,k)=>{const ban=isAlcohol(t.g)&&isMuslimCity(S.at);return `<button${ban?" disabled title=\"Müslüman şehirlerde yasak\"":""} onclick="wsBuild(${k})">${t.e} ${t.bn||t.n.split(" ")[0]} (${t.c})</button>`;}).join("")}</div></div>`;
  const localWs=S.ws.filter(w=>w.c===S.at&&Math.floor(w.s)>0).length;if(localWs>1)h+=`<div class="row"><div class="nm"><b>${C[S.at].n} Atölyeleri</b><small>${localWs} atölyede alınacak stok hazır</small></div><button onclick="wsTakeAll()">📦 Tümünü Al</button></div>`;
  S.ws.forEach((w,i)=>{const t=WS[w.k],cap=wsCap(w),stTxt=w.s>=cap?"Depo dolu":(S.gold<1?"Altın yetersiz":(t.in&&(w.in||0)<0.1?"Hammadde bekliyor":"Üretiyor"));h+=`<div class="row"><div class="nm">${t.e} <b>${t.n}</b> ${C[w.c].n} <small>(${stTxt})</small><small>Stok <span data-ws="${i}">${Math.floor(w.s)}</span>/${cap} • Kapasite %${Math.round(cityProdCap(w.c)*100)} • İşçi ${w.w}/5 • Gider ${(wsOpexPerSec(w)*10).toFixed(1)}🪙${t.in?` • Hammadde <span data-wi="${i}">${Math.floor(w.in||0)}</span>/60 (${t.in[1]} ${G[t.in[0]][0]} → ${t.in[2]} ${G[t.g][0]})`:""}</small></div><div class="bt">${t.in?`<button onclick="wsLoad(${i})">${G[t.in[0]][1]} Yükle</button>`:""}<button onclick="wsHire(${i})">İşçi 300</button><button onclick="wsTake(${i})">Stoğu al</button><button onclick="wsSellLocal(${i})">Pazara Sat</button></div></div>`});
  const sTef=tefHtml(),sIqta=iqtaHtml(),sPorts=portsHtml(),sWh=whHtml(),sProps=propsHtml(),sAg=agentsHtml(),iqCnt=Object.keys(S.iqta||{}).length,ptCnt=Object.keys(S.ports||{}).length,whCnt=Object.values(S.wh||{}).filter(x=>x&&x.lv>0).length; return accW("agents","Ticaret Temsilcileri",sAg,(S.agents||[]).length+"/"+curEmpireTier().maxAgents)+accW("wh","Şehir Ambarları (Depo)",sWh,whCnt+"/"+WAREHOUSE_MAX+" • -"+whDayUpkeep()+" 🪙/gün")+accW("props","Ticari Mülkler (En fazla "+PROP_MAX+")",sProps,(S.props||[]).length+"/"+PROP_MAX+" • +"+propsDayIncome()+" 🪙/gün")+accW("iqta","İktalar (En fazla 5)",sIqta,iqCnt+"/5 • +"+iqtaDayIncome()+" 🪙/gün")+accW("ports","Liman İmtiyazları & Tersane (En fazla "+PORT_MAX+")",sPorts,ptCnt+"/"+PORT_MAX+" • +"+portDayIncome()+" 🪙/gün")+accW("han","Hanlar",sHan,(S.ks||[]).filter(v=>v>0).length+" han • "+(S.ks||[]).reduce((a,v)=>a+(v||0),0)+"/"+C.length*3)+accW("gd","Muhafız ve Sigorta",sGd,"Sv "+S.gd+"/3 • "+(S.ins?"Sigortalı":"Sigorta yok"))+accW("imt","İmtiyaz ve Anlaşmalar",sImt,(S.fm?"Ferman var":"Ferman yok")+" • "+(S.tr||[]).filter(Boolean).length+"/"+TR.length)+accW("dip",null,sDip)+accW("loan",null,sLoan)+accW("tef",null,sTef,S.tef?"Borç "+S.tef.a+" 🪙":((S.tefOut||[]).length?(S.tefOut.length+" aktif tefe"):"Temiz"))+accW("vk",null,sVk)+accW("ws","Atölyeler (En fazla 6)",h,S.ws.length+"/6");
}

const RN=["Çırak","Kalfa","Usta","Ahi","Ahi Baba"];
const nw=()=>S.gold+S.inv.reduce((a,n,i)=>a+n*sp(S.at,i),0)+S.cv.length*700+S.ws.length*900+iqtaTotalValue()+portsTotalValue()+fleetTotalValue()+whTotalValue()+propsTotalValue()-(S.loan?S.loan.a:0)-(S.tef?S.tef.a:0),gain=()=>Math.floor(nw()/1500)+(S.vk||[]).reduce((a,v)=>a+(v.k?0:(VK[v.t]||{p:0}).p),0);

function heir(){
  const g=gain();
  const netWorthNow=nw();
  if(netWorthNow<1500||g<1){S.log="Devretmek için varlığın en az 1500 olmalı.";hc=0;save();render();return}
  if(!hc){armConfirm("hc");S.log="Emin misin? Devretmek için 5 sn içinde bir kez daha dokun.";render();return}
  hc=0;const o=S,n=def();
  const citiesDiscovered=seenCities();
  const grade=computeDynastyGrade({
    netWorth:netWorthNow,
    profit:o.profit||0,
    trips:o.trips||0,
    seenCities:citiesDiscovered,
    legacyPoints:(o.leg||0)+g,
    waqfCount:(o.vk||[]).length
  });
  n.leg=(o.leg||0)+g;n.gen=(o.gen||1)+1;n.playerName=o.playerName;n.sk=o.sk;n.xp=o.xp;n.cap=o.cap;n.mg=o.mg;
  n.snd=o.snd;n.mus=o.mus;n.fx=o.fx;n.hap=o.hap;n.sv=o.sv;n.mv=o.mv;n.theme=o.theme;n.defZoom=o.defZoom;n.gq=o.gq;n.gqClaimed=o.gqClaimed;
  (o.vk||[]).forEach(v=>v.k=1);n.vk=o.vk||[];n.ach=o.ach||[];n.chief=o.chief||0;n.chainN=o.chainN||0;n.loanPaid=o.loanPaid||0;n.hist=o.hist||[];n.ency=o.ency||[];n.tg=o.tg||{};n.vs=o.vs||{};n.dq=o.dq;n.wq=o.wq;["nSell","nBuy","nCv","nGift","nWs","qDone"].forEach(k=>{n[k]=o[k]||0});n.mus=o.mus;n.fx=o.fx;
  if(o.loan)n.loan=Object.assign({},o.loan,{due:1+Math.max(0,o.loan.due-day())});n.noLoan=(o.noLoan||0)>day()?1+(o.noLoan-day()):0;
  n.y0=yr();n.gold=CF.gold+150*Math.min(n.leg,20);
  n.log="Yeni nesil başlıyor. Miras puanın: "+n.leg+".";
  dynastySummary={
    gen:o.gen||1,
    nextGen:n.gen,
    gained:g,
    totalLeg:n.leg,
    netWorth:Math.round(netWorthNow),
    profit:Math.round(o.profit||0),
    trips:o.trips||0,
    cities:citiesDiscovered,
    grade
  };
  S=n;tab="m";dd=0;mapInited=false;isPaused=false;save();render();
}

function agentHire(){
  if(S.trip)return;
  S.agents=S.agents||[];
  const tier=curEmpireTier(),cost=1200+S.agents.length*800;
  if(S.agents.length>=tier.maxAgents){setLog(`Temsilci limiti (${tier.maxAgents}) doldu. İmparatorluk kademeni yükselt.`,"warn");return;}
  if(S.agents.some(a=>a.c===S.at)){setLog("Bu şehirde zaten temsilcin var.","warn");return;}
  if(S.gold<cost){setLog("Temsilci atamak için "+cost+" altın gerekiyor.","warn");return;}
  S.gold-=cost;
  S.agents.push({c:S.at,auto:1,bought:0,earned:0,since:day()});
  recAt(S.at);
  setLog("🏛️ "+C[S.at].n+" şehrine ticaret temsilcisi atandı.","good");beep(560,.1);save();render();
}
function agentDismiss(i){
  if(!S.agents||!S.agents[i])return;
  const cName=C[S.agents[i].c].n;
  S.agents.splice(i,1);
  setLog(cName+" temsilcisi geri çağrıldı.","info");save();render();
}
function agentToggleAuto(i){
  if(!S.agents||!S.agents[i])return;
  S.agents[i].auto=S.agents[i].auto?0:1;
  save();render();
}
function agentsHtml(){
  S.agents=S.agents||[];
  const tier=curEmpireTier(),cost=1200+S.agents.length*800;
  let h=`<p class="key"><b>${tier.title}</b> kademesinde en fazla <b>${tier.maxAgents}</b> temsilci atayabilirsin. Temsilciler her gün fiyatları günceller, fırsatları bildirir ve otomatik al-sat yapabilir.</p>`;
  h+=`<div class="row"><div class="nm"><b>${C[S.at].n} Temsilciliği</b><small>Şehirdeki fiyatları her gün takip eder ve fırsatları yakalar.</small></div><button onclick="agentHire()">Ata (${cost} 🪙)</button></div>`;
  S.agents.forEach((ag,i)=>{
    const prof=cityProfile(ag.c),bestG=prof.primaryGoods[0],bp=pr(ag.c,bestG);
    h+=`<div class="row"><div class="nm">🏛️ <b>${C[ag.c].n}</b> <small>(${ag.auto?"Otomatik Al-Sat Açık":"Yalnızca İstihbarat"})</small><small>En ucuz: ${G[bestG][1]} ${G[bestG][0]} (${bp} 🪙) • Alım: ${ag.bought||0} • Kazanç: ${Math.round(ag.earned||0)} 🪙</small></div><div class="bt"><button onclick="agentToggleAuto(${i})">${ag.auto?"Durdur":"Oto Aç"}</button><button onclick="agentDismiss(${i})">Çağır</button></div></div>`;
  });
  return h;
}
function dynHtml(){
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
  return `<h3>Ticaret İmparatorluğu ve Hanedan</h3>${tierHtml}<p class="key">${yr()}, ${era()?"Moğol dönemi":"Keykubad dönemi, Selçuklu ticaretinin altın çağı"}. ${S.playerName?`Tüccar <b>${escapeHtml(S.playerName)}</b> • `:""}Nesil ${S.gen||1}, miras puanı ${S.leg||0}: her puan satışlara +%1 ve başlangıç altınına +150 verir.</p><div class="row"><div class="nm"><b>Nesil devri</b><small>Şimdi devredersen ${gain()} miras puanı kazanırsın. Altın, mal, han, kervan ve atölyeler sıfırlanır; beceriler ve lonca avantajları kalır.</small></div><button onclick="heir()">Devret</button></div><div class="row"><div class="nm"><b>Oyun ayarları &amp; sıfırlama</b><small>Tema, ses, harita yakınlaştırma ve kayıt sıfırlama seçenekleri</small></div><button onclick="openSettings()">⚙️ Ayarlar</button></div>`;
}

function openSettings(){setFull(false);isPaused=false;tab="a";rs=0;hc=0;render()}
function setDefZoom(v){S.defZoom=Math.max(1,+v||2.65);mapZoom=S.defZoom;mapInited=false;save();render()}
function openTutorial(){isPaused=false;S.tut=0;save();render()}
function togglePause(){if(!S||!S.tut||dynastySummary)return;isPaused=!isPaused;render()}
function resumeGame(){if(!isPaused)return;isPaused=false;render()}
function goTitleScreen(){isPaused=false;dynastySummary=null;setFull(false);S.tut=0;save();render()}
function closeDynastyModal(){dynastySummary=null;render()}

const volRow=(k,t)=>`<div class="row"><div class="nm"><b>${t}</b></div><div class="px"><select aria-label="${t}" onchange="setVol('${k}',this.value)">${["Düşük","Orta","Yüksek"].map((n,i)=>`<option value="${i}"${(S[k]===undefined?1:S[k])===i?" selected":""}>${n}</option>`).join("")}</select></div></div>`;
function setVol(k,v){S[k]=+v;if(k==="sv")beep(600,.1);save();render()}
function setFx(v){S.fx=+v;save();render()}
function settingsTab(){
  const thL={auto:"Sistem",light:"Açık",dark:"Koyu"}[S.theme||"auto"];
  const dz=S.defZoom||2.65;
  const res=S.cvRes||0;
  return `
    <h3>Görünüm ve Ses</h3>
    <div class="row"><div class="nm"><b>Görünüm teması</b><small>Mevcut tema: ${thL}</small></div><button onclick="cycTheme()">Değiştir</button></div>
    <div class="row"><div class="nm"><b>Müzik</b><small>${S.mus?"Açık: ney ve saz tınılı ambiyans":"Kapalı"}</small></div><button onclick="S.mus=S.mus?0:1;musSync();save();render()">${S.mus?"Kapat":"Aç"}</button></div>
    ${S.mus?volRow("mv","Müzik ses düzeyi"):""}
    <div class="row"><div class="nm"><b>Ses efektleri</b><small>${S.snd===0?"Kapalı":"Açık"}</small></div><button onclick="S.snd=S.snd===0?1:0;if(S.snd)beep(600,.1);save();render()">${S.snd===0?"Aç":"Kapat"}</button></div>
    ${S.snd===0?"":volRow("sv","Efekt ses düzeyi")}
    <div class="row"><div class="nm"><b>Titreşim</b><small>${hapOn()?"Açık: alım satımda hafif titreşim":"Kapalı"}</small></div><button onclick="S.hap=hapOn()?0:1;if(S.hap)beep(600,.1);save();render()">${hapOn()?"Kapat":"Aç"}</button></div>
    <div class="row"><div class="nm"><b>Atmosfer efektleri</b><small>Gece-gündüz tonu; Tam seçeneği mevsim havasını (kar, yağmur) da ekler</small></div><div class="px"><select aria-label="Atmosfer efektleri" onchange="setFx(this.value)">${[[0,"Kapalı"],[2,"Gece-gündüz"],[1,"Tam"]].map(([v,n])=>`<option value="${v}"${(S.fx===0?0:S.fx===2?2:1)===v?" selected":""}>${n}</option>`).join("")}</select></div></div>
    <div class="row"><div class="nm"><b>Varsayılan harita yakınlaştırma</b><small>Harita açılışındaki odak düzeyi</small></div><div class="px"><select aria-label="Varsayılan harita yakınlaştırma" onchange="setDefZoom(this.value)">${[[1,"1.0x Genel"],[1.35,"1.35x Bölgesel"],[1.75,"1.75x Yakın"],[2.65,"2.65x Şehir (önerilen)"],[4,"4.0x Sokak"]].map(([v,t])=>`<option value="${v}"${dz===v?" selected":""}>${t}</option>`).join("")}</select></div></div>

    <h3>Oynanış ve Rehber</h3>
    <div class="row"><div class="nm"><b>Otomatik kervan kasa koruması</b><small>Kervanlar kasada en az ${res} altın bırakır</small></div><div class="px"><select aria-label="Kasa koruması" onchange="setCvRes(this.value)">${[0,500,1000,2000,3500].map(v=>`<option value="${v}"${v===res?" selected":""}>${v} altın</option>`).join("")}</select></div></div>
    <div class="row"><div class="nm"><b>Oyun rehberi</b><small>Başlangıç ipuçlarını ve kuralları tekrar görüntüle</small></div><button onclick="openTutorial()">Rehberi Aç</button></div>

    <h3>Kayıt Yedekleme</h3>
    <div class="row">
      <div class="nm"><b>Kayıt Dışa / İçe Aktar</b><small>Hanedan ilerlemeni .json dosyası olarak yedekle veya tekil çevrimdışı HTML dosyasını indir</small></div>
      <div class="bt" style="grid-column:1/3;flex-wrap:wrap">
        <button onclick="exportSave()">⬇️ Yedek İndir</button>
        <button onclick="document.getElementById('impFile').click()">⬆️ Yedek Yükle</button>
        <button onclick="copySaveCode()">📋 Kodu Kopyala</button>
        ${location.protocol!=="file:"?`<button onclick="exportHtml()">📄 HTML İndir</button>`:""}
      </div>
      <div class="bt" style="grid-column:1/3;margin-top:6px">
        <input id="saveCodeInp" type="text" placeholder="Kayıt kodunu buraya yapıştır..." style="flex:1;min-height:38px;padding:0 8px;border:1.5px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit;font-size:13px">
        <button onclick="loadSaveCode()">📥 Koddan Yükle</button>
        <input id="impFile" type="file" accept=".json,application/json" style="display:none" onchange="importSave(this)">
      </div>
    </div>

    <h3>Kayıt ve Tehlikeli Bölge</h3>
    <div class="card danger-card">
      <h4><span>💾 Yerel Kayıt Durumu</span><small>Nesil ${S.gen||1} • Gün ${day()}</small></h4>
      <div class="qdesc">${C.length} şehir, ${G.length} ticaret malı • Bulunulan şehir: <b>${C[S.at].n}</b> • Net varlık: <b>${Math.round(nw())} 🪙</b></div>
      <div class="qdesc" style="margin-top:6px">Oyunu sıfırladığında altın, tüm şehirler, hanlar, kervanlar, atölyeler ve nesil ilerlemen kalıcı olarak silinir.</div>
      <button class="rs" onclick="reset()">${rs?"⚠️ Emin misin? Sıfırlamak için tekrar dokun":"🗑️ Oyunu Sıfırla"}</button>
    </div>
    <p class="key" style="margin-top:22px">Kervan v45 • Tamamen çevrimdışı, veri toplamaz.<br>Simgeler: Lucide (ISC) ve Game-icons.net (CC BY 3.0 — Lorc, Delapouite ve katkıda bulunanlar). Yazı tipleri: Fira Sans ve Cardo (SIL OFL).</p>
   `;
}

function initTutForm(){
  const nmEl=$("#startName"),ctEl=$("#startCity");
  if(nmEl&&!nmEl.dataset.inited){nmEl.value=S.playerName||"";nmEl.dataset.inited="1";}
  if(ctEl&&!ctEl.options.length){
    const sorted=C.map((c,i)=>({i,n:c.n,st:(STATES[c.st]||{sn:c.st}).sn})).sort((a,b)=>a.n.localeCompare(b.n,"tr"));
    ctEl.innerHTML=sorted.map(o=>`<option value="${o.i}"${o.i===S.at?" selected":""}>${o.n} (${o.st})</option>`).join("");
  }
}
function tutOk(){
  const nmEl=$("#startName"),ctEl=$("#startCity");
  const nm=((nmEl&&nmEl.value.trim())||"Selçuklu Tüccarı").slice(0,40);
  S.playerName=nm;
  if(ctEl&&!S.trips&&!S.nSell&&!S.nBuy){
    const ci=+ctEl.value;
    if(!Number.isNaN(ci)&&C[ci]){
      S.at=ci;S.seen=S.seen||{};S.seen[ci+"-0"]=1;mapInited=false;
    }
  }
  S.tut=1;
  setLog("Hoş geldin "+nm+"! "+C[S.at].n+" şehrinden ticaret yolculuğun başlıyor.","good");
  save();render();
}
let AC=null;
const VOL=[.45,1,1.7];
const hapOn=()=>S.hap===undefined?S.snd!==0:S.hap!==0;
function beep(f,d){if(!S)return;if(hapOn()){try{if(navigator.vibrate)navigator.vibrate(f<=330?[30,40,30]:f>=600?18:10)}catch(e){}}if(S.snd===0)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=f;g.gain.setValueAtTime(.05*(VOL[S.sv]||1),AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.connect(g);g.connect(AC.destination);o.start();o.stop(AC.currentTime+d)}catch(e){}}

const HIC=[0,1,4,5,7,8,10,12],DOR=[0,2,3,5,7,9,10,12],ISF=[0,2,3,6,7,8,11,12];
let muT=null,muI=3,muC=0;
function muNote(f,dur,type,vol){vol*=(VOL[S&&S.mv]||1);
  const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain(),lp=AC.createBiquadFilter();
  o.type=type;o.frequency.value=f;lp.type="lowpass";lp.frequency.value=type==="triangle"?2200:1400;
  g.gain.setValueAtTime(.0001,t);
  if(type==="triangle"){g.gain.exponentialRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+dur)}
  else{g.gain.exponentialRampToValueAtTime(vol,t+.35);g.gain.setValueAtTime(vol,t+Math.max(.4,dur-.7));g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    const l=AC.createOscillator(),lg=AC.createGain();l.frequency.value=5;lg.gain.value=3;l.connect(lg);lg.connect(o.frequency);l.start(t);l.stop(t+dur+.05)}
  o.connect(lp);lp.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+dur+.1);
}
function muStep(){
  muT=null;if(!S||!S.mus)return;
  try{
    if(!document.hidden&&AC&&AC.state==="running"){
      const stNow=C[S.at].st;const sc=(stNow==="khwarazm"||stNow==="ilkhanate"||stNow==="mongol")?ISF:(MUSL.includes(stNow)?HIC:DOR);
      if(muC++%5===0){muNote(73.42,7,"sine",.03);muNote(110,7,"sine",.015)}
      muI=Math.max(0,Math.min(sc.length-1,muI+[-2,-1,-1,0,1,1,2][Math.floor(Math.random()*7)]));
      const f=146.83*Math.pow(2,sc[muI]/12)*(Math.random()<.25?2:1);
      if(Math.random()<.3)muNote(f,3.4,"sine",.04);else{muNote(f,1.5,"triangle",.05);if(Math.random()<.25)muNote(f*Math.pow(2,(sc[Math.max(0,muI-1)]-sc[muI])/12),1.2,"triangle",.04)}
    }
  }catch(e){}
  muT=setTimeout(muStep,1100+Math.random()*1700);
}
function musSync(){
  if(S&&S.mus){try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==="suspended")AC.resume()}catch(e){}if(!muT)muT=setTimeout(muStep,300)}
  else if(muT){clearTimeout(muT);muT=null}
}
document.addEventListener("pointerdown",()=>{if(S&&S.mus)musSync()});
const SK=[["Ticaret","Alış satış farkı %1 azalır"],["Yol bulma","Yolculuk %4 kısalır"],["Envanter yönetimi","Yük kapasitesi +3"]];
const lvl=()=>Math.floor(Math.sqrt((S.xp||0)/40))+1,sps=()=>lvl()-1-S.sk.reduce((a,b)=>a+b,0);
const xpPct=()=>{const l=lvl(),cur=40*(l-1)*(l-1),nxt=40*l*l;return Math.min(100,Math.max(0,((S.xp||0)-cur)/(nxt-cur)*100))};
function skUp(i){if(sps()<=0)setLog("Beceri puanın yok.","warn");else if(S.sk[i]>=6)setLog("Bu beceri tam.","warn");else{S.sk[i]++;if(i===2)S.cap+=3;setLog(SK[i][0]+" yükseldi.","good")}save();render()}
function skHtml(){return `<h3>Beceriler</h3><p class="key">Seviye ${lvl()}, beceri puanı: ${sps()}. Satıştan kâr ettikçe deneyim kazanırsın.</p><div class="key"><div class="pb sm"><i style="width:${xpPct()}%"></i></div></div>`+SK.map((s,i)=>`<div class="row"><div class="nm"><b>${s[0]}</b> ${S.sk[i]}/6<small>${s[1]}</small></div>${S.sk[i]<6?`<button onclick="skUp(${i})">+1</button>`:`<span class="px">Tam</span>`}</div>`).join("")}

const RIV=[
  {n:"Hacı Bedreddin",e:"🧔",c:"#2e7d32",tr:"Ahi esnafı: dengeli, her yöne gider",k:"bal",m:1},
  {n:"Lanfranco da Genova",e:"⚓",c:"#c0392b",tr:"Cenevizli: liman şehirleri ve lüks mallar",k:"sea",m:1.2},
  {n:"Yusuf el-Dımaşki",e:"🐫",c:"#8e5a2b",tr:"Şamlı kervancı: uzun doğu rotaları",k:"east",m:1.1},
  {n:"Sembat Orbelyan",e:"🕯️",c:"#6a3d9a",tr:"Ermeni tüccar: ihtiyatlı, kısa ve güvenli rotalar",k:"short",m:.95},
  {n:"Bartolomeo Zeno",e:"🦁",c:"#1f77b4",tr:"Venedikli: gözü pek, riskli ama kârlı seferler",k:"risk",m:1.25}
];
function npcPlan(n,t){
  const idx=Number.isFinite(+n.i)?Math.abs(Math.floor(+n.i))%RIV.length:0;
  n.i=idx;
  const R=RIV[idx]||RIV[0],a=typeof n.b==="number"&&n.b>=0&&n.b<C.length?n.b:rnd(C.length);
  const blocked=new Set((S.worldEv||[]).filter(e=>e.untilDay>=day()&&e.city!=null&&(e.kind==="siege"||e.kind==="blockade")).map(e=>e.city));
  let o=[...C.keys()].filter(i=>i!==a&&(R.k==="risk"||!blocked.has(i)));
  if(!o.length)o=[...C.keys()].filter(i=>i!==a);
  if(R.k==="sea"){const q=o.filter(i=>PORTS.includes(i));if(q.length)o=q}
  else if(R.k==="east"){const q=o.filter(i=>EAST_CITIES.includes(i));if(q.length)o=q}
  let b=o[rnd(o.length)],rt=findPath(a,b,false);
  if(R.k==="short")for(let q=0;q<3;q++){const b2=o[rnd(o.length)],r2=findPath(a,b2,false);if(r2.secs<rt.secs){b=b2;rt=r2}}
  const gs=R.k==="sea"?LUX_GOODS:G.map((_,i)=>i);let g=gs[0],bestSc=-1e9;
  gs.forEach(i=>{
    if(isAlcohol(i)&&(isMuslimCity(a)||isMuslimCity(b)))return;
    const sc=(((C[b]&&C[b].m&&C[b].m[i])||1)*(S.dr[b]?S.dr[b][i]:1))-(((C[a]&&C[a].m&&C[a].m[i])||1)*(S.dr[a]?S.dr[a][i]:1));
    if(sc>bestSc){bestSc=sc;g=i;}
  });
  n.a=a;n.b=b;n.g=g;n.path=rt.path;n.start=t;n.end=t+Math.max(15,rt.secs)*1450;
}
function npcStep(){
  S.riv=S.riv||[];
  while(S.riv.length<RIV.length)S.riv.push({w:Math.max(800,Math.round(nw()*(.6+Math.random()*.5))),ws:1,cv:1,bankrupt:0,lastGain:0});
  S.riv.forEach(rv=>{if(rv.ws==null)rv.ws=1;if(rv.cv==null)rv.cv=1;if(rv.bankrupt==null)rv.bankrupt=0;});
  while(S.npc.length<RIV.length){const n={i:S.npc.length,b:rnd(C.length)};npcPlan(n,Date.now());S.npc.push(n)}
  let k=0;
  S.npc=Array.isArray(S.npc)?S.npc.filter(n=>n&&typeof n==="object"):[];
  S.npc.forEach((n,ni)=>{
    const idx=Number.isFinite(+n.i)?Math.abs(Math.floor(+n.i))%RIV.length:(ni%RIV.length);
    n.i=idx;
    if(!(typeof n.a==="number"&&n.a>=0&&n.a<C.length&&typeof n.b==="number"&&n.b>=0&&n.b<C.length&&typeof n.g==="number"&&n.g>=0&&n.g<G.length&&Number.isFinite(n.end))){
      npcPlan(n,Date.now());
      return;
    }
    let i=0;
    while(n.end<=Date.now()&&i++<4){
      const e=n.end,d=S.dr,R=RIV[idx]||RIV[0],rv=S.riv[idx]||S.riv[0],me=nw();
      if(!R||!rv){npcPlan(n,Date.now());break;}
      if(rv.bankrupt){
        if(Math.random()<0.25){rv.bankrupt=0;rv.w=900;rv.cv=1;rv.ws=0;rv.lastGain=0;}
        npcPlan(n,e);continue;
      }
      const mu=(R.m||1)*(rv.w<me*.5?1.35:rv.w>me*1.8?.75:1);
      const qty=Math.min(12,2+rv.cv*2);
      const bm=(C[n.b]&&C[n.b].m&&C[n.b].m[n.g])||1,am=(C[n.a]&&C[n.a].m&&C[n.a].m[n.g])||1;
      const spread=Math.max(-0.25,(bm-am)*0.8);
      let gain=Math.round((45+rv.w*0.011*mu+rv.ws*24+spread*120*qty)*(0.8+Math.random()*0.4));
      if(R.k==="risk"&&Math.random()<.22)gain=-Math.round(rv.w*.09+120);
      if(worldEvFor(n.b).some(ev=>ev.kind==="siege"||ev.kind==="blockade"))gain=Math.round(gain*0.45-40);
      rv.w=Math.round(rv.w+gain);rv.lastGain=gain;
      if(rv.w<220){rv.bankrupt=1;rv.cv=0;rv.ws=0;if(!S.trip)setLog("📉 "+R.n+" hanedanı iflas etti!","warn");}
      else{
        if(rv.w>4500&&rv.cv<4&&Math.random()<0.18){rv.w-=900;rv.cv++;}
        if(rv.w>6500&&rv.ws<4&&Math.random()<0.14){rv.w-=1400;rv.ws++;}
      }
      if(S.stock&&S.stock[n.a]&&S.stock[n.a][n.g]>1)S.stock[n.a][n.g]=Math.max(1,S.stock[n.a][n.g]-Math.min(3,qty));
      if(S.stock&&S.stock[n.b])S.stock[n.b][n.g]=Math.min(cityMaxStock(n.b,n.g)+10,(S.stock[n.b][n.g]||0)+Math.min(3,qty));
      if(d[n.b])d[n.b][n.g]=Math.max(.62,d[n.b][n.g]-.05);
      if(d[n.a])d[n.a][n.g]=Math.min(1.42,d[n.a][n.g]+.03);
      if(S.ports&&S.ports[n.b]>=2&&PORTS_SET.has(n.b)&&!rv.bankrupt){S.gold+=35}
      if(n.b===S.at&&!S.trip&&!rv.bankrupt){setLog(R.e+" "+R.n+" pazara geldi: "+G[n.g][0]+" getirdi.","info");k=1}
      npcPlan(n,e);
    }
  });
  return k;
}
function rkCheck(){
  const y=yr();if(S.rkY==null||y<S.rkY){S.rkY=y;return 0}
  if(y===S.rkY)return 0;
  S.rkY=y;const me=nw(),rank=1+(S.riv||[]).filter(r=>r.w>me).length,rw=[0,500,200,100][rank]||0;
  if(rank===1)S.chief=(S.chief||0)+1;
  S.gold+=rw;
  setLog(rank===1?"👑 "+y+": Tüccar Loncası başkanı sensin! +"+rw+" altın.":"📊 "+y+" lonca sıralaman: "+rank+"/"+(RIV.length+1)+(rw?" (+"+rw+" altın)":""),rank===1?"good":"info");
  return 1;
}
function rivHtml(){
  S.riv=S.riv||[];
  const L=RIV.map((r,i)=>{const rv=S.riv[i]||{w:0,ws:0,cv:1,bankrupt:0};const st=rv.bankrupt?"İflas":(rv.lastGain>80?"Büyüyor":(rv.lastGain<0?"Daralıyor":"Dengeli"));return{n:r.n,e:r.e,c:r.c,d:`${r.tr} • ${rv.cv||0} kervan • ${rv.ws||0} atölye (${st})`,w:rv.w||0};}).concat([{n:"Sen",e:"⭐",c:"#e0a928",d:`${curEmpireTier().title} • ${S.cv.length} kervan • ${S.ws.length} atölye`,w:nw(),me:1}]).sort((a,b)=>b.w-a.w);
  return `<h3>Rakip Tüccarlar ve Ticaret Hanedanları</h3><p class="key">Rakipler gerçek pazar stoğundan alıp satar, kervan ve atölye kurar, kâr edemezse iflas edebilir. Yılbaşında ilk 3 sıra ödül alır.</p>`+L.map((x,i)=>`<div class="row ach"><div class="nm"><i class="st-dot" style="background:${x.c}"></i> ${["🥇","🥈","🥉"][i]||(i+1)+"."} ${x.e} <b>${x.n}</b>${x.me?" (sen)":""}<small>${x.d}</small></div><div class="px">${x.w.toLocaleString("tr-TR")}<small>altın</small></div></div>`).join("");
}

const WS=[
  {n:"Halı atölyesi",e:"🧶",g:0,t:25,c:1500,in:[59,3,2],bn:"Halı (Yün→Halı)"},
  {n:"İpek dokuma",e:"🧵",g:1,t:36,c:2500,in:[68,2,2],bn:"İpek (İplik→İpek)"},
  {n:"Tuzla",e:"🧂",g:4,t:12,c:700},
  {n:"Çini atölyesi",e:"🏺",g:10,t:46,c:3200,in:[84,2,1],bn:"Çini (Çömlek→Çini)"},
  {n:"Zeytinyağı işliği",e:"🌿",g:14,t:22,c:1200,in:[53,3,2],bn:"Yağ (Zeytin→Zeytinyağı)"},
  {n:"Sof tezgahı",e:"🧣",g:16,t:28,c:1800,in:[59,3,2],bn:"Sof (Yün→Sof)"},
  {n:"Şaraphane",e:"🍷",g:20,t:30,c:2200,in:[9,3,2],bn:"Şaraphane (Üzüm→Şarap)"},
  {n:"Çini fırını (odunla)",e:"🔥",g:10,t:42,c:3000,in:[3,3,1],bn:"Çini fırını (Kereste→Çini)"},
  {n:"Demirci ocağı",e:"⚒️",g:70,t:24,c:1400,in:[24,2,2],bn:"Demirci (Demir→Alet)"},
  {n:"Gümüş madeni",e:"🥈",g:23,t:55,c:3600},
  {n:"Altın ocağı",e:"💰",g:22,t:75,c:5500},
  {n:"Kraliyet darphanesi",e:"👑",g:22,t:48,c:4200,in:[23,2,1],bn:"Darphane (Gümüş→Altın)"},
  {n:"Tunç dökümhanesi",e:"⚱️",g:8,t:28,c:2600,in:[25,2,3],bn:"Tunç (Kalay→Bakır)"},
  {n:"Yünlü dokuma",e:"👘",g:63,t:22,c:1300,in:[59,2,2],bn:"Dokuma (Yün→Kumaş)"},
  {n:"Katran & ahşap işliği",e:"🛢️",g:82,t:20,c:1050,in:[3,2,2],bn:"Ahşap (Kereste→Katran)"},
  {n:"Pekmez imalathanesi",e:"🍮",g:56,t:20,c:1150,in:[9,2,3],bn:"Pekmez (Üzüm→Pekmez)"},
  {n:"Bakırcı atölyesi",e:"🍳",g:71,t:26,c:1600,in:[8,2,2],bn:"Bakırcı (Bakır→Kaplar)"},
  {n:"İplik eğirme",e:"🪡",g:68,t:18,c:950,in:[59,2,3],bn:"İplik (Yün→İplik)"},
  {n:"Pamuklu dokuma",e:"👕",g:64,t:21,c:1250,in:[44,2,2],bn:"Pamuklu (Pamuk→Kumaş)"},
  {n:"Debbağhane",e:"🥾",g:60,t:24,c:1350,in:[7,2,2],bn:"Debbağ (Deri→İşlenmiş)"}
];
const wsCap=w=>Math.round(30*cityProdCap(w.c));
const wsSupplyMod=w=>{const T=WS[w.k];if(!T||!T.in||!S.stock||!S.stock[w.c])return 1;const ig=T.in[0],r=(S.stock[w.c][ig]||0)/Math.max(1,cityMaxStock(w.c,ig));return r>=0.6?1.15:r<0.2?0.85:1;};
const wsOpexPerSec=w=>w.w*0.09;
const wsRate=w=>w.w/WS[w.k].t*cityProdCap(w.c)*wsSupplyMod(w)*(w.k===0&&S.ws.some(x=>x.k===1||x.k===13)?1.3:1)*(1+ctWs(w.c));
function wsTick(){const n=Date.now();S.ws.forEach(w=>{
  const dt=Math.min(30,(n-w.at)/1000),T=WS[w.k],cap=wsCap(w);w.at=n;
  if(dt<=0)return;
  const opex=wsOpexPerSec(w)*dt;
  if(T.in){
    const[,inN,outN]=T.in,p=Math.max(0,Math.min(wsRate(w)*dt,(w.in||0)/inN*outN,cap-w.s));
    if(p>0&&S.gold>=1){w.opexAcc=(w.opexAcc||0)+opex;const pay=Math.min(S.gold,Math.floor(w.opexAcc));if(pay>0){S.gold-=pay;w.opexAcc-=pay;w.opex=(w.opex||0)+pay;}const uc=inN/outN*(w.ia||0);w.u=((w.u||0)*w.s+uc*p)/(w.s+p);w.in=(w.in||0)-p/outN*inN;w.s+=p}
  }else if(w.s<cap&&S.gold>=1){
    const p=Math.min(cap-w.s,wsRate(w)*dt);
    if(p>0){w.opexAcc=(w.opexAcc||0)+opex;const pay=Math.min(S.gold,Math.floor(w.opexAcc));if(pay>0){S.gold-=pay;w.opexAcc-=pay;w.opex=(w.opex||0)+pay;}w.s+=p;}
  }
})}
function wsSellLocal(i){
  const w=S.ws[i];if(!w||S.trip||S.at!==w.c){setLog(C[w?.c||0].n+" şehrinde olmalısın.","warn");return;}
  const T=WS[w.k],qty=Math.floor(w.s);if(qty<=0){setLog("Pazara sunulacak stok yok.","warn");return;}
  ensureStock();
  const unitP=sp(w.c,T.g),rawFee=T.in?0:Math.round(G[T.g][2]*0.4),net=Math.max(0,qty*(unitP-rawFee));
  if(net<=0){setLog("Bu şehirde satış kârlı değil; yükleyip başka şehre götür.","warn");return;}
  const costBasis=T.in?(w.u||0):rawFee;
  S.gold+=net;S.profit=(S.profit||0)+Math.round(qty*(unitP-costBasis));w.s-=qty;
  S.stock[w.c][T.g]=Math.min(cityMaxStock(w.c,T.g)+18,(S.stock[w.c][T.g]||0)+qty);
  S.dr[w.c][T.g]=Math.max(0.58,(S.dr[w.c][T.g]||1)-0.02*qty);
  S.nWs=(S.nWs||0)+1;if(T.in)S.chainN=(S.chainN||0)+qty;
  setLog(qty+" "+G[T.g][0]+" yerel pazara sunuldu: +"+net+" altın.","good");beep(520,.08);save();render();
}
function wsBuild(k){
  const T=WS[k];if(S.trip)return;
  if(S.ws.length>=6)setLog("En fazla 6 atölyen olabilir.","warn");
  else if(isAlcohol(T.g)&&isMuslimCity(S.at)){setLog("Müslüman ülkelerde Şaraphane kurulamaz.","bad");beep(260,.15);return;}
  else if(S.ws.some(x=>x.k===k&&x.c===S.at))setLog("Bu şehirde bu atölye zaten var.","warn");
  else if(S.gold<T.c)setLog("Yetersiz altın: "+T.c+" gerekiyor.","warn");
  else{S.gold-=T.c;S.ws.push({k,c:S.at,w:1,s:0,at:Date.now(),in:0,ia:0,u:0});setLog(T.n+" kuruldu: "+C[S.at].n+".","good");beep(580,.1)}
  save();render();
}
function wsHire(i){const w=S.ws[i];if(w.w>=5)S.log="En fazla 5 işçi.";else if(S.gold<300)S.log="İşçi için 300 altın gerekiyor.";else{S.gold-=300;w.w++;S.log="İşçi alındı."}save();render()}
function wsTake(i){
  const w=S.ws[i],T=WS[w.k],g=T.g,u=T.in?(w.u||0):G[g][2]*.4;
  if(S.trip||S.at!==w.c)setLog(C[w.c].n+" şehrinde olmalısın.","warn");
  else{
    const n=Math.min(Math.floor(w.s),effectiveCap()-L(),T.in?Infinity:Math.floor(S.gold/u));
    if(n<=0)setLog(T.in?"Stok ya da yer yok.":"Stok, yer ya da hammadde parası yetmiyor.","warn");
    else{const o=S.inv[g];if(!T.in)S.gold-=Math.round(n*u);S.avg[g]=(S.avg[g]*o+u*n)/(o+n);S.inv[g]=o+n;w.s-=n;S.nWs=(S.nWs||0)+1;if(T.in)S.chainN=(S.chainN||0)+n;setLog(n+" "+G[g][0]+" atölyeden alındı"+(T.in?" (mamul, ek ücret yok)":"")+".","good");beep(480,.08)}
  }
  save();render();
}
function wsLoad(i){
  const w=S.ws[i],T=WS[w.k];if(!T.in)return;const ig=T.in[0];
  if(S.trip||S.at!==w.c)setLog(C[w.c].n+" şehrinde olmalısın.","warn");
  else{
    const n=Math.min(S.inv[ig],60-Math.floor(w.in||0));
    if(n<=0)setLog(S.inv[ig]?"Atölyenin deposu dolu.":"Yanında "+G[ig][0]+" yok.","warn");
    else{w.ia=((w.ia||0)*(w.in||0)+S.avg[ig]*n)/((w.in||0)+n);w.in=(w.in||0)+n;S.inv[ig]-=n;if(!S.inv[ig])S.avg[ig]=0;setLog(n+" "+G[ig][0]+" atölyeye yüklendi.","good");beep(500,.08)}
  }
  save();render();
}

const best=i=>{let b=null;C.forEach((c,j)=>{const s=(S.seen||{})[j+"-"+i];if(j!==S.at&&s&&(!b||s.p>b.p))b={j,p:s.p,t:s.t}});return b?`, en iyi: ${C[b.j].n} ${b.p} (${Math.max(1,Math.round((Date.now()-b.t)/60000))} dk)`:""};
const recAt=c=>G.forEach((g,i)=>{
  const k=c+"-"+i,o=S.seen[k],p=sp(c,i),d=day(),h=(o&&Array.isArray(o.hist))?o.hist:[];
  if(h.length&&h[h.length-1].d===d)h[h.length-1].p=p;else h.push({d,p});
  while(h.length>10)h.shift();
  S.seen[k]={p,b:pr(c,i),t:Date.now(),hist:h};
});
function toast(msg,type){
  const box=document.getElementById("toasts");if(!box||!msg)return;
  while(box.children.length>=2)box.firstChild.remove();
  const d=document.createElement("div");d.className="toast "+(type||"info");d.textContent=msg;box.appendChild(d);
  setTimeout(()=>{d.classList.add("out");setTimeout(()=>d.remove(),320)},2800);
}
function setLog(msg,type){S.log=msg;toast(msg,type)}
function sparkSvg(c,g,w,h,x,y){
  const e=(S.seen||{})[c+"-"+g],a=e&&e.hist;
  if(!a||a.length<2)return"";
  w=w||44;h=h||16;
  const ps=a.map(v=>v.p),mn=Math.min(...ps),mx=Math.max(...ps),rg=Math.max(1,mx-mn);
  const pts=ps.map((p,i)=>(1+i*(w-2)/(ps.length-1)).toFixed(1)+","+(h-1.5-(p-mn)/rg*(h-3)).toFixed(1)).join(" ");
  const pos=(x!==undefined)?` x="${x.toFixed(1)}" y="${y.toFixed(1)}"`:"";
  return `<svg class="spk ${ps[ps.length-1]>=ps[0]?"up":"dn"}"${pos} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" onclick="event.stopPropagation();showHist(${c},${g})" role="img" aria-label="Fiyat geçmişi"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function showHist(c,g){
  const e=(S.seen||{})[c+"-"+g],a=e&&e.hist;if(!a||!a.length)return;
  const ps=a.map(v=>v.p);
  toast(C[c].n+" • "+G[g][0]+" satış fiyatı (son "+ps.length+" gün): en düşük "+Math.min(...ps)+", en yüksek "+Math.max(...ps)+", ort. "+Math.round(ps.reduce((x,y)=>x+y,0)/ps.length),"info");
}
const rec=()=>recAt(S.at);

function rumor(){
  if(S.rm&&S.rm.d<=day()){if(Math.random()<.7)S.ev.push({c:S.rm.c,g:S.rm.g,m:S.rm.up?1.4:.7,until:day()+2+rnd(3)});S.rm=null}
  if(!S.rm&&Math.random()<.5)S.rm={c:rnd(C.length),g:rnd(G.length),up:Math.random()<.5,d:day()+1};
}
function orders(){const l=[],u=new Set();while(l.length<3){const g=rnd(G.length);if(u.has(g))continue;u.add(g);const n=Math.max(2,Math.round(340/G[g][2]));l.push({g,n,r:Math.round(G[g][2]*n*1.75),done:0})}S.od={d:day(),l}}
function weekly(){const g=rnd(G.length),n=Math.max(3,Math.round(680/G[g][2]));S.wk={d:day(),c:rnd(C.length),g,n,r:Math.round(G[g][2]*n*2.5),done:0}}
function take(g,n,r){S.inv[g]-=n;if(!S.inv[g])S.avg[g]=0;S.gold+=r}
function fill(i){const o=S.od.l[i];if(o.done||S.inv[o.g]<o.n)setLog("Yeterli malın yok.","warn");else{take(o.g,o.n,o.r);o.done=1;S.rep=(S.rep||0)+3;beep(680,.15);setLog("Sipariş teslim edildi: +"+o.r+" altın.","good")}save();render()}
function wkDo(){const w=S.wk;if(S.trip||S.at!==w.c||S.inv[w.g]<w.n)setLog("Malı al ve "+C[w.c].n+" pazarına var.","warn");else{take(w.g,w.n,w.r);w.done=1;S.rep=(S.rep||0)+8;beep(720,.2);setLog("Haftalık sefer tamam: +"+w.r+" altın.","good")}save();render()}

function loncaTab(){
  let h=qHtml()+`<h3>Tüccar Loncası Kontratları</h3><p class="key">Lonca kontratlarını tamamladıkça kalıcı ticaret avantajları kazanırsın.</p>`;
  GUILD_Q.forEach(q=>{
    const done=hasPerk(q.id),cur=Math.min(q.goal,gqVal(q)),pct=Math.round(cur/q.goal*100);
    h+=`<div class="card ${done?"tq-b":(cur>=q.goal?"gold-b":"")}">
      <h4><span>${done?"✅":"⚖️"} ${q.t}</span><small>${cur}/${q.goal}</small></h4>
      <div class="qdesc">${q.d}<br><b>Ödül:</b> ${q.rGold} altın, +${q.rRep} itibar, <b>${q.perk}</b></div>
      <div class="pb sm"><i style="width:${pct}%"></i></div>
      ${done?"":(cur>=q.goal?`<button style="width:100%;margin-top:8px;background:var(--gold);color:#fff;border-color:var(--gold);font-weight:700" onclick="claimQuest('${q.id}')">Ödülü Al (+${q.rGold} 🪙)</button>`:"")}
    </div>`;
  });
  const w=S.wk;
  if(w){
    h+=`<h3>Haftalık Lonca Seferi</h3><div class="card ${w.done?"tq-b":"gold-b"}"><h4><span>🚩 ${C[w.c].n} Seferi</span><small>${w.done?"Tamamlandı ✓":`Ödül ${w.r} 🪙`}</small></h4><div class="qdesc">${C[w.c].n} pazarına ${w.n} adet ${G[w.g][1]} ${G[w.g][0]} teslim et. Elinde: ${S.inv[w.g]}</div>${!w.done&&S.at===w.c&&!S.trip?`<button style="width:100%" onclick="wkDo()">Seferi Teslim Et</button>`:""}</div>`;
  }
  const o=S.od;
  if(o){
    h+=`<h3>Günlük Lonca Siparişleri</h3><p class="key">Siparişler ${Math.max(0,5-(day()-o.d))} gün sonra yenilenir.</p>`;
    h+=o.l.map((x,i)=>`<div class="row"><div class="nm">${G[x.g][1]} <b>${x.n} ${G[x.g][0]}</b><small>Ödül ${x.r} altın, elinde ${S.inv[x.g]}</small></div>${x.done?`<span class="px">Teslim edildi</span>`:`<button onclick="fill(${i})">Teslim et</button>`}</div>`).join("");
  }
  return h;
}

const localKey=t=>t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0");
function loginBonus(){const t=new Date(),k=localKey(t);if(S.lg===k)return;const y=localKey(new Date(t-864e5));S.stk=S.lg===y?Math.min(7,(S.stk||0)+1):1;S.lg=k;const g=100+50*S.stk;S.gold+=g;S.log="Günlük hediye: "+g+" altın, "+S.stk+". gün üst üste.";save()}
function dl(k,i){const c=k==="fm"?2500:1200,n=k==="fm"?2:1;
  if(rl()<n)setLog("İtibarın yetmiyor: en az "+RN[n]+" olmalısın.","warn");
  else if(S.gold<c)setLog("Yetersiz altın: "+c+" gerekiyor.","warn");
  else{S.gold-=c;if(k==="fm"){S.fm=1;setLog("Sultan fermanı alındı.","good")}else{S.tr[i]=1;setLog(TR[i].n+" ile anlaşma imzalandı.","good")}beep(620,.14)}
  save();render();
}

const TY=[{n:"Katır",e:"🐴",cap:8,sp:1,pr:600},{n:"Deve",e:"🐪",cap:20,sp:1.2,pr:1800},{n:"Büyük Kervan",e:"🐫",cap:35,sp:1.35,pr:3200}];
let hA=0,hB=3;
const opts=s=>C.map((c,i)=>`<option value="${i}"${i===s?" selected":""}>${c.n}</option>`).join("");
function plan(c,t){
  if(!(typeof c.a==="number"&&c.a>=0&&c.a<C.length))c.a=0;
  if(!(typeof c.b==="number"&&c.b>=0&&c.b<C.length))c.b=Math.min(1,C.length-1);
  if(!(typeof c.at==="number"&&c.at>=0&&c.at<C.length))c.at=c.a;
  const x=c.at,y=c.at===c.a?c.b:c.a,T=TY[c.y]||TY[0],res=S.cvRes||0,rt=findPath(x,y,false);
  c.path=rt.path;
  if(c.paused){c.cargo=[-1,0];c.cost=0;c.to=y;c.start=t;c.end=t+10000;return}
  let best=-1,bm=0;
  const stg=c.strat||0;
  G.forEach((g,i)=>{
    if(stg===1&&!g[3])return;
    const m=g[2]*(((C[y]&&C[y].m&&C[y].m[i])||1)*CF.spread-((C[x]&&C[x].m&&C[x].m[i])||1));
    if(m>bm){bm=m;best=i}
  });
  if(best<0&&stg===1){G.forEach((g,i)=>{const m=g[2]*(((C[y]&&C[y].m&&C[y].m[i])||1)*CF.spread-((C[x]&&C[x].m&&C[x].m[i])||1));if(m>bm){bm=m;best=i}});}
  c.cargo=[best,0];c.cost=0;
  if(best>=0){const d=S.dr[x];let n=0;const capMax=T.cap+(c.upCap?5:0);while(n<capMax&&S.gold-res>=pr(x,best)){const p=pr(x,best);S.gold-=p;c.cost+=p;n++;d[best]=Math.min(1.35,d[best]+CF.impact)}c.cargo[1]=n}
  c.to=y;c.start=t;c.end=t+Math.max(8,rt.secs)*T.sp*1000;
}
function arrive(c){
  if(c.paused)return;
  if(!(typeof c.at==="number"&&c.at>=0&&c.at<C.length))c.at=0;
  const y=(typeof c.to==="number"&&c.to>=0&&c.to<C.length)?c.to:c.at,rt=findPath(c.at,y,false);let r=0;
  const rk=c.upEsc?rt.risk*.5:rt.risk;if(c.cargo[1]>0&&Math.random()<rk){const o=c.cargo[1],l=Math.ceil(o*(.3+Math.random()*.3));c.cargo[1]=o-l;if(S.ins)S.gold+=Math.round(c.cost/o*l/2);setLog("Haydutlar bir kervanı bastı: "+l+" "+G[c.cargo[0]][0]+" kayıp.","bad")}
  const[g,n]=c.cargo;
  if(g>=0&&n>0){const d=S.dr[y];for(let k=0;k<n;k++){const p=sp(y,g);S.vol[y]=(S.vol[y]||0)+1;S.rep=(S.rep||0)+.05;S.gold+=p;r+=p;d[g]=Math.max(.7,d[g]-CF.impact)}}
  const f=r-c.cost;if(S.loan&&S.loan.t==="mud"&&f>0){const sh=Math.min(S.loan.a,Math.round(f*.3));S.gold-=sh;S.loan.a-=sh;if(S.loan.a<=0){S.loan=null;S.loanPaid=(S.loanPaid||0)+1}}c.earned+=f;S.profit+=f;S.xp=(S.xp||0)+Math.max(0,f)*.05;c.runs++;S.nCv=(S.nCv||0)+1;c.at=y;
}
function cvStep(){let k=0;S.cv.forEach(c=>{let i=0;while(c.end<=Date.now()&&i++<30){const e=c.end;arrive(c);plan(c,e);k=1}});return k}
function cvStrat(i){const c=S.cv[i];if(!c)return;c.strat=((c.strat||0)+1)%3;S.log='Kervan stratejisi: '+['Dengeli','Nadir/Emtia','Güvenli'][c.strat];save();render()}
function cvUp(i,kind){
  const c=S.cv[i];if(!c)return;
  const cost=kind==="cap"?600:800;
  if(kind==="cap"&&c.upCap)return;
  if(kind==="esc"&&c.upEsc)return;
  if(S.gold<cost){setLog("Yükseltme için "+cost+" altın gerekiyor.","warn");save();render();return}
  S.gold-=cost;
  if(kind==="cap"){c.upCap=1;setLog("Kervana yük arabası eklendi (+5 kapasite).","good")}
  else{c.upEsc=1;setLog("Kervana silahlı eskort eklendi (risk %50 azaldı).","good")}
  beep(580,.1);save();render();
}
function cvToggleAll(){
  if(!S.cv.length)return;
  const anyRun=S.cv.some(c=>!c.paused);
  S.cv.forEach(c=>{c.paused=anyRun?1:0;if(!c.paused)plan(c,Date.now())});
  setLog(anyRun?"Tüm kervanlar beklemeye alındı.":"Tüm kervanlar tekrar yola çıktı.","info");
  save();render();
}
function wsTakeAll(){
  if(S.trip)return;
  let took=0;
  S.ws.forEach((w,i)=>{
    if(w.c!==S.at)return;
    const T=WS[w.k],g=T.g,u=T.in?(w.u||0):G[g][2]*.4;
    const n=Math.min(Math.floor(w.s),totalCap()-L(),T.in?Infinity:Math.floor(S.gold/u));
    if(n>0){
      const o=S.inv[g];if(!T.in)S.gold-=Math.round(n*u);
      S.avg[g]=(S.avg[g]*o+u*n)/(o+n);S.inv[g]=o+n;w.s-=n;
      S.nWs=(S.nWs||0)+1;if(T.in)S.chainN=(S.chainN||0)+n;
      took+=n;
    }
  });
  if(took>0){beep(520,.1);setLog("Bu şehirdeki atölyelerden toplam "+took+" mal alındı.","good")}
  else setLog("Bu şehirde alınacak stok veya yük yerin yok.","warn");
  save();render();
}
function cvToggle(i){const c=S.cv[i];c.paused=c.paused?0:1;if(!c.paused)plan(c,Date.now());S.log=c.paused?"Kervan beklemeye alındı.":"Kervan tekrar yola çıktı.";save();render()}
let ren=-1;
function cvName(i,v){const c=S.cv[i];if(!c)return;v=String(v||"").trim().slice(0,22);if(v)c.name=v;else delete c.name;ren=-1;save();render()}
function cvShow(i){const c=S.cv[i];if(!c)return;sel=null;selRoad=null;tab="t";render();try{MapEng.flyTo(...XY(c.at),Math.max(mapZoom,3.2),420)}catch(e){}}
function cvSell(i){const c=S.cv[i],ref=Math.round((TY[c.y]||TY[0]).pr*.5);S.gold+=ref;S.cv.splice(i,1);setLog((TY[c.y]||TY[0]).n+" kervanı "+ref+" altına devredildi.","info");save();render()}
function setCvRes(v){S.cvRes=Math.max(0,+v||0);save();render()}
function hire(y){const T=TY[y];
  if(hA===hB)setLog("Başlangıç ve varış şehri farklı olmalı.","warn");
  else if(S.cv.length>=6)setLog("En fazla 6 kervanın olabilir.","warn");
  else if(S.gold<T.pr)setLog("Yetersiz altın: "+T.n+" "+T.pr+" altın.","warn");
  else{S.gold-=T.pr;const c={y,a:hA,b:hB,at:hA,to:0,start:0,end:0,path:[hA],cargo:[-1,0],cost:0,earned:0,runs:0,paused:0};plan(c,Date.now());S.cv.push(c);setLog(T.n+" kervanı yola çıktı.","good");beep(520,.1)}
  save();render();
}
function cvTab(){
  const sw=`<div class="filter-bar" style="margin-bottom:8px"><button class="${cvSub==="land"?"on":""}" onclick="setCvSub('land')">🐪 Kara Kervanları (${(S.cv||[]).length}/6)</button><button class="${cvSub==="sea"?"on":""}" onclick="setCvSub('sea')">⛵ Deniz Filosu &amp; Tersane (${(S.fleet||[]).length}/${FLEET_MAX})</button></div>`;
  if(cvSub==="sea")return sw+fleetTab();
  const res=S.cvRes||0;
  let h=`<p class="key">Kervanlar kara ve deniz ağını takip ederek kendiliğinden ticaret yapar. Kasa koruması Ayarlar'dan da değiştirilebilir.</p>`;
  h+=`${S.cv.length>1?`<div class="row"><div class="nm"><b>Toplu Kervan Kontrolü</b><small>${S.cv.filter(c=>!c.paused).length}/${S.cv.length} kervan aktif</small></div><button onclick="cvToggleAll()">${S.cv.some(c=>!c.paused)?"⏸️ Tümünü Duraklat":"▶️ Tümünü Başlat"}</button></div>`:""}
  <div class="row"><div class="nm"><b>Kasa koruması</b><small>Kervanlar kasada en az ${res} altın bırakır</small></div><div class="px"><select aria-label="Kasa koruması" onchange="setCvRes(this.value)">${[0,500,1000,2000,3500].map(v=>`<option value="${v}"${v===res?" selected":""}>${v} altın</option>`).join("")}</select></div></div>`;
  S.cv.forEach((c,i)=>{const T=TY[c.y]||TY[0],[g,n]=c.cargo;
    h+=`<div class="row"><div class="nm">${T.e} ${ren===i?`<input class="cv-nm" maxlength="22" value="${escapeHtml(c.name||"")}" placeholder="${T.n}" onchange="cvName(${i},this.value)" onblur="cvName(${i},this.value)" aria-label="Kervan adı">`:`<b>${escapeHtml(c.name||T.n)}</b><button class="cv-ed" onclick="ren=${i};render()" aria-label="Adlandır">✎</button><button class="cv-ed" onclick="cvShow(${i})" aria-label="Haritada göster">📍</button>`} ${C[c.a].n} – ${C[c.b].n}<small>${c.paused?"Beklemede":(n?n+" "+G[g][0]+" taşıyor":"boş gidiyor")+", varış: "+C[c.to].n+", kalan <span data-end=\""+c.end+"\"></span>"}</small></div><div class="px"><span>Kazanç</span><span>${Math.round(c.earned)}</span><small style="font-size:11px;color:var(--mut)">${c.runs>0?("Ort. "+Math.round(c.earned/c.runs)+"/sefer"):"İlk sefer"}</small></div><div class="bt cvb"><button onclick="cvStrat(${i})">Strateji: ${["Dengeli","Nadir/Emtia","Güvenli"][c.strat||0]}</button>${c.upCap?"":`<button onclick="cvUp(${i},'cap')">+5 Yük (600)</button>`}${c.upEsc?"":`<button onclick="cvUp(${i},'esc')">🛡️ Eskort (800)</button>`}<button onclick="cvToggle(${i})">${c.paused?"Devam et":"Duraklat"}</button><button onclick="cvSell(${i})">Sat (+${Math.round(T.pr*.5)})</button></div></div>`});
  h+=`<div class="row"><div class="nm">Yeni kervan<small>Hattı seç (${S.cv.length}/6)</small></div><div class="px"><select aria-label="Başlangıç" onchange="hA=+this.value">${opts(hA)}</select> <select aria-label="Varış" onchange="hB=+this.value">${opts(hB)}</select></div><div class="bt">${TY.map((t,i)=>`<button onclick="hire(${i})">${t.e} ${t.n} ${t.pr}</button>`).join("")}</div></div>`;
  return sw+h;
}

const warAt=c=>WARS.find(w=>{const y=yr();return y>=w.y1&&y<=w.y2&&(C[c].st===w.a||C[c].st===w.b)});
const WARG=["Buğday","Tuz","Demir","Deri","Koyun"];
const evm=(c,g)=>(S.ev||[]).filter(e=>e.c===c&&e.g===g&&e.until>=day()).reduce((a,e)=>a*e.m,1)*(warAt(c)&&WARG.includes(G[g][0])?1.25:1);
function newDay(){
  S.ev=(S.ev||[]).filter(e=>e.until>=day());rumor();loanDay();tefDay();
  const iqInc=iqtaDayIncome();if(iqInc>0){S.gold+=iqInc;setLog("📜 İkta öşür geliri: +"+iqInc.toLocaleString("tr-TR")+" altın.","good")}
  const ptInc=portDayIncome();if(ptInc>0){S.gold+=ptInc;setLog("⚓ Liman harç geliri: +"+ptInc.toLocaleString("tr-TR")+" altın.","good")}
  const flUpk=fleetDayUpkeep();if(flUpk>0){const paid=Math.min(S.gold,flUpk);S.gold-=paid;if(paid<flUpk)setLog("⛵ Filo tayfa maaşı ödenemedi (-"+flUpk+" 🪙).","warn")}
  let prInc=0;(S.props||[]).forEach(p=>{const r=propRentInfo(p).rent;p.earned=(p.earned||0)+r;prInc+=r});
  if(prInc>0){S.gold+=prInc;setLog("🏪 Mülk kira geliri: +"+prInc.toLocaleString("tr-TR")+" altın.","good")}
  const whUpk=whDayUpkeep();if(whUpk>0)S.gold=Math.max(0,S.gold-whUpk);
  const zy=yr();if(S.zakatYr==null||zy<S.zakatYr)S.zakatYr=zy;
  if(S.propYr==null||zy<S.propYr)S.propYr=zy;
  if(zy>S.propYr&&(S.props||[]).length){
    S.propYr=zy;
    const upk=(S.props||[]).reduce((a,p)=>a+((PROPERTY_TYPES[p.k]||PROPERTY_TYPES[0]).annualUpkeep),0);
    const paid=Math.min(S.gold,upk);S.gold-=paid;
    if(upk>0)setLog("🔧 Yıllık mülk bakım ve onarım masrafı: -"+paid.toLocaleString("tr-TR")+" altın.","info");
  }
  if(zy>S.zakatYr){
    S.zakatYr=zy;
    const invVal=S.inv.reduce((a,n,i)=>a+n*sp(S.at,i),0);
    const nisab=S.gold+invVal;
    if(nisab>=1000){
      const zk=Math.min(S.gold,Math.max(25,Math.round(nisab*0.025)));
      if(zk>0){
        S.gold-=zk;S.zakatTot=(S.zakatTot||0)+zk;S.rep=(S.rep||0)+2;
        setLog("🕌 "+zy+" yılı Zekâtı (%2,5) ödendi: -"+zk.toLocaleString("tr-TR")+" altın (Ahi itibarı +2).","info");
      }
    }
  }
  if(S.fair&&S.fair.until<day())S.fair=null;
  if(!S.deal||S.deal.d!==day()){if(Math.random()<.35)genDeal();else S.deal=null;}
  if(!S.fair&&Math.random()<.28){const fc=FAIR_HUBS[rnd(FAIR_HUBS.length)];S.fair={c:fc,until:day()+2};setLog("🎪 "+C[fc].n+" şehrinde Büyük Panayır kuruldu! 3 gün boyunca gümrük yarıya iner ve satışlar +%8 artar.","good");}
  if(yr()>=1243&&!S.mg){S.mg=1;S.cv.forEach(c=>{c.cargo[1]=Math.floor(c.cargo[1]/2)});setLog("Kösedağ, 1243: Moğollar Selçuklu ordusunu yendi. Gümrük ve yol riski arttı, kervanların yükü yarıya indi.","bad")}
  if(Math.random()<.15){S.wx={m:1.3,until:day()+1+rnd(2)};setLog("Kar ve fırtına: yolculuklar %30 uzayacak.","warn")}
  if(Math.random()<.45){const c=rnd(C.length);let g=rnd(G.length);if(isAlcohol(g)&&isMuslimCity(c))g=rnd(20);const up=Math.random()<.5;S.ev.push({c,g,m:up?1.4:.7,until:day()+2+rnd(3)});setLog(C[c].n+": "+G[g][0]+(up?" kıtlığı, fiyatlar yükseldi.":" bolluğu, fiyatlar düştü."),"info")}
  else if(Math.random()<.32){
    const c=rnd(C.length),kind=rnd(4);
    if(kind===0){[5,49,50,51,52].forEach(gi=>gi<G.length&&S.ev.push({c,g:gi,m:1.35,until:day()+3}));setLog("☀️ "+C[c].n+" çevresinde kuraklık: tahıl ve bakliyat fiyatları yükseldi.","warn")}
    else if(kind===1){[5,49,50,51,52,9].forEach(gi=>gi<G.length&&S.ev.push({c,g:gi,m:0.74,until:day()+3}));setLog("🌾 "+C[c].n+" ovasında bol hasat: tahıl ve tarım ürünleri ucuzladı.","good")}
    else if(kind===2){[86,34,5,6].forEach(gi=>gi<G.length&&S.ev.push({c,g:gi,m:1.38,until:day()+3}));setLog("🏥 "+C[c].n+" şehrinde salgın/kuşatma endişesi: şifalı ot, sabun ve gıda talebi arttı.","warn")}
    else{const pc=PORTS[rnd(PORTS.length)];[2,27,30,72,73,81].forEach(gi=>gi<G.length&&S.ev.push({c:pc,g:gi,m:0.78,until:day()+3}));setLog("⛵ "+C[pc].n+" limanında ticaret canlandı: ithal baharat ve lüks mallar bollaştı.","good")}
  }
}
const openOrd=()=>S.od?S.od.l.filter(x=>!x.done).length:0;
const news=()=>`<p class="key news">${ssn().e} <b>${ssn().n}:</b> ${ssn().tip}.</p>`+(era()?`<p class="key news">Moğol dönemi: Anadolu, Doğu ve Gürcü topraklarında gümrük +%3, baskın riski +%20, ticaret anlaşmaları iki kat.</p>`:"")+(S.rm?`<p class="key news">Söylenti: ${C[S.rm.c].n} pazarında ${G[S.rm.g][0]} ${S.rm.up?"kıtlığı":"bolluğu"} bekleniyor, kesin değil.</p>`:"")+(S.wk&&!S.wk.done?`<p class="key news">Haftalık sefer: ${C[S.wk.c].n} pazarına ${S.wk.n} ${G[S.wk.g][0]} götür, ödül ${S.wk.r} altın.${S.at===S.wk.c&&!S.trip?` <button onclick="wkDo()">Teslim et</button>`:""}</p>`:"")+(openOrd()?`<p class="key news">${openOrd()} açık lonca siparişi var, Lonca sekmesine bak.</p>`:"")+(S.tef&&day()>S.tef.due?`<p class="key news" style="border-left-color:var(--brick)">🩸 Tefeci borcunun vadesi geçti (${S.tef.a} altın)! 4 gün gecikmede tahsilat baskını gelir.</p>`:"")+(S.fair&&S.fair.until>=day()?`<p class="key news" style="border-left-color:var(--tq)">🎪 <b>${C[S.fair.c].n} Panayırı:</b> Gümrük yarıya indi, satışlar +%8 (${S.fair.until-day()+1} gün daha).</p>`:"")+(activeWars().length?`<p class="key news" style="border-left-color:var(--brick)">⚔️ <b>${activeWars()[0].n}:</b> Savaşan devlet sınırlarında baskın riski +%12 arttı.</p>`:"")+(wx()>1?`<p class="key news">Hava: kar ve fırtına, yolculuklar %30 uzun sürüyor.</p>`:"")+(S.ev||[]).filter(e=>e.until>=day()).map(e=>`<p class="key news">${C[e.c].n}: ${G[e.g][0]} ${e.m>1?"kıtlığı":"bolluğu"}, ${e.until-day()+1} gün daha.</p>`).join("");

const seenCities=()=>new Set(Object.keys(S.seen||{}).map(k=>k.split("-")[0])).size;
const ACH=[
 {id:"a1",e:"🛤️",n:"İlk Adım",d:"1 sefer tamamla",v:()=>S.trips||0,g:1,r:100},
 {id:"a2",e:"🧭",n:"Gezgin",d:"25 sefer tamamla",v:()=>S.trips||0,g:25,r:500},
 {id:"a3",e:"💰",n:"Kâr Avcısı",d:"Toplam 5.000 kâr",v:()=>S.profit,g:5000,r:400},
 {id:"a4",e:"🏦",n:"Servet",d:"Net varlık 20.000",v:()=>nw(),g:20000,r:1000},
 {id:"a5",e:"🎯",n:"Büyük Vurgun",d:"Tek satışta 800 kâr",v:()=>S.best||0,g:800,r:600},
 {id:"a6",e:"🐪",n:"Kervan Sahibi",d:"3 kervanın olsun",v:()=>S.cv.length,g:3,r:500},
 {id:"a7",e:"🏭",n:"Atölye Ustası",d:"2 atölye kur",v:()=>S.ws.length,g:2,r:500},
 {id:"a8",e:"🗺️",n:"Haritacı",d:"20 şehrin pazarını öğren",v:seenCities,g:20,r:700},
 {id:"a9",e:"⭐",n:"Usta Tüccar",d:"Seviye 8'e ulaş",v:()=>lvl(),g:8,r:800},
 {id:"a10",e:"🤝",n:"Ahi",d:"Ahi itibarına ulaş",v:()=>rl(),g:3,r:900},
 {id:"a11",e:"🕊️",n:"Elçi",d:"Bir devletle ilişkiyi 60'a çıkar",v:()=>Math.max(0,...Object.values(S.dip||{})),g:60,r:600},
 {id:"a12",e:"👑",n:"Lonca Başkanı",d:"Yıl sonunda sıralamada 1. ol",v:()=>S.chief||0,g:1,r:800},
 {id:"a13",e:"⚙️",n:"Zincir Ustası",d:"İşleme atölyelerinden 30 mamul al",v:()=>S.chainN||0,g:30,r:700},
 {id:"a14",e:"📜",n:"Güvenilir Müşteri",d:"3 krediyi tamamen öde",v:()=>S.loanPaid||0,g:3,r:600},
 {id:"a15",e:"🕌",n:"Hayırsever",d:"3 vakıf eseri yaptır",v:()=>(S.vk||[]).length,g:3,r:700},
 {id:"a16",e:"📖",n:"Ansiklopedist",d:"Ansiklopedide 25 madde aç",v:()=>(S.ency||[]).length,g:25,r:900},
 {id:"a18",e:"🧳",n:"Büyük Seyyah",d:"60 şehrin pazarını öğren",v:seenCities,g:60,r:1200},
 {id:"a17",e:"📋",n:"Düzenli Müşteri",d:"20 günlük/haftalık görev tamamla",v:()=>S.qDone||0,g:20,r:800},
 {id:"a19",e:"💰",n:"Altın Baronu",d:"Net varlık 100.000 altına ulaşsın",v:()=>nw(),g:100000,r:2500},
 {id:"a20",e:"🕶️",n:"Yeraltı Ağı",d:"Gizli Mahzen kur",v:()=>S.smugNet||0,g:1,r:500},
 {id:"a21",e:"👑",n:"İleri Sanayici",d:"Kraliyet Darphanesi veya Tunç Dökümhanesi kur",v:()=>S.ws.some(w=>w.k===11||w.k===12)?1:0,g:1,r:900}
];
function achCheck(){
  S.ach=S.ach||[];let k=0;
  ACH.forEach(a=>{if(!S.ach.includes(a.id)&&a.v()>=a.g){S.ach.push(a.id);S.gold+=a.r;k=1;setLog("🏅 Başarım: "+a.n+" (+"+a.r+" altın)","good");beep(780,.25)}});
  return k;
}
function achHtml(){
  S.ach=S.ach||[];
  return `<h3>Başarımlar (${S.ach.length}/${ACH.length})</h3>`+ACH.map(a=>{const ok=S.ach.includes(a.id);
    return `<div class="row ach${ok?"":" lock"}"><div class="nm">${a.e} <b>${a.n}</b><small>${a.d}</small></div><div class="px">${ok?"✓":Math.min(a.v(),a.g).toLocaleString("tr-TR")+"/"+a.g.toLocaleString("tr-TR")}<small>+${a.r} 🪙</small></div></div>`}).join("");
}

function ecoReportHtml(){
  ensureStock();
  const cityPower=C.map((c,ci)=>{
    const prof=cityProfile(ci),vol=(S.vol||{})[ci]||0;
    const totStk=(S.stock[ci]||[]).reduce((a,v)=>a+v,0);
    const score=Math.round(prof.prodCap*100+prof.population/2200+vol*2+totStk*0.15);
    return {ci,n:c.n,score,cap:Math.round(prof.prodCap*100),pop:prof.population,spec:prof.specialtyLabel};
  }).sort((a,b)=>b.score-a.score);
  const topCities=cityPower.slice(0,6),maxSc=Math.max(1,topCities[0]?.score||1);

  // Scarcity & surplus regions
  const scarcities=[],surpluses=[];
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

  const barsSvg=`<svg viewBox="0 0 345 118" style="width:100%;height:auto;display:block;margin:4px 0">`+topCities.map((c,idx)=>{
    const y=idx*19+4,w=Math.round(c.score/maxSc*155);
    return `<text x="2" y="${y+11}" font-size="10" fill="currentColor">${c.n.slice(0,14)}</text><rect x="106" y="${y+2}" width="${w}" height="11" rx="3" fill="var(--gold,#d4a22c)" opacity="0.85"/><text x="${110+w}" y="${y+11}" font-size="9.5" fill="currentColor">${c.score} (%${c.cap})</text>`;
  }).join("")+`</svg>`;

  return `<h3>📊 Gelişmiş Ekonomi Raporu</h3>
  <div class="card" style="margin:6px 14px 10px;padding:10px 12px">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;font-size:12px">
      <div><b>Üretim Endeksi:</b> ${totProd.toLocaleString("tr-TR")}</div>
      <div><b>Tüketim Endeksi:</b> ${totCons.toLocaleString("tr-TR")}</div>
      <div><b>İhracat / Alım:</b> ${S.nSell||0} / ${S.nBuy||0}</div>
      <div><b>Aktif Temsilci:</b> ${(S.agents||[]).length} şehir</div>
    </div>
    <small style="color:var(--mut);display:block;margin-bottom:2px"><b>Şehir Ekonomik Güç Sıralaması</b></small>
    ${barsSvg}
  </div>
  <div class="card" style="margin:0 14px 10px;padding:10px 12px;font-size:12px">
    <b>🔥 En Pahalı Mallar:</b> ${expensive.map(x=>`${x.e}${x.name} (${x.maxC}: ${x.maxP}🪙)`).join(" • ")}<br>
    <b>📉 En Ucuz Fırsatlar:</b> ${cheap.map(x=>`${x.e}${x.name} (${x.minC}: ${x.minP}🪙)`).join(" • ")}<br>
    <b>🧭 Kârlı Ticaret Rotaları:</b> ${topRoutes.map(x=>`${x.e}${x.name}: ${x.minC}→${x.maxC} (+${x.spread}🪙)`).join(" • ")}<br>
    <b>⚠️ Kıtlık Bölgeleri:</b> ${scarcities.slice(0,4).map(x=>`${x.n} (${x.sc})`).join(", ")||"Yok"}<br>
    <b>🟢 Üretim Fazlası:</b> ${surpluses.slice(0,4).map(x=>`${x.n} (${x.spCnt})`).join(", ")||"Dengeli"}
  </div>`+(activeEvs.length?`<div class="card" style="margin:0 14px 10px;padding:9px 12px;font-size:12px"><b>🌍 Aktif Dünya Olayları:</b><br>${activeEvs.map(e=>`• <b>${e.title}</b> (${e.untilDay-day()+1} gün): ${e.desc}`).join("<br>")}</div>`:"");
}

function stats(){
  const v=S.inv.reduce((a,n,i)=>a+n*sp(S.at,i),0);
  const seenCities=new Set(Object.keys(S.seen||{}).map(k=>k.split("-")[0])).size;
  const visStates=Object.keys(S.vs||{}).length;
  const totalStates=Object.keys(STATES).length;
  const cityPct=Math.min(100,Math.round(seenCities/C.length*100));
  const topVol=Object.entries(S.vol||{}).filter(([,q])=>q>0).sort((a,b)=>b[1]-a[1]).slice(0,4);
  const kpiHtml=`<h3>Tüccar Karnesi</h3>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 14px 10px">
    <div class="card slj-card" style="margin:0;padding:10px 12px">${seljukStarSvg("#d4a22c")}<small style="color:var(--mut);display:block">Net Varlık</small><b style="font-size:16px;color:var(--gold)">${nw().toLocaleString("tr-TR")} 🪙</b><small style="display:block;color:var(--mut)">Nakit: ${S.gold.toLocaleString("tr-TR")} • Yük: ${v.toLocaleString("tr-TR")}</small></div>
    <div class="card" style="margin:0;padding:10px 12px"><small style="color:var(--mut);display:block">Toplam Kâr</small><b style="font-size:16px;color:var(--tq)">${(S.profit||0).toLocaleString("tr-TR")} 🪙</b><small style="display:block;color:var(--mut)">Rekor satış: ${(S.best||0).toLocaleString("tr-TR")} 🪙</small></div>
    <div class="card" style="margin:0;padding:10px 12px"><small style="color:var(--mut);display:block">Keşif &amp; İstihbarat</small><b style="font-size:15px">${seenCities}/${C.length} Şehir (%${cityPct})</b><div class="pb" style="margin:4px 0 2px"><i style="width:${cityPct}%"></i></div><small style="color:var(--mut)">${visStates}/${totalStates} Devlet ziyaret edildi</small></div>
    <div class="card" style="margin:0;padding:10px 12px"><small style="color:var(--mut);display:block">Ticaret Hacmi</small><b style="font-size:15px">${S.trips||0} Sefer</b><small style="display:block;color:var(--mut)">${S.nBuy||0} alış • ${S.nSell||0} satış • ${RN[rl()]}</small></div>
  </div>`+(topVol.length?`<div class="card" style="margin:0 14px 10px;padding:9px 12px"><small style="color:var(--mut);display:block;margin-bottom:4px">📦 En Çok İşlem Gören Mallar</small><div style="display:flex;flex-wrap:wrap;gap:6px">${topVol.map(([gi,q])=>G[gi]?`<span class="tag">${G[gi][1]} ${G[gi][0]}: <b>${q}</b></span>`:"").join("")}</div></div>`:"");
  const R=[["Gün",day()],["İtibar",RN[rl()]+" ("+Math.floor(S.rep||0)+")"],["Kervan sayısı",S.cv.length],["İkta sayısı",Object.keys(S.iqta||{}).length+" / "+IQTA_MAX],["Ödenen zekât",(S.zakatTot||0).toLocaleString("tr-TR")+" 🪙"]];
  return kpiHtml+ecoReportHtml()+dynHtml()+skHtml()+`<h3>Detaylı Kayıtlar</h3>`+R.map(r=>`<div class="row"><div class="nm">${r[0]}</div><div class="px">${r[1]}</div></div>`).join("")+rivHtml()+taxHtml()+histHtml()+achHtml()+encHtml();
}

// Kara ve Deniz Yol Karşılaşmaları
const ENC_LAND=[
  {t:"Gezgin Tüccar Kafilesi",d:"Yolda tecrübeli bir tüccar kafilesiyle karşılaştın. Pazar haberleri ve ucuz yük teklif ediyor.",a:"Haberleri dinle (+istihbarat)",b:"Ucuz yük al (120 altın)"},
  {t:"Sarp Dağ Geçidi",d:"Kılavuz, ana kervan yolu yerine sarp ama kısa bir dağ geçidi öneriyor.",a:"Geçidi dene (hızlı / riskli)",b:"Ana yoldan devam et"},
  {t:"Harami Pususu İzi",d:"İlerideki derbentte haramilerin yol kestiği duyuldu. Nasıl davranacaksın?",a:"Muhafızlarla yar",b:"Geçiş akçesi öde (90 altın)",c:"Ferman / İtibar göster"},
  {t:"Yolda Kalmış Ahi Kafilesi",d:"Arabası kırılmış bir Ahi ustası ve çırakları yardım bekliyor.",a:"Yardım et (75 altın)",b:"Yoluna devam et"},
  {t:"Selçuklu Subaşı Devriyesi",d:"Sancak taşıyan subaşı devriyesi yol güvenliğini denetliyor ve yük manifestonu soruyor.",a:"Vergi mührü / Ferman sun (+itibar)",b:"Küçük bir hediye ver (60 altın)",c:"Yol hakkında istihbarat sor"},
  {t:"Kervansaray Misafirperverliği",d:"Yol üzerindeki eski bir ribatta dervişler sıcak çorba ve yem ikram ediyor.",a:"Dinlen ve erzak tazele (+hız, +XP)",b:"Sadece pazar dedikodularını dinle",c:"Bağış yap (50 altın, +12 itibar)"},
  {t:"Sınır Gümrük Kapısı",d:"İki devlet arasındaki geçitte gümrükçüler ek bac talep ediyor.",a:"Resmî bac öde (85 altın)",b:"Pazarlık et (İtibar testi)",c:"Yan patikadan dolaş (+süre)"},
  {t:"Şifacı Lokman Hekim",d:"Seyyar bir hekim kafilesi hayvanlar için şifalı ot ve kervan iksiri satıyor.",a:"İksir al (80 altın, +hız)",b:"Teşekkür edip geç"}
];
const ENC_SEA=[
  {t:"Uygun Rüzgâr",d:"Kaptan, arkadan esen güçlü poyrazla açık denize açılarak limana erken varmayı öneriyor.",a:"Yelken aç (hızlı / dalgalı)",b:"Kıyıyı takip et"},
  {t:"Akdeniz Korsanları",d:"Ufukta korsan kadırgasının yelkeni göründü! Nasıl karşılık vereceksin?",a:"Muhafızlarla savun",b:"Haraç öde (110 altın)",c:"Sancak ve Ferman ile blöf yap"},
  {t:"Venedik Tüccar Gemisi",d:"Yanınızdan geçen Venedik kadırgası liman haberleri ve kelepir yük takası öneriyor.",a:"Liman haberleri al",b:"Kelepir yük al (130 altın)"},
  {t:"Sığ Resif ve Deniz Feneri",d:"Gece sisinde kıyı feneri söndü; kayalıklara yakın seyrediyorsunuz.",a:"Kılavuz fenerciye ücret ver (65 altın)",b:"İskandil atıp yavaş ilerle (+süre)"},
  {t:"Ceneviz Kalyonuyla Karşılaşma",d:"Ağır yüklü bir Ceneviz kalyonu baharat ve ipek takası teklif ediyor.",a:"Nadir mal al (145 altın)",b:"Güvenli liman haritası sor (+istihbarat)"},
  {t:"Ani Bora ve Dalga",d:"Ufukta kara bulutlar toplandı, rüzgâr şiddetleniyor.",a:"Yükün bir kısmını örtüp hızlan",b:"Koyda fırtınanın dinmesini bekle (+süre)"}
];

function rescaleTripLegs(t,now,newEnd){
  const oldRem=Math.max(1,t.end-now),newRem=Math.max(1000,newEnd-now),ratio=newRem/oldRem;
  for(let i=0;i<t.legs.length;i++){
    if(t.legs[i]>now)t.legs[i]=now+Math.round((t.legs[i]-now)*ratio);
  }
  t.end=t.legs[t.legs.length-1];
}

function encAct(ch){
  const e=S.enc,t=S.trip;if(!e||!t){S.enc=null;render();return}
  const now=Date.now();
  if(e.sea){
    if(e.type===0){
      if(ch===0){
        const rem=Math.max(1000,t.end-now);
        if(Math.random()<.65){rescaleTripLegs(t,now,now+Math.round(rem*.55));S.xp=(S.xp||0)+5;setLog("Poyraz rüzgârıyla gemi hızlandı! Kalan süre yarıya indi.","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.2));setLog("Sert dalgalar rotayı uzattı.","bad")}
      }else setLog("Kıyı hattından güvenli seyredildi.","info");
    }else if(e.type===1){
      t.noRaid=1;
      if(ch===0){
        if(Math.random()<.45+.15*(S.gd||0)){S.rep=(S.rep||0)+14;S.xp=(S.xp||0)+15;setLog("Korsanlar püskürtüldü! +14 itibar kazandın.","good")}
        else{let n=0;S.inv.forEach((q,i)=>{const l=Math.ceil(q*.15);if(l){S.inv[i]-=l;n+=l;if(!S.inv[i])S.avg[i]=0}});setLog("Çatışmada "+n+" mal denize döküldü ama gemi kurtuldu.","bad")}
      }else if(ch===1){const pay=Math.min(S.gold,110);S.gold-=pay;setLog(pay>0?"Korsanlara "+pay+" altın verildi.":"Altının olmadığı için korsanlar gemiyi bıraktı.","bad")}
      else{
        if(S.fm||((S.rep||0)>=40&&Math.random()<.65)){S.xp=(S.xp||0)+12;setLog("Sultanlık sancağını ve itibarını gören korsanlar geri çekildi!","good")}
        else{const pay=Math.min(S.gold,70);S.gold-=pay;setLog("Blöf tutmadı; "+pay+" altın verip uzaklaştın.","bad")}
      }
    }else if(e.type===2){
      if(ch===0){PORTS.forEach(p=>recAt(p));setLog("Venedik kaptanından tüm liman şehirlerinin fiyatları öğrenildi.","good")}
      else{
        const g=Math.random()<.5?20:2,spFree=totalCap()-L();
        if(S.gold<130||spFree<2)setLog("Altın (130) veya yük yerin (2) yetmedi.","warn");
        else{const o=S.inv[g];S.gold-=130;S.avg[g]=(S.avg[g]*o+130)/(o+2);S.inv[g]=o+2;setLog("Gemiden 2 "+G[g][0]+" kelepir fiyata alındı.","good")}
      }
    }else if(e.type===3){
      if(ch===0){
        if(S.gold<65){const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*1.2));setLog("Altın yetmedi, sis içinde yavaş seyredildi.","warn")}
        else{S.gold-=65;S.xp=(S.xp||0)+6;setLog("Kılavuz fenerci gemiyi resiflerden güvenle geçirdi.","good")}
      }else{const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*1.25));setLog("İskandil atarak sığlıktan güvenle geçildi.","info")}
    }else if(e.type===4){
      if(ch===0){
        const g=Math.random()<.5?1:2,spFree=totalCap()-L();
        if(S.gold<145||spFree<2)setLog("Altın (145) veya yük yerin (2) yetmedi.","warn");
        else{const o=S.inv[g];S.gold-=145;S.avg[g]=(S.avg[g]*o+145)/(o+2);S.inv[g]=o+2;setLog("Ceneviz kalyonundan 2 "+G[g][0]+" uygun fiyata alındı.","good")}
      }else{for(let k=0;k<4;k++)recAt(PORTS[rnd(PORTS.length)]);S.xp=(S.xp||0)+5;setLog("Ceneviz kaptanından 4 limanın güncel fiyatları öğrenildi.","good")}
    }else{
      const rem=Math.max(1000,t.end-now);
      if(ch===0){
        if(Math.random()<.62){rescaleTripLegs(t,now,now+Math.round(rem*.75));S.xp=(S.xp||0)+8;setLog("Kaptan rüzgârı arkasına aldı, gemi fırtınayı aştı!","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.2));setLog("Bora yelkeni zorladı, rota biraz uzadı.","bad")}
      }else{rescaleTripLegs(t,now,now+Math.round(rem*1.2));setLog("Koyda fırtına beklenip güvenle yola çıkıldı.","info")}
    }
  }else{
    if(e.type===0){
      if(ch===0){for(let k=0;k<3;k++)recAt(rnd(C.length));S.xp=(S.xp||0)+2;setLog("Gezgin tüccardan 3 şehrin güncel pazar fiyatları öğrenildi.","good")}
      else{
        const g=rnd(G.length),spFree=totalCap()-L();
        if(S.gold<120||spFree<2)setLog("Altın (120) veya yük yerin (2) yetmedi.","warn");
        else{const o=S.inv[g];S.gold-=120;S.avg[g]=(S.avg[g]*o+120)/(o+2);S.inv[g]=o+2;setLog("Kafilenin elinden 2 "+G[g][0]+" kelepir fiyata alındı.","good")}
      }
    }else if(e.type===1){
      if(ch===0){
        const rem=Math.max(1000,t.end-now);
        if(Math.random()<.55+.06*(S.sk[1]||0)){rescaleTripLegs(t,now,now+Math.round(rem*.55));S.xp=(S.xp||0)+4;setLog("Dağ geçidi yolu kısalttı! Kalan süre yarıya indi.","good")}
        else{rescaleTripLegs(t,now,now+Math.round(rem*1.25));setLog("Geçitte kaya kayması yolu uzattı.","bad")}
      }else setLog("Güvenli ana kervan yolundan devam edildi.","info");
    }else if(e.type===2){
      t.noRaid=1;
      if(ch===0){
        if(Math.random()<.45+.15*(S.gd||0)+(S.fm?.15:0)){S.rep=(S.rep||0)+12;S.xp=(S.xp||0)+15;setLog("Muhafızların haramileri püskürttü! +12 Ahi itibarı kazandın.","good")}
        else{let n=0;S.inv.forEach((q,i)=>{const l=Math.ceil(q*.15);if(l){S.inv[i]-=l;n+=l;if(!S.inv[i])S.avg[i]=0}});setLog("Çatışmada "+n+" mal kaybettin ama kervanı kurtardın.","bad")}
      }else if(ch===1){const pay=Math.min(S.gold,90);S.gold-=pay;setLog(pay>0?"Haramilere "+pay+" altın geçiş akçesi verildi.":"Altının olmadığı için haramiler kervanı bıraktı.","bad")}
      else{
        if(S.fm||(S.rep||0)>=35){S.xp=(S.xp||0)+10;setLog("Ferman ve Ahi itibarın sayesinde haramiler yolunu açtı!","good")}
        else{const pay=Math.min(S.gold,65);S.gold-=pay;setLog("İtibarın yetmedi; "+pay+" altın ödeyip geçtin.","bad")}
      }
    }else if(e.type===3){
      if(ch===0){
        if(S.gold<75)setLog("75 altının olmadığı için yardım edemedin.","warn");
        else{S.gold-=75;S.rep=(S.rep||0)+15;S.xp=(S.xp||0)+10;setLog("Ahi ustasına yardım ettin: +15 Ahi itibarı kazandın.","good")}
      }else setLog("Vakit kaybetmeden yoluna devam ettin.","info");
    }else if(e.type===4){
      t.noRaid=1;
      if(ch===0){S.rep=(S.rep||0)+8;S.xp=(S.xp||0)+8;setLog("Subaşı mührünü onayladı: +8 itibar ve güvenli geçiş.","good")}
      else if(ch===1){const pay=Math.min(S.gold,60);S.gold-=pay;S.rep=(S.rep||0)+10;setLog("Devriye "+pay+" altınlık ikramı memnuniyetle kabul etti (+10 itibar).","good")}
      else{for(let k=0;k<3;k++)recAt(rnd(C.length));setLog("Subaşı devriyesinden çevre şehirlerin yol ve pazar durumu öğrenildi.","good")}
    }else if(e.type===5){
      if(ch===0){S.rested=1;S.xp=(S.xp||0)+8;setLog("Kervansarayda dinlenildi: bir sonraki sefer %15 daha hızlı!","good")}
      else if(ch===1){for(let k=0;k<3;k++)recAt(rnd(C.length));setLog("Ribat avlusunda 3 şehrin güncel fiyatları duyuldu.","good")}
      else{
        if(S.gold<50)setLog("50 altının olmadığı için bağış yapamadın.","warn");
        else{S.gold-=50;S.rep=(S.rep||0)+12;S.xp=(S.xp||0)+10;setLog("Ribata 50 altın bağışladın: +12 Ahi itibarı!","good")}
      }
    }else if(e.type===6){
      if(ch===0){const pay=Math.min(S.gold,85);S.gold-=pay;setLog("Gümrükte "+pay+" altın bac ödendi.","info")}
      else if(ch===1){
        if(Math.random()<.45+Math.min(.4,(S.rep||0)/150)){S.xp=(S.xp||0)+10;setLog("Pazarlık başarılı! Gümrükçüler ek bac almadan geçirdi.","good")}
        else{const pay=Math.min(S.gold,105);S.gold-=pay;setLog("Pazarlık ters tepti; "+pay+" altın ceza kesildi.","bad")}
      }else{const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*1.25));setLog("Yan patikadan dolanıldı (+süre, bac ödenmedi).","info")}
    }else{
      if(ch===0){
        if(S.gold<80)setLog("80 altının olmadığı için iksir alamadın.","warn");
        else{S.gold-=80;const rem=Math.max(1000,t.end-now);rescaleTripLegs(t,now,now+Math.round(rem*.65));S.xp=(S.xp||0)+6;setLog("Şifalı otlar hayvanları canlandırdı: kervan hızlandı!","good")}
      }else setLog("Hekime selam verip yoluna devam ettin.","info");
    }
  }
  S.enc=null;beep(540,.1);save();render();
}



const XY = (i: number) => XYp(C[i].p[0], C[i].p[1]);
/* ---- 21-city-preview.js ---- */
function cityPreview(i){
  const rt=findPath(S.at,i,true);
  const routeNames=rt.path.map(idx=>C[idx].n).join(" → ");
  const evs=(S.ev||[]).filter(e=>e.c===i&&e.until>=day()).map(e=>`${G[e.g][0]} ${e.m>1?"kıtlığı":"bolluğu"}`);
  if(S.rm&&S.rm.c===i)evs.push(`${G[S.rm.g][0]} ${S.rm.up?"kıtlığı":"bolluğu"} söylentisi`);
  if(S.wk&&!S.wk.done&&S.wk.c===i)evs.push(`Haftalık sefer (${S.wk.n} ${G[S.wk.g][0]})`);
  const hints=[];
  S.inv.forEach((q,g)=>{const s=(S.seen||{})[i+"-"+g];if(q>0&&s&&s.p>S.avg[g])hints.push(`${G[g][0]} (+${Math.round(s.p-S.avg[g])}/ad.)`)});
  const modeBadge=rt.hasSea?`<span class="tag" style="background:var(--sea2);color:#fff">⛵ Deniz &amp; Kara</span>`:`<span class="tag">🐪 Kara Yolu</span>`;
  let out=`${modeBadge} Süre: <b>${rt.secs} sn</b> • Baskın: <b>%${Math.round(rt.risk*100)}</b> • Han: ${S.ks[i]||0}/3${S.rested?` • <span class="pos">Dinç</span>`:""}`;
  if(evs.length)out+=`<br>Haber: ${evs.join(" • ")}`;
  if(hints.length)out+=`<br>Kârlı satış: ${hints.join(", ")}`;
  return{routeNames,out};
}

function midCtrl(u,v,T){
  const m=T[Math.min(u,v)+"-"+Math.max(u,v)];if(!m)return null;
  const [x1,y1]=XY(u),[x2,y2]=XY(v),[mx,my]=XYp(m[0],m[1]);
  return [2*mx-(x1+x2)/2,2*my-(y1+y2)/2];
}
const landCtrl=(u,v)=>midCtrl(u,v,LAND_MID);

function seaCurveCtrl(u,v){
  const ov=midCtrl(u,v,SEA_MID);if(ov)return ov;
  const a=Math.min(u,v),b=Math.max(u,v);
  const [x1,y1]=XY(a),[x2,y2]=XY(b);
  const mx=(x1+x2)/2,my=(y1+y2)/2;
  const dx=x2-x1,dy=y2-y1,dist=Math.hypot(dx,dy)||1;
  let nx=-dy/dist,ny=dx/dist;
  const avgLat=(C[a].p[1]+C[b].p[1])/2;
  let bend=Math.min(30,dist*0.13);
  if(avgLat>40.6){
    // Karadeniz: kuzeye doğru hafif kavis
    if(ny>0){nx=-nx;ny=-ny}
  }else if(avgLat<37.3){
    // Akdeniz: güneye/açık denize doğru hafif kavis
    if(ny<0){nx=-nx;ny=-ny}
    bend*=0.85+((a+b)%3)*0.15;
  }else{
    // Ege & Boğazlar
    if((a+b)%2){nx=-nx;ny=-ny}
    bend*=0.75;
  }
  return [mx+nx*bend,my+ny*bend];
}

function seaPathD(u,v){
  const [x1,y1]=XY(u),[x2,y2]=XY(v),[cx,cy]=seaCurveCtrl(u,v);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function quadPoint(x1,y1,cx,cy,x2,y2,t){
  const m=1-t;
  return [m*m*x1+2*m*t*cx+t*t*x2, m*m*y1+2*m*t*cy+t*t*y2];
}

// Portolan kerte hatları (2 deniz odak noktasından 16 yön)
function cityRadarInfo(i){
  const hasCargo=L()>0;
  if(hasCargo){
    let gain=0,bestG=-1,bestUnit=0;
    S.inv.forEach((q,g)=>{
      if(q<=0)return;
      const sn=(S.seen||{})[i+"-"+g];
      const p=i===S.at?sp(i,g):(sn?sn.p:null);
      if(p===null)return;
      const diff=p-S.avg[g];
      if(diff>0){gain+=Math.round(diff*q);if(diff>bestUnit){bestUnit=diff;bestG=g}}
    });
    return gain>0?{kind:"profit",val:gain,txt:`+${gain} 🪙`,g:bestG}:null;
  }else{
    let lowG=-1,lowR=1;
    G.forEach((g,idx)=>{
      const r=C[i].m[idx]*(S.dr[i]?S.dr[i][idx]:1);
      if(r<lowR){lowR=r;lowG=idx}
    });
    return lowR<0.78?{kind:"bargain",val:lowR,txt:`${G[lowG][1]} Ucuz`,g:lowG}:null;
  }
}

// 4) Kavisli posOnPath + Akıcı 60fps Animasyon Döngüsü
window.posOnPath=function(path,legs,start,end,now){
  if(!path||path.length<2)return XY(path&&path[0]>=0&&path[0]<C.length?path[0]:0);
  let seg=0,p=0;
  if(legs&&legs.length===path.length){
    while(seg<legs.length-2&&now>=legs[seg+1])seg++;
    const span=Math.max(1,legs[seg+1]-legs[seg]);
    p=Math.min(1,Math.max(0,(now-legs[seg])/span));
  }else{
    const tp=Math.min(1,Math.max(0,(now-start)/Math.max(1,end-start)));
    const f=tp*(path.length-1);
    seg=Math.min(path.length-2,Math.floor(f));
    p=f-seg;
  }
  const u=path[seg],v=path[seg+1];
  const [x1,y1]=XY(u),[x2,y2]=XY(v);
  if(isSeaEdge(u,v)){
    const [cx,cy]=seaCurveCtrl(u,v);
    return quadPoint(x1,y1,cx,cy,x2,y2,p);
  }
  return [x1+(x2-x1)*p,y1+(y2-y1)*p];
};

/* ---- 30-state-save.js ---- */
const def=()=>({
  v:13,gz:1,src:{},hist:[],riv:[],worldEv:[],agents:[],econDay:0,netCur:0,stepCur:0,chief:0,chainN:0,loan:null,noLoan:0,loanPaid:0,tef:null,tefOut:[],smugNet:0,stock:null,fair:null,deal:null,vk:[],tg:{},vs:{},ency:[],dq:null,wq:null,nSell:0,nBuy:0,nCv:0,nGift:0,nWs:0,qDone:0,mus:0,fx:1,dip:{},smug:0,ach:[],gold:CF.gold,cap:CF.cap,at:0,inv:G.map(()=>0),avg:G.map(()=>0),vol:{},rep:0,fm:0,tr:TR.map(()=>0),
  ws:[],seen:{},sk:[0,0,0],xp:0,npc:[],profit:0,cv:[],cvRes:0,ks:C.map(()=>0),iqta:{},ports:{},fleet:[],wh:{},props:[],tenders:[],zakatTot:0,gd:0,ins:0,
  t0:Date.now(),dr:C.map(()=>G.map(()=>1)),trip:null,enc:null,ld:Date.now(),theme:"auto",defZoom:2.65,
  lodgeKey:"",rested:0,sofra:null,gq:{silk:0,rare:0,winter:0,sea:0,east:0},gqClaimed:[],
  haggleAt:-1,haggleDay:0,haggleWin:0,
  log:"Konya pazarındasın. Ucuz al, uzakta pahalıya sat."
});

let saveBlocked=0,saveWarned=0;
function keepBroken(){
  let raw=null;
  try{raw=localStorage.getItem(KEY)||localStorage.getItem("kervan_selcuklu_v7")}catch(e){return}
  if(!raw)return;
  try{localStorage.setItem(KEY+"_bozuk_"+Date.now(),raw);setTimeout(()=>{if(typeof setLog==="function")setLog("Kaydın okunamadı; eski kayıt yedeklendi, yeni oyun başlatılıyor.","bad");},300)}
  catch(e){saveBlocked=1;setTimeout(()=>{if(typeof setLog==="function")setLog("Kaydın okunamadı ve yedeklenemedi; bu oturumda kayıt yapılmayacak.","bad");},300)}
}
function load(){
  saveBlocked=0;
  try{
    let j=localStorage.getItem(KEY),mig=0;
    if(!j){j=localStorage.getItem("kervan_selcuklu_v7");mig=j?1:0}
    if(j){j=j.split("Nikosia").join("Nikosia").split("Hasankeyf").join("Hasankeyf");
      const s=JSON.parse(j);
      if(isSaveEnvelope(s,C.length,G.length)){
        if(!s.gz){
          const m=i=>i===19?18:i>19?i-1:i;
          if(Array.isArray(s.dr)&&s.dr.length===47){
            s.dr.splice(19,1);if(Array.isArray(s.ks)&&s.ks.length>=20)s.ks.splice(19,1);
            const rk=o=>{const r={};Object.keys(o||{}).forEach(k=>{if(+k!==19)r[m(+k)]=o[k]});return r};
            s.vol=rk(s.vol);
            const sn={};Object.keys(s.seen||{}).forEach(k=>{const[a,b]=k.split("-");if(+a!==19)sn[m(+a)+"-"+b]=s.seen[k]});s.seen=sn;
            if(typeof s.at==="number")s.at=m(s.at);
            (s.ws||[]).forEach(w=>{if(w)w.c=m(w.c)});
            (s.cv||[]).forEach(c=>{if(c){c.a=m(c.a);c.b=m(c.b);c.at=m(c.at);c.to=m(c.to)}});
            (s.ev||[]).forEach(e=>{if(e)e.c=m(e.c)});
            if(s.sofra)s.sofra.c=m(s.sofra.c);if(s.wk)s.wk.c=m(s.wk.c);if(s.rm)s.rm.c=m(s.rm.c);
            const T=s.trip;
            if(T){if(T.from===19||T.to===19||(T.path||[]).includes(19)){s.at=m(T.from);s.trip=null}
              else{T.from=m(T.from);T.to=m(T.to);if(Array.isArray(T.path))T.path=T.path.map(m)}}
          }else s.mg=0;
          s.gz=1;
        }
        s.v=13;s.playerName=typeof s.playerName==="string"?s.playerName.slice(0,40):"";s.hist=Array.isArray(s.hist)?s.hist:[];s.riv=Array.isArray(s.riv)?s.riv.filter(r=>r&&typeof r.w==="number").map(r=>Object.assign({ws:1,cv:1,bankrupt:0,lastGain:0},r)):[];s.worldEv=Array.isArray(s.worldEv)?s.worldEv.filter(e=>e&&typeof e.untilDay==="number"&&(e.city==null||(e.city>=0&&e.city<C.length))):[];s.agents=Array.isArray(s.agents)?s.agents.filter(a=>a&&a.c>=0&&a.c<C.length):[];s.econDay=+s.econDay||0;s.netCur=+s.netCur||0;s.stepCur=+s.stepCur||0;s.chief=+s.chief||0;s.chainN=+s.chainN||0;s.loan=(s.loan&&typeof s.loan.a==="number"&&s.loan.a>0)?s.loan:null;
        s.tef=(s.tef&&typeof s.tef.a==="number"&&s.tef.a>0)?s.tef:null;
        s.tefOut=Array.isArray(s.tefOut)?s.tefOut.filter(x=>x&&typeof x.a==="number"&&x.a>0):[];
        s.smugNet=+s.smugNet||0;
        s.t0=+s.t0||Date.now();
        const dNow=day(s);
        s.fair=(s.fair&&s.fair.until>=dNow)?s.fair:null;
        s.deal=(s.deal&&s.deal.d===dNow)?s.deal:null;
        if(!Array.isArray(s.stock)||s.stock.length!==C.length){
          s.stock=C.map((c,ci)=>G.map((g,gi)=>Math.max(5,Math.round((24-g[3]*10)/(c.m[gi]||1)))));
        }s.noLoan=+s.noLoan||0;s.loanPaid=+s.loanPaid||0;s.tg=(s.tg&&typeof s.tg==="object")?s.tg:{};s.vs=(s.vs&&typeof s.vs==="object")?s.vs:{};s.ency=Array.isArray(s.ency)?s.ency:(Array.isArray(s.enc)?s.enc.filter(x=>typeof x==="string"):[]);if(Array.isArray(s.enc))s.enc=null;s.dq=(s.dq&&Array.isArray(s.dq.l))?s.dq:null;s.wq=(s.wq&&Array.isArray(s.wq.l))?s.wq:null;["nSell","nBuy","nCv","nGift","nWs","qDone"].forEach(k=>{s[k]=+s[k]||0});s.mus=s.mus?1:0;s.fx=s.fx===0?0:1;s.vk=Array.isArray(s.vk)?s.vk.filter(v=>v&&v.t>=0&&v.t<VK.length&&v.c>=0&&v.c<C.length):[];s.ach=Array.isArray(s.ach)?s.ach:[];s.dip=(s.dip&&typeof s.dip==="object")?s.dip:{};s.smug=s.smug?1:0;s.gold=Number.isFinite(+s.gold)?+s.gold:CF.gold;
        s.cap=Number.isFinite(+s.cap)?+s.cap:CF.cap;
        s.at=(typeof s.at==="number"&&s.at>=0&&s.at<C.length)?s.at:0;
        s.avg=Array.isArray(s.avg)?s.avg:[];
        s.profit=Number.isFinite(+s.profit)?+s.profit:0;
        s.cv=Array.isArray(s.cv)?s.cv.filter(c=>c&&c.a>=0&&c.a<C.length&&c.b>=0&&c.b<C.length):[];
        s.cvRes=Number.isFinite(+s.cvRes)?+s.cvRes:0;
        s.ks=Array.isArray(s.ks)?s.ks:[];
        while(s.ks.length<C.length)s.ks.push(0);
        while(s.dr.length<C.length)s.dr.push(G.map(()=>1));
        C.forEach((c,i)=>{
          s.dr[i]=Array.isArray(s.dr[i])?s.dr[i]:G.map(()=>1);
          while(s.dr[i].length<G.length)s.dr[i].push(1);
          s.ks[i]=+s.ks[i]||0;
        });
        while(s.inv.length<G.length){s.inv.push(0);s.avg.push(0)}
        s.tr=Array.isArray(s.tr)?s.tr:TR.map(()=>0);while(s.tr.length<TR.length)s.tr.push(0);
        s.vol=s.vol||{};s.rep=+s.rep||0;s.fm=+s.fm||0;
        s.ws=Array.isArray(s.ws)?s.ws.filter(w=>w&&w.c>=0&&w.c<C.length&&w.k>=0&&w.k<WS.length):[];
        s.ports=(s.ports&&typeof s.ports==="object"&&!Array.isArray(s.ports))?s.ports:{};
        s.fleet=Array.isArray(s.fleet)?s.fleet.filter(sh=>sh&&typeof sh.y==="number"&&sh.y>=0&&sh.y<SHIP_TYPES.length):[];
        s.wh=(s.wh&&typeof s.wh==="object"&&!Array.isArray(s.wh))?s.wh:{};
        s.props=Array.isArray(s.props)?s.props.filter(p=>p&&p.c>=0&&p.c<C.length&&p.k>=0&&p.k<PROPERTY_TYPES.length):[];
        s.tenders=Array.isArray(s.tenders)?s.tenders.filter(t=>t&&t.city>=0&&t.city<C.length&&t.untilDay>=dNow):[];
        s.seen=s.seen||{};
        if(!Array.isArray(s.sk)){s.stk=+s.sk||0;s.sk=[0,0,0]}
        s.tut=s.tut||(s.trips>0?1:0);s.xp=+s.xp||0;s.npc=[];
        s.leg=+s.leg||0;s.gen=+s.gen||1;s.y0=+s.y0||1229;
        s.theme=s.theme||"auto";s.sv=[0,1,2].includes(s.sv)?s.sv:1;s.mv=[0,1,2].includes(s.mv)?s.mv:1;s.defZoom=+s.defZoom||2.65;s.src=(s.src&&typeof s.src==="object")?s.src:{};s.enc=s.enc||null;
        if(s.trip&&(s.trip.from<0||s.trip.from>=C.length||s.trip.to<0||s.trip.to>=C.length||(Array.isArray(s.trip.path)&&s.trip.path.some(p=>!(p>=0&&p<C.length)))))s.trip=null;
        s.cv=s.cv.filter(c=>typeof c.at==="number"&&c.at>=0&&c.at<C.length&&typeof c.to==="number"&&c.to>=0&&c.to<C.length);
        s.lodgeKey=s.lodgeKey||"";s.rested=+s.rested||0;s.sofra=s.sofra||null;
        s.gq=Object.assign({silk:0,rare:0,winter:0,sea:0,east:0},s.gq||{});
        s.gqClaimed=Array.isArray(s.gqClaimed)?s.gqClaimed:[];
        s.haggleAt=typeof s.haggleAt==="number"?s.haggleAt:-1;
        s.haggleDay=+s.haggleDay||0;
        s.haggleWin=s.haggleWin?1:0;
        s.gd=+s.gd||0;s.ins=+s.ins||0;s.t0=Math.min(Date.now(),+s.t0||Date.now());s.ld=Math.min(Date.now(),+s.ld||Date.now());
        if(mig){try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}}
        return s;
      }
    }
  }catch(e){console.error(e)}
  keepBroken();
  return def();
}
let _saveT=0;
function saveNow(){
  if(saveBlocked)return;
  try{localStorage.setItem(KEY,JSON.stringify(S));saveWarned=0}
  catch(e){if(!saveWarned){saveWarned=1;setTimeout(()=>{if(typeof setLog==="function")setLog("Oyun kaydedilemiyor! Depolama dolu olabilir; Ayarlar'dan dışa aktar.","bad");},50)}}
}
/* Kayıt, ardışık işlemlerde (al/sat tıklamaları) tek yazıma indirgenir; sayfa kapanırken/arka plana geçerken hemen yazılır. */
function save(){
  if(saveBlocked||_saveT)return;
  _saveT=setTimeout(()=>{_saveT=0;saveNow()},600);
}
function saveFlush(){if(_saveT){clearTimeout(_saveT);_saveT=0}saveNow()}

const _basePr=(c,g)=>Math.round(G[g][2]*Math.min(1.95,Math.max(0.50,C[c].m[g]*S.dr[c][g]*stockPressure(c,g)*evm(c,g)*ssnMult(g))));
const isHaggledHere=()=>!!(S&&S.haggleWin&&S.haggleDay===day()&&S.haggleAt===S.at);
const pr=(c,g)=>Math.round(_basePr(c,g)*(c===S.at&&isHaggledHere()?.9:1));
const lv=c=>Math.min(5,Math.floor(((S.vol||{})[c]||0)/60));
const rl=()=>{const r=S.rep||0;return r>=600?4:r>=300?3:r>=120?2:r>=40?1:0};
const TAXS={
  seljuk:{n:"Bac-ı Pazar",r:.08,lx:0,d:"Ahi esnafı himayesinde adil resim"},
  nicaea:{n:"Kommerkion",r:.10,lx:.02,d:"Bizans geleneği %10 ticaret resmi"},
  trebizond:{n:"Kommerkion",r:.09,lx:.02,d:"Liman ve geçiş resmi"},
  cilicia:{n:"İmtiyazlı Gümrük",r:.07,lx:0,d:"Venedik ve Ceneviz'e ayrıcalık"},
  artuqid:{n:"Maks",r:.06,lx:0,d:"Küçük beylik, düşük pazar harcı"},
  ayyubid:{n:"Maks-ı Sultani",r:.09,lx:.02,d:"Şam–Mısır pazar harçları"},
  cyprus:{n:"Commerciarium",r:.06,lx:0,d:"Lüzinyan serbest ticaret politikası"},
  latin:{n:"Venedik Rüsumu",r:.09,lx:.03,d:"Lüks mallara ağır, Venedik imtiyazlı"},
  georgia:{n:"Gürcü Gümrüğü",r:.07,lx:.02,d:"Kervan yolu geçiş harcı"},
  abbasid:{n:"Uşr",r:.06,lx:.01,d:"Halifelik pazar öşrü"},
  jerusalem:{n:"Fondaco Rüsumu",r:.08,lx:0,d:"İtalyan kolonilerine muafiyet"},
  antioch:{n:"Haçlı Gümrüğü",r:.08,lx:.02,d:"Liman ve İtalyan kolonilerine imtiyazlı resim"},
  khwarazm:{n:"Harac ve Bac",r:.07,lx:.01,d:"Savaş hâlindeki ordu devleti, geçişten harac alır"},
  venice:{n:"Dazio",r:.07,lx:.02,d:"Serbest liman; lüks mallardan dazio"},
  athens:{n:"Frank Resmi",r:.09,lx:.02,d:"Frank derebeylerinin pazar harcı"},
  hospitaller:{n:"Hospitaller Resmi",r:.07,lx:0,d:"Şövalye tarikatı geçiş harcı"},
  kipchak:{n:"Kıpçak Tamgası",r:.07,lx:.01,d:"Kuzey bozkır kervan geçiş harcı"},
  rasulid:{n:"Aden Gümrüğü",r:.07,lx:.01,d:"Hint Okyanusu baharat ve buhur resmi"},
  uyunid:{n:"Ahsa Öşrü",r:.06,lx:0,d:"Basra Körfezi inci ve hurma resmi"},
  oman:{n:"Umman İmamlığı Resmi",r:.06,lx:.01,d:"Umman Denizi baharat ve inci resmi"},
  arab:{n:"Necd Kervan Bacı",r:.05,lx:0,d:"Çöl vaha ve kervan muhafaza resmi"},
  chagatai:{n:"Tamga",r:.10,lx:.03,d:"Mâverâünnehir ve İpek Yolu Moğol tamga vergisi"},
  gujarat:{n:"Mandapika",r:.08,lx:.02,d:"Gucerat limanlarının gümrük ve geçiş resmi"},
  yadava:{n:"Şulka",r:.07,lx:.01,d:"Devagiri ve Konkan kıyısı ticaret resmi"},
  rajput:{n:"Şulka",r:.07,lx:.01,d:"Yerel raca resimleri"},
  delhi:{n:"Hindistan Uşr & Cizyesi",r:.08,lx:.02,d:"Sind ve Pencap baharat-şeker ticaret resmi"},
  bulgar:{n:"Bulgar Gümrüğü",r:.08,lx:.01,d:"II. İvan Asen dönemi kervan ve Tuna geçiş resmi"},
  epirus:{n:"Kommerkion",r:.09,lx:.02,d:"Epir–Adriyatik kıyı ve geçit resmi"},
  serbia:{n:"Sırp Gümüş Resmi",r:.09,lx:.02,d:"Nemanjić krallığı maden ve geçit gümrüğü"},
  bosnia:{n:"Banlık Gümrüğü",r:.08,lx:.02,d:"Bosna yaylası ve nehir geçit harcı"},
  achaea:{n:"Mora Baronluğu Resmi",r:.09,lx:.02,d:"Ahaya Frank prensliği liman ve şarap vergisi"},
  ragusa:{n:"Ragusa Liman Resmi",r:.07,lx:.03,d:"Dubrovnik cumhuriyeti deniz ticareti harcı"},
  hungary:{n:"Tuz ve Geçit Resmi",r:.08,lx:.02,d:"Macar Krallığı Tuna ve Erdel kervan harcı"},
  makuria:{n:"Baqt & Nil Resmi",r:.07,lx:.01,d:"Nubya Nil geçidi ve fildişi-altın harcı"},
  alodia:{n:"Soba Pazar Harcı",r:.07,lx:.01,d:"Mavi ve Beyaz Nil kavşağı kervan resmi"},
  ethiopia:{n:"Aksum & Kızıldeniz Resmi",r:.08,lx:.02,d:"Habeş yaylası altın, misk ve buhur gümrüğü"},
  kilwa:{n:"Sevahil Öşrü",r:.06,lx:.01,d:"Swahili kıyısı altın, fildişi ve Hint Okyanusu ticaret resmi"},
  almohad:{n:"Uşr ve Mağrib Gümrüğü",r:.07,lx:.01,d:"Mağrib ve Endülüs kervanları ile Cebelitarık ve İfrikiye liman resmi"},
  hafsid:{n:"İfrîkıye Liman Resmi",r:.08,lx:.02,d:"Hafsîlerin Tunus ve Trablus deniz gümrüğü"},
  song:{n:"Shibosi Gümrüğü",r:.09,lx:.02,d:"Güney Song deniz ticareti ve porselen-ipek ihraç resmi"},
  jin:{n:"Kuzey Gümrük Resmi",r:.10,lx:.02,d:"Sarı Irmak havzası ve İç Asya sınır ticareti vergisi"},
  kakatiya:{n:"Dekkan Pazar Resmi",r:.09,lx:.01,d:"Varangal maden, pamuk ve baharat kervanı vergisi"},
  chola:{n:"Nagaram Liman Resmi",r:.08,lx:.01,d:"Malabar ve Koromandel kıyısı baharat ve inci gümrüğü"},
  tibet:{n:"Yayla Kervan Resmi",r:.07,lx:.01,d:"Himalaya ve Tibet platosu misk, yün ve tuz kervanı resmi"},
  castile:{n:"Portazgo Resmi",r:.08,lx:.01,d:"Kastilya ve León yol ve pazar geçiş vergisi"},
  portugal:{n:"Lizbon Liman Resmi",r:.08,lx:.01,d:"Atlas Okyanusu ve Tagus ağzı deniz ticareti vergisi"},
  aragon:{n:"Lezda Gümrüğü",r:.08,lx:.01,d:"Barselona ve Balear deniz ticareti vergisi"},
  sicily:{n:"Doana Gümrüğü",r:.09,lx:.02,d:"II. Friedrich dönemi Sicilya ve Güney İtalya krallık resmi"},
  papal:{n:"Roma Yol Resmi",r:.09,lx:.01,d:"Papalık toprakları kervan ve hacı geçiş vergisi"},
  genoa:{n:"Compera Gümrüğü",r:.07,lx:.01,d:"Ceneviz Cumhuriyeti Akdeniz ve Karadeniz ticaret resmi"},
  florence:{n:"Gabella Gümrüğü",r:.08,lx:.01,d:"Toskana ve Arno vadisi yün, ipek ve bankacılık resmi"}
};
const dipV=k=>Math.floor((S.dip||{})[k]||0);
const dipTier=k=>{const v=dipV(k);return v>=90?3:v>=60?2:v>=30?1:0};
const DIPN=["Tanıdık","Dost","Müttefik","Kardeş Devlet"];
const dipCost=k=>Math.round((120+8*dipV(k))*(1-ctDg(S.at)));
const taxHeat=k=>`hsl(${Math.round(130-130*Math.min(1,Math.max(0,(taxSt(k)-.04)/.09)))},65%,45%)`;
const smugRisk=c=>{const k=C[c].st;return Math.max(.03,(.18+(TAXS[k].r-.07)*2-.03*dipTier(k)-.02*rl())*(S.smugNet?.6:1))};
function dipGift(k){
  const c=dipCost(k);
  if(S.gold<c)setLog("Hediye için "+c+" altın gerekiyor.","warn");
  else{S.gold-=c;S.dip[k]=Math.min(100,(S.dip[k]||0)+12);S.xp=(S.xp||0)+8;S.nGift=(S.nGift||0)+1;setLog(STATES[k].n+" sarayına elçi gönderildi: ilişki "+dipV(k)+"/100, "+DIPN[dipTier(k)]+".","good");beep(560,.12)}
  save();render();
}
const MUSL=[...MUSLIM_ST];
const loanType=c=>MUSL.includes(C[c].st)?"mud":"faiz";
const loanRate=c=>Math.max(.004,(C[c].st==="latin"?.014:C[c].st==="cyprus"?.010:.012)-.001*dipTier(C[c].st));
const loanLimit=()=>Math.max(300,Math.round(.5*Math.max(0,nw())+400*rl()+300));
function loanTake(x){
  if(S.trip)return;
  const t=loanType(S.at),L0=S.loan,room=Math.max(0,loanLimit()-(L0?L0.a:0)),n=Math.min(x<0?room:x,room);
  if((S.noLoan||0)>day())setLog("Sarraflar haciz yüzünden sana "+(S.noLoan-day())+" gün kredi vermiyor.","warn");
  else if(L0&&L0.t!==t)setLog("Önce mevcut "+(L0.t==="mud"?"ortaklık":"faizli")+" borcunu kapat; burası "+(t==="mud"?"ortaklık":"faizli")+" kredi veriyor.","warn");
  else if(n<=0)setLog("Kredi limitin dolu (limit "+loanLimit()+").","warn");
  else{
    const add=t==="mud"?Math.round(n*1.15):n;S.gold+=n;
    S.loan=L0?Object.assign({},L0,{a:L0.a+add}):{a:add,t,r:loanRate(S.at),d0:day(),due:day()+24};
    setLog(n+" altın kredi çektin"+(t==="mud"?" (borç "+add+", ortaklık)":" (günlük %"+(S.loan.r*100).toFixed(1)+")")+".","info");beep(520,.1);
  }
  save();render();
}
function loanPay(x){
  const L0=S.loan;if(!L0)return;
  const n=Math.min(x<0?L0.a:x,S.gold,L0.a);
  if(n<=0)setLog("Ödeyecek altının yok.","warn");
  else{S.gold-=n;L0.a-=n;if(L0.a<=0){S.loan=null;S.loanPaid=(S.loanPaid||0)+1;setLog("Borcun tamamen kapandı. Sarraflar sana güveniyor.","good")}else setLog(n+" altın ödedin, kalan borç "+L0.a+".","good");beep(600,.1)}
  save();render();
}
function haciz(){
  const a=S.loan.a,pay=Math.min(S.gold,a);S.gold-=pay;let rest=a-pay;
  G.forEach((g,i)=>{if(rest>0&&S.inv[i]>0){const u=g[2]*.8,take=Math.min(S.inv[i],Math.ceil(rest/u));S.inv[i]-=take;rest-=take*u;if(!S.inv[i])S.avg[i]=0}});
  S.loan=null;S.noLoan=day()+16;S.rep=Math.max(0,(S.rep||0)-10);
  setLog("🔨 Sarraf haczi: borç kapatıldı, altınına ve mallarına el kondu. 16 gün kredi alamazsın.","bad");
}
function loanDay(){
  const L0=S.loan;if(!L0)return;
  const od=day()>L0.due;
  if(L0.t==="faiz"||od)L0.a=Math.round(L0.a*(1+(od?Math.max(L0.r,.025):L0.r)));
  if(od)S.rep=Math.max(0,(S.rep||0)-1.5);
  if(day()>L0.due+16)haciz();
  else if(day()===L0.due+1)setLog("⚠️ Sarraf borcunun vadesi geçti! Faiz %2,5'e çıktı, itibarın düşüyor; 16 gün sonra haciz gelir.","bad");
}
function loanHtml(){
  const t=loanType(S.at),L0=S.loan,lim=loanLimit(),room=Math.max(0,lim-(L0?L0.a:0));
  let h=`<h3>${t==="mud"?"Sarraf (Ortaklık)":"Banker (Faizli Kredi)"}</h3><p class="key">${t==="mud"?"Müslüman sarraflar faiz almaz: borca %15 ek yazar ve her kârlı satışının %30'unu borçtan keser.":"Hristiyan bankerler faizle borç verir: günlük %"+(loanRate(S.at)*100).toFixed(1)+" (bileşik)."} Limitin ${lim} altın (net varlığın, itibarın, atölye ve kervanların teminat sayılır). Vade 24 gün; geçerse faiz günlük %2,5 olur, 16 gün sonra haciz gelir.</p>`;
  if(L0)h+=`<div class="row"><div class="nm"><b>Borcun: ${L0.a} altın</b><small>${L0.t==="mud"?"Ortaklık":"Faizli"} • ${L0.due>=day()?(L0.due-day())+" gün vade kaldı":"VADE GEÇTİ ("+(day()-L0.due)+" gün)"}</small></div><div class="bt"><button onclick="loanPay(250)">250 öde</button><button onclick="loanPay(-1)">Hepsini öde</button></div></div>`;
  h+=`<div class="row"><div class="nm"><b>Kredi çek</b><small>Kullanılabilir: ${room} altın${(S.noLoan||0)>day()?" • kredi yasağı "+(S.noLoan-day())+" gün":""}</small></div><div class="bt"><button onclick="loanTake(500)">500</button><button onclick="loanTake(1500)">1500</button><button onclick="loanTake(-1)">Limit</button></div></div>`;
  return h;
}
const VK=[
  {n:"Çeşme",n2:"Çeşme",e:"⛲",c:900,p:1,d:3,r:2},
  {n:"Hamam",n2:"Hamam",e:"🛁",c:1800,p:2,d:5,r:4},
  {n:"Medrese",n2:"Hastane",e:"🕌",e2:"🏥",c:3000,p:3,d:8,r:6}
];
const vkN=(t,c)=>MUSL.includes(C[c].st)?VK[t].n:VK[t].n2,vkE=(t,c)=>MUSL.includes(C[c].st)?VK[t].e:(VK[t].e2||VK[t].e);
function vkBuild(t){
  const T=VK[t];if(S.trip)return;S.vk=S.vk||[];
  if(S.vk.some(v=>v.t===t&&v.c===S.at))setLog("Bu şehirde zaten bir "+vkN(t,S.at)+" yaptırdın.","warn");
  else if(S.vk.length>=15)setLog("En fazla 15 vakıf eseri yaptırabilirsin.","warn");
  else if(S.gold<T.c)setLog("Yetersiz altın: "+T.c+" gerekiyor.","warn");
  else{S.gold-=T.c;S.vk.push({t,c:S.at});const st=C[S.at].st;S.dip[st]=Math.min(100,(S.dip[st]||0)+T.d);S.rep=(S.rep||0)+T.r;S.xp=(S.xp||0)+T.c/20;setLog(C[S.at].n+" şehrine "+vkN(t,S.at)+" yaptırdın! İlişki +"+T.d+", itibar +"+T.r+", miras +"+T.p+".","good");beep(700,.2)}
  save();render();
}

const tefLimit=()=>Math.min(8000,Math.max(1500,Math.round(.7*Math.max(0,nw())+1500)));
function tefTake(x){
  if(S.trip)return;
  const T0=S.tef, lim=tefLimit(), room=Math.max(0,lim-(T0?T0.a:0)), n=Math.min(x,room);
  if(n<=0){setLog("Tefeci sana daha fazla borç vermiyor (tavan "+lim+" altın).","warn");save();render();return}
  const debtAdd=Math.round(n*1.15);
  S.gold+=n;
  S.tef=T0?Object.assign({},T0,{a:T0.a+debtAdd}):{a:debtAdd,d0:day(),due:day()+10};
  S.rep=Math.max(0,(S.rep||0)-2);
  setLog("🩸 Tefeciden "+n+" altın aldın (borç +"+debtAdd+" yazıldı, günlük %4 faiz, 10 gün vade).","warn");
  beep(400,.14);save();render();
}
function tefPay(x){
  const T0=S.tef;if(!T0)return;
  const n=Math.min(x<0?T0.a:x,S.gold,T0.a);
  if(n<=0){setLog("Ödeyecek altının yok.","warn");save();render();return}
  S.gold-=n;T0.a-=n;
  if(T0.a<=0){S.tef=null;setLog("Tefeci borcu tamamen kapandı. Derin bir nefes aldın.","good")}
  else setLog("Tefeciye "+n+" altın ödedin, kalan borç "+T0.a+".","info");
  beep(580,.1);save();render();
}
function tefRaid(){
  const T0=S.tef;if(!T0)return;
  let rem=T0.a;
  const takeG=Math.min(S.gold,rem);S.gold-=takeG;rem-=takeG;
  G.forEach((g,i)=>{if(rem>0&&S.inv[i]>0){const u=g[2]*.75,tk=Math.min(S.inv[i],Math.ceil(rem/u));S.inv[i]-=tk;rem-=tk*u;if(!S.inv[i])S.avg[i]=0}});
  let lostAsset="";
  if(rem>0&&S.cv.length>0){const c=S.cv.pop();rem-=Math.min(rem,(TY[c.y]||TY[0]).pr);lostAsset=" 1 kervanına";}
  if(rem>0&&S.ws.length>0){S.ws.pop();lostAsset+=" 1 atölyene";}
  S.tef=null;
  S.rep=Math.max(0,(S.rep||0)-15);
  const st=C[S.at].st;S.dip[st]=Math.max(0,(S.dip[st]||0)-12);
  setLog("🩸 Tefeci baskını! Borç için altınına, mallarına"+(lostAsset?" ve"+lostAsset:"")+" zorla el konuldu (-15 itibar).","bad");
  beep(220,.25);
}
function tefDay(){
  const T0=S.tef;
  if(T0){
    const od=day()>T0.due;
    T0.a=Math.round(T0.a*(od?1.07:1.04));
    if(od)S.rep=Math.max(0,(S.rep||0)-3);
    if(day()>T0.due+4)tefRaid();
    else if(day()===T0.due+1)setLog("⚠️ Tefeci kapına dayandı! Vade geçti, faiz %7'ye çıktı; 4 gün içinde ödemezsen baskın gelecek.","bad");
  }
  (S.tefOut||[]).forEach(o=>{
    if(!o.done&&day()>=o.due){
      o.done=1;
      if(Math.random()<0.20){o.busted=1;setLog("💸 Tefe verdiğin tüccar ("+o.to+") borcunu ödemeden şehirden kaçtı! ("+o.a+" altın battı)","bad")}
      else{setLog("💰 Tefe verdiğin borcun vadesi doldu ("+o.to+"): +"+o.ret+" altın tahsil edilmeyi bekliyor.","good")}
    }
  });
}
function tefLend(amt){
  if(S.trip)return;
  S.tefOut=S.tefOut||[];
  if(S.tefOut.length>=3){setLog("Aynı anda en fazla 3 kişiye tefe verebilirsin.","warn");save();render();return}
  if(S.gold<amt){setLog("Tefe vermek için "+amt+" altın gerekiyor.","warn");save();render();return}
  S.gold-=amt;
  const ret=Math.round(amt*(1.28+Math.random()*0.07));
  const names=["Hacı Şaban","İlyas Çelebi","Nikolaos","Sinan Kalfa","Davud"];
  S.tefOut.push({a:amt,ret,due:day()+6,to:names[rnd(names.length)],done:0,busted:0});
  S.rep=Math.max(0,(S.rep||0)-4);
  setLog("🩸 "+amt+" altın tefe verdin (6 gün sonra ~"+ret+" altın, %20 batma riski, -4 Ahi itibarı).","warn");
  beep(480,.1);save();render();
}
function tefCollect(i){
  const o=(S.tefOut||[])[i];if(!o||!o.done)return;
  S.tefOut.splice(i,1);
  if(o.busted){setLog("Batık tefe kaydı silindi.","info")}
  else{S.gold+=o.ret;S.profit+=(o.ret-o.a);setLog("💰 Tefeden "+o.ret+" altın tahsil ettin (kâr +"+(o.ret-o.a)+").","good");beep(640,.14)}
  save();render();
}
function buySmugNet(){
  if(S.smugNet)return;
  if(S.gold<1000){setLog("Gizli Mahzen için 1000 altın gerekiyor.","warn");save();render();return}
  S.gold-=1000;S.smugNet=1;S.rep=Math.max(0,(S.rep||0)-5);
  setLog("🕶️ Gizli Mahzen ağı kuruldu: kaçak satışta yakalanma riskin %40 azaldı.","good");
  beep(500,.12);save();render();
}
function tefHtml(){
  const T0=S.tef, lim=tefLimit(), room=Math.max(0,lim-(T0?T0.a:0));
  const out=S.tefOut||[];
  let h=`<h3>🩸 Tefecilik (Yeraltı)</h3><p class="key">Sarraflar kredi vermediğinde tefeciden %15 açılış farkı ve <b>günlük %4 faizle</b> (10 gün vade, gecikmede %7 + baskın) acil nakit alabilir veya elindeki altını yüksek getiriyle (%28–%35, 6 gün, %20 batma riski, -4 Ahi itibarı) tefe verebilirsin.</p>`;
  if(T0){
    const od=day()>T0.due;
    h+=`<div class="row" style="border-left-color:var(--brick)"><div class="nm"><b>Tefeci Borcun: ${T0.a} altın</b><small>${od?"⚠️ VADE GEÇTİ ("+(day()-T0.due)+"/4 gün sonra baskın!)":(T0.due-day())+" gün vade kaldı • günlük %4"}</small></div><div class="bt"><button onclick="tefPay(250)">250 öde</button><button onclick="tefPay(1000)">1000 öde</button><button onclick="tefPay(-1)">Hepsini öde</button></div></div>`;
  }
  h+=`<div class="row"><div class="nm"><b>Tefeciden Acil Nakit Al</b><small>Kullanılabilir tavan: ${room} altın (itibar -2)</small></div><div class="bt"><button onclick="tefTake(500)">500 Al</button><button onclick="tefTake(1500)">1500 Al</button><button onclick="tefTake(3000)">3000 Al</button></div></div>`;
  h+=`<div class="row"><div class="nm"><b>Tefe Ver (Yüksek Faizle Borç Dağıt)</b><small>6 gün vade • +%28–35 getiri • %20 batma riski • -4 itibar (${out.length}/3)</small></div><div class="bt"><button onclick="tefLend(1000)">1000 Ver</button><button onclick="tefLend(2500)">2500 Ver</button></div></div>`;
  h+=`<div class="row"><div class="nm"><b>🕶️ Gizli Mahzen (Kaçakçı Ağı)</b><small>Kaçak satışta yakalanma riskini %40 düşürür (-5 itibar)</small></div>${S.smugNet?`<span class="px">Aktif ✓</span>`:`<button onclick="buySmugNet()">1000 🪙</button>`}</div>`;
  out.forEach((o,i)=>{
    h+=`<div class="row"><div class="nm"><b>${o.to}</b> (${o.a} → ${o.ret} 🪙)<small>${o.busted?"💸 Borçlu kaçtı!":o.done?"✅ Vade doldu, tahsilata hazır":"⏳ "+(o.due-day())+" gün kaldı"}</small></div>${o.done?`<button onclick="tefCollect(${i})">${o.busted?"Sil":"Tahsil Et"}</button>`:`<span class="px">Bekliyor</span>`}</div>`;
  });
  return h;
}

function vkHtml(){
  S.vk=S.vk||[];const own=S.vk.map(v=>vkE(v.t,v.c)+" "+vkN(v.t,v.c)+" ("+C[v.c].n+")").join(", ")||"henüz yok";
  return `<h3>Hayır İşleri (Vakıf)</h3><p class="key">Bulunduğun şehre hayır eseri yaptır: o şehirde gümrük eser başına %1 düşer, devletle ilişkin ve itibarın artar, bir sonraki mirasına puan eklenir. Yaptırdıkların: ${own}.</p>`+VK.map((T,t)=>{const done=S.vk.some(v=>v.t===t&&v.c===S.at);return `<div class="row"><div class="nm">${vkE(t,S.at)} <b>${vkN(t,S.at)}</b><small>${T.c} altın • ilişki +${T.d}, itibar +${T.r}, miras +${T.p}</small></div>${done?`<span class="px">Var</span>`:`<button onclick="vkBuild(${t})">Yaptır</button>`}</div>`}).join("");
}
const ENG=[
 "Anadolu halıları Konya ve Aksaray çevresinde dokunurdu; sağlam ve renkli desenleri uzak ülkelere kadar ihraç edilirdi.",
 "Çin'den İpek Yolu'yla gelen ipek, Bizans ve Anadolu pazarlarında altın değerindeydi; kervansaraylar bu ticareti korurdu.",
 "Biber, tarçın ve karanfil Hint Okyanusu'ndan Mısır ve Suriye limanlarına, oradan da Venedik gemilerine ve Anadolu kervanlarına taşınırdı.",
 "Karadeniz ormanlarının kerestesi gemi ve yapı için aranırdı; Sinop ve Trabzon çevresi önemli bir kaynaktı.",
 "Tuz Gölü çevresindeki tuzlalar devlet hazinesine gelir sağlardı; eti saklamanın başlıca yolu tuzdu.",
 "Orta Anadolu'nun buğdayı şehirleri besler, kıtlık yıllarında fiyatı hızla yükselirdi.",
 "Şeker pahalı olduğu için bal başlıca tatlandırıcıydı; ilaç ve mum yapımında da kullanılırdı.",
 "Tabakhanelerde işlenen deri; ayakkabı, eyer ve kitap cildi için değerli bir zanaat malıydı.",
 "Bakır kap kacak ve para basımı için gerekliydi; Ergani çevresindeki madenler Anadolu'nun önemli kaynağıydı.",
 "Üzüm hem sofralık hem şarap ve pekmez için yetiştirilirdi; Anadolu ve Kıbrıs bağları ünlüydü.",
 "Selçuklu çinisi, Konya'daki saray ve medreselerde kullanılan firuze ve lacivert sırlı kaplamalarıyla tanınır.",
 "En pahalı baharatlardan biridir; bir gram için yüzlerce çiçek gerekir. Boya ve ilaç olarak da kullanılırdı.",
 "Afganistan madenlerinden gelen lacivert taş, ressamların en değerli mavi boyasının hammaddesiydi.",
 "Gül yapraklarından damıtılan gülsuyu tatlılarda, ilaçlarda ve ikram geleneğinde kullanılırdı.",
 "Ege, Akdeniz ve Suriye zeytinyağı; yemek, aydınlatma ve sabun için temel maldı.",
 "Şap, kumaş boyamada rengi sabitleyen bir maddedir; Afyon'un eski adı Karahisar-ı Şap'tır ve bölge bu madeniyle ünlüydü.",
 "Ankara keçisinin tiftiğinden dokunan sof, hafif ve parlak bir kumaştı; Ankara'nın ihraç malıydı.",
 "Kurutulmuş incir uzun yolculuklar için dayanıklı bir yiyecekti; Ege'den limanlara taşınırdı.",
 "Baltık kıyısından gelen kehribar, takı ve nazarlık olarak çok değerliydi; kervan yollarıyla Doğu'ya ulaşırdı.",
 "Akdeniz kıyılarında yetişen keçiboynuzu, tatlandırıcı ve hayvan yemi olarak kullanılırdı.",
 "Kıbrıs'ın tatlı şarabı (Commandaria), Orta Çağ'da Avrupa saraylarında aranan bir lezzetti.",
 "Şeker kamışı Suriye ve Kıbrıs'ta yetiştirilip işlenirdi; Haçlılar sayesinde Avrupa'da lüks bir mal oldu.",
 "Külçe altın hem Selçuklu dinarı hem de Venedik dukası darphanelerinin temel emtiasıydı; Kahire ve Bağdat sarraflarında yüksek hacimle el değiştirirdi.",
 "Anadolu'nun Gümüşhane, Larende ve Bayburt madenlerinden çıkarılan gümüş, dirhem basımında ve Doğu-Batı kervan ticaretinde başlıca ödeme aracıydı.",
 "Toroslar ve Anadolu demir ocaklarından çıkarılan cevher, Kayseri ve Şam'daki demircilerde kılıç çeliği ve tarım aletine dönüşürdü.",
 "Bakırla karıştırılıp tunç ve bronz yapımında kullanılan kalay, Akdeniz ve Basra limanlarından kervanlarla Anadolu içlerine taşınırdı.",
 "Konya ve Ladik çevresinden çıkarılan cıva, altın arıtma, ayna sırlama ve tıpta aranan nadir bir simya madeniydi.",
 "Basra Körfezi ve Hürmüz dalgıçlarının çıkardığı doğal inciler, saray takıları ve hilat süslemeleri için servet değerindeydi.",
 "Marmara Adası ve Afyon ocaklarından kesilen beyaz mermer, Selçuklu medreseleri, kervansaray portalleri ve cami sütunlarında kullanılırdı.",
 "Orta Asya ve Tibet'ten İpek Yolu'yla Tebriz ve Bağdat'a ulaşan misk, dönemin en kalıcı ve değerli koku ham maddesiydi.",
 "İpek Yolu'ndan İran ve Anadolu'ya gelen ince sırlı porselen kaplar, saray sofralarının ve emir konaklarının en gözde lüks eşyasıydı.",
 "Nil Deltası ve Batı Anadolu'da dokunan hafif keten kumaşlar, sıcak iklimlerde hem günlük giyim hem gemi yelkeni için aranırdı.",
 "Güney Arabistan ve Şam üzerinden gelen günlük ve buhur, mabetlerde, şifahanelerde ve saray törenlerinde yakılırdı.",
 "Karadeniz ve Kafkasya ormanlarından Sinop ve Trabzon iskelelerine indirilen samur ve tilki kürkleri, kış aylarında yüksek kâr getirirdi.",
 "Halep ve Antakya'da defne ve zeytinyağından kaynatılan sert kalıp sabunlar, Doğu Akdeniz'in en ünlü ihraç ürünlerinden biriydi.",
 "Şam ve Konstantinopolis atölyelerinde üflenen renkli cam kandil ve şişeler, kervanlarla dört bir yana taşınırdı.",
 "Karadeniz kıyılarında yetişen fındık, uzun yolculuklara dayanıklı bir azık ve kıymetli bir ihraç ürünüydü.",
 "Anadolu ve bozkır pazarlarında alınıp satılan sığırlar hem tarım gücü hem de et ve deri kaynağıydı.",
 "Sulu nehir boyları ve delta ovalarında beslenen manda, ağır yük çekiminde ve süt ürünlerinde değerliydi.",
 "Anadolu yaylalarının başlıca sürüsü olan koyun; yün, et ve peynir üretiminin temel direğiydi.",
 "Özellikle Ankara ve Toros dağlık bölgelerinde yetiştirilen keçi, tiftik ve deri ticaretinin vazgeçilmeziydi.",
 "Nil Deltası, Mezopotamya ve Gilan ovalarında yetiştirilen pirinç, saray mutfaklarının ve uzun kervanların temel erzağıydı.",
 "Basra, Hicaz ve Mısır vahalarından yüklenen hurma, bozulmadan aylarca dayanmasıyla çöl kervanlarının vazgeçilmez azığıydı.",
 "Anadolu yaylaları, Balkanlar ve bozkırlarda üretilen tulum ve salamura peynirler, kalelerin ve yolculukların başlıca protein kaynağıydı.",
 "Çukurova, Suriye ve Gucerat'ta ekilen pamuk, dokuma tezgâhlarının ham maddesi olarak Akdeniz'den İpek Yolu'na taşınırdı.",
 "Anadolu ve Hindistan'dan çıkarılan kökboya ve çivit, halı, ipek ve sof kumaşlarına canlı rengini veren en aranan lonca maddesiydi.",
 "Semerkant, Bağdat ve Şam imalathanelerinde üretilen keten ve paçavra kâğıdı, medreselerin ve devlet divanlarının temel ihtiyacıydı.",
 "Şam ve Hint ocaklarında dövülen menevişli pota çeliği, hem kılıç ustalığında hem de zırh yapımında eşsiz bir lüks ticaret malıydı.",
 "Türkmen yaylaları, Kıpçak bozkırı ve Necd çöllerinde yetiştirilen binek ve savaş atları, dönemin en yüksek değerli canlı malıydı.",
 "Anadolu ve Mezopotamya'da hem hayvan yemi hem de bira ve ekmek yapımı için en çok ekilen tahıldı.",
 "Kurağa dayanıklı darı, özellikle kırsal bölgelerde ve kıtlık yıllarında halkın temel ekmeğini oluştururdu.",
 "Uzun süre saklanabilen nohut, kervan hanlarında ve kışlık ambarlarda en çok aranan bakliyattı.",
 "Besleyici ve ucuz olan mercimek, Anadolu'dan Mısır'a kadar tüm kervansaray mutfaklarının baş tacıydı.",
 "Akdeniz ve Ege kıyılarından toplanan salamura zeytin, hem kahvaltılık hem de yağ ham maddesiydi.",
 "Karadeniz ve İç Anadolu vadilerinden gelen ceviz, besin değeri yüksek bir kervan azığıydı.",
 "Akdeniz ve İran bahçelerinin kıymetli yemişi badem, saray tatlılarında ve ilaç yapımında kullanılırdı.",
 "Üzüm ve duttan kaynatılan pekmez, şekere göre daha ucuz bir enerji kaynağı olarak kışın çok satılırdı.",
 "Yayla hayvancılığının temel ürünü tereyağı, tulumlarda saklanıp büyük şehirlere taşınırdı.",
 "Çöl ve İpek Yolu'nun yük gemisi olan deve, kervan kapasitesini artıran en stratejik canlı hayvandı.",
 "Bozkır ve Anadolu sürülerinden kırkılan yün, halı ve kışlık kumaş dokumacılığının ham maddesiydi.",
 "Tabakhanelerde işlenip boyanan sahtiyan ve kösele deriler, çizme ve zırh yapımında yüksek değer görürdü.",
 "Kiliseler, camiler ve saraylar için dumansız mum yapımında kullanılan balmumu değerli bir ticaret malıydı.",
 "Yemek, kandil ve sabun üretiminde kullanılan don yağı, kalabalık şehirlerde sürekli talep görürdü.",
 "Kışlık giysi ve kaftan yapımında kullanılan dayanıklı yünlü kumaşlar kuzey pazarlarında çok aranırdı.",
 "Çukurova ve Suriye tezgâhlarında dokunan hafif pamuklu kumaşlar sıcak iklimlerde hızla satılırdı.",
 "Göçebe çadırları, çizmeler ve kervan örtüleri için sıkıştırılmış yünden yapılan keçe vazgeçilmezdi.",
 "Anadolu Türkmen köylerinde dokunan nakışlı kilimler, hafifliği ve dayanıklılığıyla her pazarda alıcı bulurdu.",
 "Kökboya ve çivit ile renklendirilen lüks kumaşlar, soyluların ve saray mensuplarının gözdesiydi.",
 "Eğrilmiş yün, pamuk ve keten iplikleri, dokuma atölyesi bulunan şehirlerde ham madde olarak satılırdı.",
 "Çatı kaplaması, boru yapımı ve gümüş arıtımında kullanılan ağır kurşun, maden şehirlerinden çıkarılırdı.",
 "Sivas ve Konya demircilerinin dövdüğü balta, saban ve çekiçler tarım ve inşaat için her yerde aranırdı.",
 "Erzincan ve Diyarbakır ustalarının kalayladığı bakır kazan ve siniler, çeyiz ve mutfak ticaretinin gözdesiydi.",
 "Hindistan'ın Malabar kıyılarından Kızıldeniz üzerinden gelen karabiber, altın değerinde en popüler baharattı.",
 "Seylan ve Hint yolundan gelen kokulu tarçın kabukları, saray mutfaklarında ve şerbetlerde kullanılırdı.",
 "Doğu adalarından gelen karanfil, hem baharat hem de diş ve ilaç karışımlarında kullanılan çok nadir bir üründü.",
 "Kurutulmuş zencefil kökü, kış aylarında ısıtıcı özelliğiyle hekimlerin ve tüccarların aradığı bir baharattı.",
 "Suriye ve Anadolu mutfağının vazgeçilmezi kimyon, etleri korumak ve tatlandırmak için bolca tüketilirdi.",
 "Güney Anadolu ve Suriye tepelerinden toplanan ekşi sumak, yemeklere lezzet veren bölgesel bir baharattı.",
 "Mezopotamya ve Akdeniz'de yetiştirilen kişniş tohumu, baharat karışımlarının ve turşuların temel öğesiydi.",
 "Doğu Afrika ve Nubya'dan Kızıldeniz yoluyla gelen fildişi, oyma ustalarının ve sarayların lüks malzemesiydi.",
 "Yakut, zümrüt ve firuze gibi kıymetli taşlar, az yer kaplayıp çok yüksek kâr getiren nadir hazinelerdi.",
 "Çin ve İran'dan kervanlarla gelen işlemeli ithal ipekler, Venedik ve Bizans saraylarında rekor fiyata satılırdı.",
 "Çam ormanlarından elde edilen katran, gemi kalafatlamada ve ahşap korumada liman şehirlerinin baş ihtiyacıydı.",
 "Ağaç reçinesi; tütsü, vernik ve gemi bakımında kullanılan hafif ama kıymetli bir orman ürünüydü.",
 "Su küpleri ve erzak kapları için üretilen pişmiş çömlekler, günlük yaşamın en yaygın zanaat malıydı.",
 "İs, mazı ve zamktan yapılan kalıcı kâtip mürekkebi, medrese ve divan merkezlerinde yüksek kâr bırakırdı.",
 "Adaçayı, kekik ve doğadan toplanan şifalı otlar, darüşşifaların ve aktarların temel ilacıydı.",
 "İznik, Trabzon ve Ege bağlarından çıkan yıllanmış şaraplar, Bizans ve Latin limanlarında yüksek rağbet görür; Müslüman ülkelerde satılmaz.",
 "Deşt-i Kıpçak bozkırlarında kısrak sütünden mayalanan kımız, bozkır beylerinin ve kuzey kervanlarının geleneksel içkisidir.",
 "Macaristan, Balkanlar ve Kafkas hanlarında arpadan mayalanan bira, kuzey yollarının en yaygın içeceğidir.",
 "Bal ve dağ otlarıyla mayalanan hidromel (bal şarabı), Avrupa ve Kafkas saraylarında kıymetli bir içkidir.",
 "Gucerat ve Dekkan kıyılarında hurma özü ve pirinçten damıtılan geleneksel Hint içkisi, yalnızca Hindu ve liman pazarlarında bulunur."
];
const ENS={
 seljuk:["Anadolu Selçuklu Devleti","I. Alaeddin Keykubad döneminde (1220-1237) kervansaraylar ve Alanya, Sinop gibi liman şehirleriyle ticaretin altın çağı yaşandı."],
 nicaea:["İznik İmparatorluğu","Latin istilasından kaçan Bizans soyluları Laskaris hanedanıyla İznik'te devleti sürdürdü; 1261'de Konstantinopolis geri alındı."],
 trebizond:["Trabzon İmparatorluğu","1204'te kurulan Rum devleti, İpek Yolu'nun Karadeniz kapısı olarak zenginleşti ve 1461'e kadar yaşadı."],
 cilicia:["Kilikya Ermeni Krallığı","Akdeniz limanları ve Venedik-Ceneviz imtiyazlarıyla Doğu-Batı ticaretinin köprüsüydü; Ayas önemli bir limandı."],
 artuqid:["Artuklular","Diyarbakır, Mardin ve Hasankeyf çevresinde hüküm süren Türkmen beylikleri; köprü, medrese ve bakır madenleriyle bilinir."],
 ayyubid:["Eyyubiler / Memlükler","Selahaddin'in kurduğu hanedan Mısır ve Suriye'yi yönetti; yerini Memlükler aldı (Mısır'da 1250, Suriye'de 1260)."],
 cyprus:["Kıbrıs Krallığı (Lüzinyan)","Lüzinyan hanedanı 1192'den beri adayı yönetiyordu; ada Haçlı Doğusu ile Avrupa arasında ticaret üssüydü."],
 latin:["Latin İmparatorluğu","Dördüncü Haçlı Seferi'nden sonra Konstantinopolis'te kurulan Katolik devlet; Venedik'in ticari imtiyazlarına dayanırdı."],
 georgia:["Gürcistan Krallığı","Kraliçe Tamar döneminde (1184-1213) altın çağını yaşadı; Moğol istilasına kadar Kafkasya'nın güçlü devletiydi."],
 abbasid:["Abbasi Halifeliği","Bağdat'taki halifelik İslam dünyasının dinî merkeziydi; 1258'de Moğollar şehri alınca sona erdi."],
 jerusalem:["Kudüs Krallığı","Haçlıların kıyı devleti; Akka, Doğu-Batı ticaretinin en işlek limanlarından biriydi ve 1291'de düştü."],
 hospitaller:["Hospitaller Şövalyeleri","Hacıları koruyan ve hasta bakan askerî tarikat; Akka ve Kıbrıs'ta güçlü mülkleri ve ticaret ayrıcalıkları vardı."],
 athens:["Atina Dukalığı","Dördüncü Haçlı Seferi sonrası Frank şövalyelerin kurduğu dukalık; Akropolis'i kale olarak kullandılar."],
 byzantine:["Bizans İmparatorluğu (1261)","Konstantinopolis'in geri alınmasıyla Palaiologos hanedanı Bizans'ı yeniden kurdu; Cenevizliler ticaret ayrıcalığı kazandı."],
 ilkhanate:["İlhanlı Devleti","Hülagü'nün Bağdat'ı almasıyla kurulan Moğol devleti; Tebriz önemli bir ticaret merkezi oldu."]
 ,antioch:["Antakya Prensliği ve Trablus Kontluğu","IV. Bohemund hem Antakya'yı hem Trablus'u yönetiyordu; Haçlı Doğusu'nun kuzey kapısı ve İtalyan tüccarların uğrak yeriydi."],
 khwarazm:["Harzemşahlar (Celaleddin Mengüberti)","Moğol istilasından kaçan son Harzemşah Celaleddin, Tebriz ve Gence'ye hâkim oldu; 1231'de öldürülünce devleti dağıldı."],
 venice:["Venedik Cumhuriyeti (Girit)","Venedik 1211'den beri Girit'i yönetiyor, Kandiye'yi Doğu Akdeniz ticaretinin ana üssü yapıyordu."],
 mongol:["Moğol İmparatorluğu","1231'den itibaren Azerbaycan ve İran'a yerleşen Moğollar, 1258'de Bağdat'ı alıp İlhanlı Devleti'ne dönüştü."],
 kipchak:["Kıpçak Bozkırı / Altın Orda","Karadeniz'in kuzeyi ve İtil boyundaki bozkırlar kürk, deri ve kuzey kervanlarının kavşağıydı; 1240'larda Altın Orda'ya bağlandı."],
 rasulid:["Resûlîler","Yemen'de Taiz ve Aden'i yöneten hanedan, Hint Okyanusu ile Kızıldeniz arasındaki baharat ve buhur ticaretini denetlerdi."],
 uyunid:["Uyûnîler","Basra Körfezi kıyısındaki El-Ahsâ vahalarında hüküm süren emirlik, inci avcılığı ve kervan yollarıyla tanınırdı."],
 oman:["Umman Emirliği","Hürmüz Boğazı'nın güney kapısındaki Umman, Hint Okyanusu denizciliği ve buhur ticaretinin kadim üssüydü."],
 arab:["Arap Kabileleri (Necd)","Orta Arabistan'ın El-Yemâme vahası ve çöl yolları Hicaz ile Basra Körfezi kervanlarını birbirine bağlardı."],
 chagatai:["Çağatay / Doğu Moğolları","Mâverâünnehir ve Türkistan'daki İpek Yolu şehirleri Buhara, Semerkant ve Kaşgar üzerinden Çin ile Batı'yı buluştururdu."],
 gujarat:["Gucerat (Çaulukyalar)","Hindistan'ın batı kıyısındaki Anhilvâra ve Kanbâyat limanları pamuklu dokuma, baharat ve Hint Okyanusu ticaretinin kalbiydi."],
 yadava:["Yadava Krallığı (Dekkan)","Orta Hindistan'ın Devagiri ve Tâna limanları üzerinden Arap Denizi'ne açılan güçlü Dekkan devletiydi."],
 rajput:["Raciput Beylikleri","Kuzeybatı Hindistan'da Gucerat ile Delhi arasındaki çöl ve kale geçitlerini tutan savaşçı hanedanlardı."],
 delhi:["Delhi Sultanlığı","Kuzey Hindistan'ın en büyük İslam sultanlığı; Multan, Lahor ve Delhi üzerinden İpek Yolu ile Hint ticaretini birleştirirdi."],
 bulgar:["İkinci Bulgar İmparatorluğu","Tırnova merkezli krallık, Tuna ve Balkan geçitleriyle Karadeniz limanları arasındaki tahıl, bal ve kereste ticaretini yönetirdi."],
 epirus:["Epir Despotluğu","Arta merkezli Rum devleti, Adriyatik kıyısındaki Draç limanı üzerinden İtalya ile Balkan ticaretini bağlardı."],
  serbia:["Sırbistan Krallığı","Nemanjić hanedanı yönetiminde gümüş madenleri ve Kotor limanıyla Balkanlar ile Adriyatik arasındaki kilit krallık."],
  bosnia:["Bosna Banlığı","Dinar Alpleri'nin kalbinde gümüş, demir ve kürk ticaretiyle öne çıkan özerk banlık."],
  achaea:["Ahaya Prensliği","Dördüncü Haçlı Seferi sonrası Mora Yarımadası'nda kurulan, ipek ve şarap üretimiyle ünlü Frank prensliği."],
  ragusa:["Ragusa Cumhuriyeti","Dubrovnik merkezli, Balkan madenlerini Venedik ve Akdeniz limanlarına taşıyan deniz cumhuriyeti."],
 hungary:["Macaristan Krallığı","Tuna boyundaki Belgrad ve Erdel kapısı Braşov ile Orta Avrupa'nın gümüş, tuz ve maden ticaretini elinde tutardı."],
 makuria:["Makurya Krallığı","Dongola merkezli Hristiyan Nubya krallığı, Nil boyunca Mısır ile altın, fildişi ve buhur ticareti yapardı."],
 alodia:["Alodya Krallığı","Mavi ve Beyaz Nil kavşağındaki Soba şehrinden yönetilen Nubya krallığı, Doğu Afrika kervan yollarının durağıydı."],
 ethiopia:["Habeşistan (Zagve Hanedanı)","Aksum ve Kızıldeniz iskelesi Masavva üzerinden Aden ve Hicaz ile altın, misk ve buhur ticareti yapardı."],
 kilwa:["Kilva Sultanlığı","Doğu Afrika kıyısındaki Swahili Sultanlığı; Büyük Zimbabve altını, fildişi, kehribar ve baharatı Aden, Umman ve Hindistan limanlarına bağlardı."],
 almohad:["Muvahhidler Halifeliği","Mağrib ve Endülüs'e hükmeden halifelik; Marrâkeş, Fâs, İşbîliye ve Tûnus üzerinden Sahra altını, zeytinyağı, deri ve Endülüs ipeğini Akdeniz'e taşırdı."],
  hafsid:["Hafsîler Devleti","1229'da Ebû Zekeriyyâ Yahyâ tarafından Tunus merkezli kurulan; Akdeniz ve Sahra kervan yollarını birleştiren güçlü İfrîkıye devleti."],
 song:["Güney Song Hanedanlığı","Hangcou, Zeytun ve Kanton limanlarıyla dünyanın en yoğun deniz ticaretini yürüten Çin hanedanı; porselen, ipek ve çay üretiminde rakipsizdi."],
 jin:["Jin Hanedanlığı","Kuzey Çin'i Kaifeng ve Çangan merkezli yöneten Curçen hanedanı; kağıt, çini, demir ve İpek Yolu ticaretiyle öne çıkardı."],
 kakatiya:["Kakatiya Krallığı","Doğu Dekkan'da Varangal merkezli krallık; kıymetli taşlar, pamuk dokuma ve karabiber ticaretiyle bilinirdi."],
 chola:["Çola & Pandya","Güney Hindistan kıyılarında Kaliküt ve Tanjore limanlarıyla baharat, inci ve sandal ağacı ticaretini yöneten denizci krallıklar."],
 tibet:["Tibet Beylikleri","1229'da Sakya ve yerel manastır beyliklerinin yönettiği Tibet platosu; misk, yak yünü, altın ve çay kervanlarıyla Hindistan ile Çin'i bağlardı."],
 castile:["Kastilya Krallığı","III. Fernando yönetimindeki İberya'nın en güçlü Hristiyan krallığı; yün, demir ve şarap ticaretiyle öne çıkardı."],
 portugal:["Portekiz Krallığı","Atlas Okyanusu kıyısında Lizbon limanıyla balık, tuz, zeytinyağı ve deniz ticareti yürüten krallık."],
 aragon:["Aragon Tacı","I. Jaime döneminde Barselona ve Balear adaları üzerinden Batı Akdeniz ticaretine yön veren denizci krallık."],
 sicily:["Sicilya Krallığı","İmparator II. Friedrich'in Palermo ve Napoli merkezli devleti; tahıl, ipek, kükürt ve Akdeniz deniz ticaretiyle zengindi."],
 papal:["Papalık Devleti","Orta İtalya'da Roma merkezli ruhani ve siyasi güç; parşömen, kitap ve lüks malların önemli pazarıydı."],
 genoa:["Ceneviz Cumhuriyeti","Venedik'in baş rakibi olan denizci cumhuriyet; Doğu Akdeniz ve Karadeniz kolonileriyle baharat ve ipek taşırdı."],
 florence:["Floransa Cumhuriyeti","Arno vadisinde yükselen zanaat ve bankacılık merkezi; ince çuha, ipek dokuma ve altın florin ticaretiyle Avrupa'yı Akdeniz'e bağlardı."]
};
const ENCL=[
 ...ENG.map((t,i)=>({id:"g"+i,c:0,n:G[i][0],e:G[i][1],t,h:"Bu malı al ya da sat.",u:()=>!!(S.tg&&S.tg[i])})),
 ...Object.keys(ENS).map(k=>({id:"s"+k,c:1,n:ENS[k][0],e:"🏛️",t:ENS[k][1],h:k==="hospitaller"?"Hospitalier ile ticaret anlaşması imzala.":k==="byzantine"||k==="ilkhanate"||k==="mongol"?"Tarihî olay gerçekleşince bu devletin bir şehrini ziyaret et.":"Bu devletin bir şehrini ziyaret et.",u:()=>k==="hospitaller"?!!(S.tr&&S.tr[TR.length-1]):!!(S.vs&&S.vs[k])}))
];
let encTab=-1;
function encCheck(){
  S.ency=S.ency||[];S.vs=S.vs||{};S.vs[C[S.at].st]=1;let k=0;
  ENCL.forEach(e=>{if(!S.ency.includes(e.id)&&e.u()){S.ency.push(e.id);S.gold+=20;S.xp=(S.xp||0)+10;k=1;setLog("📖 Ansiklopedi: "+e.n+" (+20 altın)","good")}});
  return k;
}
function encHtml(){
  S.ency=S.ency||[];
  let h=`<h3>Ansiklopedi (${S.ency.length}/${ENCL.length})</h3><p class="key">Malları ticaret ettikçe ve devletleri ziyaret ettikçe maddeler açılır; her madde +20 altın verir.</p><div class="bt"><button onclick="encTab=encTab===0?-1:0;render()">📦 Mallar</button><button onclick="encTab=encTab===1?-1:1;render()">🏛️ Devletler</button></div>`;
  if(encTab>=0)h+=ENCL.filter(e=>e.c===encTab).map(e=>{const ok=S.ency.includes(e.id);return `<div class="row ach${ok?"":" lock"}"><div class="nm">${ok?e.e+" <b>"+e.n+"</b>":"🔒 <b>???</b>"}<small>${ok?e.t:e.h}</small></div></div>`}).join("");
  return h;
}
const QD=[
 {t:"trips",x:"{n} sefer tamamla",n:[2,4],r:150},
 {t:"profit",x:"{n} altın kâr et",n:[500,900],r:200,sc:1},
 {t:"sell",x:"{n} satış yap",n:[4,7],r:120},
 {t:"buy",x:"{n} alım yap",n:[4,7],r:120},
 {t:"cv",x:"Kervanların {n} sefer bitirsin",n:[2,3],r:180},
 {t:"gift",x:"Bir devlete hediye gönder",n:[1,1],r:150},
 {t:"ws",x:"Atölyeden stok al",n:[1,2],r:130}
];
const QW=[
 {t:"trips",x:"{n} sefer tamamla",n:[15,22],r:700},
 {t:"profit",x:"{n} altın kâr et",n:[4000,6500],r:1000,sc:1},
 {t:"cv",x:"Kervanların {n} sefer bitirsin",n:[8,12],r:800},
 {t:"gift",x:"Devletlere {n} hediye gönder",n:[3,5],r:600},
 {t:"sell",x:"{n} satış yap",n:[20,30],r:600},
 {t:"enc",x:"Ansiklopedide {n} yeni madde aç",n:[2,4],r:700},
 {t:"vk",x:"Bir hayır eseri yaptır",n:[1,1],r:900}
];
const CNT={trips:()=>S.trips||0,profit:()=>S.profit||0,sell:()=>S.nSell||0,buy:()=>S.nBuy||0,cv:()=>S.nCv||0,gift:()=>S.nGift||0,ws:()=>S.nWs||0,vk:()=>(S.vk||[]).length,enc:()=>(S.ency||[]).length};
const qProg=q=>{const c=CNT[q.t]();if(c<q.b)q.b=c;return Math.min(q.n,Math.max(0,c-q.b))};
function qNew(D){
  const m=1+Math.floor(lvl()/4)*.4;
  return [...D].sort(()=>Math.random()-.5).slice(0,3).map(q=>{let n=q.n[0]+rnd(q.n[1]-q.n[0]+1);if(q.sc)n=Math.max(50,Math.round(n*m/50)*50);return{t:q.t,x:q.x,n,r:q.r,b:CNT[q.t](),c:0}});
}
function qCheck(){
  const dk=localKey(new Date()),wk=Math.floor(((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5+3)/7);let k=0;
  if(!S.dq||S.dq.k!==dk){S.dq={k:dk,l:qNew(QD),all:0};k=1}
  if(!S.wq||S.wq.k!==wk){S.wq={k:wk,l:qNew(QW),all:0};k=1}
  return k;
}
function qClaim(w,i){
  const Q=w?S.wq:S.dq,q=Q&&Q.l[i];if(!q||q.c||qProg(q)<q.n)return;
  q.c=1;S.gold+=q.r;S.xp=(S.xp||0)+q.r/10;S.qDone=(S.qDone||0)+1;
  let m="Görev tamamlandı: +"+q.r+" altın.";
  if(!Q.all&&Q.l.every(x=>x.c)){Q.all=1;const b=w?1500:300;S.gold+=b;m+=" Tüm "+(w?"haftalık":"günlük")+" görevler bitti, bonus +"+b+" altın!"}
  setLog(m,"good");beep(700,.15);save();render();
}
function qHtml(){
  if(!S.dq||!S.wq)qCheck();
  const sec=(t,Q,w,nt)=>`<h3>${t}</h3><p class="key">${nt}</p>`+Q.l.map((q,i)=>{const p=qProg(q),ok=p>=q.n,f=v=>v.toLocaleString("tr-TR");return `<div class="row ach${q.c?" lock":""}"><div class="nm"><b>${q.x.replace("{n}",f(q.n))}</b><small>${f(p)}/${f(q.n)} • ödül ${q.r} altın</small></div>${q.c?`<span class="px">✓</span>`:ok?`<button onclick="qClaim(${w},${i})">Al</button>`:`<span class="px">%${Math.round(p/q.n*100)}</span>`}</div>`}).join("");
  return sec("Günlük Görevler",S.dq,0,"Her gün yenilenir. Üçünü de bitirirsen +300 altın bonus.")+sec("Haftalık Görevler",S.wq,1,"Her hafta (Pazartesi) yenilenir. Üçünü de bitirirsen +1500 altın bonus.");
}
const TRAITS={
  pazar:{e:"🏛️",n:"Büyük Pazar",d:"Satışlarda +%3 fiyat",sp:.03},
  liman:{e:"⚓",n:"Liman",d:"Gümrük −%1",tx:-.01},
  serbest:{e:"🕊️",n:"Serbest Liman",d:"Gümrük −%2",tx:-.02},
  medrese:{e:"📚",n:"İlim Merkezi",d:"Satışlardan +%25 tecrübe",xp:.25},
  hac:{e:"🧭",n:"Hac Yolu",d:"Gülsuyu, Kehribar ve Baharat satışında +%8",pm:[13,18,2],pb:.08},
  zanaat:{e:"🔨",n:"Zanaat Merkezi",d:"Buradaki atölyeler %15 hızlı üretir",ws:.15},
  elci:{e:"🎖️",n:"Elçilik Merkezi",d:"Devlet hediyeleri %25 ucuz",dg:.25}
};
const CTR={"Konya":["pazar", "medrese", "elci"],"Kayseri":["pazar", "medrese"],"Sivas":["pazar", "medrese"],"Trabzon":["pazar", "elci"],"Diyarbekir":["pazar", "elci"],"Tiflis":["pazar", "medrese", "elci"],"Selanik":["pazar", "serbest"],"Konstantinopolis":["pazar", "medrese", "elci"],"Halep":["pazar", "zanaat"],"Şam":["pazar", "medrese", "hac", "elci"],"Bağdat":["pazar", "medrese", "elci"],"Musul":["pazar"],"Tebriz":["pazar", "medrese", "zanaat", "elci"],"İsfahan":["pazar", "zanaat"],"Gence":["pazar"],"Basra":["pazar"],"Kandiye":["pazar", "serbest", "elci"],"Hemedan":["pazar", "medrese", "elci"],"Antakya":["pazar", "elci"],"Nikosia":["serbest", "elci"],"Hanya":["serbest"],"Akka":["serbest", "elci"],"Trablus":["serbest"],"Rodos":["serbest"],"Tırnova":["pazar","elci"],"Filibe":["pazar","zanaat"],"Sofya":["pazar","zanaat"],"Varna":["serbest"],"Silistre":["pazar"],"Vidin":["pazar"],"Niş":["zanaat"],"Üsküp":["pazar"],"Ohri":["zanaat"],"Draç":["serbest","elci"],"Arta":["pazar","elci"],"Mistra":["zanaat"],"Belgrad":["pazar","elci"],"Braşov":["pazar","zanaat"],"Yaş":["pazar"],"Harezm":["pazar","medrese","zanaat"],"Asvan":["pazar"],"Dongola":["pazar","elci"],"Soba":["pazar"],"Aksum":["pazar","elci"],"Masavva":["serbest"],"Antalya":["serbest"],"Nikaia":["medrese", "zanaat", "elci"],"Kûfe":["medrese", "hac"],"Kerbela":["medrese", "hac"],"Erbil":["medrese"],"Hille":["medrese", "zanaat"],"Kudüs":["hac", "elci"],"Busra":["hac"],"Kerek":["hac"],"Gazze":["hac"],"Vâsıt":["hac"],"Yafa":["hac"],"Ankara":["zanaat"],"Karahisar":["zanaat"],"Rey":["zanaat"],"Prusa":["zanaat"],"Ayıntab":["zanaat"],"Ruha":["zanaat"],"Tokat":["zanaat"],"Amasya":["zanaat"],"Hama":["zanaat"],"Maraş":["zanaat"],"Meraga":["zanaat"],"Sis":["elci"],"Atina":["elci"]};
const CNOTE={"Konya": "Selçuklu başkenti; Mevlana'nın şehri, halı ve çini ile ünlü.", "Kayseri": "Kervan yollarının kavşağı; Gevher Nesibe Şifahanesi ve medreseleriyle ilim şehri.", "Sivas": "Doğu ticaret yolunun kapısı; Şifaiye Medresesi ile tanınır.", "Antalya": "Selçukluların güney limanı; Akdeniz ticaretinin Anadolu kapısı.", "Alanya": "Keykubad'ın fethettiği, tersaneli kale şehri.", "Sinop": "Karadeniz'in Selçuklu limanı; tersane ve kereste ticareti.", "Ankara": "Sof kumaşının ve Ankara keçisinin şehri.", "Trabzon": "Komnenos hanedanının başkenti; İpek Yolu'nun Karadeniz limanı.", "Konstantinopolis": "Latin İmparatorluğu'nun başkenti; limanlarda İtalyan koloniler.", "Atina": "Frank dukalığının merkezi; Akropolis kale olarak kullanılır.", "Bağdat": "Abbasi halifelerinin şehri; bilim ve ticaretin kadim merkezi.", "Şam": "Eyyubi Suriyesi'nin kalbi; çelik ve dokumayla ünlü.", "Halep": "Kervan yollarının kavşağı; sabun ve kumaş ticareti.", "Kudüs": "Üç dinin kutsal şehri; hacıların yolu burada kesişir.", "Akka": "Doğu'nun en işlek Haçlı limanı; İtalyan koloniler mahalle mahalle bölünmüş.", "Nikosia": "Lüzinyan kralların başkenti; Kıbrıs şarabı ve şekeri.", "Tiflis": "Gürcü krallığının başkenti; Kafkasya yollarının düğümü.", "Musul": "Dicle kıyısında zengin tüccar şehri.", "Prusa": "İpek dokumacılığıyla bilinir.", "Smyrna": "Ege'nin limanı; incir ve üzüm ihracatı.", "Nikaia": "İznik İmparatorluğu'nun başkenti; çini ustalarıyla ünlü.", "Humus": "Asi Nehri vadisinin verimli tarım şehri.", "Lazkiye": "Antakya Prensliği'nin limanı; zeytinyağı ve kereste yüklenir.", "Antakya": "Prensliğin başkenti; Asi Nehri vadisinde kadim bir ticaret kavşağı.", "Trablus": "Haçlı kontluğunun liman şehri; şeker ve zeytinyağı.", "Beyrut": "Ibelin ailesinin kıyı şehri; Şam'ın Akdeniz kapısı.", "Sayda": "Küçük bir kale-liman; Haçlılar ve Eyyubiler arasında paylaşılır.", "Sur": "Haçlı limanı; şeker kamışı ve mor boya geleneği.", "Yafa": "Kudüs hacılarının çıkış limanı.", "Gazze": "Mısır yolunun kapısı; kervanlar burada soluklanır.", "Balbek": "Roma tapınaklarıyla ünlü; Şam ve Humus arasında ticaret durağı.", "Busra": "Hac yolunda taştan kalesi olan eski Roma kenti.", "Kerek": "Eyyubi şehzadesinin kalesi; hac ve Mısır yolu üzerinde.", "Tedmür": "Çölün ortasında antik Palmira kalıntıları; kervanların vahası.", "Rakka": "Fırat kıyısında eski Abbasi sarayları şehri.", "Ruha": "Peygamber İbrahim'in şehri; Haçlı Edessa'sı olarak da bilinir.", "Harran": "Bereketli ovada eski bilim ve ticaret şehri.", "Ayıntab": "Halep ile Anadolu arasında geçit şehri; bağlarıyla bilinir.", "Menbiç": "Halep'in doğusunda Fırat yolunun durağı.", "Samarra": "Abbasi halifelerinin eski başkenti; Dicle kıyısında kalıntılar şehri.", "Tikrit": "Selahaddin'in doğduğu şehir; Dicle'de kervan durağı.", "Hille": "Fırat şehri; Bağdat'ın güney tarım üssü.", "Kerbela": "Hüseyin'in türbesiyle hac şehri.", "Kûfe": "İslam'ın eski ilim şehri; hac yolu üzerinde.", "Vâsıt": "Basra yolunun ortasındaki kadim şehir.", "Basra": "Körfez'in kapısı; Hint Okyanusu baharatı ve inci buradan geçer.", "Erbil": "Kalesi ve minaresiyle bilinen eski şehir.", "Kerkük": "Doğu Irak'ın yol kavşağı ve tarım bölgesi.", "Sincar": "Dağ eteğindeki kale şehri; Musul ve Cezire yolunda.", "Nusaybin": "Cezire kervan yolunun eski şehri.", "Rodos": "Ege'nin doğusunda stratejik liman adası; İznik hâkimiyetinde.", "Kandiye": "Venedik'in Girit başkenti; Doğu Akdeniz ticaretinin üssü.", "Hanya": "Girit'in batı limanı; zeytinyağı ve şarap ihraç eder.", "Tebriz": "Azerbaycan'ın en büyük ticaret merkezi; halı ve ipek pazarı.", "Gence": "Kafkasya'nın tarım ve ipek şehri; Nizami'nin yurdu.", "Nahçıvan": "Aras vadisinde Azerbaycan ile Anadolu arasında durak.", "Hoy": "Urmiye Gölü yakınında zengin bir bölge şehri.", "Meraga": "Azerbaycan'da eski bir ilim ve ticaret merkezi.", "Erdebil": "Hazar'a yakın, dağ etekli kervan şehri.", "Zencan": "Hemedan–Tebriz yolunun ortasında han şehri.", "Hemedan": "İran'ın batı kapısı; Horasan yolunda eski başkent ve ilim şehri.", "Rey": "Çini ve seramiğiyle ünlü; Horasan yolunun önemli kenti.", "Tırnova": "İkinci Bulgar Çarlığı'nın başkenti; Balkan geçitlerinin ve tahıl-bal ticaretinin merkezi.",
  "Filibe": "Meriç vadisinde kadim Trakya şehri; gülsuyu, buğday ve Selanik–Edirne yolu durağı.",
  "Sofya": "Balkan dağ geçitlerinin kavşağı; demir, gümüş ve hayvancılıkla tanınır.",
  "Varna": "Bulgaristan'ın Karadeniz limanı; tuz, kereste ve kehribar ticaretiyle öne çıkar.",
  "Silistre": "Tuna kıyısında sınır kalesi ve nehir ticareti iskelesi.",
  "Vidin": "Tuna dirseğinde kale şehri; Orta Avrupa ile Balkanlar arasındaki kervan kapısı.",
  "Niş": "Morava vadisinin kilit şehri; gümüş madenleri ve Belgrad–Sofya yolu kavşağı.",
  "Üsküp": "Vardar vadisinde kervan kavşağı; Makedonya ile Sırbistan arasında ticaret durağı.",
  "Ohri": "Ohri Gölü kıyısında Via Egnatia durağı; el sanatları ve kürk ticareti.",
  "Draç": "Adriyatik'in başlıca limanı; Venedik camı, zeytinyağı ve tuz ticareti.",
  "Arta": "Epir Despotluğu'nun başkenti; zeytinyağı, kuru incir ve İyon Denizi limanı.",
  "Mistra": "Mora yarımadasının kalbinde ipek, zeytinyağı ve üzüm merkezi.",
  "Belgrad": "Tuna ve Sava'nın birleştiği sınır kalesi; Macaristan ile Balkanlar arasındaki kapı.",
  "Braşov": "Erdel (Transilvanya) geçitlerinin tüccar şehri; kaya tuzu, kereste ve kürk merkezi.",
  "Yaş": "Boğdan ve Kıpçak bozkırının sınırında kürk, buğday ve bal pazarı.",
  "Harezm": "Amu Derya deltasında İpek Yolu'nun eski başkenti; kürk, deri, ipek ve bozkır ticareti merkezi.",
  "Asvan": "Eyyubi Mısır'ının güney kapısı; Nil kataraktlarında Nubya kervanlarının durağı.",
  "Dongola": "Makurya Krallığı'nın başkenti; Nil kıvrımında altın, buhur ve fildişi ticareti merkezi.",
  "Soba": "Alodya Krallığı'nın başkenti; Mavi ve Beyaz Nil kavşağında kervan şehri.",
  "Aksum": "Habeşistan'ın kadim merkezi; altın, misk ve buhur yollarının kalbi.",
  "Masavva": "Habeş yaylasının Kızıldeniz iskelesi; Aden ve Hicaz ile deniz ticareti kapısı.",
  "İsfahan": "Büyük bir İran şehri; halı, dokuma ve el sanatlarıyla tanınır."};
Object.assign(CTR,{"Kahire":["pazar","medrese","hac","elci"],"İskenderiye":["pazar","serbest"],"Dimyat":["pazar"]});
Object.assign(CTR,{"Anhilvâra":["pazar"],"Kanbâyat":["pazar"],"Somnât":["pazar"],"Tâna":["pazar"],"Devagiri":["pazar"],"Mekke":["pazar","hac"],"Medine":["pazar","hac"],"Taiz":["pazar"],"Aden":["pazar","serbest"],"Gürgan":["pazar"],"Nişabur":["pazar","medrese"],"Merv":["pazar","medrese"],"Herât":["pazar"],"Buhara":["pazar","medrese"],"Semerkant":["pazar","medrese"],"Belh":["pazar","medrese"],"Gazne":["pazar","medrese"],"Multan":["pazar"],"Lahor":["pazar","medrese"],"Delhi":["pazar","medrese"],"Deybül":["pazar","serbest"],"Cend":["pazar"],"Kaşgar":["pazar","serbest"],"Zerenç":["pazar","medrese"],"Tiz":["pazar","serbest"],"Kirman":["pazar"],"El-Yemâme":["pazar"],"El-Ahsâ":["pazar"],"Umman":["pazar","serbest"],"Kefe":["pazar","serbest"],"Azak":["pazar"],"Akkerman":["pazar","serbest"],"İtil":["pazar"],"Menteşe":["pazar"],"Amasra":["pazar","serbest"],"Lâdik":["pazar"],"Kütahya":["pazar","medrese"],"Erzincan":["pazar"],"Harput":["pazar","medrese"]});
Object.assign(CNOTE,{"Kahire":"Nil kıyısında Eyyubi sultanının şehri; El-Ezher, Baharat ve şeker ticaretinin Doğu Akdeniz'e açılan kapısı.","İskenderiye":"Fenerli ünlü liman; Venedik ve Ceneviz tüccarlarının fonduklarıyla şap, buğday ve baharat ihraç eder.","Dimyat":"Nil'in doğu ağzında liman ve kale; 1219'da Haçlılar aldı, 1221'de geri alındı. Şeker ve buğday ticareti yapılır."});
Object.assign(CNOTE,{"Mekke":"Hac kervanlarının kutsal merkezi; baharat, buhur ve misk ticaretinin Kızıldeniz kavşağı.","Medine":"Hicaz'ın kuzey vaha şehri; Şam ve Mısır hac kervanlarının ana konaklama durağı.","Aden":"Hint Okyanusu ve Kızıldeniz'i buluşturan büyük Resûlî limanı; baharat, buhur ve inci ticaretinin güney kapısı.","Taiz":"Yemen dağları ve Aden Körfezi arasında Hint baharatı, kahve ve buhur ticaret kapısı.","Gürgan":"Hazar Denizi'nin güneydoğu kıyısında ipek, kürk ve İran-Horasan geçit iskelesi.","Nişabur":"Horasan'ın firuze, safran ve çini zanaatıyla ünlü kadim İpek Yolu metropolü.","Merv":"Karakum vahasında Çin ve İran kervanlarını buluşturan büyük Horasan ticaret merkezi.","Herât":"Lapis taşı, halı ve baharat yollarının kesiştiği doğu Horasan kalesi.","El-Yemâme":"Orta Arabistan'ın Necd vaha ve kervan kavşağı; Hicaz ile Basra Körfezi'ni birbirine bağlar.","El-Ahsâ":"Basra Körfezi kıyısında inci avcılığı, hurma bahçeleri ve kervan iskelesiyle ünlü vaha bölgesi.","Umman":"Umman Denizi ve Hürmüz kapısında Hint Okyanusu baharat, inci ve buhur deniz ticaretinin merkezi.","Kefe":"Kırım kıyısında Ceneviz ve Selçuklu deniz ticaretinin kuzey üssü; kürk, buğday ve tuz iskelesi.","Azak":"Azak Denizi ve Don ağzında İpek Yolu'nun kuzey kapısı; kürk, kehribar ve balık ticareti merkezi.","Menteşe":"Güneybatı Anadolu'nun çam balı, zeytinyağı, mermer ve Ege-Rodos deniz ticaret kapısı.","Amasra":"Karadeniz kıyısında Ceneviz ve Selçuklu gemilerinin uğrak yeri; kereste ve şap iskelesi.","Lâdik":"Ladik adıyla anılan Batı Anadolu dokuma, üzüm ve mermer ticaret merkezi.","Kütahya":"Çini ustaları, gümüş ve şap madenleriyle ünlü Batı Anadolu kavşağı.","Erzincan":"Fırat boyunda bakır işlemeciliği ve İpek Yolu kervanlarıyla tanınan Doğu Anadolu şehri.","Harput":"Maden yatakları, sarp kalesi ve Yukarı Fırat kervan yollarıyla ünlü kadim belde."});
const CAPS=new Set(["Konya","Tûnus","Visoko","Dubrovnik","Ras","Mistra","Kahire", "Konstantinopolis", "Nikaia", "Trabzon", "Sis", "Mardin", "Şam", "Nikosia", "Tiflis", "Bağdat", "Akka", "Atina", "Antakya", "Candia", "Tebriz", "Tırnova", "Arta", "Dongola", "Soba", "Aksum", "Taiz", "El-Ahsâ", "Umman", "El-Yemâme", "Semerkant", "Anhilvâra", "Devagiri", "Delhi", "İtil", "Kilwa Kisiwani", "Marrâkeş", "İşbîliye", "Tûnus"]);
const CTC={};
const ctT=c=>CTC[c]||(CTC[c]=[...(CTR[C[c].n]||[]),...(PORTS.includes(c)&&!(CTR[C[c].n]||[]).includes("serbest")?["liman"]:[])].map(k=>TRAITS[k]));
const ctSp=(c,g)=>ctT(c).reduce((a,t)=>a+(t.sp||0)+(t.pm&&t.pm.includes(g)?t.pb:0),0);
const ctTx=c=>ctT(c).reduce((a,t)=>a+(t.tx||0),0);
const ctXp=c=>ctT(c).reduce((a,t)=>a+(t.xp||0),0);
const ctWs=c=>ctT(c).reduce((a,t)=>a+(t.ws||0),0);
const ctDg=c=>ctT(c).reduce((a,t)=>a+(t.dg||0),0);
const ctGl=i=>{const t=ctT(i).filter(x=>x.e!=="⚓");return t.length?t[0].e:(PORTS.includes(i)?"⚓":"")};
function cityTraitLine(i){
  const T=ctT(i),n=CNOTE[C[i].n];
  return `<p class="key">${T.map(t=>`<span class="tag">${t.e} ${t.n}</span>`).join(" ")}${T.length?" • "+T.map(t=>t.d).join(" • "):""}${n?"<br>"+n:""}</p>`;
}
function cityInfoHtml(i){
  const c=C[i],st=STATES[c.st],T=ctT(i),n=CNOTE[c.n];
  const ord=G.map((g,k)=>[k,c.m[k]*(S.dr[i]?S.dr[i][k]:1)]).sort((a,b)=>a[1]-b[1]),gn=x=>G[x[0]][1]+" "+G[x[0]][0];
  return `<div class="card cityinfo"><h4><span>${c.n}</span><small>${st.sn}${CAPS.has(c.n)?" • başkent":""}${st.r?` • 👑 ${st.r}`:""}</small></h4>${n?`<div class="qdesc">${n}</div>`:""}<div class="qdesc">${T.length?T.map(t=>`<span class="tag">${t.e} ${t.n}</span>`).join(" ")+"<br><small>"+T.map(t=>t.d).join(" • ")+"</small>":"Özel bir özelliği yok."}</div><div class="qdesc"><b>Ucuz:</b> ${ord.slice(0,3).map(gn).join(", ")}<br><b>Pahalı:</b> ${ord.slice(-3).reverse().map(gn).join(", ")}<br><b>Gümrük:</b> ${(TAXS[c.st]||{}).n||""} %${Math.round(tax(i)*100)} • ${loanType(i)==="mud"?"Ortaklık sarrafı":"Faizli banker"}</div></div>`;
}
function dipHtml(){
  const used=[...new Set(C.map(c=>c.st))];
  return `<h3>Diplomasi</h3><p class="key">Elçi ve hediye göndererek devletlerle ilişkini geliştir; satış yaptıkça da yavaşça artar. Dost devlette gümrük %1, Müttefikte %2, Kardeş devlette %3 düşer, kaçakçılıkta yakalanma riski azalır.</p>`+used.map(k=>{const v=dipV(k),t=dipTier(k),st=STATES[k];return `<div class="row ach"><div class="nm"><i class="st-dot" style="background:${st.c}"></i> <b>${st.sn}</b>${st.r?` <span style="opacity:.82;font-weight:500">• 👑 ${st.r}</span>`:""}<small>${DIPN[t]} • ilişki ${v}/100 • gümrük %${Math.round(taxSt(k)*100)} • gelir ${stateAnnualCustoms(k).toLocaleString("tr-TR")} 🪙/yıl</small></div>${v>=100?`<span class="px">Tam</span>`:`<button onclick="dipGift('${k}')">🎁 ${dipCost(k)}</button>`}</div>`}).join("");
}
function smugHtml(){
  const T=TAXS[C[S.at].st];
  return `<div class="row"><div class="nm"><b>🕶️ Kaçak satış</b><small>${S.smug?`Açık: ${T.n} ödemezsin ama yakalanma riski %${Math.round(smugRisk(S.at)*100)} (müsadere + ceza)`:`Kapalı: ${T.n} %${Math.round(tax()*100)} ödersin`}</small></div><button onclick="S.smug=S.smug?0:1;render()">${S.smug?"Kapat":"Aç"}</button></div>`;
}
const ERA_ST=["seljuk","trebizond","georgia","artuqid","abbasid","ayyubid","cilicia","ilkhanate","mongol","kipchak","rasulid","uyunid","oman","arab","chagatai","delhi"];
const ORIG={cs:C.map(c=>c.st),st:JSON.parse(JSON.stringify(STATES)),tx:JSON.parse(JSON.stringify(TAXS)),tr:TERR.map(t=>t.st)};
const cur=k=>{const i=ORIG.tr.indexOf(k);return i<0?k:TERR[i].st};
const setSt=(a,b)=>{C.forEach(c=>{if(c.st===a)c.st=b});TERR.forEach(t=>{if(t.st===a)t.st=b})};
const EV=[
 {id:"ysc",y:1230,t:"Yassıçemen Zaferi",m:"Selçuklu ve Eyyubiler Celaleddin Harzemşah'ı yendi. Doğu yolları güvenli: Selçuklu, Artuklu ve Gürcü gümrükleri 3 yıl %2 düşük.",tm:[{k:["seljuk","artuqid","georgia"],d:-.02,n:3}]},
 {id:"cel",y:1231,t:"Celaleddin Harzemşah'ın Ölümü",m:"Son Harzemşah hükümdarı öldürüldü, devleti dağıldı. Tebriz, Gence ve Hemedan Moğol hâkimiyetine girdi; Moğol tamga vergisi başladı.",perm(){STATES.mongol={n:"Moğol İmparatorluğu",sn:"Moğol",c:"#4a4a6a",r:"Ögeday Han"};TAXS.mongol={n:"Tamga",r:.10,lx:.03,d:"Moğol ticaret damgası vergisi"};setSt("khwarazm","mongol")}},
 {id:"hc7",y:1249,t:"7. Haçlı Seferi",m:"Haçlılar Kıbrıs'tan Mısır'a çıkarma yaptı. Kıbrıs'ta gümrük %2 düştü, Eyyubi topraklarında savaş vergisi %2 arttı; 2 yıl sürer.",tm:[{k:["cyprus"],d:-.02,n:2},{k:["ayyubid"],d:.02,n:2}]},
 {id:"kos",y:1243,t:"Kösedağ Bozgunu",m:"Moğollar Selçuklu ordusunu yendi. Kuzeyde Batu Han'ın Altın Orda Hanlığı yükseldi, doğuda gümrük +%3.",silent:1,perm(){STATES.kipchak={n:"Altın Orda Hanlığı",sn:"Altın Orda",c:"#6c6e3b",r:"Batu Han"};TAXS.kipchak={n:"Altın Orda Tamgası",r:.08,lx:.02,d:"Kıpçak-Azak bozkır tamgası"}}},
 {id:"bag",y:1258,t:"Bağdat'ın Düşüşü",m:"Hülagü Bağdat'ı aldı, Abbasi Halifeliği sona erdi. Bağdat artık İlhanlı toprağı; Moğol tamga vergisi başladı.",perm(){STATES.ilkhanate={n:"İlhanlı Devleti",sn:"İlhanlı",c:"#8c2f39",r:"Hülâgü Han"};TAXS.ilkhanate={n:"Tamga",r:.11,lx:.03,d:"Moğol ticaret damgası vergisi"};setSt("abbasid","ilkhanate");setSt("mongol","ilkhanate");delete STATES.mongol;delete TAXS.mongol}},
 {id:"ayn",y:1260,t:"Ayn Calut Savaşı",m:"Memlükler Moğolları durdurdu. Eyyubi toprakları Memlük Sultanlığı oldu; gümrük adı Mukûs, oranı %10.",perm(){Object.assign(STATES.ayyubid,{n:"Memlük Sultanlığı",sn:"Memlük",c:"#2f7d63",r:"Sultan Baybars"});Object.assign(TAXS.ayyubid,{n:"Mukûs",r:.10,lx:.03,d:"Memlük pazar harcı ve ordu masrafı"})}},
 {id:"con",y:1261,t:"Konstantinopolis Geri Alındı",m:"İznik Latin İmparatorluğu'nu yıktı, Bizans yeniden kuruldu. Atina Dukalığı Frank elinde kaldı.",perm(){STATES.byzantine={n:"Bizans İmparatorluğu",sn:"Bizans",c:"#7d4396",r:"VIII. Mihail Palaiologos"};TAXS.byzantine={n:"Kommerkion",r:.10,lx:.02,d:"Bizans geleneği ticaret resmi"};setSt("latin","byzantine");setSt("nicaea","byzantine")}}
].sort((a,b)=>a.y-b.y);
const histTax=k=>{const y=yr();let a=0;EV.forEach(e=>(e.tm||[]).forEach(r=>{if(y>=e.y&&y<e.y+r.n&&r.k.includes(k))a+=r.d}));return a};
let hYr=-1;
let histSync=function(){
  const y=yr();if(y===hYr)return 0;hYr=y;
  C.forEach((c,i)=>c.st=ORIG.cs[i]);TERR.forEach((t,i)=>t.st=ORIG.tr[i]);
  Object.keys(STATES).forEach(k=>{if(ORIG.st[k])STATES[k]=Object.assign({},ORIG.st[k]);else delete STATES[k]});
  Object.keys(TAXS).forEach(k=>{if(ORIG.tx[k])TAXS[k]=Object.assign({},ORIG.tx[k]);else delete TAXS[k]});
  EV.forEach(e=>{if(e.y<=y&&e.perm)e.perm()});
  S.hist=S.hist||[];const nw=EV.filter(e=>e.y<=y&&!S.hist.includes(e.id));
  nw.forEach(e=>S.hist.push(e.id));
  const sh=nw.filter(e=>!e.silent);
  if(sh.length)setLog("📜 "+sh[sh.length-1].y+" "+sh[sh.length-1].t+": "+sh[sh.length-1].m,"warn");
  return 1;
}
function histHtml(){
  const y=yr();
  return `<h3>Tarih Defteri</h3>
  <div class="card tq-b" style="margin:8px 14px">
    <h4><span>⏳ Çağ Zaman Çizelgesi</span><small>${y} / 1261</small></h4>
    <div class="pb sm"><i style="width:${Math.min(100,Math.max(4,Math.round((y-1229)/32*100)))}%"></i></div>
    <div class="qdesc" style="margin-top:6px;margin-bottom:0">1229 Keykubad → 1230 Yassıçemen → 1243 Kösedağ → 1258 Bağdat → 1261 Bizans</div><div class="qdesc" style="font-size:11.5px">Olayların yılları tarihî kayıtlara dayanır; gümrük oranı ve fiyat etkileri oyun dengesi için kurgudur.</div>
  </div>
  <p class="key">Şu an ${y}. Olaylar zamanı gelince sınırları, devletleri ve vergileri değiştirir.</p>`+EV.map(e=>{const d=y>=e.y;return `<div class="row ach${d?"":" lock"}"><div class="nm"><b>${e.y}</b> ${d?e.t:"???"}<small>${d?e.m:"Henüz yaşanmadı"}</small></div><div class="px">${d?"✓":"🔒"}</div></div>`}).join("");
}
const taxSt=(k,g)=>{const T=TAXS[k]||TAXS.seljuk;return Math.max(.01,T.r+(g!=null&&LUX_GOODS.includes(g)?T.lx:0)-0.015*rl()-0.01*dipTier(k)+histTax(k)-(S.fm?0.03:0)-gqTaxBonus()+(era()&&ERA_ST.includes(k)?0.03:0))};
const iqtaTaxBonus=c=>0.02*((S.iqta&&S.iqta[c])||0);
const iqtaSaleBonus=c=>{const l=(S.iqta&&S.iqta[c])||0;return l===3?0.10:0.03*l};
const tierNetWorth=()=>S?(S.gold+S.inv.reduce((a,n,i)=>a+n*(G[i]?G[i][2]:0),0)+S.cv.length*700+S.ws.length*900+iqtaTotalValue()+portsTotalValue()+fleetTotalValue()+whTotalValue()+propsTotalValue()-(S.loan?S.loan.a:0)-(S.tef?S.tef.a:0)):0;
const curEmpireTier=()=>S?getEmpireTier(tierNetWorth(),Object.keys(S.vs||{}).length):EMPIRE_TIERS[0];
const tax=(c=S.at,g)=>Math.max(.01,(taxSt(C[c].st,g)+ctTx(c)+worldTaxMod(C[c].st,c)-curEmpireTier().taxDiscount-iqtaTaxBonus(c)-portTaxDiscount((S.ports&&S.ports[c])||0)-0.01*(S.vk||[]).filter(v=>v.c===c).length-TR.reduce((a,t,i)=>a+(S.tr[i]&&t.c.includes(c)?0.02:0),0))*(isFair(c)?.5:1));
function syncTaxYear(){
  const y=yr();
  if(S.taxYrKey!==y){
    if(S.taxYrKey!=null)S.stTaxPrev=Object.assign({},S.stTaxYr||{});
    S.stTaxYr={};S.taxYrKey=y;
  }
}
function stateAnnualCustoms(k){
  syncTaxYear();
  let vol=0;
  for(let i=0;i<C.length;i++){
    if(C[i].st!==k)continue;
    let cv=12500;
    if(PORTS.includes(i))cv+=7500;
    if(SILK.includes(C[i].n))cv+=6500;
    vol+=cv;
  }
  const rate=taxSt(k)*0.7+taxSt(k,0)*0.3;
  const playerYr=(S.stTaxYr&&S.stTaxYr[k])||0;
  return Math.round(vol*rate)+playerYr;
}
function taxHtml(){
  syncTaxYear();
  const used=[...new Set(C.map(c=>c.st))].sort((a,b)=>stateAnnualCustoms(b)-stateAnnualCustoms(a));
  const tot=used.reduce((s,k)=>s+stateAnnualCustoms(k),0);
  return `<h3>Devlet Vergi ve Yıllık Gümrük Geliri (${yr()})</h3><p class="key">Şehirlerin ticaret hacmi, gümrük oranı ve senin ödediğin vergilerden oluşan yıllık devlet gümrük gelirleri. Toplam bölge geliri: <b>${tot.toLocaleString("tr-TR")} altın/yıl</b>.</p>`+used.map(k=>{
    const T=TAXS[k],st=STATES[k],cnt=C.filter(c=>c.st===k).length,rev=stateAnnualCustoms(k),pYr=(S.stTaxYr&&S.stTaxYr[k])||0;
    return `<div class="row ach"><div class="nm"><i class="st-dot" style="background:${st.c}"></i> <b>${st.sn}</b><small>${T.n} (${cnt} şehir) • %${Math.round(taxSt(k)*100)} / lüks %${Math.round(taxSt(k,0)*100)}${pYr?` • senden +${pYr.toLocaleString("tr-TR")}`:""}</small></div><div class="px">${rev.toLocaleString("tr-TR")} 🪙<small>yıllık gelir</small></div></div>`;
  }).join("");
}
const TR=[
  {n:"Venedik",c:[3,5,12,23,62,63,44,75]},
  {n:"Ceneviz",c:[4,5,15,21,25,43,36,76]},
  {n:"Kıbrıs Krallığı",c:[4,18,28]},
  {n:"İznik (Laskaris)",c:[11,12,22,61]},
  {n:"Hospitalier",c:[38]}
];
const LUX_GOODS=[0,1,2,10,11,12,13,18,20,22,23,26,27,29,30,32,33];
const tb=(c,g)=>(LUX_GOODS.includes(g)?TR.reduce((a,t,i)=>a+(S.tr[i]&&t.c.includes(c)?0.08*(1+era()):0),0):0)+(PORTS.includes(c)?ssn().port:0);
const _spRaw=(c,g)=>Math.floor(_basePr(c,g)*(CF.spread+.01*(S.sk[0]||0))*(1+.02*lv(c)+tb(c,g)+sofraBonus(c)+iqtaSaleBonus(c)+gqSaleBonus(c)+(PORTS_SET.has(c)&&activeFlagship()&&worldEvFor(c).some(e=>e.kind==="blockade")?0.20:0)+(isFair(c)?.08:0)+.01*Math.min(20,S.leg||0))*(1-tax(c,g))*(1+ctSp(c,g)));
/* Bir malı satın aldığın şehirde aynı malı satarken fiyat, alış fiyatının %97'sini aşamaz:
   aynı pazarda al-sat döngüsü artık kâr getirmez; gerçek ticaret şehirler arasındadır. */
const sp=(c,g)=>{const v=_spRaw(c,g);return(S.src&&S.src[g]===c&&S.inv[g]>0)?Math.min(v,Math.floor(_basePr(c,g)*.97)):v};
const L=()=>S.inv.reduce((a,b)=>a+(+b||0),0);

function initCityStock(ci,gi){
  if(isAlcohol(gi)&&isMuslimCity(ci))return 0;
  if(gi===20){
    const st=C[ci].st;
    return st==="cyprus"?2:(["latin","venice","antioch","jerusalem","nicaea"].includes(st)?1:0);
  }
  const m=C[ci].m[gi]||1,cap=cityProdCap(ci),spec=m<=0.85?1.35:(m>=1.15?0.72:1);
  return Math.max(3,Math.round((22-G[gi][3]*10)/m*cap*spec));
}
function ensureStock(){
  while(S.inv.length<G.length)S.inv.push(0);
  while(S.avg.length<G.length)S.avg.push(0);
  if(Array.isArray(S.dr)){
    for(let ci=0;ci<C.length;ci++){
      if(!Array.isArray(S.dr[ci]))S.dr[ci]=[];
      while(S.dr[ci].length<G.length)S.dr[ci].push(1);
    }
  }
  if(!Array.isArray(S.stock)||S.stock.length!==C.length){
    S.stock=C.map((_,ci)=>G.map((_,gi)=>initCityStock(ci,gi)));
  }else{
    for(let ci=0;ci<C.length;ci++){
      if(!Array.isArray(S.stock[ci]))S.stock[ci]=[];
      while(S.stock[ci].length<G.length){
        const gi=S.stock[ci].length;
        S.stock[ci].push(initCityStock(ci,gi));
      }
      for(const gi of ALCOHOL_SET){
        if(isMuslimCity(ci))S.stock[ci][gi]=0;
        else if(gi===20)S.stock[ci][gi]=Math.min(S.stock[ci][gi],initCityStock(ci,20));
      }
    }
  }
}
function cityMaxStock(ci,gi){
  if(isAlcohol(gi)&&isMuslimCity(ci))return 0;
  if(gi===20)return initCityStock(ci,20);
  const m=C[ci].m[gi]||1,cap=cityProdCap(ci),spec=m<=0.85?1.40:(m>=1.15?0.75:1);
  return Math.max(5,Math.round((26-G[gi][3]*11)/m*cap*spec));
}
function agentDailyTick(){
  if(!Array.isArray(S.agents)||!S.agents.length)return;
  S.agents.forEach(ag=>{
    const ci=ag.c;if(ci<0||ci>=C.length)return;
    recAt(ci);
    if(!ag.auto)return;
    ensureStock();
    // Auto-sell goods stored in this city's warehouse if local price beats avg by >= 18%
    const wh=S.wh&&S.wh[ci];
    if(wh&&wh.lv>0&&wh.inv){
      for(let gi=0;gi<G.length;gi++){
        const wq=wh.inv[gi]||0;
        if(wq>0&&!(isAlcohol(gi)&&isMuslimCity(ci))){
          const p=sp(ci,gi),avg=(wh.avg&&wh.avg[gi])||G[gi][2];
          if(p>=avg*1.18){
            const q=Math.min(5,wq);
            wh.inv[gi]-=q;if(wh.inv[gi]<=0){delete wh.inv[gi];if(wh.avg)delete wh.avg[gi]}
            S.gold+=q*p;S.profit=(S.profit||0)+Math.round(q*(p-avg));
            S.stock[ci][gi]=Math.min(cityMaxStock(ci,gi)+12,(S.stock[ci][gi]||0)+q);
            ag.earned=(ag.earned||0)+q*p;
          }
        }
      }
    }
    // Auto-sell held goods if local sell price beats avg by >= 22%
    for(let gi=0;gi<G.length;gi++){
      if(S.inv[gi]>0&&!(isAlcohol(gi)&&isMuslimCity(ci))){
        const p=sp(ci,gi),avg=S.avg[gi]||G[gi][2];
        if(p>=avg*1.22){
          const q=Math.min(3,S.inv[gi]);
          S.inv[gi]-=q;if(!S.inv[gi])S.avg[gi]=0;S.gold+=q*p;S.profit=(S.profit||0)+Math.round(q*(p-avg));
          S.stock[ci][gi]=Math.min(cityMaxStock(ci,gi)+12,(S.stock[ci][gi]||0)+q);
          ag.earned=(ag.earned||0)+q*p;
        }
      }
    }
    // Auto-buy local bargain specialty if affordable and space available
    const prof=cityProfile(ci);
    for(const gi of prof.primaryGoods){
      const bp=pr(ci,gi);
      if(bp<=G[gi][2]*0.78&&(S.stock[ci][gi]||0)>=4&&L()<totalCap()&&S.gold>=bp*2){
        const q=Math.min(2,totalCap()-L(),S.stock[ci][gi]-2,Math.floor(S.gold/bp));
        if(q>0){
          const o=S.inv[gi];S.gold-=q*bp;S.stock[ci][gi]-=q;
          S.avg[gi]=(S.avg[gi]*o+q*bp)/(o+q);S.inv[gi]=o+q;
          ag.bought=(ag.bought||0)+q;
        }
      }
    }
  });
}
function step(){
  ensureStock();
  const affected=new Set([S.at]);
  (ADJ[S.at]||[]).forEach(e=>affected.add(e.to));
  (S.agents||[]).forEach(a=>affected.add(a.c));
  (S.worldEv||[]).forEach(e=>{if(e.city!=null)affected.add(e.city);});
  const start=S.stepCur||0;
  for(let k=0;k<28;k++)affected.add((start+k)%C.length);
  S.stepCur=(start+28)%C.length;

  affected.forEach(ci=>{
    if(typeof ci!=="number"||ci<0||ci>=C.length||!C[ci]||!S.dr[ci])return;
    const r=S.dr[ci],prof=cityProfile(ci),popF=prof.popDemandFactor,cap=cityProdCap(ci);
    for(let i=0;i<G.length;i++){
      const v=r[i];
      r[i]=Math.min(1.50,Math.max(.58,v+(1-v)*.08+(Math.random()-.5)*.14));
      const mx=cityMaxStock(ci,i),m=(C[ci].m&&C[ci].m[i])||1;
      if(S.stock[ci][i]<mx&&Math.random()<(m<=0.88?0.62:0.42)){
        const add=m<=0.85?Math.max(1,Math.round((1+rnd(3))*cap)):1+rnd(2);
        S.stock[ci][i]=Math.min(mx,S.stock[ci][i]+add);
      }else if(m>=1.15&&S.stock[ci][i]>2&&Math.random()<Math.min(0.45,0.22*popF)){
        S.stock[ci][i]=Math.max(1,S.stock[ci][i]-1);
      }
    }
  });

  const d=day();
  if(S.econDay!==d){
    S.econDay=d;
    S.worldEv=(S.worldEv||[]).filter(e=>e.untilDay>=d);
    if(S.worldEv.length<3&&Math.random()<0.22){
      const ne=rollWorldEconEvent(d,PORTS,S.worldEv);
      if(ne){S.worldEv.push(ne);setLog("🌍 "+ne.title+": "+ne.desc,ne.kind==="revival"||ne.kind==="privilege"?"good":"warn");}
    }
    S.tenders=(S.tenders||[]).filter(t=>t&&t.untilDay>=d);
    if(S.tenders.length<2&&Math.random()<0.35){
      const crisisCities=[];
      (S.worldEv||[]).forEach(e=>{if(e.city!=null&&(e.kind==="siege"||e.kind==="blockade"))crisisCities.push(e.city)});
      if(!crisisCities.length){
        for(let i=0;i<C.length;i++)if(warAt(i))crisisCities.push(i);
      }
      if(crisisCities.length){
        const tc=crisisCities[rnd(crisisCities.length)];
        if(!S.tenders.some(t=>t.city===tc)){
          const tgPool=[5,4,12,7,3,2].filter(gi=>gi<G.length);
          const tg=tgPool[rnd(tgPool.length)];
          const qty=6+rnd(8);
          const rew=Math.round((G[tg][2]||50)*qty*2.15);
          S.tenders.push({id:d*100+tc,city:tc,good:tg,qty,reward:rew,rep:12,untilDay:d+4});
          setLog("📜 Saray İhalesi: "+C[tc].n+" için "+qty+" "+G[tg][0]+" tedarikine "+rew.toLocaleString("tr-TR")+" 🪙 ödül!","info");
        }
      }
    }
    const netRes=stepTradeNetwork({stock:S.stock,dr:S.dr,maxStockFn:cityMaxStock,activeEvents:S.worldEv,portsSet:PORTS_SET,cursor:S.netCur||0,batchSize:24});
    S.netCur=netRes.nextCursor;
    agentDailyTick();
  }
}
function buy(g,n){
  if(S.trip)return;
  if(isAlcohol(g)&&isMuslimCity(S.at)){setLog("Müslüman ülkelerde alkol ve şarap ticareti yasaktır.","bad");beep(260,.15);return}
  if(n<0)n=999;
  ensureStock();
  let k=0,c=0;const d=S.dr[S.at],cap=effectiveCap(),stk=S.stock[S.at];
  const imp=Math.max(CF.impact,0.28/Math.max(6,cityMaxStock(S.at,g)));while(k<n&&L()<cap&&S.gold>=pr(S.at,g)&&stk[g]>0){const p=pr(S.at,g);S.gold-=p;c+=p;S.inv[g]++;stk[g]--;k++;d[g]=Math.min(1.50,d[g]+imp)}
  if(!k)setLog(stk[g]<=0?"Bu pazarda "+G[g][0]+" stoğu tükendi.":"Altın ya da yük yeri yetmiyor.","warn");
  else{(S.tg=S.tg||{})[g]=1;(S.src=S.src||{})[g]=S.at;S.nBuy=(S.nBuy||0)+1;S.avg[g]=(S.avg[g]*(S.inv[g]-k)+c)/S.inv[g];beep(440,.08);setLog(k+" "+G[g][0]+" aldın, ortalama "+Math.round(c/k)+" altın.","good")}
  save();render();
}
function sell(g,n){
  if(S.trip)return;
  if(isAlcohol(g)&&isMuslimCity(S.at)){setLog("Müslüman ülkelerde alkol ve şarap satışı yasaktır.","bad");beep(260,.15);return}
  if(n<0)n=S.inv[g];
  let k=0,r=0;const d=S.dr[S.at],sm=!!S.smug,caught=sm&&Math.random()<smugRisk(S.at);
  ensureStock();const stk=S.stock[S.at],imp=Math.max(CF.impact,0.28/Math.max(6,cityMaxStock(S.at,g)));while(k<n&&S.inv[g]>0){const p=sm?Math.floor(sp(S.at,g)/(1-tax(S.at,g))):sp(S.at,g);if(!caught){S.gold+=p;stk[g]=Math.min(cityMaxStock(S.at,g)+18,stk[g]+1)}r+=p;S.inv[g]--;k++;if(!caught){S.vol[S.at]=(S.vol[S.at]||0)+1;S.rep=(S.rep||0)+.1;d[g]=Math.max(.58,d[g]-imp)}}
  if(!k)setLog("Satacak mal yok.","warn");
  else if(caught){
    const fine=Math.min(S.gold,Math.round(r*.4)),st=C[S.at].st;
    S.gold-=fine;S.dip[st]=Math.max(0,(S.dip[st]||0)-10);S.rep=Math.max(0,(S.rep||0)-6);S.smug=0;if(!S.inv[g])S.avg[g]=0;
    setLog("Kaçakçılık ortaya çıktı! "+k+" "+G[g][0]+" müsadere edildi, "+fine+" altın ceza ödedin.","bad");beep(300,.2);
  }
  else{
    if(g===1)S.gq.silk=(S.gq.silk||0)+k;
    if(G[g][3])S.gq.rare=(S.gq.rare||0)+k;
    if(ssnIdx()===3&&[0,2,3,7,16].includes(g))S.gq.winter=(S.gq.winter||0)+k;
    if(EAST_CITIES.includes(S.at))S.gq.east=(S.gq.east||0)+k;
    (S.tg=S.tg||{})[g]=1;S.nSell=(S.nSell||0)+1;const f=Math.round(r-S.avg[g]*k);let sh=0;S.profit+=f;S.best=Math.max(S.best||0,f);S.xp=(S.xp||0)+Math.max(0,f)*.25*(1+ctXp(S.at));if(!sm){const st=C[S.at].st;S.dip[st]=Math.min(100,(S.dip[st]||0)+.15*k);syncTaxYear();const txRate=tax(S.at,g),paid=txRate<0.95?Math.max(0,Math.round(r/(1-txRate)-r)):0;S.stTaxYr[st]=(S.stTaxYr[st]||0)+paid;S.stTaxTot=S.stTaxTot||{};S.stTaxTot[st]=(S.stTaxTot[st]||0)+paid}
    if(S.loan&&S.loan.t==="mud"&&f>0){sh=Math.min(S.loan.a,Math.round(f*.3));S.gold-=sh;S.loan.a-=sh;if(S.loan.a<=0){S.loan=null;S.loanPaid=(S.loanPaid||0)+1}}
    beep(f>0?660:330,.12);
    setLog(k+" "+G[g][0]+" sattın, kâr "+(f>=0?"+":"")+f+" altın"+(sm?" (kaçak)":"")+(sh?", sarraf payı "+sh:"")+".",f>=0?"good":"bad");
    if(!S.inv[g])S.avg[g]=0;
  }
  save();render();
}
function go(to,mode){
  if(S.trip||to===S.at||to<0||to>=C.length)return;
  setFull(false);fpClear();
  const rt=findPath(S.at,to,true,mode||routeMode);
  if(L()>totalCap()&&!(rt.hasSea&&PORTS_SET.has(to))){
    setLog("Kara kervan kapasiten ("+L()+"/"+totalCap()+") aşıldı! İç şehirlere gitmeden önce limanda fazla yükünü sat.","warn");
    render();return;
  }
  let t=Date.now();const legs=[t];
  for(let i=0;i<rt.path.length-1;i++){t+=edgeSecs(rt.path[i],rt.path[i+1],true)*1000;legs.push(t)}
  S.trip={from:S.at,to,path:rt.path,legs,start:legs[0],end:legs[legs.length-1],passed:0,evDone:0,noRaid:0,hasSea:rt.hasSea};
  if(S.rested)S.rested=0;
  selRoad=null;S.enc=null;setLog(rt.path.map(i=>C[i].n).join(" → ")+(rt.hasSea?" (Deniz & Kara)":"")+" rotasına çıkıldı.","info");sel=null;save();render();
}
function reset(){
  if(!rs){armConfirm("rs");S.log="Sıfırlamak için 5 sn içinde bir kez daha dokun.";render();return}
  rs=0;const _o=S;S=def();["snd","mus","fx","hap","sv","mv","theme","defZoom"].forEach(k=>{if(_o[k]!==undefined)S[k]=_o[k]});musSync();applyTheme();tab="m";mapInited=false;setFull(false);save();render();
}


/* ---- 40-tick.js ---- */
let _catchupT=0;
function tick(){
  try{
    const now=Date.now();
    if(!S||!S.tut||isPaused||dynastySummary){
      if(S){
        const dt=_pauseAt?Math.max(0,now-_pauseAt):0;
        _pauseAt=now;
        if(dt>0){
          S.ld+=dt;
          S.t0=Math.min(now,S.t0+dt);
          const t=S.trip;
          if(t){t.start+=dt;t.end+=dt;if(t.legs)for(let i=0;i<t.legs.length;i++)t.legs[i]+=dt}
          if(S.enc&&S.enc.at)S.enc.at+=dt;
          if(Array.isArray(S.cv))S.cv.forEach(c=>{if(c.start)c.start+=dt;if(c.end)c.end+=dt});
          if(Array.isArray(S.fleet))S.fleet.forEach(sh=>{if(sh.start)sh.start+=dt;if(sh.end)sh.end+=dt});
          if(Array.isArray(S.ws))S.ws.forEach(w=>{if(w.at)w.at+=dt});
          if(Array.isArray(S.npc))S.npc.forEach(n=>{if(n.start)n.start+=dt;if(n.end)n.end+=dt});
        }
      }
      return;
    }
    _pauseAt=0;
    const batch=advanceFixedSteps(S.ld,now,20000,40,step);
    let k=batch.steps;
    S.ld=batch.cursorMs;
    if(batch.hasBacklog){
      if(!_catchupT)_catchupT=setTimeout(()=>{_catchupT=0;tick()},0);
      return;
    }
    const t=S.trip;
    if(t){
      if(S.enc){
        if(Date.now()-S.enc.at>45000){S.enc=null;k=1}
        else{t.start+=1000;t.end+=1000;if(t.legs)for(let i=0;i<t.legs.length;i++)t.legs[i]+=1000}
      }else{
        if(t.path&&t.legs){
          while(t.passed+1<t.path.length-1&&Date.now()>=t.legs[t.passed+1]){
            t.passed++;
            const mid=t.path[t.passed];
            recAt(mid);
            setLog("Güzergâhtaki "+C[mid].n+" şehrinden geçildi (fiyatlar öğrenildi).","info");
            k=1;
          }
        }
        const p=(Date.now()-t.start)/Math.max(1,t.end-t.start);
        if(!t.evDone&&p>=.35&&p<=.75){
          t.evDone=1;
          if(Math.random()<.5){
            const list=t.hasSea?ENC_SEA:ENC_LAND;
            S.enc={type:rnd(list.length),sea:t.hasSea?1:0,at:Date.now()};
            if("mt".includes(tab))beep(490,.12);
            k=1;
          }
        }
        if(!S.enc&&Date.now()>=t.end){
          S.at=t.to;S.trips=(S.trips||0)+1;S.xp=(S.xp||0)+5;
          if(t.hasSea){
            S.gq.sea=(S.gq.sea||0)+1;
            const fl=activeFlagship();
            if(fl){
              const T=SHIP_TYPES[fl.y]||SHIP_TYPES[0];
              fl.hull=Math.max(0,(fl.hull??T.maxHull)-3);
            }
          }
          S.trip=null;S.enc=null;
          recAt(S.at);
          if(tab==="t")tab="m";
          const tripSecs=Math.max(1,Math.round((t.end-t.start)/1000)),portDisc=(t.hasSea&&S.ports&&S.ports[t.from]>=2)?0.5:1,rationCost=Math.min(S.gold,Math.max(2,Math.round(tripSecs/12*portDisc)));
          if(rationCost>0)S.gold-=rationCost;
          let spoiledMsg="";
          if(tripSecs>=18){
            const hasSalt=S.inv[4]>0,chance=hasSalt?0.06:0.18;
            for(let gi=0;gi<G.length;gi++){
              if(S.inv[gi]>0&&isPerishable(gi)&&Math.random()<chance){
                S.inv[gi]--;if(!S.inv[gi])S.avg[gi]=0;
                spoiledMsg=" (1 "+G[gi][0]+" yolda bozuldu)";break;
              }
            }
          }
          beep(520,.2);setLog(C[t.to].n+" pazarına vardın (erzak -"+rationCost+" 💰)"+spoiledMsg+".",spoiledMsg?"warn":"good");
          raidP(t.path||[t.from,t.to],t.noRaid,t.hasSea);k=1;
        }
      }
    }
    wsTick();
    if((npcStep()|cvStep()|shipStep())&&(tab==="k"))k=1;
    if(achCheck())k=1;if(histSync())k=1;if(rkCheck())k=1;if(encCheck())k=1;if(qCheck())k=1;
    if(day()!==dd){if(dd)newDay();dd=day();if(!S.od||dd-S.od.d>=5)orders();if(!S.wk||dd-S.wk.d>=7)weekly();k=1}
    if(k){save();render()}else upd();
  }catch(e){reportError(e,"tick")}
}


/* ---- 50-market-tools.js ---- */
// 8) Pazar Akıllı Toplu Kâr Satışı
function calcMarketProfits(){
  let totalGain=0,totalQty=0,items=[];
  const sm=!!S.smug;
  G.forEach((g,i)=>{
    if(S.inv[i]<=0||(isAlcohol(i)&&isMuslimCity(S.at)))return;
    const u=sm?Math.floor(sp(S.at,i)/(1-tax(S.at,i))):sp(S.at,i);
    const diff=u-S.avg[i];
    if(diff>0){totalGain+=Math.round(diff*S.inv[i]);totalQty+=S.inv[i];items.push(i)}
  });
  return {totalGain,totalQty,items};
}
window.sellAllProfitable=function(){
  if(S.trip)return;
  const info=calcMarketProfits();
  if(!info.items.length){setLog("Bu pazarda kâr getiren malın yok.","warn");render();return}
  const p0=S.profit,g0=S.gold,wasSmug=!!S.smug;
  let soldTypes=0;
  for(const g of info.items){
    sell(g,-1);
    soldTypes++;
    if(wasSmug&&!S.smug)return; // Kaçakçılıkta yakalanırsa dur
  }
  const dp=Math.round(S.profit-p0),dg=Math.round(S.gold-g0);
  setLog(`Kârlı ${soldTypes} kalem mal satıldı: +${dg} altın (net kâr ${dp>=0?"+":""}${dp}).`,"good");
  save();render();
};

// 9) Şehir Arama Durumu
let mapSearchQ="";

// 10) Kayıt Dışa Aktar / İçe Aktar
window.exportSave=function(){
  try{
    save();
    const raw=JSON.stringify(S);
    const blob=new Blob([raw],{type:"application/json"});
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download=`kervan_${yr()}_nesil${S.gen||1}.json`;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    setLog("Kayıt dosyası indirildi.","good");
  }catch(e){setLog("Dışa aktarma başarısız: "+e.message,"bad")}
};
window.exportHtml=async function(){
  try{
    if(location.protocol==="file:"){
      setLog("Zaten çevrimdışı tekil HTML dosyası üzerinden oynuyorsun.","info");
      return;
    }
    const res=await fetch("/KERVAN-v45-HARITA-DUZELTILMIS.html");
    if(!res.ok)throw new Error("HTML dosyası bulunamadı");
    const blob=await res.blob();
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download="KERVAN-v45-HARITA-DUZELTILMIS.html";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    setLog("Tekil HTML oyun dosyası indirildi.","good");
  }catch(e){setLog("HTML indirilemedi: "+(e.message||e),"bad")}
};
window.importSave=function(input){
  const f=input&&input.files&&input.files[0];if(!f)return;
  const r=new FileReader();
  r.onload=()=>{
    try{
      const parsed=JSON.parse(String(r.result||""));
      if(!isSaveEnvelope(parsed,C.length,G.length))throw new Error("Geçersiz veya desteklenmeyen kayıt dosyası");
      localStorage.setItem(KEY,JSON.stringify(parsed));
      S=load();applyTheme();musSync();mapInited=false;sel=null;
      setLog("Kayıt başarıyla yüklendi (Yıl "+yr()+").","good");
      render();
    }catch(e){setLog("Kayıt yüklenemedi: "+(e.message||e),"bad")}
  };
  r.readAsText(f);
};


/* ---- 51-board-tellal.js ---- */
let showBoard=false;
window.toggleBoard=function(){showBoard=!showBoard;render()};
function boardHtml(){
  if(!showBoard)return "";
  const idxs=[22,23,24,25,26,27,1,2,10,11,12,29];
  const rows=idxs.map(gi=>{
    const g=G[gi];
    let lo=null,hi=null;
    C.forEach((c,ci)=>{
      const sn=(S.seen||{})[ci+"-"+gi];
      const bp=ci===S.at?pr(ci,gi):(sn?sn.b:null);
      const spv=ci===S.at?sp(ci,gi):(sn?sn.p:null);
      if(bp!==null&&(!lo||bp<lo.p))lo={ci,p:bp};
      if(spv!==null&&(!hi||spv>hi.p))hi={ci,p:spv};
    });
    const spread=(lo&&hi)?(hi.p-lo.p):0;
    return `<div class="row"><div class="nm">${g[1]} <b>${g[0]}</b><small>${lo?`En ucuz: ${C[lo.ci].n} (${lo.p})`:""}${hi?` • En pahalı: ${C[hi.ci].n} (${hi.p})`:""}</small></div><div class="px"><span class="${spread>0?"pos":""}">${spread>0?"+"+spread+" 🪙":"—"}</span></div></div>`;
  }).join("");
  return `<div class="card gold-b" style="padding:8px 0">
    <h4 style="padding:0 14px 6px;border-bottom:1px solid var(--line)"><span>📊 Emtia &amp; Piyasa Panosu</span><small>Bilinen şehirler arası kâr makası</small></h4>
    ${rows}
  </div>`;
}

function tellalBest(){
  if(S.trip)return null;
  const capFree=totalCap()-L();
  let best=null;
  // 1) Elde mal varsa en kârlı satış şehri
  const _hereWh=getWh(S.at);
  if(_hereWh&&_hereWh.lv>0){
    main+=`<div class="key" style="margin:4px 0 6px">📦 <b>${C[S.at].n} Ambarı (${WAREHOUSE_NAMES[_hereWh.lv]}):</b> ${whUsed(S.at)}/${warehouseCap(_hereWh.lv)} yük • <a href="#" onclick="accOpen.wh=1;tab='h';render();return false">Depoyu Yönet</a></div>`;
  }
  if(L()>0){
    C.forEach((c,ci)=>{
      if(ci===S.at)return;
      let gSum=0,topG=-1,topU=0;
      S.inv.forEach((q,gi)=>{
        if(q<=0||(isAlcohol(gi)&&isMuslimCity(ci)))return;
        const sn=(S.seen||{})[ci+"-"+gi];
        if(!sn)return;
        const diff=sn.p-S.avg[gi];
        if(diff>0){gSum+=Math.round(diff*q);if(diff>topU){topU=diff;topG=gi}}
      });
      if(gSum>0&&(!best||gSum>best.gain)){
        best={kind:"sell",to:ci,g:topG,gain:gSum,txt:`Elindeki yükü ${c.n} pazarına götür (+${gSum} 🪙 tahmini kâr)`};
      }
    });
  }
  // 2) Boş yer ve nakit varsa buradan ucuz mal alıp bilinen pahalı şehre götürme
  if(capFree>0&&S.gold>=30){
    G.forEach((g,gi)=>{
      if(isAlcohol(gi)&&(isMuslimCity(S.at)||!S.stock[S.at]||S.stock[S.at][gi]<=0))return;
      const buyP=pr(S.at,gi);
      if(buyP>S.gold)return;
      const qty=Math.min(capFree,Math.floor(S.gold/buyP),S.stock[S.at]?S.stock[S.at][gi]:0);
      if(qty<=0)return;
      C.forEach((c,ci)=>{
        if(ci===S.at||(isAlcohol(gi)&&isMuslimCity(ci)))return;
        const sn=(S.seen||{})[ci+"-"+gi];
        if(!sn)return;
        const est=(sn.p-buyP)*qty;
        if(est>40&&(!best||est>best.gain)){
          best={kind:"buy",to:ci,g:gi,qty,gain:Math.round(est),txt:`Buradan ${qty} ${g[1]} ${g[0]} (${buyP}/ad.) al → ${c.n}'da ~${sn.p}/ad. sat (+${Math.round(est)} 🪙)`};
        }
      });
    });
  }
  return best;
}
window.tellalGo=function(ci){tab="t";sel=ci;mapZoom=Math.max(mapZoom,2.8);mapCenter=XY(ci);mapInited=true;render()};
window.tellalBuyAndGo=function(gi,qty,ci){
  if(S.trip)return;
  buy(gi,qty);
  tab="t";sel=ci;mapZoom=Math.max(mapZoom,2.8);mapCenter=XY(ci);mapInited=true;render();
};

function getSmartPlan(){
  if(!S||S.trip)return null;
  ensureStock();
  return computeSmartCargoPlan({
    at:S.at,
    gold:S.gold,
    freeCap:Math.max(0,effectiveCap()-L()),
    cityCount:C.length,
    goodCount:G.length,
    buyPrices:G.map((_,gi)=>pr(S.at,gi)),
    stock:S.stock[S.at]||[],
    seen:S.seen||{},
    baseMults:C.map(c=>c.m),
    basePrices:G.map(g=>g[2]),
    taxEstimate:tax(S.at),
    alc:G.map((_,i)=>isAlcohol(i)),
    mus:C.map((_,i)=>isMuslimCity(i)),
  });
}
function smartBuyBest(){
  if(S.trip)return;
  const plan=getSmartPlan();
  if(!plan){setLog("Akıllı yük için boş kapasite, nakit veya uygun kâr fırsatı bulunamadı.","warn");render();return}
  buy(plan.goodIdx,plan.qty);
  sel=plan.targetCityIdx;
  setLog(`🧭 Akıllı Yük: ${plan.qty} ${G[plan.goodIdx][0]} alındı → ${C[plan.targetCityIdx].n} için tahmini +${fmt(plan.estProfit)} 🪙.`,"good");
  save();render();
}
function haggleMarket(){
  if(S.trip)return;
  if(S.haggleDay===day()&&S.haggleAt===S.at){
    setLog("Bu şehirde bugün pazarlık hakkını zaten kullandın.","warn");render();return;
  }
  const chance=Math.min(.88,.48+(S.sk[0]||0)*.06+Math.min(.20,(S.rep||0)/800));
  const ok=Math.random()<chance;
  S.haggleDay=day();S.haggleAt=S.at;S.haggleWin=ok?1:0;
  if(ok){
    S.xp=(S.xp||0)+6;
    setLog(`🤝 Pazarlık tuttu! Bugün ${C[S.at].n} pazarında alışlar %10 indirimli.`,"good");
    beep(680,.12);
  }else{
    setLog(`🗣️ Esnaf fiyatı kırmadı; bugün ${C[S.at].n} pazarında indirim alamadın.`,"warn");
    beep(320,.1);
  }
  save();render();
}
function buyAndGo(toCity,goodIdx,qty){
  if(S.trip||toCity<0||toCity>=C.length||toCity===S.at)return;
  if(goodIdx>=0&&qty>0){
    ensureStock();
    const buyP=Math.max(1,pr(S.at,goodIdx));
    const maxQ=Math.max(0,Math.min(qty,effectiveCap()-L(),S.stock[S.at][goodIdx]??qty,Math.floor(S.gold/buyP)));
    if(maxQ>0)buy(goodIdx,maxQ);
  }
  go(toCity);
}

// Kısa Kayıt Kodu Kopyala / Yapıştır
window.copySaveCode=function(){
  try{
    save();
    const raw=JSON.stringify(S);
    const code=btoa(unescape(encodeURIComponent(raw)));
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(code).then(()=>{setLog("Kayıt kodu panoya kopyalandı ("+code.length+" karakter).","good");render()}).catch(()=>fallbackCopy(code));
    }else fallbackCopy(code);
  }catch(e){setLog("Kod oluşturulamadı: "+e.message,"bad");render()}
};
function fallbackCopy(txt){
  const ta=document.createElement("textarea");ta.value=txt;ta.style.position="fixed";ta.style.opacity="0";
  document.body.appendChild(ta);ta.select();
  try{document.execCommand("copy");setLog("Kayıt kodu panoya kopyalandı.","good")}catch(e){setLog("Kopyalama başarısız.","warn")}
  ta.remove();render();
}
window.loadSaveCode=function(){
  const inp=document.getElementById("saveCodeInp");
  if(!inp||!inp.value.trim()){setLog("Önce kayıt kodunu yapıştır.","warn");render();return}
  try{
    const raw=decodeURIComponent(escape(atob(inp.value.trim())));
    const parsed=JSON.parse(raw);
    if(!parsed||!Array.isArray(parsed.inv)||!Array.isArray(parsed.dr))throw new Error("Geçersiz kayıt kodu");
    localStorage.setItem(KEY,JSON.stringify(parsed));
    S=load();applyTheme();musSync();mapInited=false;sel=null;
    setLog("Kayıt kodu başarıyla yüklendi (Yıl "+yr()+").","good");render();
  }catch(e){setLog("Geçersiz kayıt kodu.","bad");render()}
};


/* ---- 52-extras.js ---- */
// Kâr hesaplayıcı
let kcOpen=0,kcGood=0;
function kcHtml(){
  const g=kcGood,buyP=pr(S.at,g),cost=S.inv[g]>0?Math.round(S.avg[g]):buyP;
  const free=Math.max(0,totalCap()-L()),qty=S.inv[g]>0?S.inv[g]:Math.max(0,Math.min(free,Math.floor(S.gold/buyP),((S.stock||[])[S.at]||[])[g]??free));
  const rows=C.map((c,j)=>{
    const o=(S.seen||{})[j+"-"+g];if(j===S.at||!o)return null;
    const path=findPath(S.at,j,true,routeMode).path;let sec=0;
    for(let i=0;i<path.length-1;i++)sec+=edgeSecs(path[i],path[i+1],true);
    return {j,p:o.p,u:o.p-cost,sec:Math.round(sec),age:Math.max(0,Math.round((Date.now()-o.t)/60000))};
  }).filter(Boolean).sort((a,b)=>b.u-a.u).slice(0,5);
  let h=`<div class="card"><h4>🧮 Kâr Hesaplayıcı</h4><div class="row"><div class="nm"><select aria-label="Mal seç" onchange="kcGood=+this.value;render()">${G.map((x,i)=>`<option value="${i}"${i===g?" selected":""}>${x[1]} ${x[0]}${S.inv[i]?" ("+S.inv[i]+")":""}</option>`).join("")}</select><small>${S.inv[g]>0?"Elinde "+qty+", ortalama maliyet "+cost:"Buradan alış "+buyP+", alınabilir "+qty}</small></div></div>`;
  if(!rows.length)h+=`<div class="qdesc">Bu mal için henüz başka şehir fiyatı görmedin. Gezdikçe liste dolar.</div>`;
  rows.forEach(r=>{h+=`<div class="row"><div class="nm"><b>${C[r.j].n}</b><small>Satış ${r.p} • yol ${r.sec<60?r.sec+" sn":Math.round(r.sec/60)+" dk"} • bilgi ${r.age} dk önce</small></div><div class="px" style="color:${r.u>0?"#2e7d32":"#c0392b"}"><b>${r.u>0?"+":""}${r.u}/adet</b><small>≈ ${r.u>0?"+":""}${r.u*qty} toplam</small></div></div>`});
  return h+`<div class="qdesc">Tahmindir: satış vergisi dahil, ama sattıkça fiyat düşer ve piyasa yolda değişebilir.</div></div>`;
}

// Saat koruması, otomatik yedek, hedefler
function clockGuard(){
  const n=Date.now(),d=n-(S.mt||n);
  if(d<-120000){
    const f=(o,...k)=>{if(o)k.forEach(x=>{if(typeof o[x]==="number"&&o[x]>0)o[x]+=d})};
    f(S,"t0","ld");f(S.trip,"start","end");if(S.trip&&S.trip.legs)S.trip.legs=S.trip.legs.map(t=>t+d);
    (S.cv||[]).forEach(c=>f(c,"start","end"));(S.ws||[]).forEach(w=>f(w,"at"));(S.npc||[]).forEach(x=>f(x,"start","end"));f(S.enc,"at");
    setLog("Cihaz saati geri alınmış; oyun takvimi yeni saate uyarlandı.","warn");
  }
  S.mt=n;
}
const BK=KEY+"_oto";
const bkList=()=>{try{const a=JSON.parse(localStorage.getItem(BK)||"[]");return Array.isArray(a)?a:[]}catch(e){return[]}};
function bkPush(){
  if(saveBlocked)return;
  try{localStorage.setItem(BK,JSON.stringify([{t:Date.now(),d:JSON.stringify(S),y:yr(),g:S.gold},...bkList()].slice(0,3)))}catch(e){}
}
let _bkArm=-1;
function bkRestore(i){
  const b=bkList()[i];if(!b)return;
  if(_bkArm!==i){_bkArm=i;setLog("Yedeğe dönmek için butona tekrar bas (mevcut durum da yedeklenir).","bad");return;}
  _bkArm=-1;
  bkPush();
  try{localStorage.setItem(KEY,b.d)}catch(e){setLog("Yedek yüklenemedi.","bad");return}
  S=load();applyTheme();musSync();mapInited=false;sel=null;setLog("Yedek yüklendi.","good");save();render();
}
const GOALS=[
  ["Pazardan ilk malını al",()=>S.nBuy||0,1,50],
  ["Haritadan bir şehir seçip ilk seferini tamamla",()=>S.trips||0,1,75],
  ["İlk satışını yap",()=>S.nSell||0,1,75],
  ["Toplam 300 altın kâr et",()=>S.profit||0,300,150],
  ["5 sefer tamamla",()=>S.trips||0,5,200],
  ["3. seviyeye ulaş",()=>lvl(),3,250],
  ["İlk otomatik kervanını kur",()=>(S.cv||[]).length,1,500]
];
function goalClaim(){const q=GOALS[S.goal];if(!q||q[1]()<q[2])return;S.gold+=q[3];S.goal++;setLog("Hedef tamamlandı: +"+q[3]+" altın.","good");beep(660,.15);save();render()}
function goalInit(){if(typeof S.goal!=="number")S.goal=((S.trips||0)>=5||(S.gen||1)>1)?GOALS.length:0}



let histVer = 0;

const MapEng = createMapEngine({
  C,
  G,
  STATES,
  TAXS,
  TZ,
  ADJ,
  PORTS,
  RIV,
  CAPS,
  MAJOR_HUBS,
  SILK,
  SHIPS,
  DESERT_DUNES,
  RIVER_LABELS,
  LAND_E,
  SEA_E,
  BLACK_SEA,
  CASPIAN_SEA,
  MARMARA_SEA,
  PERSIAN_GULF,
  LAND_POLY,
  CYPRUS_POLY,
  AEGEAN_ISLS,
  TERR,
  RIVERS,
  lakes,
  MTN,
  ORIG,
  getState: () => S,
  getSel: () => sel,
  setSel: (v) => { sel = v; },
  getSelRoad: () => selRoad,
  setSelRoad: (v) => { selRoad = v; },
  getMapGood: () => mapGood,
  getMapZoom: () => mapZoom,
  setMapZoom: (v) => { mapZoom = v; },
  getMapCenter: () => mapCenter,
  setMapCenter: (v) => { mapCenter = v; },
  getRouteMode: () => routeMode,
  getHistVer: () => histVer,
  XY,
  cur,
  sp,
  lv,
  ssnIdx,
  day,
  isFair,
  isSeaEdge,
  edgeRisk,
  isWarEdge,
  warAt,
  activeWars,
  taxSt,
  taxHeat,
  landCtrl,
  seaCurveCtrl,
  cityRadarInfo,
  findPath: (a, b, useRest, mode) => findPath(a, b, useRest, mode),
  posOnPath: (path, legs, start, end, now) => window.posOnPath(path, legs, start, end, now),
  pick: (i) => pick(i),
  beep: (f, d) => beep(f, d),
  refreshMapUI: () => mapUI.refresh(),
  hudTick: (ts) => hudTick(ts),
  getHoverCityInfo: (ci) => {
    if (!S || ci < 0 || ci >= C.length) return null;
    const disp = cityDisplayName(C[ci].n);
    const stSn = (STATES[C[ci].st] || {}).sn || "";
    const fresh = seenFreshnessInfo(ci);
    if (ci === S.at) {
      return {
        line1: `${disp} · ${stSn} · Bulunduğun şehir`,
        line2: `${fresh.label} · Gümrük %${Math.round(tax(ci) * 100)}`,
      };
    }
    ensureStock();
    const rt = findPath(S.at, ci, true, routeMode);
    const arb = evaluateCityArbitrage({
      fromCityIdx: S.at,
      targetCityIdx: ci,
      inv: S.inv,
      avg: S.avg,
      gold: S.gold,
      freeCap: Math.max(0, totalCap() - L()),
      fromBuyPrices: G.map((_, gi) => pr(S.at, gi)),
      fromStock: S.stock[S.at] || [],
      seen: S.seen || {},
    });
    const routeKind = rt.hasSea ? "Deniz+kara" : "Kara";
    const line1 = `${disp} (${stSn}) · ${rt.secs} sn (${routeKind})`;
    let profitTxt = `Gümrük %${Math.round(tax(ci) * 100)}`;
    if (arb.totalHoldProfit > 0) {
      profitTxt = `Yükten +${fmt(arb.totalHoldProfit)} 🪙`;
    } else if (arb.bestBuyLead) {
      profitTxt = `Fırsat: ${G[arb.bestBuyLead.goodIdx][0]} (+${fmt(arb.bestBuyLead.totalProfit)} 🪙)`;
    }
    const line2 = `${fresh.label} · ${profitTxt}`;
    return { line1, line2 };
  },
  getHoverRoadInfo: (a, b) => {
    if (!S || a < 0 || b < 0 || a >= C.length || b >= C.length) return null;
    const dist = Math.round(km(a, b));
    const secs = edgeSecs(a, b, true);
    const rk = Math.round(edgeRisk(a, b) * 100);
    const sea = isSeaEdge(a, b);
    return {
      line1: `${C[a].n} ⇄ ${C[b].n} · ${dist} km`,
      line2: `${sea ? "Deniz yolu" : "Kara yolu"} · ${secs} sn · %${rk} risk`,
    };
  },
});

/* ---- 61-map-ui.js ---- */
/* =====================================================================
   HARİTA ARAYÜZÜ — kontroller, arama, şehir kartı, sefer paneli
   Harita sekmesinin DOM'u kalıcıdır: render() onu yeniden kurmaz,
   yalnızca mapUI.show() ile eşitler. Canvas hiçbir zaman yeniden yaratılmaz.
   ===================================================================== */

/* ---------- Simge yardımcısı (SVG sprite) ---------- */
const ic=(n,c)=>`<svg class="ic${c?" "+c:""}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

let showMinimap=true,mapSearchOpen=false;
const LAND_MQ=window.matchMedia?matchMedia("(orientation:landscape) and (max-height:600px)"):null;
const isLand=()=>!!(LAND_MQ&&LAND_MQ.matches);
if(LAND_MQ)LAND_MQ.addEventListener("change",()=>{if(typeof tab!=="undefined"&&tab==="t"&&S){MapEng.resize(true);mapUI.refresh();}});

let selRoad=null;
function cityEcon(i){
  const prof=cityProfile(i),gn=k=>G[k]?G[k][1]+G[k][0]:"";
  const ad=ADJ[i]||[],avg=ad.length?ad.reduce((s,e)=>s+edgeRisk(i,e.to),0)/ad.length:.2;
  const sec=Math.max(0,Math.min(100,Math.round(100-avg*220))),vol=Math.round((S.vol||{})[i]||0);
  const wsList=prof.workshopAffinities.map(k=>WS[k]?.e+WS[k]?.n.split(" ")[0]).join(", ");
  const evs=worldEvFor(i).map(e=>`<span class="tag">${e.title}</span>`).join(" ");
  const histNote=!prof.isEstimate&&HISTORICAL_POP[C[i].n]?.note?`<br><small class="mut">📜 ${HISTORICAL_POP[C[i].n].note}</small>`:"";
  return `<div class="sh-econ"><b>Uzmanlık:</b> ${prof.specialtyLabel} • <b>Nüfus:</b> ~${prof.population.toLocaleString("tr-TR")}${prof.isEstimate?" <small>(tahmin)</small>":""}${histNote}<br><b>Ana Üretim:</b> ${prof.primaryGoods.map(gn).join(" ")} • <small>İkincil:</small> ${prof.secondaryGoods.slice(0,2).map(gn).join(" ")}<br><b>İhtiyaç:</b> ${prof.consumptionNeeds.slice(0,3).map(gn).join(" ")}${prof.importDeps.length?` • <b>İthalat Bağımlılığı:</b> ${prof.importDeps.slice(0,2).map(gn).join(" ")}`:""}<br><b>Kapasite:</b> %${Math.round(prof.prodCap*100)} • <b>Hacim:</b> ${vol} • <b>Güvenlik:</b> %${sec}${wsList?`<br><b>Uygun Atölyeler:</b> ${wsList}`:""}${evs?`<div style="margin-top:4px">${evs}</div>`:""}</div>`;
}
const MAP_MODES=[
  {v:-1,l:"Siyasi",i:"flag"},{v:-5,l:"Coğrafi",i:"layers"},{v:-3,l:"Ticari",i:"trend"},{v:-4,l:"Tehlike",i:"skull"},{v:-2,l:"Vergi",i:"tax"},{v:-6,l:"Ekonomi",i:"coin"},{v:-7,l:"İklim",i:"sun"},{v:-8,l:"Mülklerim",i:"invest"}
];

const mapUI={
  shellHtml(){
    const modes=MAP_MODES.map(m=>`<button class="mx-chip${mapGood===m.v?" on":""}" data-mv="${m.v}" onclick="setMapGood(${m.v})">${ic(m.i)}<span>${m.l}</span></button>`).join("");
    const goodSel=`<label class="mx-chip mx-sel${mapGood>=0?" on":""}">${ic("coin")}<select id="mxGood" aria-label="Mal fiyat katmanı" onchange="setMapGood(this.value)"><option value="-1"${mapGood<0?" selected":""}>Mal fiyatı…</option>${G.map((g,i)=>`<option value="${i}"${mapGood===i?" selected":""}>${g[1]} ${g[0]}</option>`).join("")}</select></label>`;
    return `<section class="mapx${mapFull?" fs":""}" id="mapShell">
  <div class="mx-stage" id="mapWrap">
    <canvas id="mapc" role="img" aria-label="1229 ticaret haritası"></canvas>
    <div class="mx-vig" aria-hidden="true"></div>
    <div class="mx-top">
      <div class="mx-modes" id="mxModes">${modes}${goodSel}</div>
      <div class="mx-pills" id="mxPills"></div>
    </div>
    <div class="mx-ctrl" id="mxCtrl">
      <button onclick="toggleFull()" id="mxFull" aria-label="Tam ekran">${ic(mapFull?"fullx":"full")}</button>
      <button onclick="toggleMapSearch()" aria-label="Şehir ara" id="mxSearchBtn">${ic("search")}</button>
      <button onclick="zoomMap(.6)" aria-label="Yakınlaştır">${ic("plus")}</button>
      <button onclick="zoomMap(-.6)" aria-label="Uzaklaştır">${ic("minus")}</button>
      <button onclick="focusCity()" aria-label="Konumuma odakla">${ic("locate")}</button>
      <button onclick="toggleMinimap()" id="mxMiniBtn" aria-label="Mini harita" class="${showMinimap?"on":""}">${ic("map2")}</button>
      <button onclick="toggleLegend()" id="mxLegBtn" aria-label="Lejant" class="${mapLegend?"on":""}">${ic("info")}</button>
    </div>
    <div class="mx-zoom" id="mapZoomLbl">${mapZoom.toFixed(1)}×</div>
    <div class="mx-search" id="mxSearch" hidden>
      <div class="mx-search-in">${ic("search")}<input id="mxSearchInp" type="search" placeholder="Şehir ara…" autocomplete="off" oninput="onMapSearch(this.value)" aria-label="Şehir ara"><button onclick="toggleMapSearch(false)" aria-label="Kapat">${ic("close")}</button></div>
      <div id="mapSearchRes" class="mx-search-res"></div>
    </div>
    <canvas id="mapmini" class="mx-mini" aria-label="Mini harita"></canvas>
    <div class="mx-legend" id="mxLegend" hidden></div>
  </div>
  <aside class="mx-sheet" id="mxSheet" aria-label="Şehir bilgisi"></aside>
</section>`;
  },

  /* render() çağırır: kabuk yoksa kurar, varsa yalnızca eşitler */
  show(app){
    let shell=document.getElementById("mapShell");
    if(!shell){
      app.innerHTML=this.shellHtml();
      this.mount();
    }else{
      this.syncHud();
    }
    MapEng.sync();
    this.refresh();
  },
  mount(){
    const cv=document.getElementById("mapc"),wrap=document.getElementById("mapWrap");
    if(!cv||!wrap)return;
    const rect=wrap.getBoundingClientRect();
    const W=Math.max(120,Math.round(rect.width)),H=Math.max(120,Math.round(rect.height));
    if(!mapInited){
      mapZoom=defaultZoomForViewport(W,H,S.defZoom);mapCenter=XY(S.trip?S.trip.from:S.at);mapInited=true;
    }
    MapEng.mount(cv,wrap);
    const mini=document.getElementById("mapmini");MapEng.mountMini(mini);
    if(mini)mini.style.display=showMinimap?"":"none";
    this.syncHud();
  },
  unmount(){MapEng.unmount()},

  syncHud(){
    const $$=id=>document.getElementById(id);
    document.querySelectorAll("#mxModes .mx-chip[data-mv]").forEach(b=>b.classList.toggle("on",+b.dataset.mv===mapGood));
    const gs=$$("mxGood");if(gs){gs.value=mapGood>=0?String(mapGood):"-1";gs.parentElement.classList.toggle("on",mapGood>=0)}
    const sh=$$("mapShell");if(sh)sh.classList.toggle("fs",!!mapFull);
    const fb=$$("mxFull");if(fb){fb.innerHTML=ic(mapFull?"fullx":"full");fb.setAttribute("aria-label",mapFull?"Tam ekrandan çık":"Tam ekran")}
    const mb=$$("mxMiniBtn");if(mb)mb.classList.toggle("on",showMinimap);
    const mn=$$("mapmini");if(mn)mn.style.display=showMinimap?"":"none";
    const lb=$$("mxLegBtn");if(lb)lb.classList.toggle("on",!!mapLegend);
    const lg=$$("mxLegend");if(lg){lg.hidden=!mapLegend;if(mapLegend)lg.innerHTML=this.legendHtml()}
    // üst bilgi hapları
    const wars=activeWars();
    const pills=mapFull?[`<span class="mx-pill">${ssn().e} ${ssn().n} • ${yr()}</span>`]:[];
    if(wars.length)pills.push(`<span class="mx-pill war">${ic("swords")} ${wars.length} savaş</span>`);
    if(S.fair&&S.fair.until>=day())pills.push(`<span class="mx-pill gold">✦ ${cityDisplayName(C[S.fair.c].n)} panayırı</span>`);
    (S.worldEv||[]).filter(e=>e.untilDay>=day()).slice(0,2).forEach(e=>{const rem=Math.max(1,e.untilDay-day()+1);pills.push(`<span class="mx-pill${e.kind==="revival"||e.kind==="privilege"?" gold":" war"}" title="${String(e.desc||"").replace(/"/g,"&quot;")}">🌍 ${e.title} (${rem}g)</span>`);});
    const pe=$$("mxPills");if(pe)pe.innerHTML=pills.join("");
  },
  legendHtml(){
    const ow_=mapGood===-8?`<div><i class="lg-dot" style="background:#d4a22c"></i>Mülk, İkta, Liman, Ambar veya Han bulunan şehirler</div><div><span>⛵</span>Otonom ticaret gemisi • <span>🐪</span>Kervan</div>`:"";
    const pr_=mapGood===-3?`<div><i class="lg-dot" style="background:#0b7a84"></i>Elindeki mal kârla satılır</div><div><i class="lg-dot" style="background:#a87310"></i>Pazar fırsatı</div>`:"";
    return `<h4>Harita Rehberi</h4><div class="lg-grid">
      <div><i class="lg-dot cur"></i>Bulunduğun şehir</div><div><i class="lg-dot dest"></i>Seçili hedef</div>
      <div><i class="lg-line gold"></i>Kara yolu</div><div><i class="lg-line sea"></i>Deniz yolu</div>
      <div><i class="lg-star"></i>Başkent</div><div>★ Han seviyesi</div>
      <div>! Fiyat olayı</div><div>⚑ Haftalık sefer</div>${ow_}${pr_}
    </div>
    <p>Katmanlar: Siyasi, Coğrafi, Ticari, Tehlike, Vergi, Ekonomi (refah halkaları) ve İklim (dağ, çöl, ova; mevsime göre renk değişir).</p><p>Yola dokun: mesafe, süre, vergi, han ve baskın riski. Dağlar ve çöller yavaşlatır, ovalar hızlandırır; geçitlerde haydut riski yüksektir.</p>
    <p>Dokun: şehir seç. Seçili şehrin kartındaki düğmeyle sefere çık. Parmaklarınla kıstırıp yakınlaştır.</p>`;
  },

  /* durum değişince: şehir kartı / sefer paneli + motor */
  refresh(){
    const sheet=document.getElementById("mxSheet");
    if(sheet){const h=this.sheetHtml();if(sheet._h!==h){sheet.innerHTML=h;sheet._h=h}sheet.classList.toggle("open",!!h);const w=document.getElementById("mapWrap");if(w)w.classList.toggle("has-sheet",!!h)}
    MapEng.sync();
  },

  sheetHtml(){
    if(selRoad&&!S.trip)return this.roadCard();
    const T=S.trip;
    if(T){
      const path=T.path||[T.from,T.to];
      const names=path.map(i=>C[i].n);
      const mid=names.length>4?[names[0],"…",names[names.length-1]]:names;
      let h=`<div class="sh-trip">
        <div class="sh-row"><div class="sh-ico trip">${ic(T.hasSea?"ship":"caravan")}</div>
        <div class="sh-main"><b>${mid.join(" → ")}</b><small>${T.hasSea?"Deniz & kara seferi":"Kara seferi"} • kalan <span id="left" data-eta="1"></span></small></div>
        ${(!T.hasSea&&!T.boosted&&!S.enc)?`<button class="btn sm gold" onclick="boostTrip()">${ic("trend")} Menzil Atı <em>120</em></button>`:""}</div>
        <div class="pb"><i id="bar"></i></div></div>`;
      if(sel!==null&&sel!==undefined&&C[sel])h+=this.cityCard(sel,true);
      return h;
    }
    if(sel===null||sel===undefined||!C[sel])return "";
    return this.cityCard(sel,false);
  },

  roadCard(){
    const [a,b]=selRoad,sea=isSeaEdge(a,b),t=terrainOf(a,b);
    const k=Math.round(km(a,b)),secs=edgeSecs(a,b,true),rk=Math.round(edgeRisk(a,b)*100),rkc=rk>=28?"bad":rk>=16?"mid":"good";
    const han=(S.ks[a]||0)+(S.ks[b]||0);
    const main=typeof SILK!=="undefined"&&SILK.includes(C[a].n)&&SILK.includes(C[b].n);
    const kind=sea?"Deniz yolu":(main?"İpek Yolu ana hattı":"Kara yolu");
    const tr=t.z?t.z[0]+(t.z[5]>1.02?" (yavaş)":t.z[5]<.98?" (hızlı)":""):(sea?"Açık deniz":"Açık arazi");
    const stat=(l,v,cl)=>`<div class="sh-stat ${cl||""}"><small>${l}</small><b>${v}</b></div>`;
    return `<div class="sh-city"><div class="sh-head"><div class="sh-title"><b>${C[a].n} ⇄ ${C[b].n}</b></div><button class="sh-x" onclick="selRoad=null;mapUI.refresh()" aria-label="Kapat">${ic("close")}</button></div>
      <div class="sh-sub">${kind} • ${tr}${t.pass?` • ${t.pass[0]}`:""}</div>
      <div class="sh-stats">${stat("Mesafe",k+" km")}${stat("Süre",secs+" sn")}${stat("Baskın riski","%"+rk,rkc)}${stat("Han",han+" seviye")}</div>
      <div class="sh-econ">${ic("tax")} Vergi: ${C[a].n} %${Math.round(tax(a)*100)} • ${C[b].n} %${Math.round(tax(b)*100)}<br>${ic("warn")} Sefer ücretsizdir; maliyet, baskında yük kaybı riskidir (%${rk}).${t.z&&t.z[7]==="des"?"<br>Çölde yolculuk uzar, risk artar.":""}${t.z&&t.z[7]==="mtn"&&ssnIdx()===3?"<br>Kışın dağ geçitleri yavaşlar.":""}${sea&&ssnIdx()>=2?"<br>Güz ve kış fırtınaları deniz seferini uzatır.":""}</div>
      <div class="sh-act"><button class="btn pri" onclick="go(${b})">${ic("route")} Sefer: ${C[b].n}</button><button class="btn" onclick="go(${a})" aria-label="Ters yön: ${C[a].n}" title="Ters yön: ${C[a].n}">⇄</button></div></div>`;
  },

  cityCard(i,noTravel){
    const c=C[i],st=STATES[c.st],cap=CAPS.has(c.n)||i===0;
    const here=i===S.at;
    const T=ctT(i);
    const fresh=seenFreshnessInfo(i);
    const head=`<div class="sh-head"><div class="sh-title"><b>${cityDisplayName(c.n)}</b>${stateBadgeHtml(c.st)}${cap?`<span class="tag cap">başkent</span>`:""}<span class="sh-fresh ${fresh.cls}">${fresh.label}</span></div>
      <button class="sh-x" onclick="sel=null;mapUI.refresh()" aria-label="Kapat">${ic("close")}</button></div>`;
    const sub=`<div class="sh-sub">${st.r?`${ic("user")} ${st.r} • `:""}${TAXS[c.st]?`${TAXS[c.st].n} %${Math.round(tax(i)*100)}`:""} • Refah ${lv(i)}/5${(S.ks[i]||0)?` • Han ${S.ks[i]}/3`:""}${isMuslimCity(i)?" • 🔒 Alkol yasak":""}</div>`;
    let trait="";
    if(T.length)trait=`<div class="sh-tags">${T.map(t=>`<span class="tag">${t.e} ${t.n}</span>`).join("")}</div>`;
    if(here){
      return `<div class="sh-city">${head}${sub}${trait}${cityEcon(i)}<div class="sh-act"><button class="btn pri" onclick="tab='m';setFull(false);render()">${ic("market")} Pazara git</button></div></div>`;
    }
    const rt=findPath(S.at,i,true,routeMode),alt=findPath(S.at,i,true,routeMode==="safe"?"fast":"safe");
    const rk=Math.round(rt.risk*100);
    const rkc=rk>=28?"bad":rk>=16?"mid":"good";
    const evs=(S.ev||[]).filter(e=>e.c===i&&e.until>=day()).map(e=>`${G[e.g][0]} ${e.m>1?"kıtlığı":"bolluğu"}`);
    ensureStock();
    const arb=evaluateCityArbitrage({
      fromCityIdx:S.at,
      targetCityIdx:i,
      inv:S.inv,
      avg:S.avg,
      gold:S.gold,
      freeCap:Math.max(0,totalCap()-L()),
      fromBuyPrices:G.map((_,gi)=>pr(S.at,gi)),
      fromStock:S.stock[S.at]||[],
      seen:S.seen||{},
    });
    const lossLeads=G.map((g,gi)=>{
      const q=S.inv[gi]||0;
      if(q<=0)return null;
      if(isAlcohol(gi)&&isMuslimCity(i))return `${g[0]} (🔒 Yasak)`;
      const sn=(S.seen||{})[`${i}-${gi}`];
      if(!sn)return null;
      const diff=Math.round(sn.p-(S.avg[gi]||0));
      return diff<0?`${g[0]} (${diff} 🪙)`:null;
    }).filter(Boolean);
    const safeSellLeads=arb.sellLeads.filter(l=>!(isAlcohol(l.goodIdx)&&isMuslimCity(i)));
    const safeHoldProfit=safeSellLeads.reduce((a,l)=>a+l.totalProfit,0);
    const sellBlock=safeSellLeads.length
      ?`<div class="sh-arb-block good"><div class="sh-arb-title"><span>📦 Elindeki Kârlı Satışlar</span><span class="pos">+${fmt(safeHoldProfit)} 🪙</span></div>${safeSellLeads.slice(0,3).map(l=>`${G[l.goodIdx][1]} ${G[l.goodIdx][0]} ×${l.qty} <b class="pos">+${l.unitProfit}/br</b>`).join(" · ")}</div>`
      :(L()>0&&!fresh.known?`<div class="sh-arb-block">Elde ${L()} yük var ancak ${cityDisplayName(c.n)} fiyatları henüz bilinmiyor.</div>`:"");
    const lossBlock=lossLeads.length?`<div class="sh-arb-block loss"><div class="sh-arb-title"><span>⚠️ Zarar / Kısıtlı Mallar</span></div>${lossLeads.slice(0,3).join(" · ")}</div>`:"";
    const buyBlock=arb.bestBuyLead
      ?`<div class="sh-lead"><div><b>🛒 Buradan Alıp Götür:</b> ${arb.bestBuyLead.qty} ${G[arb.bestBuyLead.goodIdx][0]} (${arb.bestBuyLead.unitBuy} → ${arb.bestBuyLead.targetSell} 🪙, <b class="pos">+${fmt(arb.bestBuyLead.totalProfit)} 🪙</b>)</div>${noTravel?`<button class="btn sm pri" disabled title="Sefer sürerken alım yapılamaz">Yükle &amp; Git</button>`:`<button class="btn sm pri" onclick="buyAndGo(${i},${arb.bestBuyLead.goodIdx},${arb.bestBuyLead.qty})">Yükle &amp; Git</button>`}</div>`
      :(fresh.known?`<div class="sh-arb-block">Bu şehir için kârlı alış arbitrajı görünmüyor.</div>`:"");
    const arbSection=`<div class="sh-arb">${sellBlock}${lossBlock}${buyBlock}</div>`;
    const stat=(l,v,cl)=>`<div class="sh-stat ${cl||""}"><small>${l}</small><b>${v}</b></div>`;
    return `<div class="sh-city">${head}${sub}${trait}${cityEcon(i)}
      <div class="sh-stats">${stat("Süre",rt.secs+" sn")}${stat("Baskın riski","%"+rk,rkc)}${stat("Yol",rt.hasSea?"Deniz+kara":"Kara")}${stat("Durak",rt.path.length-2<=0?"doğrudan":(rt.path.length-2)+" şehir")}${countCorridorEdges(rt.path,S.ks||[])?stat("Koridor",countCorridorEdges(rt.path,S.ks||[])+" hat","pos"):""}</div>
      ${rt.path.length>2?`<div class="sh-route">${rt.path.map(k=>cityDisplayName(C[k].n)).join(" → ")}</div>`:""}
      ${evs.length?`<div class="sh-note">${ic("scroll")} ${evs.join(" • ")}</div>`:""}
      ${arbSection}
      <div class="sh-modes"><button class="seg${routeMode==="fast"?" on":""}" onclick="setRouteMode('fast')">${ic("hourglass")} Hızlı <small>${routeMode==="fast"?rt.secs:alt.secs} sn</small></button><button class="seg${routeMode==="safe"?" on":""}" onclick="setRouteMode('safe')">${ic("shield")} Güvenli <small>%${Math.round((routeMode==="safe"?rt:alt).risk*100)}</small></button></div>
      <div class="sh-act">${noTravel?`<span class="sh-dis">Sefer sürüyor</span>`:`<button class="btn pri" onclick="go(${i})">${ic("route")} Sefere çık</button>`}<button class="btn" onclick="MapEng.flyTo(...XY(${i}),Math.max(mapZoom,3.2),420)" aria-label="Şehre odaklan" title="Şehre odaklan">${ic("target")}</button></div></div>`;
  }
};

/* ---------- Genel API (eski çağrılarla uyumlu) ---------- */
function pick(i){
  if(i<0||i>=C.length)return;
  const same=sel===i;
  sel=i;selRoad=null;
  beep(same?330:520,.04);
  if(!same){
    // seçili şehir görünümün dışına çıkmışsa nazikçe getir
    const [x,y]=MapEng.w2s(...XY(i));const E=MapEng.E;
    const pad=70;
    if(x<pad||x>E.W-pad||y<pad+40||y>E.H*0.5)MapEng.flyTo(XY(i)[0],XY(i)[1]+Math.min(220,E.H*.22/MapEng.scale()),Math.max(mapZoom,2.6),420);
  }
  mapUI.refresh();
}
function jumpToCity(i){
  toggleMapSearch(false);
  sel=i;selRoad=null;MapEng.flyTo(XY(i)[0],XY(i)[1],Math.max(mapZoom,3.4),520);mapUI.refresh();
}
function setMapGood(v){mapGood=+v;mapUI.syncHud();MapEng.markDirty();MapEng.sync();mapUI.refresh()}
function toggleLegend(){mapLegend=!mapLegend;mapUI.syncHud()}
function toggleMinimap(){showMinimap=!showMinimap;mapUI.syncHud();MapEng.request()}
function toggleMapSearch(open){
  mapSearchOpen=open===undefined?!mapSearchOpen:!!open;
  const b=document.getElementById("mxSearch"),inp=document.getElementById("mxSearchInp");
  if(b){b.hidden=!mapSearchOpen}
  if(mapSearchOpen&&inp){inp.value="";onMapSearch("");setTimeout(()=>inp.focus(),30)}
}
function zoomMap(d){
  if(d===0){MapEng.flyTo(MAP_W/2,MAP_H/2,1,420);return}
  const E=MapEng.E,z0=E.fly?E.fly.z1:mapZoom;
  const z1=Math.max(1,Math.min(9,z0*(d>0?1.6:1/1.6)));
  const c=E.fly?[E.fly.x1,E.fly.y1]:mapCenter;
  MapEng.flyTo(c[0],c[1],z1,260);
}
function focusCity(){
  const T=S.trip;const p=T?(MapEng.E.me||XY(T.from)):XY(S.at);
  MapEng.flyTo(p[0],p[1],Math.max(mapZoom,3.0),420);
}
let _fsPushed=false,_ignorePop=0;
function setFull(b){
  if(!!b===!!mapFull)return;
  mapFull=!!b;
  document.body.classList.toggle("map-fs",mapFull);
  if(mapFull){try{history.pushState({fs:1},"");_fsPushed=true}catch(e){}}
  else if(_fsPushed){_fsPushed=false;_ignorePop++;try{history.back()}catch(e){_ignorePop=0}}
  mapUI.syncHud();
  setTimeout(()=>{MapEng.resize(true);MapEng.request()},30);
}
function toggleFull(){setFull(!mapFull)}
function setRouteMode(m){routeMode=m==="safe"?"safe":"fast";mapUI.refresh()}

/* arama: eski HTML kimliklerini korur (#mapSearchRes) */
window.onMapSearch=function(val){
  mapSearchQ=val;
  const box=document.getElementById("mapSearchRes");if(!box)return;
  const q=(val||"").trim().toLocaleLowerCase("tr-TR");
  if(!q){
    // boşken: yakın ve önemli şehirler
    const near=C.map((c,i)=>({c,i})).filter(x=>x.i!==S.at&&(CAPS.has(x.c.n)||MAJOR_HUBS.has(x.c.n))).slice(0,8);
    box.innerHTML=`<div class="mx-sr-h">Önemli şehirler</div>`+near.map(x=>searchRow(x)).join("");return;
  }
  const m=C.map((c,i)=>({c,i})).filter(x=>cityDisplayName(x.c.n).toLocaleLowerCase("tr-TR").includes(q)).slice(0,10);
  box.innerHTML=m.length?m.map(searchRow).join(""):`<div class="mx-sr-h">Eşleşen şehir yok</div>`;
};
function searchRow({c,i}){
  const rt=i===S.at?null:findPath(S.at,i,true);
  return `<button class="mx-sr" onclick="jumpToCity(${i})"><span><b>${cityDisplayName(c.n)}</b> ${stateBadgeHtml(c.st)}</span><small>${rt?(rt.hasSea?"⛵ ":"🐪 ")+rt.secs+" sn":"Buradasın"}</small></button>`;
}

/* her karede (harita çizim döngüsünden) hafif HUD güncellemesi */
function hudTick(){
  const T=S.trip;if(!T)return;
  const now=Date.now();
  const b=document.getElementById("bar"),l=document.getElementById("left");
  if(b){const p=Math.min(1,(now-T.start)/Math.max(1,T.end-T.start));b.style.width=(p*100).toFixed(1)+"%"}
  if(l){const v=Math.max(0,Math.ceil((T.end-now)/1000))+" sn";if(l.textContent!==v)l.textContent=v}
}

/* ---- 70-render.js ---- */
/* =====================================================================
   TEK, TEMİZ render() — eski sürümlerdeki 6 katmanlı zincirin yerine.
   Sıra: durum → üst bilgi/alt gezinme → gövde (sekme) → bindirmeler.
   ===================================================================== */

let mktInfoOpen=false,_lastApp="",_errN=0,_errT=0;
const simpleUI=()=>!S.fullUI&&(S.gen||1)===1&&(S.trips||0)<3&&lvl()<3;

/* ---------- Hata günlüğü (artık sessizce yutulmaz) ---------- */
function reportError(e,where){
  try{
    console.error("[kervan:"+where+"]",e);
    const log=JSON.parse(localStorage.getItem("kervan_errlog")||"[]");
    log.push({t:Date.now(),w:where,m:String(e&&e.message||e),s:String(e&&e.stack||"").split("\n").slice(0,4).join(" | ")});
    while(log.length>25)log.shift();
    localStorage.setItem("kervan_errlog",JSON.stringify(log));
  }catch(_){}
  _errN++;
  const now=Date.now();
  if(now-_errT>20000){_errT=now;if(typeof toast==="function")toast("Beklenmeyen bir sorun oluştu; oyun devam ediyor. (Ayarlar → Hata günlüğü)","bad")}
}
window.addEventListener("error",ev=>reportError(ev.error||ev.message,"window"));
window.addEventListener("unhandledrejection",ev=>reportError(ev.reason,"promise"));

/* ---------- Yol bulma önbelleği (saniyelik) ---------- */
const _fp=new Map();
const _findPathRaw=findPath;
findPath=function(a,b,useRest,mode){
  const k=a+">"+b+">"+(useRest?1:0)+">"+(mode||routeMode);
  let v=_fp.get(k);
  if(!v){v=_findPathRaw(a,b,useRest,mode);_fp.set(k,v);if(_fp.size>600)_fp.clear()}
  return v;
};
function fpClear(){_fp.clear()}

/* ---------- DOM yardımcıları ---------- */
function setApp(app,html){
  if(html===_lastApp)return;
  _lastApp=html;
  const y=app.scrollTop,ae=document.activeElement;
  const keep=ae&&ae.id&&app.contains(ae)&&(ae.tagName==="INPUT"||ae.tagName==="SELECT")?{id:ae.id,s:ae.selectionStart,e:ae.selectionEnd}:null;
  app.innerHTML=html;
  if(keep){const el=document.getElementById(keep.id);if(el){el.focus();try{el.setSelectionRange(keep.s,keep.e)}catch(_){}}}
  app.scrollTop=y;
}
const fmt=n=>Math.round(n).toLocaleString("tr-TR");

/* ---------- Üst bilgi + alt gezinme ---------- */
function chromeSync(){
  const era_=document.getElementById("eraLbl");if(era_)era_.textContent=gameDateStr();
  document.documentElement.style.setProperty("--ssn-accent",["#2e8b57","#d49b24","#b8542a","#2d6e8c"][Math.floor((day()-1)/30)%4]);
  const sl=document.getElementById("ssnLbl");if(sl)sl.innerHTML=`${ssn().e} ${ssn().n}`;
  const pb=document.getElementById("pauseBtn");if(pb)pb.classList.toggle("on",!!isPaused);
  const sb=document.getElementById("setBtn");if(sb)sb.classList.toggle("on",tab==="a");
  const cap=totalCap(),cur_=C[S.at];
  const buffs=(S.rested?`<span class="buff">Dinç</span>`:"")+(sofraBonus(S.at)>0?`<span class="buff gold">Sofralı</span>`:"")+(isHaggledHere()?`<span class="buff">-%10 Alış</span>`:"");
  const ld=L(),pct=Math.min(100,ld/cap*100);
  const hudGrade=computeDynastyGrade({netWorth:nw(),profit:S.profit||0,trips:S.trips||0,seenCities:seenCities(),legacyPoints:S.leg||0,waqfCount:(S.vk||[]).length});
  const rankTxt=`${hudGrade.tier} · ${hudGrade.title}`;
  document.getElementById("st").innerHTML=`
    <div class="hud-gold">${ic("coin")}<b>${fmt(S.gold)}</b></div>
    <div class="hud-mid"><div class="hud-city">${S.trip?(S.trip.hasSea?ic("ship")+" Denizde":ic("caravan")+" Yolda"):`<b>${cityDisplayName(cur_.n)}</b> ${stateBadgeHtml(cur_.st)}`}${buffs}</div>
      <div class="hud-sub">${S.playerName?escapeHtml(S.playerName)+" • ":""}Sv ${lvl()} • ${rankTxt}</div></div>
    <div class="hud-load${pct>=100?" full":""}" title="Yük"><span>${ic("pack")} ${ld}/${cap}</span><div class="meter"><i style="width:${pct.toFixed(0)}%"></i></div></div>`;
  const rq=readyQuests();
  document.querySelectorAll("#tabs button").forEach(b=>{
    const on=b.dataset.t===tab;b.classList.toggle("on",on);b.setAttribute("aria-current",on?"page":"false");
    const dot=b.querySelector(".dot-badge");
    if(b.dataset.t==="l"){if(rq>0&&!dot){const sp=document.createElement("span");sp.className="dot-badge";b.appendChild(sp)}else if(rq===0&&dot)dot.remove()}
    if(b.dataset.t==="k"){const act=S.cv&&S.cv.some(c=>!c.paused);b.classList.toggle("live",!!act)}
  });
  document.body.dataset.tab=tab;
}

/* ---------- Gövde ---------- */
function logHtml(){return S.log?`<p class="log" role="status" aria-live="polite">${S.log}</p>`:""}

function deliverTender(id){
  if(S.trip)return;
  const idx=(S.tenders||[]).findIndex(t=>t.id===id);
  if(idx<0)return;
  const td=S.tenders[idx];
  if(td.city!==S.at){setLog("Bu ihaleyi teslim etmek için "+C[td.city].n+" şehrinde olmalısın.","warn");render();return}
  if((S.inv[td.good]||0)<td.qty){setLog("Yetersiz stok: "+td.qty+" "+G[td.good][0]+" gerekiyor.","warn");render();return}
  S.inv[td.good]-=td.qty;if(!S.inv[td.good])S.avg[td.good]=0;
  S.gold+=td.reward;S.profit=(S.profit||0)+td.reward;S.rep=(S.rep||0)+td.rep;S.xp=(S.xp||0)+25;
  S.tenders.splice(idx,1);
  beep(720,.18);
  setLog("📜 Tedarik ihalesi teslim edildi! +"+td.reward.toLocaleString("tr-TR")+" 🪙 ve +"+td.rep+" itibar.","good");
  save();render();
}
function goalCardHtml(){
  const q=GOALS[S.goal];if(!q)return"";
  const v=Math.min(q[2],Math.round(q[1]())),ok=v>=q[2],pc=Math.round(v/q[2]*100);
  return `<div class="card goal${ok?" ok":""}"><div class="goal-h"><b>${ic("target")} Hedef ${S.goal+1}/${GOALS.length}</b><span>+${q[3]} 🪙</span></div><div class="qdesc">${q[0]} <b>(${v}/${q[2]})</b></div><div class="pb sm"><i style="width:${pc}%"></i></div>${ok?`<button class="btn pri block" onclick="goalClaim()">Ödülü al</button>`:""}</div>`;
}

function tripPanelHtml(){
  const T=S.trip,path=T.path||[T.from,T.to];
  const chips=path.map((i,k)=>`<span class="rt-chip${k<=T.passed?" done":""}${k===path.length-1?" dest":""}">${C[i].n}</span>`).join(`<i class="rt-sep">›</i>`);
  let h=`<div class="card trip-card"><div class="trip-h">${ic(T.hasSea?"ship":"caravan")}<div><b>${T.hasSea?"Deniz & kara seferi":"Kara seferi"}</b><small>${C[T.from].n} → ${C[T.to].n}</small></div><div class="trip-eta"><small>Kalan</small><b id="left"></b></div></div>
    <div class="pb"><i id="bar"></i></div><div class="rt-chips">${chips}</div>
    <div class="trip-acts">${(!T.hasSea&&!T.boosted&&!S.enc)?`<button class="btn gold" onclick="boostTrip()">${ic("trend")} Menzil Atı (120 🪙)</button>`:""}<button class="btn pri" onclick="tab='t';render()">${ic("map")} Haritada izle</button></div></div>`;
  const items=G.map((g,i)=>S.inv[i]?`<div class="row"><div class="nm">${g[1]} <b>${g[0]}</b></div><div class="px"><b>${S.inv[i]}</b> adet</div></div>`:"").join("");
  h+=`<h3 class="sec">Yükün</h3>`+(items||`<p class="key">Kervanın boş.</p>`);
  return h;
}

function marketHtml(){
  const cap=effectiveCap(),curCity=C[S.at],simple=simpleUI();
  const w=warAt(S.at);
  const ordSet=new Set((S.od?S.od.l:[]).filter(x=>!x.done).map(x=>x.g));
  const wkG=S.wk&&!S.wk.done?S.wk.g:-1;
  const pInfo=calcMarketProfits();
  ensureStock();

  let main=logHtml()+worldEventsStripHtml();
  if(w)main+=`<p class="key news war">${ic("swords")} <b>${w.n}:</b> buğday, tuz, demir, deri ve koyun %25 pahalı.</p>`;
  main+=goalCardHtml();
  main+=hanCardHtml();

  // Aktif kuşatma/savaş tedarik ihaleleri
  (S.tenders||[]).filter(td=>td.untilDay>=day()).forEach(td=>{
    const rem=Math.max(1,td.untilDay-day()+1),here=td.city===S.at,hasQty=(S.inv[td.good]||0)>=td.qty;
    main+=here
      ?`<div class="card gold-b alert"><div><b>📜 Tedarik İhalesi (${rem} gün)</b><small>${td.qty} ${G[td.good][1]} ${G[td.good][0]} teslim et → <b>+${fmt(td.reward)} 🪙</b> &amp; +${td.rep} itibar</small></div><button class="btn gold"${hasQty?"":` disabled title="Kervanda ${td.qty} adet olmalı"`} onclick="deliverTender(${td.id})">Teslim Et</button></div>`
      :`<p class="key news">📜 <b>İhale (${rem} gün):</b> ${C[td.city].n} → ${td.qty} ${G[td.good][0]} için <b>+${fmt(td.reward)} 🪙</b> <a href="#" onclick="tellalGo(${td.city});return false">Haritada gör</a></p>`;
  });
  // nadir fırsat
  if(S.deal&&!S.deal.done&&S.deal.d===day()){
    const dl=S.deal;
    main+=dl.c===S.at
      ?`<div class="card gold-b alert"><div><b>🏺 Nadir Fırsatçı</b><small>${G[dl.g][1]} ${G[dl.g][0]} • ${dl.qty} adet, tanesi ${dl.price} 🪙 (%32 indirim, toplam ${dl.qty*dl.price} 🪙)</small></div><button class="btn gold" onclick="buyDeal()">Satın Al</button></div>`
      :`<p class="key news">🏺 Fırsat: Bugün ${C[dl.c].n} pazarında %32 indirimli ${dl.qty} ${G[dl.g][0]} teklifi var.</p>`;
  }
  const tll=tellalBest();
  if(tll){
    main+=`<div class="card tq-b alert"><div><b>📣 Tellal Tavsiyesi</b><small>${tll.txt}</small></div><div class="alert-acts">${tll.kind==="buy"?`<button class="btn pri" onclick="tellalBuyAndGo(${tll.g},${tll.qty},${tll.to})">Al &amp; Git</button>`:""}<button class="btn" onclick="tellalGo(${tll.to})">Haritada</button></div></div>`;
  }
  if(pInfo.totalQty>0){
    main+=`<div class="profit-bar"><div><b>${ic("sale")} +${fmt(pInfo.totalGain)} 🪙 kâr fırsatı</b><small>${pInfo.totalQty} adet mal bu pazarda kârla satılabilir${S.smug?" (kaçak)":""}</small></div><button class="btn pri" onclick="sellAllProfitable()">Kârlıları Sat</button></div>`;
  }
  if(L()>0){
    const curVal=Math.round(S.inv.reduce((a,n,idx)=>a+n*sp(S.at,idx),0));
    const curCost=Math.round(S.inv.reduce((a,n,idx)=>a+n*S.avg[idx],0));
    const net=curVal-curCost;
    main+=`<div class="kpis"><div class="kpi"><small>Yük / Ağırlık</small><b>${L()}/${cap} <span style="font-size:12px;font-weight:500;color:var(--mut)">(${Math.round(totalWeight())}/${maxWeight()}kg)</span></b></div><div class="kpi"><small>Pazar değeri</small><b>${fmt(curVal)} 💰</b></div><div class="kpi ${net>=0?"pos":"neg"}"><small>Tahmini net kâr</small><b>${net>=0?"+":""}${fmt(net)}</b></div></div>`;
  }

  const plan=getSmartPlan();
  const freeCap=Math.max(0,cap-L());
  const availBuyPrices=G.map((_,gi)=>((isAlcohol(gi)&&isMuslimCity(S.at))||(S.stock[S.at][gi]||0)<=0)?Infinity:pr(S.at,gi)).filter(Number.isFinite);
  const minBuyP=availBuyPrices.length?Math.min(...availBuyPrices):Infinity;
  const planReason=freeCap<=0?"Kargo kapasitesi dolu (yük boşalt veya kapasite artır).":(!availBuyPrices.length?"Bu pazarda alınabilecek stok kalmadı.":(S.gold<minBuyP?`Altın (${fmt(S.gold)} 🪙) stoktaki en ucuz ürünü (${fmt(minBuyP)} 🪙) almaya yetmiyor.`:"Bu şehirde kârlı arbitraj fırsatı bulunamadı."));
  const haggleUsed=S.haggleDay===day()&&S.haggleAt===S.at;
  const haggleStatus=haggleUsed?(S.haggleWin?"Bugün %10 indirim aktif":"Bugün pazarlık denendi"):"Günde 1 kez %10 alış indirimi dene";

  main+=`<div class="mkt-quick-strip" aria-label="Hızlı tüccar araçları">
    <button class="btn sm pri"${plan?"":` disabled title="${planReason.replace(/"/g,"&quot;")}"`} onclick="smartBuyBest()">${ic("trend")} Planı Uygula</button>
    <button class="btn sm gold"${haggleUsed?` disabled title="Bugün pazarlık hakkı kullanıldı"`:""} onclick="haggleMarket()">${ic("sale")} ${haggleUsed?(S.haggleWin?"-%10 Aktif":"Pazarlık Bitti"):"Pazarlık Et"}</button>
    ${plan?`<button class="btn sm" onclick="buyAndGo(${plan.targetCityIdx},${plan.goodIdx},${plan.qty})">Al &amp; Git</button>`:""}
  </div>`;

  // şehir üretim kapasitesi, tarihsel profil ve duran atölye uyarısı
  const _prof=cityProfile(S.at);
  const _stalledWs=(S.ws||[]).filter(w=>w.c===S.at&&WS[w.k]?.in&&(w.in||0)<0.1).length;
  const _specs=G.map((g,i)=>({i,m:curCity.m[i]||1})).filter(x=>x.m<=0.85&&!(isAlcohol(x.i)&&isMuslimCity(S.at))).sort((a,b)=>a.m-b.m).slice(0,3).map(x=>G[x.i][1]+" "+G[x.i][0]);
  const _needs=G.map((g,i)=>({i,m:curCity.m[i]||1})).filter(x=>x.m>=1.18&&!(isAlcohol(x.i)&&isMuslimCity(S.at))).sort((a,b)=>b.m-a.m).slice(0,2).map(x=>G[x.i][0]);
  main+=`<div class="key" style="margin:4px 0 6px;font-size:12px">🏭 <b>Kapasite:</b> %${Math.round(cityProdCap(S.at)*100)}${!_prof.isEstimate?` • <b>Tarihsel:</b> ${_prof.specialtyLabel}`:""}${_specs.length?` • <b>Uzmanlık:</b> ${_specs.join(", ")}`:""}${_needs.length?` • <b>İhtiyaç:</b> ${_needs.join(", ")}`:""}${isMuslimCity(S.at)?" • 🔒 <b>Alkol yasak</b>":""}${_stalledWs?` • <span class="neg">⚠️ ${_stalledWs} atölye hammadde bekliyor</span>`:""}</div>`;
  // arama + sıralama + süzgeçler
  main+=`<div class="mkt-tools"><label class="search">${ic("search")}<input id="mktSearchInp" type="search" placeholder="Mal ara (ipek, baharat, tuz…)" value="${mktQuery.replace(/"/g,"&quot;")}" oninput="mktQuery=this.value;render()" aria-label="Pazarda mal ara"></label>
    <select aria-label="Sıralama" onchange="mktSort=this.value;render()"><option value="def"${mktSort==="def"?" selected":""}>Varsayılan</option><option value="cheap"${mktSort==="cheap"?" selected":""}>En ucuz</option><option value="profit"${mktSort==="profit"?" selected":""}>En kârlı satış</option><option value="high"${mktSort==="high"?" selected":""}>En pahalı</option><option value="route"${mktSort==="route"?" selected":""}>En kârlı rota</option></select></div>
    <div class="filter-bar">${[["all","Tümü"],["inv","Elimdekiler ("+L()+")"],["profit","Kârlı ("+pInfo.totalQty+")"],["cheap","Ucuz"],["high","Pahalı"],["rare","Nadir ("+G.filter(x=>x[3]).length+")"]].map(([k,l])=>`<button class="${mktFilter===k?"on":""}" onclick="mktFilter='${k}';render()">${l}</button>`).join("")}<button class="${mktInStock?"on":""}" onclick="mktInStock=!mktInStock;render()">Stokta Var</button></div>`;
  main+=`<div class="filter-bar sub">${G_CATS.map(ct=>`<button class="${mktCat===ct.id?"on":""}" onclick="mktCat='${ct.id}';render()">${ct.e} ${ct.n}</button>`).join("")}</div>`;

  // mal listesi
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
  let shown=0,rows="";
  list.forEach(({g,i,r,c,sellP})=>{
    if(mktFilter==="cheap"&&c!=="lo")return;
    if(mktFilter==="high"&&c!=="hi")return;
    if(mktFilter==="profit"&&!(S.inv[i]>0&&sellP>S.avg[i]))return;
    if(mktFilter==="rare"&&!g[3])return;
    if(mktFilter==="inv"&&!S.inv[i])return;
    if(mktInStock&&S.stock[S.at][i]<=0)return;
    if(mktCat!=="all"){const gc=gCatObj(i);if(!gc||gc.id!==mktCat)return}
    if(_q&&!g[0].toLocaleLowerCase("tr-TR").includes(_q))return;
    shown++;
    const stQty=S.stock[S.at][i],buyP=pr(S.at,i),pct=Math.round((r-1)*100);
    const alcBanned=isAlcohol(i)&&isMuslimCity(S.at);
    const diff=S.inv[i]?Math.round(sellP-S.avg[i]):0;
    const maxBuy=alcBanned?0:Math.max(0,Math.min(stQty,cap-L(),Math.floor(S.gold/Math.max(1,buyP))));
    const canBuy=maxBuy>=1;
    const disBuyWhy=alcBanned?"Müslüman şehirlerde alkol ticareti yasaktır":(stQty<=0?"Bu pazarda stok tükendi":(L()>=cap?"Kargo kapasitesi dolu":"Altın yetersiz"));
    const bd=[];
    if(Math.abs(pct)>=8)bd.push(`<span class="tag ${pct<0?"lo":"hi"}">${pct>0?"+":""}${pct}%</span>`);
    if(g[3])bd.push(`<span class="tag rare">Nadir</span>`);
    if(alcBanned)bd.push(`<span class="tag bad" title="Müslüman şehirlerde alkol ticareti yasaktır">🔒 Yasak</span>`);
    if(ordSet.has(i))bd.push(`<span class="tag">📜 Sipariş</span>`);
    if(wkG===i)bd.push(`<span class="tag">🚩 Sefer</span>`);
    rows+=`<div class="gd ${c}${S.inv[i]?" own":""}"><div class="gd-ico" aria-hidden="true">${g[1]}</div>
      <div class="gd-main"><div class="gd-name"><b>${g[0]}</b>${bd.join("")}</div></div>
      <div class="gd-sub">Stok ${stQty} • Talep: <b>${alcBanned?"Yok (Yasak)":demandLabel(r)}</b> • ${goodWeight(i)} kg${isPerishable(i)?" • ⏳":""}${S.inv[i]?` • Elde <b>${S.inv[i]}</b> (${diff>=0?"+":""}${diff})`:""}</div>
      <div class="gd-px"><div><small>AL</small><b>${buyP}</b></div><div class="s"><small>SAT</small><b>${sellP}</b>${sparkSvg(S.at,i)}</div></div>
      <div class="gd-act"><button class="btn sm pri"${canBuy?"":` disabled title="${disBuyWhy}"`} onclick="buy(${i},1)" aria-label="${g[0]} 1 adet al">+1</button><button class="btn sm ghost"${maxBuy>=5?"":` disabled title="${maxBuy>0?"En fazla "+maxBuy+" adet alınabilir":disBuyWhy}"`} onclick="buy(${i},5)" aria-label="${g[0]} 5 adet al">+5</button><button class="btn sm ghost"${maxBuy>0?` title="Alınabilecek en fazla miktarı al"`:` disabled title="${disBuyWhy}"`} onclick="buy(${i},${Math.max(1,maxBuy)})">Maks</button>${S.inv[i]>0?`<button class="btn sm"${alcBanned?` disabled title="Müslüman şehirlerde alkol satışı yasaktır"`:""} onclick="sell(${i},1)" aria-label="${g[0]} 1 adet sat">Sat</button><button class="btn sm gold"${alcBanned?` disabled title="Müslüman şehirlerde alkol satışı yasaktır"`:` title="Elimdeki tüm ${g[0]} stoğunu sat"`} onclick="sell(${i},-1)">Tümünü Sat</button>`:""}<button class="btn sm ghost" onclick="openQty(${i},${maxBuy})" aria-label="Miktar seç" title="Özel miktar seç">${ic("filter")}</button></div></div>`;
  });
  const ledgerHead=rows?`<div class="gd-head" aria-hidden="true"><span>Emtia</span><span>Al / Sat</span><span>İşlemler</span></div>`:"";
  main+=`<div class="gd-list">${ledgerHead}${rows||`<p class="key">Bu süzgece uyan mal bulunamadı.</p>`}</div>`;

  // Sağ sütun (Masaüstü çalışma alanı & mobil alt araçlar)
  const planBody=plan
    ?`<div class="qdesc"><b>${G[plan.goodIdx][1]} ${G[plan.goodIdx][0]} ×${plan.qty}</b> → <b>${cityDisplayName(C[plan.targetCityIdx].n)}</b></div>
      <div class="smart-plan-grid">
        <div class="smart-plan-cell"><small>Maliyet</small><b>${fmt(plan.totalCost)} 🪙</b></div>
        <div class="smart-plan-cell"><small>Birim Al/Sat</small><b>${plan.unitBuy}→${plan.unitSell}</b></div>
        <div class="smart-plan-cell pos"><small>Tahmini Kâr</small><b>+${fmt(plan.estProfit)} 🪙</b></div>
      </div>`
    :`<div class="smart-plan-empty">${planReason}</div><div class="qdesc">Pazarlık: ${haggleStatus}</div>`;
  let side=`<div class="card tq-b"><h4><span>🧭 Akıllı Kargo Planı</span><small>${cityDisplayName(curCity.n)}</small></h4>
    ${planBody}
    <div class="bt">
      <button class="btn sm pri"${plan?"":` disabled title="${planReason.replace(/"/g,"&quot;")}"`} onclick="smartBuyBest()">${ic("trend")} Planı Uygula / Yükle</button>
      <button class="btn sm gold"${haggleUsed?` disabled title="Bugün pazarlık hakkı kullanıldı"`:""} onclick="haggleMarket()">${ic("sale")} ${haggleUsed?(S.haggleWin?"-%10 Aktif":"Pazarlık Bitti"):"Pazarlık Et"}</button>
      ${plan?`<button class="btn sm" onclick="buyAndGo(${plan.targetCityIdx},${plan.goodIdx},${plan.qty})">Al &amp; Git</button>`:""}
    </div></div>`;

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
  side+=`<div class="card"><h4><span>📦 Kargo Manifestosu</span><small class="tabnum">${L()}/${cap} yük</small></h4>`+
    (manifest.length
      ?manifest.slice(0,6).map(m=>{
        const isHereBest=m.bestCityIdx===null;
        const dest=isHereBest?cityDisplayName(curCity.n):cityDisplayName(C[m.bestCityIdx].n);
        const gain=m.bestUnitGain*m.qty;
        const alcBanHere=isAlcohol(m.goodIdx)&&isMuslimCity(S.at);
        const hereBadge=isHereBest
          ?(m.localDiff>0?`<span class="tag good">Burada Sat</span>`:(m.localDiff<0?`<span class="tag bad">Zararlı</span>`:`<span class="tag muted">Başabaş</span>`))
          :`<span class="tag">${dest}</span>`;
        return `<div class="manifest-row"><div><b>${G[m.goodIdx][1]} ${G[m.goodIdx][0]} ×${m.qty}</b> ${hereBadge}<small>Ort. ${m.avgCost} 🪙 • Yerel ${m.localSell} 🪙${!isHereBest?` • En iyi ${m.bestSell} 🪙`:""}</small></div><div class="manifest-act"><span class="${gain>=0?"pos":"neg"}">${gain>=0?"+":""}${fmt(gain)}</span>${isHereBest?(!alcBanHere?`<button class="btn sm pri" onclick="sell(${m.goodIdx},-1)">Sat</button>`:""):`<button class="btn sm ghost" onclick="tellalGo(${m.bestCityIdx})" aria-label="Haritada gör" title="${dest} haritada gör">${ic("map")}</button>`}</div></div>`;
      }).join("")
      :`<div class="manifest-empty">Kervan ambarı boş. Pazardan kârlı yük alarak başlayabilirsin.</div>`)+`</div>`;

  side+=`<button class="btn block ghost kc-btn" aria-expanded="${!!kcOpen}" onclick="kcOpen=kcOpen?0:1;render()">${ic("target")} Kâr Hesaplayıcı <span>${kcOpen?"▲":"▼"}</span></button>`+(kcOpen?kcHtml():"");

  const st=STATES[curCity.st];
  let info=`<p class="key"><b>${st.n}</b>${st.r?` <span class="mut">(👑 ${st.r})</span>`:""} • Refah ${lv(S.at)}/5 (+%${lv(S.at)*2}) • ${TAXS[curCity.st].n} %${Math.round(tax()*100)} • Toplam kâr: ${fmt(S.profit)} 🪙</p>${news()}${cityTraitLine(S.at)}`;
  if(!simple){
    info+=smugHtml();
    info+=`<div class="pad"><button class="btn block" onclick="toggleBoard()">${showBoard?"Piyasa panosunu gizle":"Emtia &amp; piyasa panosu"}</button></div>`+boardHtml();
  }else{
    info+=`<div class="pad"><button class="btn block ghost" onclick="S.fullUI=1;save();render()">Tüm panelleri göster</button></div>`;
  }
  side+=`<details class="acc" id="mktInfo"${mktInfoOpen?" open":""} ontoggle="mktInfoOpen=this.open"><summary>${ic("scroll")} Şehir bilgisi<span class="am"></span></summary><div class="accb">${info}</div></details>`;

  return `<div class="mkt-workspace"><div class="mkt-main">${main}</div><aside class="mkt-side" aria-label="Tüccar araçları">${side}</aside></div>`;
}

function bodyHtml(){
  switch(tab){
    case"k":return logHtml()+cvTab();
    case"h":return logHtml()+hanTab();
    case"l":return logHtml()+loncaTab();
    case"s":return logHtml()+stats();
    case"a":{
      const l=bkList();
      return logHtml()+settingsTab()+`<div class="card"><h4>${ic("save")} Otomatik Yedekler</h4><div class="qdesc">5 dakikada bir alınır, son 3 tanesi saklanır.</div>${l.map((b,i)=>`<div class="row"><div class="nm"><b>${new Date(b.t).toLocaleString("tr-TR")}</b><small>Yıl ${+b.y} • ${+b.g} altın</small></div><div class="px"><button class="btn sm" onclick="bkRestore(${i})">Geri yükle</button></div></div>`).join("")||'<div class="qdesc">Henüz yedek yok.</div>'}</div>`+errLogHtml();
    }
    default:return S.trip?logHtml()+tripPanelHtml():marketHtml();
  }
}
function errLogHtml(){
  let log=[];try{log=JSON.parse(localStorage.getItem("kervan_errlog")||"[]")}catch(_){}
  if(!log.length)return"";
  return `<div class="card"><h4>${ic("warn")} Hata günlüğü</h4><div class="qdesc">${log.slice(-5).reverse().map(e=>`<small>${new Date(e.t).toLocaleTimeString("tr-TR")} • ${e.w}: ${String(e.m).replace(/</g,"&lt;")}</small>`).join("<br>")}</div><button class="btn sm" onclick="localStorage.removeItem('kervan_errlog');render()">Temizle</button></div>`;
}

/* ---------- Bindirmeler: karşılaşma, miktar seçici, açılış ---------- */
let qtyGood=-1,qtyVal=1;
function openQty(i,maxBuy){qtyGood=i;qtyVal=Math.max(1,Math.min(5,maxBuy||S.inv[i]||1));mktOpen=i;mktQty=qtyVal;overlays()}
function closeQty(){qtyGood=-1;mktOpen=-1;overlays()}
function qtyInput(v){
  qtyVal=mktQty=+v;
  const el=document.getElementById("qtySheet");if(!el)return;
  const i=qtyGood,buyP=pr(S.at,i),sellP=sp(S.at,i),mb=+el.dataset.mb;
  const bq=Math.min(qtyVal,mb),sq=Math.min(qtyVal,S.inv[i]);
  const set=(id,t)=>{const e=document.getElementById(id);if(e)e.textContent=t};
  set("qtyN",qtyVal);set("qtyBuy","Al • "+fmt(bq*buyP)+" 🪙");set("qtySell","Sat • "+fmt(sq*sellP)+" 🪙");
}
function qtySet(v){const r=document.getElementById("qtyRange");if(r){r.value=Math.max(+r.min,Math.min(+r.max,v));qtyInput(r.value)}}
function qtyDo(kind){
  const i=qtyGood,el=document.getElementById("qtySheet"),mb=+el.dataset.mb;
  closeQty();
  if(kind==="buy")buy(i,Math.min(qtyVal,mb));
  else if(kind==="sell")sell(i,Math.min(qtyVal,S.inv[i]));
  else if(kind==="buyall")buy(i,-1);
  else if(kind==="sellall")sell(i,-1);
}
function overlays(){
  const o=document.getElementById("ovl");if(!o)return;
  let h="";
  // Hanedan devri özeti
  if(dynastySummary&&S.tut){
    const ds=dynastySummary;
    h+=`<div class="scrim"></div><div class="sheet modal-card" role="dialog" aria-label="Hanedan Özeti">
      <h2>👑 Nesil ${ds.gen} Özeti <span class="tag rare">${ds.grade.tier} · ${ds.grade.title}</span></h2>
      <p>${ds.gen}. nesil başarıyla devredildi. Kervan mirası <b>${ds.nextGen}. nesil</b> ile devam ediyor.</p>
      <div class="sh-stats" style="margin-bottom:12px">
        <div class="sh-stat good"><small>Miras</small><b>+${ds.gained}</b></div>
        <div class="sh-stat mid"><small>Varlık</small><b>${fmt(ds.netWorth)}</b></div>
        <div class="sh-stat"><small>Sefer</small><b>${ds.trips}</b></div>
        <div class="sh-stat"><small>Keşif</small><b>${ds.cities} şehir</b></div>
      </div>
      <div class="qdesc">Toplam miras puanı: <b>${ds.totalLeg}</b> (tüm satışlara +%${Math.min(20,ds.totalLeg)}). Toplam ticaret kârı: <b>${fmt(ds.profit)} 🪙</b>.</div>
      <div class="sheet-acts"><button data-start="true" class="btn pri" onclick="closeDynastyModal()">Yeni Nesille Devam Et</button></div>
    </div>`;
  }
  // Duraklatma menüsü
  if(!h&&isPaused&&S.tut){
    h+=`<div class="scrim" onclick="resumeGame()"></div><div class="sheet modal-card" role="dialog" aria-label="Oyun Duraklatıldı">
      <h2>${ic("pause")} Oyun Duraklatıldı</h2>
      <p>${C[S.at].n} • ${gameDateStr()} ${ssn().e} ${ssn().n} • ${fmt(S.gold)} 🪙</p>
      <div class="sheet-acts">
        <button class="btn pri" onclick="resumeGame()">${ic("play")} Devam Et</button>
        <button class="btn" onclick="openSettings()">${ic("settings")} Ayarlar</button>
        <button class="btn" onclick="openTutorial()">${ic("info")} Oyun Rehberi</button>
        <button class="btn ghost" onclick="goTitleScreen()">Başlangıç Ekranına Dön</button>
      </div>
    </div>`;
  }
  // karşılaşma
  if(!h&&S.trip&&S.enc&&S.tut){
    const E=S.enc.sea?ENC_SEA[S.enc.type]:ENC_LAND[S.enc.type];
    if(E)h+=`<div class="scrim"></div><div class="sheet enc" role="alertdialog" aria-label="${E.t}"><div class="sheet-grip"></div><h2>${S.enc.sea?ic("ship"):ic("warn")} ${E.t}</h2><p>${E.d}</p><div class="sheet-acts"><button class="btn pri" onclick="encAct(0)">${E.a}</button><button class="btn" onclick="encAct(1)">${E.b}</button>${E.c?`<button class="btn" onclick="encAct(2)">${E.c}</button>`:""}</div></div>`;
  }
  // miktar seçici
  if(!h&&qtyGood>=0&&tab==="m"&&!S.trip){
    const i=qtyGood,g=G[i],buyP=pr(S.at,i),sellP=sp(S.at,i),stQty=S.stock[S.at][i];
    const maxBuy=Math.max(0,Math.min(stQty,totalCap()-L(),Math.floor(S.gold/Math.max(1,buyP))));
    const maxR=Math.max(1,maxBuy,S.inv[i]);
    qtyVal=Math.max(1,Math.min(maxR,qtyVal));
    const bq=Math.min(qtyVal,maxBuy),sq=Math.min(qtyVal,S.inv[i]);
    h+=`<div class="scrim" onclick="closeQty()"></div><div class="sheet qty" id="qtySheet" data-mb="${maxBuy}" role="dialog" aria-label="${g[0]} miktarı"><div class="sheet-grip"></div>
      <div class="qty-h"><span class="qty-ico">${g[1]}</span><div><b>${g[0]}</b> <span class="tag">${(G_META[i]||{}).rar||"Yaygın"}</span><small>Al ${buyP} • Sat ${sellP} • Stok ${stQty} • Elde ${S.inv[i]} • ${goodWeight(i)} kg${isPerishable(i)?" • Bozulabilir":""}</small></div><button class="sh-x" onclick="closeQty()" aria-label="Kapat">${ic("close")}</button></div>
      <p class="key" style="margin:6px 0 8px;font-size:12px"><b>Üretim:</b> ${(G_META[i]||{}).orig||"-"}<br><b>Talep:</b> ${isAlcohol(i)&&isMuslimCity(S.at)?"Bu şehirde talep yok (yasak)":((G_META[i]||{}).dem||"-")}<br>${ENG[i]||""}</p>
      <div class="qty-n"><button class="btn sm" onclick="qtySet(qtyVal-1)">${ic("minus")}</button><b id="qtyN">${qtyVal}</b><span>adet</span><button class="btn sm" onclick="qtySet(qtyVal+1)">${ic("plus")}</button></div>
      <input id="qtyRange" type="range" min="1" max="${maxR}" value="${qtyVal}" oninput="qtyInput(this.value)" aria-label="Adet">
      <div class="qty-q">${[1,5,10,25].filter(n=>n<=maxR).map(n=>`<button class="btn sm ghost" onclick="qtySet(${n})">${n}</button>`).join("")}<button class="btn sm ghost" onclick="qtySet(${maxR})">En çok</button></div>
      ${isAlcohol(i)&&isMuslimCity(S.at)?`<p class="key" style="color:var(--bad);margin:4px 0">🚫 Müslüman ülkelerde alkol ve şarap satışı yasaktır.</p>`:""}<div class="sheet-acts"><button class="btn pri"${maxBuy>0?"":" disabled"} id="qtyBuy" onclick="qtyDo('buy')">Al • ${fmt(bq*buyP)} 🪙</button>${S.inv[i]>0?`<button class="btn gold" id="qtySell"${isAlcohol(i)&&isMuslimCity(S.at)?" disabled":""} onclick="qtyDo('sell')">Sat • ${fmt(sq*sellP)} 🪙</button>`:""}</div>
      <div class="sheet-acts two"><button class="btn sm ghost"${maxBuy>0?"":" disabled"} onclick="qtyDo('buyall')">Hepsini al</button>${S.inv[i]>0?`<button class="btn sm ghost"${isAlcohol(i)&&isMuslimCity(S.at)?" disabled":""} onclick="qtyDo('sellall')">Hepsini sat</button>`:""}</div></div>`;
  }
  if(o._h!==h){o.innerHTML=h;o._h=h}
  o.classList.toggle("on",!!h);
}
function tutSync(){
  const t=document.getElementById("tut");if(!t)return;
  t.style.display=S.tut?"none":"flex";
  document.body.dataset.state=!S.tut?"title":dynastySummary?"gameover":isPaused?"paused":"playing";
  if(!S.tut)initTutForm();
}

/* ---------- ANA render ---------- */
function render(){
  if(!S)return;
  fpClear();
  try{
    histSync();goalInit();
    if(sel!==null&&(sel<0||sel>=C.length))sel=null;
    if(!S.trip)rec();
    chromeSync();
    const app=document.getElementById("app");
    const isAtlasDesk=window.innerWidth>=900&&window.innerHeight>=560;
    if(isAtlasDesk){
      let mapHost=document.getElementById("atlasMapHost");
      let drawer=document.getElementById("atlasDrawer");
      if(!mapHost||!drawer){
        app.innerHTML=`<div id="atlasMapHost" class="atlas-map-host"></div><aside id="atlasDrawer" class="atlas-drawer" aria-label="Çalışma paneli"></aside>`;
        mapHost=document.getElementById("atlasMapHost");
        drawer=document.getElementById("atlasDrawer");
        _lastApp="";
      }
      app.classList.add("map-mode","atlas-desk");
      mapUI.show(mapHost);
      if(tab==="t"){
        drawer.classList.remove("open");
        drawer.setAttribute("aria-hidden","true");
      }else{
        if(mapFull)setFull(false);
        drawer.classList.add("open");
        drawer.removeAttribute("aria-hidden");
        const tabNames={m:"Piyasa ve Ticaret",k:"Kervan Yönetimi",h:"Yatırım ve Atölyeler",l:"Lonca ve Rakipler",s:"Hanedan Defteri",a:"Ayarlar"};
        const headBar=`<div class="atlas-drawer-head"><b>${tabNames[tab]||"Panel"}</b><button class="btn sm ghost" onclick="tab='t';render()" title="Haritaya dön (Esc)">Haritaya Dön ×</button></div>`;
        setApp(drawer,headBar+bodyHtml());
      }
    }else{
      app.classList.remove("atlas-desk");
      if(tab==="t"){
        app.classList.add("map-mode");_lastApp="";
        mapUI.show(app);
      }else{
        if(app.classList.contains("map-mode")||document.getElementById("atlasMapHost")){mapUI.unmount();app.classList.remove("map-mode");app.innerHTML="";_lastApp=""}
        if(mapFull)setFull(false);
        setApp(app,bodyHtml());
      }
    }
    overlays();tutSync();
    upd();
  }catch(e){reportError(e,"render")}
}

/* ---------- Saniyelik hafif güncelleme (DOM yeniden kurmadan) ---------- */
function upd(){
  try{
    const now=Date.now();
    if(tab==="h")document.querySelectorAll("[data-ws]").forEach(e=>{const w=S.ws[e.dataset.ws];if(w)e.textContent=Math.floor(w.s)});
    if(tab==="h")document.querySelectorAll("[data-wi]").forEach(e=>{const w=S.ws[e.dataset.wi];if(w)e.textContent=Math.floor(w.in||0)});
    if(tab==="k")document.querySelectorAll("[data-end]").forEach(e=>{e.textContent=Math.max(0,Math.ceil((e.dataset.end-now)/1000))+" sn"});
    const t=S.trip;if(!t)return;
    const b=document.getElementById("bar"),lf=document.getElementById("left");
    if(b){const p=Math.min(1,(now-t.start)/Math.max(1,t.end-t.start));b.style.width=(p*100).toFixed(1)+"%"}
    if(lf)lf.textContent=Math.max(0,Math.ceil((t.end-now)/1000))+" sn";
  }catch(e){reportError(e,"upd")}
}


// Sync histVer cleanly on historical transitions
const _origHistSync = histSync;
histSync = function() {
  const prev = hYr;
  _origHistSync();
  if (hYr !== prev) {
    histVer++;
    window.histVer = histVer;
  }
};

function bindWindowGlobals() {
  const fns = {
    accSet, beep, bkRestore, boostTrip, buy, buyAndGo, buyDeal, buyIqta, buySmugNet,
    claimQuest, closeDynastyModal, closeQty, copySaveCode, cvName, cvSell, cvShow, cvStrat,
    cvToggle, cvToggleAll, cvUp, cycTheme, dipGift, dl, encAct, exportSave,
    fill, focusCity, go, goTitleScreen, goalClaim, haggleMarket, hapOn, heir, hire, importSave,
    jumpToCity, loadSaveCode, loanPay, loanTake, musSync, openQty, pick,
    openSettings, openTutorial, qClaim, qtyDo, qtyInput, qtySet, render,
    reset, resumeGame, save, sell, sellAllProfitable, setCvRes, setDefZoom, setFx,
    setMapGood, setRouteMode, setVol, showHist, skUp, smartBuyBest, stayHan, tefCollect,
    tefLend, tefPay, tefTake, tellalBuyAndGo, tellalGo, toggleBoard,
    toggleFull, toggleLegend, toggleMapSearch, toggleMinimap, togglePause, tutOk, up,
    agentDismiss, agentHire, agentToggleAuto, buyPortConcession, buyProperty, deliverTender, buyShip, buyWarehouse, sellProperty, whDeposit, whWithdraw, repairShip, sellShip, setCvSub, setFlagship, shipLaunchTrade, shipName, shipShow, shipStrat, shipToggle, vkBuild, wkDo, wsBuild, wsHire, wsLoad, wsSellLocal, wsTake, wsTakeAll, zoomMap,
    XY, setFull, setLog, MapEng, mapUI, C, STATES, LAND_E, SEA_E,
  };
  Object.assign(window, fns);

  const props = {
    S: [() => S, (v) => { S = v; }],
    tab: [() => tab, (v) => { tab = v; }],
    sel: [() => sel, (v) => { sel = v; }],
    selRoad: [() => selRoad, (v) => { selRoad = v; }],
    mapZoom: [() => mapZoom, (v) => { mapZoom = v; }],
    mapCenter: [() => mapCenter, (v) => { mapCenter = v; }],
    mktCat: [() => mktCat, (v) => { mktCat = v; }],
    mktFilter: [() => mktFilter, (v) => { mktFilter = v; }],
    mktInStock: [() => mktInStock, (v) => { mktInStock = v; }],
    mktInfoOpen: [() => mktInfoOpen, (v) => { mktInfoOpen = v; }],
    mktQuery: [() => mktQuery, (v) => { mktQuery = v; }],
    mktSort: [() => mktSort, (v) => { mktSort = v; }],
    hanOpen: [() => hanOpen, (v) => { hanOpen = v; }],
    kcOpen: [() => kcOpen, (v) => { kcOpen = v; }],
    kcGood: [() => kcGood, (v) => { kcGood = v; }],
    encTab: [() => encTab, (v) => { encTab = v; }],
    qtyVal: [() => qtyVal, (v) => { qtyVal = v; }],
    hA: [() => hA, (v) => { hA = v; }],
    hB: [() => hB, (v) => { hB = v; }],
    portSel: [() => portSel, (v) => { portSel = v; }],
    shipA: [() => shipA, (v) => { shipA = v; }],
    shipB: [() => shipB, (v) => { shipB = v; }],
    shipRen: [() => shipRen, (v) => { shipRen = v; }],
    whSel: [() => whSel, (v) => { whSel = v; }],
    iqtaSel: [() => iqtaSel, (v) => { iqtaSel = v; }],
    ren: [() => ren, (v) => { ren = v; }],
    showBoard: [() => showBoard, (v) => { showBoard = v; }],
  };
  for (const [k, [g, s]] of Object.entries(props)) {
    Object.defineProperty(window, k, { get: g, set: s, configurable: true });
  }
}

let _booted = false;
export function bootKervanGame() {
  if (_booted) return;
  _booted = true;
  bindWindowGlobals();

S=load();
applyTheme();
{
  const g0=S.gold,e0=Date.now()-S.ld;
  tick();
  if(S.cv.length&&S.gold>g0&&e0>30000)setLog("Sen yokken kervanların "+(S.gold-g0)+" altın getirdi.","good");
}
loginBonus();
{
  const n1=document.getElementById("tutN1");
  if(n1)n1.textContent=`Haritadaki ${C.length} şehirde ${G.length} çeşit mal ticareti yap.`;
}
render();
setInterval(tick,1000);

/* alt gezinme */
document.getElementById("tabs").addEventListener("click",e=>{
  const b=e.target.closest("button[data-t]");if(!b)return;
  const t=b.dataset.t;
  if(t==="t"&&tab==="t"){focusCity();return}
  if(t!=="t")setFull(false);
  tab=t;rs=0;hc=0;
  const app=document.getElementById("app");
  render();
  if(t!=="t")app.scrollTop=0;
});

/* saat koruması + otomatik yedek */
clockGuard();
if(!bkList()[0]||Date.now()-bkList()[0].t>=300000)bkPush();
setInterval(()=>{clockGuard();const b=bkList()[0];if(!b||Date.now()-b.t>=300000)bkPush()},60000);

/* kaydı kaybetme: arka plana geçerken / kapanırken hemen yaz */
const _flush=()=>{try{clockGuard();saveFlush()}catch(e){reportError(e,"flush")}};
window.addEventListener("pagehide",_flush);
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)_flush();
  else{try{tick();MapEng.request()}catch(e){reportError(e,"visible")}}
});

/* yazı tipleri gelince harita etiketlerini yeniden ölç */
if(document.fonts){
  Promise.all([document.fonts.load('600 13px "Fira Sans"'),document.fonts.load('700 13px "Cardo"'),document.fonts.load('italic 400 13px "Cardo"')])
    .then(()=>MapEng.refreshFonts()).catch(()=>{});
}
try{
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{if(S.theme==="auto")MapEng.markDirty()});
}catch(e){}

/* Geri tuşu (Android/TWA): tam ekran → sekme → çıkış onayı */
{
  let lastBack=0;
  try{history.replaceState({base:1},"");history.pushState({app:1},"")}catch(e){}
  window.addEventListener("popstate",()=>{
    if(_ignorePop>0){_ignorePop--;return}
    if(mapFull){_fsPushed=false;setFull(false);return}
    if(qtyGood>=0){closeQty();try{history.pushState({app:1},"")}catch(e){}return}
    if(tab!=="m"){tab="m";render();try{history.pushState({app:1},"")}catch(e){}return}
    const now=Date.now();
    if(now-lastBack<2200){try{history.back()}catch(e){}return}
    lastBack=now;
    toast("Çıkmak için geri tuşuna bir kez daha bas","warn");
    try{history.pushState({app:1},"")}catch(e){}
  });
}

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("autostart") === "1") {
      if (!S.tut) S.tut = 1;
      const reqTab = params.get("tab");
      if (reqTab) tab = reqTab;
      save();
      render();
    }
  } catch (_) {}

  window.addEventListener("keydown", (e) => {
    const ae = document.activeElement;
    const inInput = ae && (ae.tagName === "INPUT" || ae.tagName === "SELECT" || ae.tagName === "TEXTAREA");
    const tutEl = document.getElementById("tut");
    if (tutEl && tutEl.style.display === "flex" && !S.tut) {
      if (e.key === "Enter" || (e.key === " " && !inInput)) {
        e.preventDefault();
        tutOk();
      }
      return;
    }
    if (e.key === "Escape") {
      if (qtyGood >= 0) { closeQty(); return; }
      if (mapSearchOpen) { toggleMapSearch(false); return; }
      if (mapLegend) { toggleLegend(); return; }
      if (tab === "t" && (sel !== null || selRoad !== null)) { sel = null; selRoad = null; mapUI.refresh(); return; }
      if (S.tut && !dynastySummary) { togglePause(); return; }
    }
    if (inInput) return;
    if ((e.key === "p" || e.key === "P") && S.tut && !dynastySummary) {
      e.preventDefault();
      togglePause();
      return;
    }
    if (!S.tut || isPaused || dynastySummary) return;
    if (S.trip && S.enc) {
      const E = S.enc.sea ? ENC_SEA[S.enc.type] : ENC_LAND[S.enc.type];
      if (e.key === "1") encAct(0);
      else if (e.key === "2") encAct(1);
      else if (e.key === "3" && E && E.c) encAct(2);
      return;
    }
    if (tab === "t") {
      const panStep = 90;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { e.preventDefault(); MapEng.panBy(panStep, 0); }
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { e.preventDefault(); MapEng.panBy(-panStep, 0); }
      else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") { e.preventDefault(); MapEng.panBy(0, panStep); }
      else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { e.preventDefault(); MapEng.panBy(0, -panStep); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomMap(0.6); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomMap(-0.6); }
      else if (e.key === "f" || e.key === "F") { e.preventDefault(); focusCity(); }
    }
  });
}
