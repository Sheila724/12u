// Funções de IA. Funcionam só no link publicado (o Claude é chamado pela capacidade "sample").
// Fora dele (ex.: npx serve) getAI() devolve null e os botões com .ai-only ficam escondidos.
import { T, TK, KIND } from "./data/index.js";

let aiPromise = null;
export function getAI() {
  if (!aiPromise) {
    aiPromise = (window.claude && typeof window.claude.use === "function")
      ? window.claude.use("sample").catch(() => null)
      : localAI();
  }
  return aiPromise;
}

/** Modo local: usa o server.mjs (chave da API fica no servidor). Mesma interface do "sample". */
async function localAI() {
  try {
    const h = await fetch("/api/ai/health", { cache: "no-store" });
    if (!h.ok) return null;
  } catch (e) { return null; }

  async function call(input, opts = {}) {
    const messages = typeof input === "string" ? [{ role: "user", content: input }] : input;
    const r = await fetch("/api/ai", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages, maxTokens: opts.maxTokens || 4096 }), signal: opts.signal
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: data.code || "api_error", message: data.message };
    if (opts.onText) opts.onText({ text: data.text, delta: data.text });
    return data;
  }
  call.json = async (input, opts = {}) => {
    const r = await call(input, { ...opts, maxTokens: 8000 });
    const m = r.text.match(/\[[\s\S]*\]|\{[\s\S]*\}/);
    return JSON.parse(m ? m[0] : r.text);
  };
  return call;
}

/** Marca a página para mostrar ou esconder os controles de IA */
export async function initAI() {
  const ai = await getAI();
  document.body.classList.toggle("has-ai", !!ai);
  return ai;
}

/** Mensagem amigável para falhas da IA */
export function aiError(e) {
  if (e && e.code === "not_granted") { document.body.classList.remove("has-ai"); return "A IA não foi autorizada nesta página."; }
  if (e && e.code === "rate_limited") return "Limite de uso da IA atingido. Tente de novo em alguns minutos.";
  if (e && e.code === "bad_key") return "A chave da API foi recusada. Confira a ANTHROPIC_API_KEY no servidor.";
  return "A IA não respondeu agora. Tente de novo.";
}

const LET = "ABCDEFGH";

/** Descreve a questão para o modelo: enunciado, alternativas, gabarito, regra e o que ela respondeu */
export function describe(it, given) {
  const L = [`Tema: ${T[it.t]} (${it.l}). Tipo: ${KIND[it.k]}.`, `Enunciado: ${it.q}`];
  if (it.out) L.push(`Saída mostrada:\n${it.out}`);
  if (it.k === "mc" || it.k === "multi") {
    const right = new Set([].concat(it.a));
    it.o.forEach((o, i) => L.push(`${LET[i]}) ${o}${right.has(i) ? "  [CORRETA]" : ""}${it.w && it.w[i] ? ` — ${it.w[i]}` : ""}`));
    if (given !== undefined && given !== "") L.push(`Ela marcou: ${[].concat(given).map(i => LET[i]).join(", ")}`);
  }
  if (it.k === "tf") { L.push(`Resposta correta: ${it.a === 0 ? "Verdadeiro" : "Falso"}`); if (given !== undefined && given !== "") L.push(`Ela marcou: ${given === 0 ? "Verdadeiro" : "Falso"}`); }
  if (it.k === "cmd") { L.push(`Comando esperado: ${it.ex}`); if (given) L.push(`Ela digitou: ${given}`); }
  if (it.k === "num") { L.push(`Resposta: ${it.ans} ${it.unit}`); if (given !== "" && !isNaN(given)) L.push(`Ela respondeu: ${given}`); }
  if (it.k === "order") { L.push("Ordem correta:\n" + it.s.map((s, i) => `${i + 1}. ${s}`).join("\n")); if (Array.isArray(given)) L.push("Ordem dela:\n" + given.map((g, i) => `${i + 1}. ${it.s[g]}`).join("\n")); }
  L.push(`Regra por trás: ${it.p}`);
  return L.join("\n");
}

const PERSONA = "Você é um instrutor sênior de NOC (Proxmox, Ceph, storage/iSCSI, redes Huawei/MikroTik, BGP, Linux, Windows/AD, backup/DR) ajudando a Sheila a se preparar para provas internas N2 e N3. Responda sempre em português do Brasil, direto e tecnicamente preciso.";

async function askJSON(ai, prompt) {
  const opts = { modelTier: "default" };
  if (typeof ai.json === "function") return ai.json(prompt, opts);
  const r = await ai(prompt, opts);
  const m = r.text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  return JSON.parse(m ? m[0] : r.text);
}

/* ---------- 1. Corrigir a explicação escrita antes das alternativas ---------- */
export async function checkRecall(ai, it, given, mine) {
  const prompt = `${PERSONA}

Antes de ver as alternativas, a Sheila escreveu com as próprias palavras o que responderia e por quê. Avalie o RACIOCÍNIO dela, não só se acertaria a alternativa. Seja justo: ideia certa com palavras diferentes conta como certa. Não invente requisitos que a regra não pede.

${describe(it, given)}

O que ela escreveu antes:
"""${mine}"""

Responda só com JSON neste formato:
{"veredito":"bateu"|"parcial"|"nao","certo":["o que ela acertou, frases curtas"],"faltou":["o que faltou ou está errado, frases curtas"],"comentario":"1 a 2 frases, tom de colega, apontando o ponto mais importante"}`;
  const v = await askJSON(ai, prompt);
  const ok = ["bateu", "parcial", "nao"].includes(v?.veredito);
  return {
    veredito: ok ? v.veredito : "parcial",
    certo: Array.isArray(v?.certo) ? v.certo.slice(0, 5).map(String) : [],
    faltou: Array.isArray(v?.faltou) ? v.faltou.slice(0, 5).map(String) : [],
    comentario: String(v?.comentario || "")
  };
}

/* ---------- 2. Corrigir o modo Explique ---------- */
export async function gradeExplain(ai, x, text) {
  const prompt = `${PERSONA}

A Sheila explicou um conceito com as próprias palavras, como se fosse para um colega do N1. Verifique quais pontos essenciais ela cobriu de verdade (a ideia precisa estar lá, mesmo com outras palavras) e se disse algo tecnicamente errado.

Pergunta: ${x.q}

Pontos essenciais (índice: ponto):
${x.k.map((k, i) => `${i}: ${k}`).join("\n")}

Explicação dela:
"""${text}"""

Responda só com JSON:
{"cobertos":[índices dos pontos cobertos],"erros":["afirmações tecnicamente erradas que ela fez, se houver"],"comentario":"2 a 3 frases: o que ficou bom e o que mais falta, em tom de colega"}`;
  const v = await askJSON(ai, prompt);
  const cobertos = Array.isArray(v?.cobertos) ? v.cobertos.map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < x.k.length) : [];
  return { cobertos: [...new Set(cobertos)], erros: Array.isArray(v?.erros) ? v.erros.slice(0, 4).map(String) : [], comentario: String(v?.comentario || "") };
}

/* ---------- 3. Tutor socrático ---------- */
export function mountTutor(box, ai, it, given, ok) {
  const msgs = [];
  const intro = `${PERSONA}

Papel agora: tutor socrático. A Sheila ${ok ? "acertou, mas quer entender melhor" : "errou"} a questão abaixo e pediu ajuda para entender.
Regras:
- NÃO entregue a resposta nem a regra de cara. Faça UMA pergunta curta por vez que a leve a raciocinar (o que o comando mostra, o que aconteceria se..., qual a diferença entre...).
- Use exemplos do dia a dia de NOC/datacenter.
- Se ela pedir a resposta explicitamente, ou depois de 3 trocas sem progresso, explique de forma clara e curta.
- Quando ela chegar à ideia certa, confirme e resuma a regra em uma frase.
- Respostas curtas: no máximo 4 frases. Sem markdown pesado.

${describe(it, given)}`;

  box.innerHTML = `<div class="tutor">
    <div class="tutor-head"><b>Tutor</b><span>Ele pergunta em vez de entregar a resposta. Peça "me dá a resposta" se travar.</span></div>
    <div class="chat" aria-live="polite"></div>
    <form class="chat-form"><textarea rows="2" placeholder="Responda ou pergunte"></textarea><button class="btn btn-pri btn-sm" type="submit">Enviar</button></form>
  </div>`;
  const chat = box.querySelector(".chat"), form = box.querySelector("form"), ta = box.querySelector("textarea"), btn = box.querySelector("button");
  let busy = false;

  const bubble = (who, text) => {
    const d = document.createElement("div");
    d.className = "msg " + (who === "user" ? "msg-me" : "msg-ai");
    d.textContent = text; chat.appendChild(d); chat.scrollTop = chat.scrollHeight; return d;
  };

  async function turn(userText) {
    if (busy) return; busy = true; btn.disabled = true;
    if (userText === null) msgs.push({ role: "user", content: `${intro}\n\nComece com a primeira pergunta.` });
    else { msgs.push({ role: "user", content: msgs.length ? userText : `${intro}\n\nMensagem dela: ${userText}` }); bubble("user", userText); }
    const out = bubble("ai", "Pensando…");
    try {
      const r = await ai(msgs, { cache: false, modelTier: "default", onText: ({ text }) => { out.textContent = text; chat.scrollTop = chat.scrollHeight; } });
      out.textContent = r.text; msgs.push({ role: "assistant", content: r.text });
    } catch (e) { out.textContent = aiError(e); msgs.pop(); }
    busy = false; btn.disabled = false; ta.focus({ preventScroll: true });
  }

  form.addEventListener("submit", e => { e.preventDefault(); const v = ta.value.trim(); if (!v) return; ta.value = ""; turn(v); });
  ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  turn(null);
}

/* ---------- 4. Questões novas nos pontos fracos ---------- */
export async function generateQuestions(ai, topics, examples, traps, n = 6) {
  const prompt = `${PERSONA}

Crie ${n} questões NOVAS de múltipla escolha para treinar os pontos fracos da Sheila. Temas: ${topics.map(t => `${t} (${T[t]})`).join(", ")}.
Requisitos:
- Tecnicamente corretas e sem ambiguidade: exatamente UMA alternativa correta, 4 alternativas plausíveis.
- Cenários de NOC realistas (alertas, saídas de comando, decisões de conduta). Pode incluir "out" com uma saída de comando curta e realista quando ajudar.
- Misture N2 (diagnóstico, comandos, conduta segura) e N3 (desenho, capacidade, DR, decisões em incidente).
- Não repita as questões de exemplo; teste o MESMO conceito por outro ângulo.
- Foque nos conceitos em que ela errou com certeza, se houver.
- "w" explica por que cada alternativa está certa ou errada (frase curta). "p" é a regra transferível por trás, em 1 a 2 frases.
- Varie a posição da correta.

Exemplos do estilo (não copie):
${examples.map(e => `- [${e.t}/${e.l}] ${e.q}`).join("\n")}

${traps.length ? `Conceitos em que ela errou dizendo "tenho certeza":\n${traps.map(x => `- ${x.q} → regra: ${x.p}`).join("\n")}` : ""}

Responda só com um array JSON, cada item:
{"t":"um destes: ${topics.join(", ")}","l":"N2"|"N3","q":"enunciado","out":"opcional","o":["A","B","C","D"],"a":índice 0-3,"w":["por que A","por que B","por que C","por que D"],"p":"regra"}`;
  const v = await askJSON(ai, prompt);
  const list = Array.isArray(v) ? v : Array.isArray(v?.questoes) ? v.questoes : [];
  const stamp = Date.now().toString(36);
  return list.filter(q => q && typeof q.q === "string" && Array.isArray(q.o) && q.o.length === 4 && q.o.every(s => typeof s === "string")
      && Number.isInteger(q.a) && q.a >= 0 && q.a < 4 && typeof q.p === "string")
    .slice(0, n)
    .map((q, i) => ({
      id: `ai-${stamp}-${i}`, ai: true, k: "mc",
      t: TK.includes(q.t) ? q.t : topics[0], l: q.l === "N3" ? "N3" : "N2",
      q: q.q.slice(0, 600), out: typeof q.out === "string" && q.out.trim() ? q.out.slice(0, 1500) : undefined,
      o: q.o.map(s => s.slice(0, 300)), a: q.a,
      w: Array.isArray(q.w) && q.w.length === 4 ? q.w.map(s => String(s).slice(0, 300)) : ["", "", "", ""],
      p: q.p.slice(0, 600)
    }));
}

