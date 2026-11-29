// Junta questões fixas e geradores num catálogo único
import { QUESTIONS } from "./questions.js";
import { GENERATORS } from "./generators.js";
export { T, TK, KIND } from "./topics.js";
export { INCIDENTS } from "./incidents.js";
export { EXPLAIN } from "./explain.js";

const GEN_BY_ID = Object.fromEntries(GENERATORS.map(g => [g.id, g]));

export const ALL = [
  ...QUESTIONS,
  ...GENERATORS.map(g => ({ id: g.id, t: g.t, l: g.l, k: g.k, gen: true }))
];
/** Questões fixas usadas como exemplo de estilo para a IA */
export const QUESTIONS_FOR_AI = QUESTIONS;
export const BY_ID = Object.fromEntries(ALL.map(x => [x.id, x]));

/** Acrescenta questões geradas pela IA (persistidas no navegador) ao catálogo */
export function addQuestions(list) {
  for (const q of list || []) if (q && q.id && !BY_ID[q.id]) { ALL.push(q); BY_ID[q.id] = q; }
}

// Devolve a questão pronta para exibir (gera números novos quando é gerador)
export function instantiate(meta) {
  if (!meta.gen) return meta;
  return { id: meta.id, t: meta.t, l: meta.l, k: meta.k, ...GEN_BY_ID[meta.id].gen() };
}
