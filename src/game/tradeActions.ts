import type { GameState, TradeActionDependencies } from "./types.ts";
import { computeDumpPriceImpact } from "./economy.ts";
/** Purchase, sale and overland trip actions for the market loop. */
export function createTradeActions(deps: TradeActionDependencies) {
  const { getState } = deps;
  const S = new Proxy({} as GameState, {
    get: (_target, key) => Reflect.get(getState(), key),
    set: (_target, key, value) => Reflect.set(getState(), key, value),
  });
  const {
    C,G,PORTS_SET,CF,EAST_CITIES,setLog,beep,playSfx,save,render,isAlcohol,isMuslimCity,
    ensureStock,effectiveCap,L,pr,cityMaxStock,sp,tax,ssnIdx,ctXp,syncTaxYear,
    smugRisk,findPath,getRouteMode,setFull,fpClear,edgeSecs,totalCap,
    setSel,setSelRoad,getSpoilageRisk,
  } = deps;
  const sfx=(kind:"coin"|"buy"|"depart"|"arrive"|"alert"|"warn"|"milestone"|"rest",f:number,d:number)=>{
    if(playSfx)playSfx(kind);else beep(f,d);
  };

function buy(g: number, n: number){
  if(S.trip)return;
  if(isAlcohol(g)&&isMuslimCity(S.at)){setLog("Müslüman ülkelerde alkol ve şarap ticareti yasaktır.","bad");sfx("warn",260,.15);return}
  if(n<0)n=999;
  ensureStock();
  let k=0,c=0;const d=S.dr[S.at],cap=effectiveCap(),stk=S.stock[S.at];
  const imp=Math.max(CF.impact,0.28/Math.max(6,cityMaxStock(S.at,g)));while(k<n&&L()<cap&&S.gold>=pr(S.at,g)&&stk[g]>0){const p=pr(S.at,g);S.gold-=p;c+=p;S.inv[g]++;stk[g]--;k++;d[g]=Math.min(1.50,d[g]+imp)}
  if(!k){setLog(stk[g]<=0?"Bu pazarda "+G[g][0]+" stoğu tükendi.":"Altın ya da yük yeri yetmiyor.","warn");sfx("warn",300,.1)}
  else{(S.tg=S.tg||{})[g]=1;(S.src=S.src||{})[g]=S.at;S.nBuy=(S.nBuy||0)+1;S.avg[g]=(S.avg[g]*(S.inv[g]-k)+c)/S.inv[g];sfx("buy",440,.08);setLog(k+" "+G[g][0]+" aldın, ortalama "+Math.round(c/k)+" altın.","good")}
  save();render();
}
function sell(g: number, n: number){
  if(S.trip)return;
  if(isAlcohol(g)&&isMuslimCity(S.at)){setLog("Müslüman ülkelerde alkol ve şarap satışı yasaktır.","bad");sfx("warn",260,.15);return}
  if(n<0)n=S.inv[g];
  let k=0,r=0;const d=S.dr[S.at],sm=!!S.smug,caught=sm&&Math.random()<smugRisk(S.at);
  ensureStock();const stk=S.stock[S.at],mxStk=cityMaxStock(S.at,g),imp=Math.max(CF.impact,0.28/Math.max(6,mxStk)),drStart=d[g]??1;
  while(k<n&&S.inv[g]>0){const p=sm?Math.floor(sp(S.at,g)/(1-tax(S.at,g))):sp(S.at,g);if(!caught){S.gold+=p;stk[g]=Math.min(mxStk+18,stk[g]+1)}r+=p;S.inv[g]--;k++;if(!caught){S.vol[S.at]=(S.vol[S.at]||0)+1;S.rep=(S.rep||0)+.1;d[g]=Math.max(.55,d[g]-imp)}}
  if(!caught&&k>=3){
    const dump=computeDumpPriceImpact({prevDr:drStart,qty:k,maxStock:mxStk,baseImpact:CF.impact});
    d[g]=Math.min(d[g],dump.nextDr);
    if(dump.pressureAdded>0){
      S.dumpMem=S.dumpMem||{};
      const key=`${S.at}-${g}`;
      S.dumpMem[key]=Math.min(4,Math.round(((S.dumpMem[key]||0)+dump.pressureAdded)*100)/100);
    }
  }
  if(!k){setLog("Satacak mal yok.","warn");sfx("warn",300,.1)}
  else if(caught){
    const fine=Math.min(S.gold,Math.round(r*.4)),st=C[S.at].st;
    S.gold-=fine;S.dip[st]=Math.max(0,(S.dip[st]||0)-10);S.rep=Math.max(0,(S.rep||0)-6);S.smug=0;if(!S.inv[g])S.avg[g]=0;
    setLog("Kaçakçılık ortaya çıktı! "+k+" "+G[g][0]+" müsadere edildi, "+fine+" altın ceza ödedin.","bad");sfx("warn",300,.2);
  }
  else{
    if(g===1)S.gq.silk=(S.gq.silk||0)+k;
    if(G[g][3])S.gq.rare=(S.gq.rare||0)+k;
    if(ssnIdx()===3&&[0,2,3,7,16].includes(g))S.gq.winter=(S.gq.winter||0)+k;
    if(EAST_CITIES.includes(S.at))S.gq.east=(S.gq.east||0)+k;
    (S.tg=S.tg||{})[g]=1;S.nSell=(S.nSell||0)+1;const f=Math.round(r-S.avg[g]*k);let sh=0;S.profit+=f;S.best=Math.max(S.best||0,f);S.xp=(S.xp||0)+Math.max(0,f)*.25*(1+ctXp(S.at));if(!sm){const st=C[S.at].st;S.dip[st]=Math.min(100,(S.dip[st]||0)+.15*k);syncTaxYear();const txRate=tax(S.at,g),paid=txRate<0.95?Math.max(0,Math.round(r/(1-txRate)-r)):0;S.stTaxYr[st]=(S.stTaxYr[st]||0)+paid;S.stTaxTot=S.stTaxTot||{};S.stTaxTot[st]=(S.stTaxTot[st]||0)+paid}
    if(S.loan&&S.loan.t==="mud"&&f>0){sh=Math.min(S.loan.a,Math.round(f*.3));S.gold-=sh;S.loan.a-=sh;if(S.loan.a<=0){S.loan=null;S.loanPaid=(S.loanPaid||0)+1}}
    sfx(f>0?"coin":"warn",f>0?660:330,.12);
    setLog(k+" "+G[g][0]+" sattın, kâr "+(f>=0?"+":"")+f+" altın"+(sm?" (kaçak)":"")+(sh?", sarraf payı "+sh:"")+".",f>=0?"good":"bad");
    if(!S.inv[g])S.avg[g]=0;
  }
  save();render();
}
function go(to: number, mode?: string){
  if(S.trip||to===S.at||to<0||to>=C.length)return;
  setFull(false);fpClear();
  const rt=findPath(S.at,to,true,mode||getRouteMode());
  if(L()>totalCap()&&!(rt.hasSea&&PORTS_SET.has(to))){
    setLog("Kara kervan kapasiten ("+L()+"/"+totalCap()+") aşıldı! İç şehirlere gitmeden önce limanda fazla yükünü sat.","warn");
    sfx("warn",300,.1);render();return;
  }
  let t=Date.now();const legs=[t];
  for(let i=0;i<rt.path.length-1;i++){t+=edgeSecs(rt.path[i],rt.path[i+1],true)*1000;legs.push(t)}
  const tripSecs=Math.max(1,Math.round((t-legs[0])/1000));
  const perish=getSpoilageRisk?getSpoilageRisk(to,tripSecs):{pct:0,level:"none",label:""};
  const wasRested=!!S.rested;
  const chron=[{t:legs[0],txt:`${C[S.at].n} kapısından ${C[to].n} yönüne yola çıkıldı (${L()} yük).`,tone:"info"}];
  if(perish.pct>0){
    chron.push({t:legs[0],txt:`🔥 Bozulabilir yük uyarısı: ${perish.label}.`,tone:perish.level==="high"?"bad":"warn"});
  }
  S.trip={
    from:S.at,to,path:rt.path,legs,start:legs[0],end:legs[legs.length-1],
    passed:0,evDone:0,noRaid:0,hasSea:rt.hasSea,
    morale:wasRested?94:84,fatigue:wasRested?4:12,molaUsed:0,evCount:0,
    riskPct:Math.round((rt.risk||0)*100),
    perishRiskPct:perish.pct>0?perish.pct:0,
    chronicle:chron,
  };
  if(S.rested)S.rested=0;
  setSelRoad(null);S.enc=null;
  sfx("depart",520,.14);
  setLog(rt.path.map(i=>C[i].n).join(" → ")+(rt.hasSea?" (Deniz & Kara)":"")+" rotasına çıkıldı."+(perish.pct>0?" 🔥 "+perish.label:""),perish.level==="high"?"warn":"info");
  setSel(null);save();render();
}

  return { buy, sell, go };
}
