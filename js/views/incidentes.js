// Incidentes guiados: decisões em sequência, com saídas de comando
import { T, INCIDENTS } from "../data/index.js";
import { S, save } from "../store.js";
import { renderCard } from "../card.js";
import { uTag } from "../rack.js";
import { $, $$, esc, icon } from "../ui.js";

export function viewIncidentes(app, ctx) {
  app.innerHTML = `
    <header class="view-head">
      <p class="eyebrow">Plantão simulado</p>
      <h2 class="big">Incidentes guiados</h2>
      <p>Você recebe a saída real de cada comando e decide o próximo passo. A prova N3 cobra a ordem das decisões, não só o conceito.</p>
    </header>
    <div class="inc-list">${INCIDENTS.map(c => {
      const best = S.ch[c.id], n = c.steps.length;
      return `<article class="inc">
        <div>
          ${uTag(c.t)}
          <h3>${esc(c.title)}</h3>
          <p>${esc(c.intro)}</p>
        </div>
        <div class="inc-side">
          <span class="meta">${n} decisões${best != null ? ` · melhor ${best} de ${n}` : ""}</span>
          <div class="steps-dots" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${best != null && i < best ? "on" : ""}"></i>`).join("")}</div>
          <button class="btn btn-pri" data-inc="${c.id}">Assumir o incidente</button>
        </div>
      </article>`;
    }).join("")}</div>`;
  $$("[data-inc]", app).forEach(b => b.onclick = () => run(app, ctx, INCIDENTS.find(c => c.id === b.dataset.inc)));
}

function run(app, ctx, c) {
  let i = 0, ok = 0;
  const step = () => {
    if (i >= c.steps.length) {
      S.ch[c.id] = Math.max(S.ch[c.id] || 0, ok); save();
      app.innerHTML = `<section class="panel result">
        <p class="eyebrow">${esc(c.title)}</p>
        <h2 class="big">${ok} de ${c.steps.length} decisões certas</h2>
        <p>${ok === c.steps.length ? "Conduta limpa do começo ao fim." : "Refaça até fechar sem erro: a sequência é o que importa."}</p>
        <div class="row"><button class="btn btn-pri" id="redo">Refazer</button><button class="btn" id="back">${icon("back")} Outros incidentes</button></div>
      </section>`;
      $("#redo", app).onclick = () => run(app, ctx, c);
      $("#back", app).onclick = () => viewIncidentes(app, ctx);
      return;
    }
    const s = c.steps[i];
    const meta = { id: `${c.id}-${i}`, t: c.t, l: "N3", k: "mc", w: s.o.map(() => ""), ...s };
    app.innerHTML = `
      <div class="session-bar">
        <span class="count">etapa ${i + 1} de ${c.steps.length}</span>
        <div class="meter"><i style="--v:${i / c.steps.length}"></i></div>
        <button class="btn btn-ghost btn-sm" id="quit">Sair</button>
      </div>
      ${i === 0 ? `<div class="callout callout-info">${icon("alert")}<div><b>${esc(c.title)}</b><span>${esc(c.intro)}</span></div></div>` : ""}
      <div id="cardbox"></div>`;
    $("#quit", app).onclick = () => viewIncidentes(app, ctx);
    renderCard($("#cardbox", app), meta, { mode: "train", recall: false, done: r => { if (r.ok) ok++; i++; ctx.refresh(); step(); scrollTo({ top: 0 }); } });
  };
  step();
}
