import type { FinanceDependencies, GameState } from "./types.ts";
import { computeDiplomacyPerk } from "./economy.ts";
import { MUSLIM_ST } from "./goods.ts";
import { escapeHtml } from "./html.ts";

/** Credit, diplomacy, waqf and informal lending actions and panels. */
export function createFinanceSystem(deps: FinanceDependencies) {
  const { getState } = deps;
  const S = new Proxy({} as GameState, {
    get: (_target, key) => Reflect.get(getState(), key),
    set: (_target, key, value) => Reflect.set(getState(), key, value),
  });
  const { C, G, STATES, TAXS, ctDg, taxSt, rl, beep, save, render, setLog, day, nw, TY, rnd } = deps;
const dipV=(k: string)=>Math.floor((S.dip||{})[k]||0);
const dipTier=(k: string)=>{const v=dipV(k);return v>=90?3:v>=60?2:v>=30?1:0};
const dipPerk=(k: string, inWar = false)=>computeDiplomacyPerk(dipV(k), inWar);
const DIPN=["Tanıdık","Dost","Müttefik","Kardeş Devlet"];
const dipCost=(k: string)=>Math.round((120+8*dipV(k))*(1-ctDg(S.at)));
const taxHeat=(k: string)=>`hsl(${Math.round(130-130*Math.min(1,Math.max(0,(taxSt(k)-.04)/.09)))},65%,45%)`;
const smugRisk=(c: number)=>{const k=C[c].st;return Math.max(.03,(.18+(TAXS[k].r-.07)*2-.03*dipTier(k)-.02*rl())*(S.smugNet?.6:1))};
function dipGift(k: string){
  const c=dipCost(k);
  if(S.gold<c)setLog("Hediye için "+c+" altın gerekiyor.","warn");
  else{S.gold-=c;S.dip[k]=Math.min(100,(S.dip[k]||0)+12);S.xp=(S.xp||0)+8;S.nGift=(S.nGift||0)+1;setLog(STATES[k].n+" sarayına elçi gönderildi: ilişki "+dipV(k)+"/100, "+DIPN[dipTier(k)]+".","good");beep(560,.12)}
  save();render();
}
const MUSL=[...MUSLIM_ST];
const loanType=(c: number): "mud" | "faiz" => MUSL.includes(C[c].st)?"mud":"faiz";
const loanRate=(c: number)=>Math.max(.004,(C[c].st==="latin"?.014:C[c].st==="cyprus"?.010:.012)-.001*dipTier(C[c].st));
const loanLimit=()=>Math.max(300,Math.round(.5*Math.max(0,nw())+400*rl()+300));
function loanTake(x: number){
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
function loanPay(x: number){
  const L0=S.loan;if(!L0)return;
  const n=Math.min(x<0?L0.a:x,S.gold,L0.a);
  if(n<=0)setLog("Ödeyecek altının yok.","warn");
  else{S.gold-=n;L0.a-=n;if(L0.a<=0){S.loan=null;S.loanPaid=(S.loanPaid||0)+1;setLog("Borcun tamamen kapandı. Sarraflar sana güveniyor.","good")}else setLog(n+" altın ödedin, kalan borç "+L0.a+".","good");beep(600,.1)}
  save();render();
}
function haciz(){
  const L0=S.loan;if(!L0)return;const a=L0.a,pay=Math.min(S.gold,a);S.gold-=pay;let rest=a-pay;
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
  if(L0)h+=`<div class="row"><div class="nm"><b>Borcun: ${L0.a} altın</b><small>${L0.t==="mud"?"Ortaklık":"Faizli"} • ${L0.due>=day()?(L0.due-day())+" gün vade kaldı":"VADE GEÇTİ ("+(day()-L0.due)+" gün)"}</small></div><div class="bt"><button data-action="loanPay" data-arg="250">250 öde</button><button data-action="loanPay" data-arg="-1">Hepsini öde</button></div></div>`;
  h+=`<div class="row"><div class="nm"><b>Kredi çek</b><small>Kullanılabilir: ${room} altın${(S.noLoan||0)>day()?" • kredi yasağı "+(S.noLoan-day())+" gün":""}</small></div><div class="bt"><button data-action="loanTake" data-arg="500">500</button><button data-action="loanTake" data-arg="1500">1500</button><button data-action="loanTake" data-arg="-1">Limit</button></div></div>`;
  return h;
}
const VK=[
  {n:"Çeşme",n2:"Çeşme",e:"⛲",c:900,p:1,d:3,r:2},
  {n:"Hamam",n2:"Hamam",e:"🛁",c:1800,p:2,d:5,r:4},
  {n:"Medrese",n2:"Hastane",e:"🕌",e2:"🏥",c:3000,p:3,d:8,r:6}
];
const vkN=(t: number,c: number)=>MUSL.includes(C[c].st)?VK[t].n:VK[t].n2,vkE=(t: number,c: number)=>MUSL.includes(C[c].st)?VK[t].e:(VK[t].e2||VK[t].e);
function vkBuild(t: number){
  const T=VK[t];if(S.trip)return;S.vk=S.vk||[];
  if(S.vk.some(v=>v.t===t&&v.c===S.at))setLog("Bu şehirde zaten bir "+vkN(t,S.at)+" yaptırdın.","warn");
  else if(S.vk.length>=15)setLog("En fazla 15 vakıf eseri yaptırabilirsin.","warn");
  else if(S.gold<T.c)setLog("Yetersiz altın: "+T.c+" gerekiyor.","warn");
  else{S.gold-=T.c;S.vk.push({t,c:S.at});const st=C[S.at].st;S.dip[st]=Math.min(100,(S.dip[st]||0)+T.d);S.rep=(S.rep||0)+T.r;S.xp=(S.xp||0)+T.c/20;setLog(C[S.at].n+" şehrine "+vkN(t,S.at)+" yaptırdın! İlişki +"+T.d+", itibar +"+T.r+", miras +"+T.p+".","good");beep(700,.2)}
  save();render();
}

const tefLimit=()=>Math.min(8000,Math.max(1500,Math.round(.7*Math.max(0,nw())+1500)));
function tefTake(x: number){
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
function tefPay(x: number){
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
  if(rem>0&&S.cv.length>0){const c=S.cv.pop();if(c){rem-=Math.min(rem,(TY[c.y]||TY[0]).pr);lostAsset=" 1 kervanına";}}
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
function tefLend(amt: number){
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
function tefCollect(i: number){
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
    h+=`<div class="row" style="border-left-color:var(--brick)"><div class="nm"><b>Tefeci Borcun: ${T0.a} altın</b><small>${od?"⚠️ VADE GEÇTİ ("+(day()-T0.due)+"/4 gün sonra baskın!)":(T0.due-day())+" gün vade kaldı • günlük %4"}</small></div><div class="bt"><button data-action="tefPay" data-arg="250">250 öde</button><button data-action="tefPay" data-arg="1000">1000 öde</button><button data-action="tefPay" data-arg="-1">Hepsini öde</button></div></div>`;
  }
  h+=`<div class="row"><div class="nm"><b>Tefeciden Acil Nakit Al</b><small>Kullanılabilir tavan: ${room} altın (itibar -2)</small></div><div class="bt"><button data-action="tefTake" data-arg="500">500 Al</button><button data-action="tefTake" data-arg="1500">1500 Al</button><button data-action="tefTake" data-arg="3000">3000 Al</button></div></div>`;
  h+=`<div class="row"><div class="nm"><b>Tefe Ver (Yüksek Faizle Borç Dağıt)</b><small>6 gün vade • +%28–35 getiri • %20 batma riski • -4 itibar (${out.length}/3)</small></div><div class="bt"><button data-action="tefLend" data-arg="1000">1000 Ver</button><button data-action="tefLend" data-arg="2500">2500 Ver</button></div></div>`;
  h+=`<div class="row"><div class="nm"><b>🕶️ Gizli Mahzen (Kaçakçı Ağı)</b><small>Kaçak satışta yakalanma riskini %40 düşürür (-5 itibar)</small></div>${S.smugNet?`<span class="px">Aktif ✓</span>`:`<button data-action="buySmugNet">1000 🪙</button>`}</div>`;
  out.forEach((o,i)=>{
    h+=`<div class="row"><div class="nm"><b>${escapeHtml(o.to)}</b> (${o.a} → ${o.ret} 🪙)<small>${o.busted?"💸 Borçlu kaçtı!":o.done?"✅ Vade doldu, tahsilata hazır":"⏳ "+(o.due-day())+" gün kaldı"}</small></div>${o.done?`<button data-action="tefCollect" data-arg="${i}">${o.busted?"Sil":"Tahsil Et"}</button>`:`<span class="px">Bekliyor</span>`}</div>`;
  });
  return h;
}

function vkHtml(){
  S.vk=S.vk||[];const own=S.vk.map(v=>vkE(v.t,v.c)+" "+vkN(v.t,v.c)+" ("+C[v.c].n+")").join(", ")||"henüz yok";
  return `<h3>Hayır İşleri (Vakıf)</h3><p class="key">Bulunduğun şehre hayır eseri yaptır: o şehirde gümrük eser başına %1 düşer, devletle ilişkin ve itibarın artar, bir sonraki mirasına puan eklenir. Yaptırdıkların: ${own}.</p>`+VK.map((T,t)=>{const done=S.vk.some(v=>v.t===t&&v.c===S.at);return `<div class="row"><div class="nm">${vkE(t,S.at)} <b>${vkN(t,S.at)}</b><small>${T.c} altın • ilişki +${T.d}, itibar +${T.r}, miras +${T.p}</small></div>${done?`<span class="px">Var</span>`:`<button data-action="vkBuild" data-arg="${t}">Yaptır</button>`}</div>`}).join("");
}

  return {
    dipV,dipTier,dipPerk,DIPN,dipCost,taxHeat,smugRisk,dipGift,MUSL,loanType,loanRate,
    loanLimit,loanTake,loanPay,haciz,loanDay,loanHtml,VK,vkN,vkE,vkBuild,
    tefLimit,tefTake,tefPay,tefRaid,tefDay,tefLend,tefCollect,buySmugNet,tefHtml,vkHtml,
  };
}
