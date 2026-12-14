import type { GuildViewDependencies } from "./types.ts";

/** Guild contracts and daily/weekly quest screen templates. */
export function createGuildViews(readDeps: () => GuildViewDependencies) {
  return {
    loncaTab() {
      const { S,qHtml,GUILD_Q,hasPerk,gqVal,C,G,day } = readDeps();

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
    },
    qHtml() {
      const { S,qCheck,qProg } = readDeps();

  if(!S.dq||!S.wq)qCheck();
  const sec=(t,Q,w,nt)=>`<h3>${t}</h3><p class="key">${nt}</p>`+Q.l.map((q,i)=>{const p=qProg(q),ok=p>=q.n,f=v=>v.toLocaleString("tr-TR");return `<div class="row ach${q.c?" lock":""}"><div class="nm"><b>${q.x.replace("{n}",f(q.n))}</b><small>${f(p)}/${f(q.n)} • ödül ${q.r} altın</small></div>${q.c?`<span class="px">✓</span>`:ok?`<button onclick="qClaim(${w},${i})">Al</button>`:`<span class="px">%${Math.round(p/q.n*100)}</span>`}</div>`}).join("");
  return sec("Günlük Görevler",S.dq,0,"Her gün yenilenir. Üçünü de bitirirsen +300 altın bonus.")+sec("Haftalık Görevler",S.wq,1,"Her hafta (Pazartesi) yenilenir. Üçünü de bitirirsen +1500 altın bonus.");
    },
  };
}
