/** Renders the market workspace from the current game snapshot and UI helpers. */
export function createMarketView(readDeps) {
  return function marketHtml() {
    const {
      S,C,G,effectiveCap,simpleUI,warAt,calcMarketProfits,ensureStock,logHtml,
      worldEventsStripHtml,ic,goalCardHtml,hanCardHtml,day,fmt,tellalBest,L,sp,
      totalWeight,maxWeight,getSmartPlan,isAlcohol,isMuslimCity,pr,cityProfile,WS,
      cityProdCap,mktQuery,mktSort,mktFilter,mktInStock,mktCat,G_CATS,render,
      stockPressure,evm,ssnMult,routeAnalyzeForGood,gCatObj,demandLabel,goodWeight,
      isPerishable,sparkSvg,buy,sell,openQty,buildCargoManifest,cityDisplayName,
      kcOpen,kcHtml,STATES,TAXS,lv,tax,news,cityTraitLine,smugHtml,showBoard,boardHtml,mktInfoOpen,
    } = readDeps();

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
    main+=`<div class="kpis"><div class="kpi"><small>Yük / Ağırlık</small><b>${L()}/${cap} <span class="kpi-sub">(${Math.round(totalWeight())}/${maxWeight()}kg)</span></b></div><div class="kpi"><small>Pazar değeri</small><b>${fmt(curVal)} 🪙</b></div><div class="kpi ${net>=0?"pos":"neg"}"><small>Tahmini net kâr</small><b>${net>=0?"+":""}${fmt(net)}</b></div></div>`;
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
  main+=`<div class="city-brief-bar"><span>🏭 <b>Kapasite:</b> %${Math.round(cityProdCap(S.at)*100)}</span>${!_prof.isEstimate?`<span><b>Profil:</b> ${_prof.specialtyLabel}</span>`:""}${_specs.length?`<span><b>Uzmanlık:</b> ${_specs.join(", ")}</span>`:""}${_needs.length?`<span><b>İhtiyaç:</b> ${_needs.join(", ")}</span>`:""}${isMuslimCity(S.at)?`<span class="tag bad">🔒 Alkol yasak</span>`:""}${_stalledWs?`<span class="neg">⚠️ ${_stalledWs} atölye hammadde bekliyor</span>`:""}</div>`;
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
    const bd:string[]=[];
    if(Math.abs(pct)>=8)bd.push(`<span class="tag ${pct<0?"lo":"hi"}">${pct>0?"+":""}${pct}%</span>`);
    if(g[3])bd.push(`<span class="tag rare">Nadir</span>`);
    if(alcBanned)bd.push(`<span class="tag bad" title="Müslüman şehirlerde alkol ticareti yasaktır">🔒 Yasak</span>`);
    if(ordSet.has(i))bd.push(`<span class="tag muted">📜 Sipariş</span>`);
    if(wkG===i)bd.push(`<span class="tag muted">🚩 Sefer</span>`);
    rows+=`<div class="gd ${c}${S.inv[i]?" own":""}"><div class="gd-ico" aria-hidden="true">${g[1]}</div>
      <div class="gd-main"><div class="gd-name"><b>${g[0]}</b>${bd.join("")}</div></div>
      <div class="gd-sub">Stok <b>${stQty}</b> · Talep: <b>${alcBanned?"Yasak":demandLabel(r)}</b> · ${goodWeight(i)} kg${isPerishable(i)?" · ⏳":""}${S.inv[i]?` · Elde <b>${S.inv[i]}</b> (${diff>=0?"+":""}${diff})`:""}</div>
      <div class="gd-px"><div><small>AL</small><b>${buyP}</b></div><div class="s"><small>SAT</small><b>${sellP}</b>${sparkSvg(S.at,i)}</div></div>
      <div class="gd-act"><button class="btn sm pri"${canBuy?"":` disabled title="${disBuyWhy}"`} onclick="buy(${i},1)" aria-label="${g[0]} 1 adet al">+1</button><button class="btn sm ghost"${maxBuy>=5?"":` disabled title="${maxBuy>0?"En fazla "+maxBuy+" adet alınabilir":disBuyWhy}"`} onclick="buy(${i},5)" aria-label="${g[0]} 5 adet al">+5</button><button class="btn sm ghost"${maxBuy>0?` title="Alınabilecek en fazla miktarı al"`:` disabled title="${disBuyWhy}"`} onclick="buy(${i},${Math.max(1,maxBuy)})">Maks</button>${S.inv[i]>0?`<button class="btn sm"${alcBanned?` disabled title="Müslüman şehirlerde alkol satışı yasaktır"`:""} onclick="sell(${i},1)" aria-label="${g[0]} 1 adet sat">Sat</button><button class="btn sm gold"${alcBanned?` disabled title="Müslüman şehirlerde alkol satışı yasaktır"`:` title="Elimdeki tüm ${g[0]} stoğunu sat"`} onclick="sell(${i},-1)" aria-label="Elimdeki tüm ${g[0]} stoğunu sat">Tümü</button>`:""}<button class="btn sm ghost" onclick="openQty(${i},${maxBuy})" aria-label="Miktar seç" title="Özel miktar seç">${ic("filter")}</button></div></div>`;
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
  };
}
