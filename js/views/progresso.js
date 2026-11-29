// Progresso por tema, conceitos trocados e transferência entre aparelhos
import { T, TK, ALL, instantiate, addQuestions } from "../data/index.js";
import { S, save, mastery, resetState, importState } from "../store.js";
import { rackPanel, uTag } from "../rack.js";
import { setTopic } from "./treino.js";
import { $, $$, esc, pct, icon } from "../ui.js";

export function viewProgresso(app, ctx) {
  const rows = TK.map(t => {
    const items = ALL.filter(x => x.t === t), cs = items.map(x => S.c[x.id]).filter(Boolean);
    const n = cs.reduce((a, c) => a + c.n, 0), ok = cs.reduce((a, c) => a + c.ok, 0), tr = cs.reduce((a, c) => a + c.tr, 0);
    return { t, m: mastery(t), acc: n ? ok / n : null, tr, seen: cs.length, tot: items.length };
  }).sort((a, b) => a.m - b.m);
  const traps = ALL.filter(x => S.c[x.id]?.tr > 0).sort((a, b) => S.c[b.id].tr - S.c[a.id].tr);

  app.innerHTML = `
  <div class="solo">
    <section>
      <header class="view-head">
        <p class="eyebrow">Onde você está</p>
        <h2 class="big">Progresso por tema</h2>
        <p>O domínio só sobe quando você acerta com certeza, várias vezes, com dias de intervalo. O tema mais fraco aparece primeiro.</p>
      </header>
      <div class="topics">${rows.map(r => `
        <div class="trow">
          <div class="trow-name">${uTag(r.t)}<span class="hint">${r.seen}/${r.tot} vistas · acerto ${r.acc == null ? "–" : pct(r.acc)}${r.tr ? ` · <em class="warn">${r.tr} trocado(s)</em>` : ""}</span></div>
          <div class="meter"><i style="--v:${r.m}"></i></div>
          <span class="trow-p">${pct(r.m)}</span>
          <button class="btn btn-sm" data-topic="${r.t}">Treinar</button>
        </div>`).join("")}</div>

      <h3 class="sec">${icon("alert")} Conceitos trocados</h3>
      <p class="hint">Questões em que você errou dizendo “tenho certeza”. Errar sem saber é normal; errar achando que sabe é o que reprova.</p>
      <div class="review">${traps.length ? traps.slice(0, 12).map(x => { const m = instantiate(x); return `<details><summary>${esc(m.q)} <span class="meta">${S.c[x.id].tr}×</span></summary><div class="rule"><span class="rule-k">${icon("bolt")} A regra</span><p>${esc(m.p)}</p></div></details>`; }).join("") : '<p class="empty">Nenhum por enquanto.</p>'}</div>

      ${S.aiq.length ? `<h3 class="sec">Questões geradas por IA</h3>
      <p class="hint">${S.aiq.length} questões salvas neste navegador, revisadas junto com as outras. Se alguma parecer errada, apague o lote e gere de novo.</p>
      <div class="row" style="margin-top:12px"><button class="btn btn-sm btn-danger" id="delAi">Apagar questões da IA</button></div>` : ""}

      <h3 class="sec">${icon("copy")} Levar para outro aparelho</h3>
      <p class="hint">O progresso fica só neste navegador. Copie o código e cole no outro aparelho.</p>
      <textarea id="ex" class="mono" placeholder="Cole aqui o código de progresso"></textarea>
      <div class="row">
        <button class="btn" id="cp">${icon("copy")} Copiar meu progresso</button>
        <button class="btn" id="im">Importar o que colei</button>
        <button class="btn btn-ghost btn-danger" id="rs">Zerar tudo</button>
        <span class="hint" id="msg" role="status"></span>
      </div>
    </section>
  </div>`;

  const msg = $("#msg", app), ex = $("#ex", app);
  $$("[data-topic]", app).forEach(b => b.onclick = () => { setTopic(b.dataset.topic); location.hash = "treino"; });
  $("#cp", app).onclick = async () => {
    const s = JSON.stringify(S); ex.value = s;
    try { await navigator.clipboard.writeText(s); msg.textContent = "Copiado."; }
    catch (e) { ex.select(); msg.textContent = "Texto selecionado: copie manualmente."; }
  };
  $("#im", app).onclick = () => {
    try { importState(JSON.parse(ex.value)); addQuestions(S.aiq); ctx.refresh(); viewProgresso(app, ctx); }
    catch (e) { msg.textContent = "Esse texto não é um progresso válido."; }
  };
  $("#delAi", app)?.addEventListener("click", () => {
    for (const q of S.aiq) delete S.c[q.id];
    S.aiq = []; save(); location.reload();
  });
  let armed = false;
  $("#rs", app).onclick = e => {
    if (!armed) { armed = true; e.currentTarget.textContent = "Clique de novo para confirmar"; return; }
    resetState(); ctx.refresh(); viewProgresso(app, ctx);
  };
}
