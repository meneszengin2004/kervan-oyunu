import type { FleetShip, FleetSimulationDependencies, GameState } from "./types.ts";
import { findShortestRoute } from "./routing.ts";
import { escapeHtml } from "./html.ts";
import { computePortConcessionSavings, shipBuildCost, shipRepairCost } from "./mechanics.ts";

/** Fleet trip planning and arrival simulation, isolated from UI actions. */
export function createFleetSimulation(deps: FleetSimulationDependencies) {
  const ui = deps.ui;
  const { getState } = deps;
  const S = new Proxy({} as GameState, {
    get: (_target, key) => Reflect.get(getState(), key),
    set: (_target, key, value) => Reflect.set(getState(), key, value),
  });
  const {
    C, G, PORTS, PORTS_SET, ADJ, CF, SHIP_TYPES, FLEET_MAX,
    edgeSecs, edgeRisk, isAlcohol, isMuslimCity,
    computeShipEffectiveCap, computeShipSpeedMult, pr,
    hasAnyTersane, activeFlagship, worldEvFor, sp, setLog,
    render, beep, save, fleetDayUpkeep, MapEng, XY, setSel, setSelRoad, setTab, getMapZoom,
  } = deps;

function findSeaPath(a: number, b: number){
  const route=findShortestRoute({
    nodeCount:C.length,
    from:a,
    to:b,
    neighbors:node=>ADJ[node],
    allowEdge:(_u,ed)=>ed.sea,
    edgeCost:(u,ed)=>{const secs=edgeSecs(u,ed.to,false);return{weight:secs,seconds:secs}},
  });
  if(!route)return null;
  const {path}=route;
  let rSum=0;
  for(let i=0;i<path.length-1;i++)rSum+=edgeRisk(path[i],path[i+1]);
  return{path,secs:route.seconds,risk:Math.min(.55,rSum/Math.max(1,path.length-1))};
}
function shipPlan(sh: FleetShip, t: number){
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
function shipArrive(sh: FleetShip){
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

function buyShip(y: number){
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
  let a=S.at,b=ui.shipB;
  if(!PORTS_SET.has(b)||b===a||!findSeaPath(a,b))b=PORTS.find(p=>p!==a&&findSeaPath(a,p))||a;
  const sh={id:Date.now()+Math.floor(Math.random()*999),y,hull:T.maxHull,mode,a,b,at:a,to:b,start:0,end:0,path:[a],cargo:[-1,0] as [number, number],cost:0,earned:0,runs:0,paused:0,strat:0};
  if(mode==="trade")shipPlan(sh,Date.now());
  S.fleet.push(sh);
  beep(560,.15);
  setLog(T.emoji+" "+T.name+" "+C[S.at].n+" tersanesinden denize indirildi ("+(mode==="flagship"?"Bayrak Gemin":"Ticaret Gemisi")+").","good");
  save();render();
}
function setFlagship(i: number){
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
function repairShip(i: number){
  const sh=(S.fleet||[])[i];if(!sh)return;
  const T=SHIP_TYPES[sh.y]||SHIP_TYPES[0];
  const portLv=PORTS_SET.has(S.at)?((S.ports&&S.ports[S.at])||0):0;
  const cost=shipRepairCost(sh.y,sh.hull??T.maxHull,T.maxHull,portLv);
  if(cost<=0){setLog("Gemi gövdesi zaten tam sağlam.","info");render();return}
  if(S.gold<cost){setLog("Tersane onarımı için "+cost+" altın gerekiyor.","warn");render();return}
  S.gold-=cost;sh.hull=T.maxHull;
  beep(620,.12);
  setLog("🔧 "+(sh.name||T.name)+" onarıldı ("+cost+" 🪙).","good");
  save();render();
}
function shipToggle(i: number){
  const sh=(S.fleet||[])[i];if(!sh||sh.mode==="flagship")return;
  sh.paused=sh.paused?0:1;
  if(!sh.paused)shipPlan(sh,Date.now());
  setLog(sh.paused?"Ticaret gemisi limana bağlandı.":"Ticaret gemisi tekrar yelken açtı.","info");
  save();render();
}
function shipStrat(i: number){
  const sh=(S.fleet||[])[i];if(!sh)return;
  sh.strat=((sh.strat||0)+1)%2;
  setLog("Gemi rotası stratejisi: "+(sh.strat?"Nadir/Yüksek Kâr":"Dengeli"),"info");
  save();render();
}
function shipName(i: number, v: string){
  if(ui.shipRen!==i)return;
  const sh=(S.fleet||[])[i];if(!sh)return;
  v=String(v||"").trim().slice(0,22);
  if(v)sh.name=v;else delete sh.name;
  ui.shipRen=-1;save();render();
}
function shipShow(i: number){
  const sh=(S.fleet||[])[i];if(!sh)return;
  setSel(null);setSelRoad(null);setTab("t");render();
  try{MapEng.flyTo(...XY(sh.mode==="flagship"?S.at:sh.at),Math.max(getMapZoom(),3.2),420)}catch(e){}
}
function sellShip(i: number){
  const sh=(S.fleet||[])[i];if(!sh)return;
  const T=SHIP_TYPES[sh.y]||SHIP_TYPES[0];
  const ref=Math.round(T.price*0.5*(0.5+0.5*((sh.hull??T.maxHull)/T.maxHull)));
  if(!S.fleet)return;S.gold+=ref;S.fleet.splice(i,1);
  setLog(T.name+" "+ref+" altına satıldı.","info");
  save();render();
}
function shipLaunchTrade(i: number){
  const sh=(S.fleet||[])[i];if(!sh)return;
  if(ui.shipA===ui.shipB){setLog("Başlangıç ve varış limanı farklı olmalı.","warn");render();return}
  const rt=findSeaPath(ui.shipA,ui.shipB);
  if(!rt){setLog("Bu iki liman arasında kesintisiz deniz yolu yok.","warn");render();return}
  sh.mode="trade";sh.a=ui.shipA;sh.b=ui.shipB;sh.at=ui.shipA;sh.paused=0;
  shipPlan(sh,Date.now());
  setLog("⛵ "+(sh.name||SHIP_TYPES[sh.y].name)+" "+C[ui.shipA].n+" ↔ "+C[ui.shipB].n+" hattına açıldı.","good");
  save();render();
}
function fleetTab(){
  S.fleet=S.fleet||[];
  const herePort=PORTS_SET.has(S.at),portLv=herePort?((S.ports&&S.ports[S.at])||0):0;
  const portSav=computePortConcessionSavings(portLv,1000,0,40,100);
  const ownedPortEntries=Object.entries(S.ports||{}).filter(([,lv])=>lv>0).sort((a,b)=>b[1]-a[1]);
  const bestPortLv=ownedPortEntries.length?ownedPortEntries[0][1]:0;
  const routeRt=ui.shipA!==ui.shipB?findSeaPath(ui.shipA,ui.shipB):null;
  const routePortLv=Math.max(portLv,(S.ports&&S.ports[ui.shipA])||0,(S.ports&&S.ports[ui.shipB])||0);
  const routeSav=computePortConcessionSavings(routePortLv,1000,0,40,100);
  const optsP=(s: number)=>PORTS.map(i=>`<option value="${i}"${i===s?" selected":""}>${C[i].n}</option>`).join("");
  let h=`<p class="key">Liman şehirlerinde gemi inşa et. <b>Bayrak Gemin</b> liman ticaretinde yük kapasiteni artırır ve deniz seferlerini hızlandırır; diğer gemiler ise limanlar arası otonom deniz ticareti yapar. Günlük filo gideri: <b>-${fleetDayUpkeep()} 🪙/gün</b>.</p>`;
  if(portLv>0){
    h+=`<div class="port-sav-bar"><span>⚓ <b>${C[S.at].n} İmtiyazı (Sv ${portLv})</b></span><span class="tag good">Vergi -%${portSav.taxDiscountPct}</span><span class="tag good">Onarım -%${portSav.repairDiscountPct}</span>${portSav.buildDiscountPct>0?`<span class="tag good">İnşa -%${portSav.buildDiscountPct}</span>`:""}</div>`;
  }else if(herePort){
    h+=`<div class="port-sav-bar muted"><span>⚓ ${C[S.at].n} liman imtiyazı yok.</span><small>Sv 1–3 imtiyaz: vergide -%3…-%10, onarımda -%20…-%75, inşada -%6…-%15 indirim.</small></div>`;
  }else if(bestPortLv>0){
    const bs=computePortConcessionSavings(bestPortLv,1000,0,40,100);
    h+=`<div class="port-sav-bar muted"><span>⚓ En yüksek liman imtiyazın: Sv ${bestPortLv}</span><span class="tag good">Vergi -%${bs.taxDiscountPct}</span><span class="tag good">Onarım -%${bs.repairDiscountPct}</span></div>`;
  }
  S.fleet.forEach((sh,i)=>{
    const T=SHIP_TYPES[sh.y]||SHIP_TYPES[0],isFlag=sh.mode==="flagship";
    const repCost=shipRepairCost(sh.y,sh.hull??T.maxHull,T.maxHull,portLv);
    const repRaw=shipRepairCost(sh.y,sh.hull??T.maxHull,T.maxHull,0);
    const repSaved=Math.max(0,repRaw-repCost);
    const [g,n]=sh.cargo||[-1,0];
    const roleTag=T.role?`<span class="ship-role">${escapeHtml(T.role)}</span>`:"";
    const riskTxt=`Risk ×${T.riskMult.toFixed(2)}`;
    const sub=isFlag
      ?`Bayrak Gemisi • Gövde ${Math.round(sh.hull??T.maxHull)}/${T.maxHull} • Deniz yükü +${computeShipEffectiveCap(sh.y,sh.hull??T.maxHull)} • ${riskTxt}`
      :`${C[sh.a].n} ↔ ${C[sh.b].n} • ${sh.paused?"Limanda":(n>0?n+" "+G[g][0]+" taşıyor":"Boş")+" → "+C[sh.to].n+" (<span data-end=\""+escapeHtml(sh.end)+"\"></span>)"} • Gövde ${Math.round(sh.hull??T.maxHull)}/${T.maxHull} • ${riskTxt}`;
    h+=`<div class="row"><div class="nm">${T.emoji} ${ui.shipRen===i?`<input class="cv-nm" maxlength="22" value="${escapeHtml(sh.name||"")}" placeholder="${T.name}" data-action="shipName" data-blur-action="shipName" data-arg="${i}" aria-label="Gemi adı">`:`<b>${escapeHtml(sh.name||T.name)}</b> ${roleTag}<button class="cv-ed" data-action="shipStartRen" data-arg="${i}" aria-label="Gemiyi adlandır" title="Adlandır">✎</button>${!isFlag?`<button class="cv-ed" data-action="shipShow" data-arg="${i}" aria-label="Gemiyi haritada göster" title="Haritada göster">📍</button>`:""}`}<small>${sub}</small></div><div class="px"><span>${isFlag?"Bayrak":"Kazanç"}</span><span>${isFlag?"+ "+computeShipEffectiveCap(sh.y,sh.hull??T.maxHull)+" yük":Math.round(sh.earned||0)}</span></div><div class="bt cvb"><button data-action="setFlagship" data-arg="${i}">${isFlag?"Ticaret Hattına Al":"⚓ Bayrak Gemisi Yap"}</button>${repCost>0?`<button data-action="repairShip" data-arg="${i}"${repSaved>0?` title="İmtiyaz tasarrufu: -${repSaved} 🪙"`:""}>🔧 Onar (${repCost}${repSaved>0?` · -${repSaved}`:""})</button>`:""}${!isFlag?`<button data-action="shipStrat" data-arg="${i}">Strateji: ${sh.strat?"Nadir":"Dengeli"}</button><button data-action="shipToggle" data-arg="${i}">${sh.paused?"Yelken Aç":"Limana Bağla"}</button><button data-action="shipLaunchTrade" data-arg="${i}">Hat Güncelle</button>`:""}<button data-action="sellShip" data-arg="${i}">Sat</button></div></div>`;
  });
  const routeNote=routeRt
    ?`Tahmini süre ${Math.round(routeRt.secs)} sn • korsan riski %${Math.round(routeRt.risk*100)}${routeSav.taxDiscountPct>0?` • Liman vergi indirimi -%${routeSav.taxDiscountPct} (1000 🪙'de +${routeSav.estTaxSavings} 🪙)`:""}`
    :`Yeni hat atamak veya güncellemek için başlangıç/varış limanı seç`;
  h+=`<div class="row"><div class="nm"><b>Ticaret Gemisi Hattı</b><small>${routeNote}</small></div><div class="px"><select aria-label="Başlangıç limanı" data-action="setShipA">${optsP(ui.shipA)}</select> <select aria-label="Varış limanı" data-action="setShipB">${optsP(ui.shipB)}</select></div></div>`;
  h+=`<div class="row"><div class="nm"><b>Tersane: Yeni Gemi İnşası (${S.fleet.length}/${FLEET_MAX})</b><small>${herePort?C[S.at].n+" tersanesi"+(portSav.buildDiscountPct>0?` (-%${portSav.buildDiscountPct} imtiyaz indirimi)`:""):"Gemi inşası için bir liman şehrinde olmalısın"}</small></div><div class="ship-cards">${SHIP_TYPES.map((t,idx)=>{
    const cost=shipBuildCost(idx,portLv);
    const saved=Math.max(0,t.price-cost);
    const spdPct=Math.round((1-t.speedMult)*100);
    const riskPct=Math.round((1-t.riskMult)*100);
    return `<div class="ship-card"><div class="ship-card-h"><b>${t.emoji} ${t.name}</b><span class="ship-role">${escapeHtml(t.role||"")}</span></div><small>${escapeHtml(t.desc)} · +${t.cap} yük · +${spdPct}% hız · -%${riskPct} risk · -${t.upkeep} 🪙/gün</small><button${herePort?"":` disabled title="Liman şehrinde olmalısın"`} data-action="buyShip" data-arg="${idx}">${cost.toLocaleString("tr-TR")} 🪙${saved>0?` (-${saved})`:""}</button></div>`;
  }).join("")}</div></div>`;
  return h;
}


  return { findSeaPath, shipPlan, shipArrive, shipStep, buyShip, setFlagship, repairShip, shipToggle, shipStrat, shipName, shipShow, sellShip, shipLaunchTrade, fleetTab };
}
