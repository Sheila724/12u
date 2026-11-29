// Simulado cronometrado, no formato da prova
import { T, ALL } from "../data/index.js";
import { S, save, record } from "../store.js";
import { renderCard, explainBlock, termBlock } from "../card.js";
import { uTag } from "../rack.js";
import { $, $$, esc, shuffle, icon } from "../ui.js";

const CFG = { N2: { min: 60, desc: "Comandos, diagnóstico inicial e conduta segura" }, N3: { min: 90, desc: "Desenho, capacidade, DR e decisões em incidente" } };
let timer = null;
export const stopTimer = () => clearInterval(timer);

export function viewSimulado(app, ctx) {
  stopTimer();
  const hist = S.sim.slice(-10).reverse();
  app.innerHTML = `
    <header class="view-head">
      <p class="eyebrow">Hora da prova</p>
      <h2 class="big">Simulado</h2>
      <p>20 questões, o tempo da prova e nenhum feedback até o fim. Sai do banco inteiro do nível, com variações e cálculos novos, não só das 20 originais.</p>
    </header>
    <div class="cards2">${Object.entries(CFG).map(([l, c]) => {
      const last = S.sim.filter(s => s.l === l).slice(-1)[0];
      return `<article class="simc">
        <div class="simc-lvl">${l}</div>
        <div><b>${c.min} minutos · 20 questões</b><p>${c.desc}</p>${last ? `<span class="hint">Última nota: ${last.n}/100</span>` : ""}</div>
        <button class="btn btn-pri" data-l="${l}">Começar ${l}</button>
      </article>`;
    }).join("")}</div>
    ${hist.length ? `<h3 class="sec">Histórico</h3>
      <div class="hist">${hist.map(s => `<div class="hist-row"><span class="meta">${new Date(s.d).toLocaleDateString("pt-BR")} · ${s.l}</span><div class="meter"><i style="--v:${s.n / 100}"></i></div><b>${s.n}</b></div>`).join("")}</div>` : ""}`;
  $$("[data-l]", app).forEach(b => b.onclick = () => run(app, ctx, b.dataset.l));
}

function pickQuestions(lvl) {
  const byTopic = {};
  for (const x of shuffle(ALL.filter(x => x.l === lvl && !x.ai))) (byTopic[x.t] = byTopic[x.t] || []).push(x);
  const q = [];
  while (q.length < 20 && Object.values(byTopic).some(a => a.length))
    for (const t in byTopic) if (byTopic[t].length && q.length < 20) q.push(byTopic[t].shift());
  return shuffle(q);
}

function run(app, ctx, lvl) {
  const q = pickQuestions(lvl), res = [], endAt = Date.now() + CFG[lvl].min * 6e4;
  let i = 0, ended = false;
  app.innerHTML = `
    <div class="session-bar">
      <span class="count" id="pos"></span>
      <span class="clock" id="clock">${icon("timer")}<b></b></span>
      <button class="btn btn-ghost btn-sm" id="quit">Entregar agora</button>
    </div>
    <div id="cardbox"></div>`;
  const clock = $("#clock", app);
  const tick = () => {
    const s = Math.max(0, Math.round((endAt - Date.now()) / 1e3));
    $("b", clock).textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    clock.classList.toggle("low", s < 300);
    if (!s) end();
  };
  tick(); timer = setInterval(tick, 1000);
  $("#quit", app).onclick = () => end();
  const step = () => {
    if (i >= q.length) return end();
    $("#pos", app).textContent = `questão ${i + 1} de ${q.length}`;
    renderCard($("#cardbox", app), q[i], { mode: "sim", recall: false, pos: `Simulado ${lvl}`, done: r => { res.push(r); i++; step(); scrollTo({ top: 0 }); } });
  };
  const end = () => {
    if (ended) return; ended = true; stopTimer();
    for (const r of res) if (!r.ok) record(r.id, false, 0, "");
    const n = Math.round(res.filter(r => r.ok).length / q.length * 100);
    S.sim.push({ d: Date.now(), l: lvl, n }); save(); ctx.refresh();
    const byT = {};
    for (const r of res) { const b = byT[r.t] = byT[r.t] || [0, 0]; b[1]++; if (r.ok) b[0]++; }
    const wrong = res.filter(r => !r.ok);
    app.innerHTML = `
      <section class="panel result">
        <p class="eyebrow">Simulado ${lvl}</p>
        <h2 class="big score">${n}<small>/100</small></h2>
        <p>${res.length < q.length ? `Você respondeu ${res.length} de ${q.length}; as não respondidas contam zero. ` : ""}As erradas entraram no treino diário de amanhã.</p>
        <h3>Por tema</h3>
        <div class="hist">${Object.entries(byT).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([t, b]) =>
          `<div class="hist-row">${uTag(t)}<div class="meter"><i style="--v:${b[0] / b[1]}"></i></div><b>${b[0]}/${b[1]}</b></div>`).join("")}</div>
        <h3>Revisão das erradas</h3>
        <div class="review">${wrong.map(r => `<details><summary>${esc(r.it.q)}</summary>${r.it.out ? termBlock(r.it.out) : ""}${explainBlock(r.it, r.given)}</details>`).join("") || "<p>Nenhuma.</p>"}</div>
        <div class="row"><button class="btn btn-pri" id="back">${icon("back")} Voltar</button></div>
      </section>`;
    $("#back", app).onclick = () => viewSimulado(app, ctx);
  };
  step();
}
