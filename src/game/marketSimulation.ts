import type { GameState, MarketSimulationDependencies } from "./types.ts";
import { rollWorldEconEvent, stepTradeNetwork } from "./economy.ts";

/** City inventory and incremental market simulation. */
export function createMarketSimulation(deps: MarketSimulationDependencies) {
  const { getState } = deps;
  const S = new Proxy({} as GameState, {
    get: (_target, key) => Reflect.get(getState(), key),
    set: (_target, key, value) => Reflect.set(getState(), key, value),
  });
  const {
    C,G,PORTS,PORTS_SET,ADJ,isAlcohol,isMuslimCity,ALCOHOL_SET,
    cityProdCap,cityProfile,pr,sp,L,totalCap,day,rnd,recAt,setLog,warAt,
  } = deps;

function initCityStock(ci: number, gi: number){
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
function cityMaxStock(ci: number, gi: number){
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
  const affected=new Set<number>([S.at]);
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
      const crisisCities:number[]=[];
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
    const netRes=stepTradeNetwork({stock:S.stock,dr:S.dr,maxStockFn:cityMaxStock,activeEvents:S.worldEv,portsSet:PORTS_SET,cursor:S.netCur||0,batchSize:24,dumpPressure:S.dumpMem});
    S.netCur=netRes.nextCursor;
    agentDailyTick();
  }
}

  return { initCityStock, ensureStock, cityMaxStock, agentDailyTick, step };
}
