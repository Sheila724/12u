// Treino diário com repetição espaçada
import { T, TK, ALL, BY_ID, QUESTIONS_FOR_AI, addQuestions, instantiate } from "../data/index.js";
import { getAI, aiError, generateQuestions } from "../ai.js";
import { S, save, today, openTraps, mastery } from "../store.js";
import { renderCard } from "../card.js";
import { rackPanel } from "../rack.js";
import { $, $$, esc, shuffle, icon } from "../ui.js";

const SESSION_MAX = 15, NEW_MAX = 8;
let topicFilter = null;
export const setTopic = t => { topicFilter = t; };

/** Dois temas mais fracos: conceitos trocados pesam mais, depois o domínio baixo */
function weakTopics() {
  const seen = TK.filter(t => ALL.some(x => x.t === t && S.c[x.id]));
  const pool = seen.length >= 2 ? seen : TK;
  const score = t => ALL.filter(x => x.t === t && S.c[x.id]?.tr > 0).reduce((a, x) => a + S.c[x.id].tr, 0) * 2 + (1 - mastery(t));
  return shuffle(pool).sort((a, b) => score(b) - score(a)).slice(0, 2);
}

function buildQueue() {
  const t = today();
  const pool = ALL.filter(x => (S.cfg.lvl === "all" || x.l === S.cfg.lvl) && (!topicFilter || x.t === topicFilter));
  const due = pool.filter(x => S.c[x.id] && S.c[x.id].d <= t).sort((a, b) => S.c[a.id].b - S.c[b.id].b);
  const fresh = shuffle(pool.filter(x => !S.c[x.id]));
  let q = due.slice(0, SESSION_MAX);
  q = q.concat(fresh.slice(0, Math.min(NEW_MAX, SESSION_MAX - q.length)));
  if (q.length < 6) {
    const extra = shuffle(pool.filter(x => !q.includes(x))).sort((a, b) => (S.c[a.id]?.b || 0) - (S.c[b.id]?.b || 0));
    q = q.concat(extra.slice(0, 10 - q.length));
  }
  q = shuffle(q);
  // intercalar temas: evita duas seguidas do mesmo tema
  for (let i = 1; i < q.length; i++) if (q[i].t === q[i - 1].t) {
    const j = q.findIndex((x, k) => k > i && x.t !== q[i].t);
    if (j > 0) [q[i], q[j]] = [q[j], q[i]];
  }
  return { q, due: due.length, fresh: Math.min(fresh.length, NEW_MAX) };
}

export { runSession };
export function viewTreino(app, ctx) {
  const { q, due, fresh } = buildQueue();
  ctx.compact(false);
  const base = ALL.filter(x => !x.ai), seen = base.filter(x => S.c[x.id]).length;
  const weak = weakTopics();
  app.innerHTML = `
  <div class="split">
    <section class="panel start">
      <p class="eyebrow">${topicFilter ? "Treino focado em um tema" : "Sessão de hoje"}</p>
      <h2 class="big">${topicFilter ? esc(T[topicFilter]) : q.length + " questões nesta sessão"}</h2>
      <div class="tiles">
        <div class="tile"><b>${due}</b><span>para revisar hoje</span></div>
        <div class="tile"><b>${fresh}</b><span>novas nesta sessão</span></div>
        <div class="tile ${openTraps() ? "tile-warn" : ""}"><b>${openTraps()}</b><span>conceitos trocados</span></div>
      </div>
      <div class="controls">
        <label class="seg-label">Nível</label>
        <div class="seg" role="radiogroup">${[["all", "N2 + N3"], ["N2", "N2"], ["N3", "N3"]].map(([v, l]) =>
          `<button role="radio" aria-checked="${S.cfg.lvl === v}" class="${S.cfg.lvl === v ? "on" : ""}" data-lvl="${v}">${l}</button>`).join("")}</div>
        <label class="switch"><input type="checkbox" id="rq" ${S.cfg.rec ? "checked" : ""}><span class="track"><i></i></span>Escrever antes das alternativas</label>
      </div>
      <div class="row">
        <button class="btn btn-pri btn-lg" id="start">Começar sessão</button>
        ${topicFilter ? `<button class="btn btn-ghost" id="clear">${icon("back")} Todos os temas</button>` : ""}
      </div>
      <div class="ai-only ai-box ai-gen">
        <div><b>Questões novas com IA</b><span class="hint">6 questões inéditas focadas em ${weak.map(t => esc(T[t])).join(" e ")}, ${openTraps() ? "mirando nos seus conceitos trocados" : "seus temas mais fracos"}. Elas entram na repetição espaçada.</span></div>
        <button class="btn" id="aiGen">Gerar e treinar</button>
        <p class="hint" id="aiGenMsg" role="status"></p>
      </div>
      <ol class="how">
        <li><span><b>Escreva</b> o que responderia, antes de ver as opções.</span></li>
        <li><span><b>Responda</b> dizendo quanta certeza tem.</span></li>
        <li><span><b>Compare</b> sua explicação com a regra.</span></li>
        <li><span><b>Repita</b>: errou volta logo; acertou com certeza some por 2, 4, 8, 16 e 32 dias.</span></li>
      </ol>
      <p class="hint">${seen} de ${base.length} questões já vistas${S.aiq.length ? ` · ${S.aiq.length} geradas por IA` : ""} · ${S.days.length} dia(s) de treino · cálculos geram números novos a cada vez.</p>
    </section>
    <aside>${rackPanel()}</aside>
  </div>`;
  $$("[data-lvl]", app).forEach(b => b.onclick = () => { S.cfg.lvl = b.dataset.lvl; save(); viewTreino(app, ctx); });
  $("#rq", app).onchange = e => { S.cfg.rec = e.target.checked ? 1 : 0; save(); };
  $("#start", app).onclick = () => runSession(app, ctx, q);
  $("#aiGen", app)?.addEventListener("click", async e => {
    const b = e.currentTarget, msg = $("#aiGenMsg", app);
    b.disabled = true; b.textContent = "Gerando…"; msg.textContent = "Isso leva uns 20 a 40 segundos.";
    try {
      const ai = await getAI();
      const examples = weak.flatMap(t => shuffle(QUESTIONS_FOR_AI.filter(x => x.t === t)).slice(0, 3)).map(x => ({ t: x.t, l: x.l, q: x.q }));
      const traps = ALL.filter(x => weak.includes(x.t) && S.c[x.id]?.tr > 0).slice(0, 4).map(x => { const m = instantiate(x); return { q: m.q, p: m.p }; });
      const fresh = await generateQuestions(ai, weak, examples, traps);
      if (!fresh.length) throw new Error("vazio");
      S.aiq = S.aiq.concat(fresh).slice(-60); save(); addQuestions(fresh);
      runSession(app, ctx, fresh);
    } catch (err) { b.disabled = false; b.textContent = "Tentar de novo"; msg.textContent = err?.message === "vazio" ? "A IA não devolveu questões válidas. Tente de novo." : aiError(err); }
  });
  $("#clear", app)?.addEventListener("click", () => { topicFilter = null; viewTreino(app, ctx); });
  $$("[data-topic]", app).forEach(b => b.onclick = () => { topicFilter = b.dataset.topic; viewTreino(app, ctx); scrollTo({ top: 0 }); });
}

function runSession(app, ctx, queue) {
  ctx.compact(true);
  const q = queue.slice(), res = [], requeued = new Set();
  let i = 0;
  app.innerHTML = `
    <div class="session-bar">
      <span class="count" id="pos"></span>
      <div class="meter"><i id="bar"></i></div>
      <button class="btn btn-ghost btn-sm" id="quit">Encerrar</button>
    </div>
    <div id="cardbox"></div>`;
  $("#quit", app).onclick = () => end();
  const step = () => {
    if (i >= q.length) return end();
    $("#pos", app).textContent = `${i + 1} de ${q.length}`;
    $("#bar", app).style.setProperty("--v", i / q.length);
    renderCard($("#cardbox", app), q[i], {
      mode: "train", recall: !!S.cfg.rec,
      done: r => {
        res.push(r);
        if (!r.ok && !requeued.has(q[i].id)) { requeued.add(q[i].id); q.splice(Math.min(q.length, i + 4), 0, q[i]); }
        i++; ctx.refresh(); step(); scrollTo({ top: 0 });
      }
    });
  };
  const end = () => {
    const ok = res.filter(r => r.ok).length;
    const traps = [...new Set(res.filter(r => !r.ok && r.conf === 3).map(r => BY_ID[r.id].t))];
    app.innerHTML = `
      <section class="panel result">
        <p class="eyebrow">Sessão encerrada</p>
        <h2 class="big">${ok} de ${res.length} corretas</h2>
        <div class="meter meter-lg"><i style="--v:${res.length ? ok / res.length : 0}"></i></div>
        ${traps.length ? `<div class="callout">${icon("alert")}<div><b>Conceitos trocados nesta sessão</b><span>${traps.map(t => esc(T[t])).join(" · ")}. Vá ao modo Explique desses temas.</span></div></div>` : ""}
        <p>${res.some(r => !r.ok) ? "As que você errou voltam amanhã." : "Nada errado nesta rodada."}</p>
        <div class="row"><button class="btn btn-pri" id="again">Outra sessão</button><a class="btn" href="#explique">${icon("chat")} Ir para Explique</a></div>
      </section>`;
    $("#again", app).onclick = () => viewTreino(app, ctx);
    ctx.refresh();
  };
  step();
}
