// Ponto de entrada: topo (KPIs + rack) e navegação por hash
import { S, mastery, dueCount, openTraps } from "./store.js";
import { addQuestions } from "./data/index.js";
import { initAI } from "./ai.js";
import { rackSvg } from "./rack.js";
import { $, $$, pct } from "./ui.js";
import { viewTreino } from "./views/treino.js";
import { viewIncidentes } from "./views/incidentes.js";
import { viewExplique } from "./views/explique.js";
import { viewSimulado, stopTimer } from "./views/simulado.js";
import { viewProgresso } from "./views/progresso.js";

const VIEWS = { treino: viewTreino, incidente: viewIncidentes, explique: viewExplique, simulado: viewSimulado, progresso: viewProgresso };
const app = $("#app");

function refresh() {
  $("#kpis").innerHTML = [
    [pct(mastery()), "domínio geral"],
    [dueCount(), "para revisar hoje"],
    [S.days.length, "dias de treino"],
    [openTraps(), "conceitos trocados"]
  ].map(([v, l]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join("");
  $("#rackart").innerHTML = rackSvg();
}

const compact = on => $(".hero").classList.toggle("is-compact", !!on);
const ctx = { refresh, compact };

function route() {
  stopTimer();
  const key = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "treino";
  $$(".tabs a").forEach(a => a.setAttribute("aria-current", a.getAttribute("href") === "#" + key ? "page" : "false"));
  refresh();
  compact(key !== "treino");
  VIEWS[key](app, ctx);
}

addQuestions(S.aiq);
initAI();
addEventListener("hashchange", route);
// clicar na aba atual também reinicia a tela (ex.: sair de uma sessão)
$$(".tabs a").forEach(a => a.addEventListener("click", e => {
  if (a.getAttribute("href") === (location.hash || "#treino")) { e.preventDefault(); route(); }
}));
route();
