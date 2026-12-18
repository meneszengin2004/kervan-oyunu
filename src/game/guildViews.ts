import type { GuildViewDependencies, QuestListState } from "./types.ts";

/** Guild contracts and daily/weekly quest screen templates. */
export function createGuildViews(readDeps: () => GuildViewDependencies) {
  return {
    loncaTab() {
      const { S,qHtml,GUILD_Q,hasPerk,gqVal,C,G,day } = readDeps();

  let h=qHtml()+`<h3>Tüccar Loncası Kontratları</h3><p class="key">Lonca kontratlarını tamamladıkça kalıcı ticaret avantajları kazanırsın.</p><div class="desk-grid">`;
  GUILD_Q.forEach(q=>{
    const done=hasPerk(q.id),cur=Math.min(q.goal,gqVal(q)),pct=Math.round(cur/q.goal*100);
    h+=`<div class="card ${done?"tq-b":(cur>=q.goal?"gold-b":"")}">
      <h4><span>${done?"✅":"⚖️"} ${q.t}</span><small class="tabnum">${cur}/${q.goal}</small></h4>
      <div class="qdesc">${q.d}<br><b>Ödül:</b> ${q.rGold} altın · +${q.rRep} itibar · <b>${q.perk}</b></div>
      <div class="pb sm"><i style="width:${pct}%"></i></div>
      ${done?"":(cur>=q.goal?`<button class="btn gold block" style="margin-top:10px" data-action="claimQuest" data-arg="${q.id}">Ödülü Al (+${q.rGold} 🪙)</button>`:"")}
    </div>`;
  });
  h+=`</div>`;
  const w=S.wk;
  if(w){
    const wBadge=w.crisisMult&&w.crisisMult>1?` <span class="tag hi">🔥 Kriz ×${w.crisisMult.toFixed(2)}</span>`:"";
    h+=`<h3>Haftalık Lonca Seferi</h3><div class="card ${w.done?"tq-b":"gold-b"}"><h4><span>🚩 ${C[w.c].n} Seferi${wBadge}</span><small>${w.done?`<span class="tag good">Tamamlandı ✓</span>`:`Ödül ${w.r} 🪙`}</small></h4><div class="qdesc">${C[w.c].n} pazarına ${w.n} adet ${G[w.g][1]} ${G[w.g][0]} teslim et. Elinde: <b class="tabnum">${S.inv[w.g]}</b></div>${!w.done&&S.at===w.c&&!S.trip?`<button class="btn pri block" data-action="wkDo">Seferi Teslim Et</button>`:""}</div>`;
  }
  const o=S.od;
  if(o){
    h+=`<h3>Günlük Lonca Siparişleri</h3><p class="key">Siparişler ${Math.max(0,5-(day()-o.d))} gün sonra yenilenir.</p><div class="desk-grid">`;
    h+=o.l.map((x,i)=>{
      const cBadge=x.crisisMult&&x.crisisMult>1?` <span class="tag hi">🔥 ×${x.crisisMult.toFixed(2)}</span>`:"";
      return `<div class="row"><div class="nm">${G[x.g][1]} <b>${x.n} ${G[x.g][0]}</b>${cBadge}<small>Ödül ${x.r} altın · Elinde ${S.inv[x.g]}</small></div>${x.done?`<span class="tag good">Teslim edildi</span>`:`<button class="btn sm pri" data-action="fillOrder" data-arg="${i}">Teslim et</button>`}</div>`;
    }).join("");
    h+=`</div>`;
  }
  return h;
    },
    qHtml() {
      const { S,qCheck,qProg } = readDeps();

  if(!S.dq||!S.wq)qCheck();
  const dq=S.dq,wq=S.wq;
  if(!dq||!wq)return "";
  const sec=(t: string,Q: QuestListState,w: number,nt: string)=>`<h3>${t}</h3><p class="key">${nt}</p><div class="desk-grid">`+Q.l.map((q,i)=>{const p=qProg(q),ok=p>=q.n,f=(v: number)=>v.toLocaleString("tr-TR");return `<div class="row ach${q.c?" lock":""}"><div class="nm"><b>${q.x.replace("{n}",f(q.n))}</b><small>${f(p)}/${f(q.n)} · Ödül ${q.r} altın</small></div>${q.c?`<span class="tag good">✓ Alındı</span>`:ok?`<button class="btn sm gold" data-action="qClaim" data-arg="${w}" data-arg2="${i}">Ödülü Al</button>`:`<span class="px tabnum">%${Math.round(p/q.n*100)}</span>`}</div>`}).join("")+`</div>`;
  return sec("Günlük Görevler",dq,0,"Her gün yenilenir. Üçünü de bitirirsen +300 altın bonus.")+sec("Haftalık Görevler",wq,1,"Her hafta (Pazartesi) yenilenir. Üçünü de bitirirsen +1500 altın bonus.");
    },
  };
}
