import type { DayProgressionDependencies, GameState } from "./types.ts";
import { PROPERTY_TYPES } from "./mechanics.ts";

/** Daily economy, upkeep, tax and world-event progression. */
export function createDayProgression(deps: DayProgressionDependencies) {
  const { getState } = deps;
  const S = new Proxy({} as GameState, {
    get: (_target, key) => Reflect.get(getState(), key),
    set: (_target, key, value) => Reflect.set(getState(), key, value),
  });
  const {
    C,G,PORTS,FAIR_HUBS,rumor,loanDay,tefDay,iqtaDayIncome,portDayIncome,
    fleetDayUpkeep,propRentInfo,whDayUpkeep,sp,genDeal,rnd,day,yr,
    isAlcohol,isMuslimCity,setLog,
  } = deps;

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

  return { newDay };
}
