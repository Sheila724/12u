// Motor de questão: lembrança escrita → resposta com certeza → feedback com a regra
import { T, KIND, instantiate } from "./data/index.js";
import { record } from "./store.js";
import { $, $$, esc, shuffle, icon } from "./ui.js";
import { uTag } from "./rack.js";
import { getAI, aiError, checkRecall, mountTutor } from "./ai.js";

const LETTERS = "ABCDEFGH";
const RECALL_MIN = 15;

/**
 * Desenha uma questão em `box`.
 * opt.mode: "train" (com certeza e feedback) | "sim" (sem feedback)
 * opt.recall: exige texto antes das alternativas
 * opt.pos: rótulo extra no topo
 * opt.done(resultado)
 */
export function renderCard(box, meta, opt) {
  const it = instantiate(meta);
  const sim = opt.mode === "sim";
  const hasOptions = ["mc", "multi", "tf"].includes(it.k);
  const options = it.k === "tf" ? ["Verdadeiro", "Falso"] : it.o;
  const perm = it.k === "tf" ? [0, 1] : it.o ? shuffle(it.o.map((_, i) => i)) : [];
  const pool = it.s ? shuffle(it.s.map((_, i) => i)) : [];
  let sel = new Set(), seq = [], mine = "";
  let phase = opt.recall && hasOptions ? "recall" : "answer";

  const head = () => `
    <div class="q-meta">
      ${uTag(it.t)}
      <span class="meta">${it.l} · ${KIND[it.k]}${it.ai ? " · gerada por IA" : ""}${opt.pos ? ` · ${esc(opt.pos)}` : ""}</span>
    </div>
    <h2 class="q-title">${esc(it.q)}</h2>
    ${it.out ? termBlock(it.out) : ""}`;

  function draw() {
    let h = `<article class="qcard">${head()}`;
    if (phase === "recall") {
      h += `
      <div class="recall">
        <label for="rc"><b>Antes das alternativas:</b> o que você responderia, e por quê?</label>
        <textarea id="rc" placeholder="Escreva com suas palavras. Pode ser curto, mas precisa ter o porquê.">${esc(mine)}</textarea>
        <div class="row">
          <button class="btn btn-pri" id="go" ${mine.trim().length < RECALL_MIN ? "disabled" : ""}>Ver alternativas</button>
          <button class="btn btn-ghost" id="dk">Não sei</button>
          <span class="hint" id="cnt"></span>
        </div>
      </div>`;
    } else {
      if (hasOptions) h += `<ul class="opts">${perm.map((oi, i) => `
        <li><button class="opt ${sel.has(oi) ? "is-sel" : ""}" data-o="${oi}" aria-pressed="${sel.has(oi)}">
          <span class="opt-k">${it.k === "tf" ? (oi ? "F" : "V") : LETTERS[i]}</span><span>${esc(options[oi])}</span>
        </button></li>`).join("")}</ul>`;
      if (it.k === "cmd") h += `<label class="field-label" for="ci">Digite o comando exatamente como rodaria</label>
        <div class="prompt"><span>$</span><input type="text" id="ci" autocomplete="off" autocapitalize="off" spellcheck="false"></div>`;
      if (it.k === "num") h += `<label class="field-label" for="ni">Resposta em ${esc(it.unit)}</label>
        <div class="numbox"><input type="number" id="ni" step="any" inputmode="decimal"><span>${esc(it.unit)}</span></div>`;
      if (it.k === "order") h += `
        <p class="hint">Toque nas etapas na ordem em que você faria. Toque numa etapa escolhida para devolver.</p>
        <ol class="seq seq-build">${seq.map(i => `<li><button data-u="${i}">${esc(it.s[i])}</button></li>`).join("") || '<li class="seq-empty">Nenhuma etapa escolhida</li>'}</ol>
        <div class="seq-pool">${pool.filter(i => !seq.includes(i)).map(i => `<button class="opt" data-q="${i}"><span class="opt-k">+</span><span>${esc(it.s[i])}</span></button>`).join("")}</div>`;
      if (sim) h += `<div class="row"><button class="btn btn-pri" id="sb">Responder</button>${it.k === "cmd" ? '<button class="btn btn-ghost" id="nl">Não lembro</button>' : ""}</div>`;
      else h += `
        <div class="conf">
          <p class="conf-q">Responder com qual certeza? Acerto no chute não conta como aprendido.</p>
          <div class="conf-btns">
            <button class="cbtn c3" data-c="3"><b>Tenho certeza</b><small>sei explicar</small></button>
            <button class="cbtn c2" data-c="2"><b>Acho que é</b><small>lembro em parte</small></button>
            <button class="cbtn c1" data-c="1"><b>Chutei</b><small>não sei</small></button>
          </div>
          ${it.k === "cmd" ? '<button class="btn btn-ghost" id="nl">Não lembro o comando</button>' : ""}
        </div>`;
    }
    box.innerHTML = h + "</article>";
    bind();
  }

  function ready() {
    if (it.k === "mc" || it.k === "tf") return sel.size === 1;
    if (it.k === "multi") return sel.size > 0;
    if (it.k === "order") return seq.length === it.s.length;
    return true;
  }

  function grade() {
    if (it.k === "mc" || it.k === "tf") { const v = [...sel][0]; return { ok: v === it.a, given: v }; }
    if (it.k === "multi") { const a = new Set(it.a); return { ok: sel.size === a.size && [...sel].every(v => a.has(v)), given: [...sel] }; }
    if (it.k === "cmd") {
      const given = ($("#ci", box)?.value || "").trim().replace(/^[$#>]\s*/, "").replace(/\s+/g, " ");
      return { ok: it.acc.some(rx => new RegExp(rx, it.ci ? "i" : "").test(given)), given };
    }
    if (it.k === "num") {
      const v = parseFloat(($("#ni", box)?.value || "").replace(",", "."));
      return { ok: !isNaN(v) && Math.abs(v - it.ans) <= Math.max(.01, Math.abs(it.ans) * .01), given: v };
    }
    if (it.k === "order") return { ok: seq.length === it.s.length && seq.every((v, i) => v === i), given: seq.slice() };
  }

  function finish(conf, forceWrong) {
    const g = forceWrong ? { ok: false, given: "" } : grade();
    if (sim) return opt.done({ id: it.id, t: it.t, ok: g.ok, it, given: g.given });
    showFeedback(g, conf);
  }

  function showFeedback(g, conf) {
    const msg = g.ok
      ? (conf === 1 ? ["Acertou, mas no chute", "Ela volta amanhã até você saber o porquê."] : ["Correto", "Confira se o seu raciocínio bate com a regra."])
      : (conf === 3 ? ["Errou com certeza: conceito trocado", "Esse é o tipo de erro que mais derruba na prova. Ela volta daqui a pouco."] : ["Errado", "Ela volta daqui a pouco nesta sessão e de novo amanhã."]);
    let h = `<article class="qcard">${head()}
      <div class="verdict ${g.ok ? "is-ok" : "is-bad"}">${icon(g.ok ? "check" : "x", "ic verdict-ic")}<div><b>${msg[0]}</b><span>${msg[1]}</span></div></div>
      ${explainBlock(it, g.given)}
      <div class="ai-only ai-actions"><button class="btn btn-sm" id="tutorBtn">${icon("chat")} ${g.ok ? "Quero entender melhor" : "Me ajuda a entender"}</button></div>
      <div id="tutorBox"></div>`;
    const canCheck = mine && mine !== "(não sabia)";
    if (mine) h += `
      <div class="selfcheck">
        <h3>O que você escreveu antes</h3>
        <div class="mine">${esc(mine)}</div>
        ${canCheck ? `<div class="ai-only ai-box" id="aiCheckBox"><button class="btn btn-sm" id="aiCheck">${icon("check")} Corrigir minha explicação com IA</button></div>` : ""}
        <p class="hint">Comparando com a regra, sua explicação estava certa?</p>
        <div class="row"><button class="btn" data-s="sim">Bateu</button><button class="btn" data-s="parcial">Em parte</button><button class="btn" data-s="nao">Não bateu</button></div>
      </div>`;
    else h += `<div class="row"><button class="btn btn-pri" id="nx">Próxima</button></div>`;
    box.innerHTML = h + "</article>";
    const end = self => { record(it.id, g.ok, conf, self); opt.done({ id: it.id, ok: g.ok, conf }); };
    $("#tutorBtn", box)?.addEventListener("click", async e => {
      e.currentTarget.parentElement.remove();
      const ai = await getAI(); if (ai) mountTutor($("#tutorBox", box), ai, it, g.given, g.ok);
    });
    $("#aiCheck", box)?.addEventListener("click", async e => {
      const wrap = $("#aiCheckBox", box); const b = e.currentTarget;
      b.disabled = true; b.textContent = "Lendo sua explicação…";
      try {
        const ai = await getAI(); const v = await checkRecall(ai, it, g.given, mine);
        const label = { bateu: "Bateu", parcial: "Em parte", nao: "Não bateu" }[v.veredito];
        wrap.innerHTML = `<div class="ai-head">Correção da IA · sugere <b>${label}</b></div>
          ${v.comentario ? `<p>${esc(v.comentario)}</p>` : ""}
          ${v.certo.length ? `<ul class="ai-list ok">${v.certo.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
          ${v.faltou.length ? `<ul class="ai-list miss">${v.faltou.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}`;
        const sel = { bateu: "sim", parcial: "parcial", nao: "nao" }[v.veredito];
        $$("[data-s]", box).forEach(x => x.classList.toggle("is-suggested", x.dataset.s === sel));
      } catch (err) { b.disabled = false; b.textContent = "Tentar corrigir de novo"; wrap.insertAdjacentHTML("beforeend", `<p class="hint">${esc(aiError(err))}</p>`); }
    });
    $$("[data-s]", box).forEach(b => b.onclick = () => end(b.dataset.s));
    $("#nx", box)?.addEventListener("click", () => end(""));
    ($("[data-s]", box) || $("#nx", box))?.focus({ preventScroll: true });
  }

  function warn() {
    let n = $(".need", box);
    if (!n) { n = document.createElement("p"); n.className = "need"; $(".qcard", box).appendChild(n); }
    n.textContent = it.k === "order" ? "Ordene todas as etapas antes de responder." : "Escolha uma alternativa antes.";
  }

  function bind() {
    const rc = $("#rc", box);
    if (rc) {
      const cnt = $("#cnt", box);
      const upd = () => { const n = mine.trim().length; $("#go", box).disabled = n < RECALL_MIN; cnt.textContent = n < RECALL_MIN ? `faltam ${RECALL_MIN - n} caracteres` : ""; };
      rc.focus(); upd();
      rc.oninput = () => { mine = rc.value; upd(); };
      $("#go", box).onclick = () => { phase = "answer"; draw(); };
      $("#dk", box).onclick = () => { mine = "(não sabia)"; phase = "answer"; draw(); };
    }
    $$("[data-o]", box).forEach(b => b.onclick = () => {
      const v = +b.dataset.o;
      if (it.k === "multi") sel.has(v) ? sel.delete(v) : sel.add(v); else sel = new Set([v]);
      draw();
    });
    $$("[data-q]", box).forEach(b => b.onclick = () => { seq.push(+b.dataset.q); draw(); });
    $$("[data-u]", box).forEach(b => b.onclick = () => { seq = seq.filter(v => v !== +b.dataset.u); draw(); });
    $$("[data-c]", box).forEach(b => b.onclick = () => ready() ? finish(+b.dataset.c) : warn());
    $("#sb", box)?.addEventListener("click", () => ready() ? finish(0) : warn());
    $("#nl", box)?.addEventListener("click", () => finish(0, true));
    const inp = $("#ci", box) || $("#ni", box);
    if (inp) { inp.focus(); inp.onkeydown = e => { if (e.key === "Enter" && !sim) finish(2); }; }
  }

  draw();
}

/** Saída de comando com cara de console */
export const termBlock = out => `<figure class="term"><figcaption><i class="led"></i>saída do comando</figcaption><pre>${esc(out)}</pre></figure>`;

/** Bloco com a regra e o porquê de cada alternativa (usado também na revisão do simulado) */
export function explainBlock(it, given) {
  let h = `<div class="rule"><span class="rule-k">${icon("bolt")} A regra por trás</span><p>${esc(it.p)}</p></div>`;
  if (["mc", "multi", "tf"].includes(it.k)) {
    const opts = it.k === "tf" ? ["Verdadeiro", "Falso"] : it.o;
    const right = new Set([].concat(it.a)), gv = new Set([].concat(given));
    h += `<h3>Por que cada alternativa</h3><ul class="why">${opts.map((o, i) => {
      const cls = right.has(i) ? "is-ok" : gv.has(i) ? "is-bad" : "";
      const ic = right.has(i) ? icon("check") : gv.has(i) ? icon("x") : '<span class="dot"></span>';
      const note = it.w && it.w[i] ? it.w[i] : right.has(i) ? "Correta." : "";
      return `<li class="${cls}">${ic}<div><b>${esc(o)}</b>${note ? `<span>${esc(note)}</span>` : ""}</div></li>`;
    }).join("")}</ul>`;
  }
  if (it.k === "cmd") h += `<div class="answer-line"><span>Esperado</span><code>${esc(it.ex)}</code>${given ? `<span>Você</span><code>${esc(given)}</code>` : ""}</div>`;
  if (it.k === "num") h += `<div class="answer-line"><span>Resposta</span><code>${+it.ans.toFixed(2)} ${esc(it.unit)}</code>${given !== "" && !isNaN(given) ? `<span>Você</span><code>${esc(given)}</code>` : ""}</div>`;
  if (it.k === "order") h += `<h3>Ordem correta</h3><ol class="seq">${it.s.map((s, i) => `<li class="${given[i] === i ? "is-ok" : "is-bad"}">${esc(s)}</li>`).join("")}</ol><p class="hint">Verde: você pôs na posição certa.</p>`;
  return h;
}
