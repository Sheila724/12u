// Estado salvo no navegador + repetição espaçada
import { ALL } from "./data/index.js";

const KEY = "nocTreino.v1";
const fresh = () => ({ c: {}, x: {}, ch: {}, sim: [], days: [], aiq: [], cfg: { lvl: "all", rec: 1 } });

export const S = fresh();
try { const v = JSON.parse(localStorage.getItem(KEY)); if (v) Object.assign(S, v); } catch (e) {}

export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

export function resetState() { for (const k of Object.keys(S)) delete S[k]; Object.assign(S, fresh()); save(); }

export function importState(v) {
  if (!v || typeof v !== "object" || !v.c) throw new Error("inválido");
  Object.assign(S, fresh(), v); save();
}

export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);

// Caixa 1..6 → dias até a próxima revisão
export const INTERVALS = [0, 1, 2, 4, 8, 16, 32];

/** Registra uma resposta. conf: 3 certeza, 2 acho, 1 chute, 0 sem nível. self: "sim" | "parcial" | "nao" | "" */
export function record(id, ok, conf, self) {
  const c = S.c[id] || (S.c[id] = { b: 0, d: 0, n: 0, ok: 0, tr: 0 });
  c.n++; if (ok) c.ok++;
  if (!ok) { c.b = 1; if (conf === 3) c.tr++; }
  else if (conf === 1 || self === "nao") c.b = Math.max(1, c.b);
  else c.b = Math.min(6, Math.max(1, c.b) + 1);
  c.d = today() + INTERVALS[c.b]; c.last = today();
  if (!S.days.includes(today())) S.days.push(today());
  save();
}

export function mastery(topic) {
  const items = ALL.filter(x => !x.ai && (!topic || x.t === topic));
  let s = 0;
  for (const x of items) { const c = S.c[x.id]; if (c) s += Math.max(0, c.b - 1) / 5; }
  return items.length ? s / items.length : 0;
}

export const dueCount = () => ALL.filter(x => S.c[x.id] && S.c[x.id].d <= today()).length;
export const openTraps = () => Object.values(S.c).filter(c => c.tr > 0 && c.b < 3).length;
