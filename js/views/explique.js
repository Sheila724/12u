// Modo Explique: escrever primeiro, depois conferir os pontos essenciais
import { T, EXPLAIN } from "../data/index.js";
import { S, save, today } from "../store.js";
import { $, $$, esc, pct, icon } from "../ui.js";
import { uTag } from "../rack.js";
import { getAI, aiError, gradeExplain } from "../ai.js";

const MIN = 40;

export function viewExplique(app, ctx) {
  const list = EXPLAIN.slice().sort((a, b) => (S.x[a.id]?.s ?? -1) - (S.x[b.id]?.s ?? -1));
  app.innerHTML = `
    <header class="view-head">
      <p class="eyebrow">Técnica de Feynman</p>
      <h2 class="big">Explique com suas palavras</h2>
      <p>Se não consegue explicar para um colega do N1, ainda não aprendeu. Você escreve primeiro; só depois aparecem os pontos que uma boa explicação precisa ter. Os temas mais fracos ficam no topo.</p>
    </header>
    <div class="cards2">${list.map(x => {
      const v = S.x[x.id], s = v ? v.s : null;
      return `<button class="exp" data-x="${x.id}">
        <span class="ring" style="--v:${s ?? 0}"><b>${s == null ? "novo" : pct(s)}</b></span>
        <span class="exp-body">${uTag(x.t)}<b>${esc(x.q)}</b></span>
        ${icon("arrow", "ic exp-go")}
      </button>`;
    }).join("")}</div>`;
  $$("[data-x]", app).forEach(b => b.onclick = () => run(app, ctx, EXPLAIN.find(x => x.id === b.dataset.x)));
}

function run(app, ctx, x) {
  app.innerHTML = `
    <article class="qcard">
      <div class="q-meta">${uTag(x.t)}<span class="meta">explique</span></div>
      <h2 class="q-title">${esc(x.q)}</h2>
      <textarea id="tx" class="tall" placeholder="Explique como se fosse para alguém que entrou ontem no NOC."></textarea>
      <div class="row"><button class="btn btn-pri" id="ck" disabled>Conferir</button><button class="btn btn-ghost" id="back">${icon("back")} Voltar</button><span class="hint" id="cnt"></span></div>
    </article>`;
  const tx = $("#tx", app), ck = $("#ck", app), cnt = $("#cnt", app);
  const upd = () => { const n = tx.value.trim().length; ck.disabled = n < MIN; cnt.textContent = n < MIN ? `faltam ${MIN - n} caracteres` : ""; };
  tx.focus(); upd(); tx.oninput = upd;
  $("#back", app).onclick = () => viewExplique(app, ctx);
  ck.onclick = () => {
    const txt = tx.value;
    app.innerHTML = `
      <article class="qcard">
        <h2 class="q-title">${esc(x.q)}</h2>
        <h3>O que você escreveu</h3><div class="mine">${esc(txt)}</div>
        <div class="ai-only ai-box" id="aiEx"><button class="btn btn-sm" id="aiGrade">${icon("check")} Avaliar com IA</button><span class="hint">ela marca os pontos que você cobriu; você pode ajustar</span></div>
        <h3>Marque só os pontos que você realmente cobriu</h3>
        <div class="checks">${x.k.map((k, i) => `<label class="check"><input type="checkbox" data-i="${i}"><span class="box">${icon("check")}</span><span>${esc(k)}</span></label>`).join("")}</div>
        <div class="row"><button class="btn btn-pri" id="sv">Salvar nota</button></div>
      </article>`;
    $("#aiGrade", app)?.addEventListener("click", async e => {
      const b = e.currentTarget, box = $("#aiEx", app);
      b.disabled = true; b.textContent = "Lendo sua explicação…";
      try {
        const ai = await getAI(); const v = await gradeExplain(ai, x, txt);
        $$("[data-i]", app).forEach(c => { c.checked = v.cobertos.includes(+c.dataset.i); });
        box.innerHTML = `<div class="ai-head">Avaliação da IA · ${v.cobertos.length} de ${x.k.length} pontos</div>
          ${v.comentario ? `<p>${esc(v.comentario)}</p>` : ""}
          ${v.erros.length ? `<ul class="ai-list miss">${v.erros.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}`;
      } catch (err) { b.disabled = false; b.textContent = "Tentar avaliar de novo"; box.insertAdjacentHTML("beforeend", `<p class="hint">${esc(aiError(err))}</p>`); }
    });
    $("#sv", app).onclick = () => {
      const n = $$("[data-i]:checked", app).length, s = n / x.k.length;
      S.x[x.id] = { s, d: today() }; save(); ctx.refresh();
      app.innerHTML = `<section class="panel result">
        <p class="eyebrow">${esc(T[x.t])}</p>
        <h2 class="big">${n} de ${x.k.length} pontos</h2>
        <div class="meter meter-lg"><i style="--v:${s}"></i></div>
        <p>${s === 1 ? "Explicação completa." : "Os pontos que faltaram são exatamente o que estudar. Volte amanhã e escreva de novo, sem olhar."}</p>
        <div class="row"><button class="btn btn-pri" id="list">Outros temas</button><button class="btn" id="redo">Tentar de novo agora</button></div>
      </section>`;
      $("#list", app).onclick = () => viewExplique(app, ctx);
      $("#redo", app).onclick = () => run(app, ctx, x);
    };
  };
}
