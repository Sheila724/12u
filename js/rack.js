// O rack de domínio: cada U é um tema; os LEDs acendem conforme o domínio.
// Também fornece a etiqueta de U (assinatura) usada nas questões.
import { T, TK, ALL } from "./data/index.js";
import { S, mastery } from "./store.js";
import { esc, pct } from "./ui.js";

const SHORT = { px: "Proxmox", ceph: "Ceph", stor: "Storage", bkp: "Backup", mig: "Migração", l2: "Switching", rt: "Roteamento", lnx: "Linux", win: "Windows", svc: "Serviços", cap: "Capacidade", inc: "Incidentes" };

const trapsIn = t => ALL.filter(x => x.t === t && S.c[x.id]?.tr > 0 && S.c[x.id].b < 3).length;
const uNum = t => String(12 - TK.indexOf(t)).padStart(2, "0");

/** Estado do LED de um tema: "" apagado, l1 começando, l2 dominado, lx conceito trocado */
export function ledClass(t) {
  if (trapsIn(t)) return "lx";
  const m = mastery(t);
  return m >= .6 ? "l2" : m > 0 ? "l1" : "";
}

/** Etiqueta de tema com LED e número do U */
export const uTag = t => `<span class="utag"><i class="led ${ledClass(t)}"></i><span class="u-num">U${uNum(t)}</span>${esc(T[t])}</span>`;

/** Lista lateral clicável */
export function rackPanel() {
  return `<div class="rack">
    <div class="rack-head"><b>Domínio por tema</b><span>Toque num tema para treinar só ele</span></div>
    ${TK.map(t => {
      const m = mastery(t), on = Math.round(m * 10);
      return `<button class="u" data-topic="${t}" aria-label="${esc(T[t])}: domínio ${pct(m)}">
        <span class="u-n">U${uNum(t)}</span>
        <span class="u-main"><span class="u-name"><i class="led ${ledClass(t)}"></i>${esc(T[t])}</span>
          <span class="segs">${Array.from({ length: 10 }, (_, j) => `<i class="${j < on ? "on" : ""}"></i>`).join("")}</span></span>
        <span class="u-p">${pct(m)}</span>
      </button>`;
    }).join("")}
  </div>`;
}

/** Desenho do rack para o topo: metal, parafusos, plaqueta e LEDs */
export function rackSvg() {
  const W = 400, U = 24, G = 4, top = 28, x0 = 40, w = W - 80;
  const units = TK.map((t, i) => {
    const y = top + i * (U + G), m = mastery(t), on = Math.round(m * 10), st = ledClass(t);
    const stFill = st === "lx" ? "#f0607f" : st === "l2" ? "#8fd3ff" : st === "l1" ? "#4f7fa0" : "#3a414e";
    const segs = Array.from({ length: 10 }, (_, j) =>
      `<rect x="${x0 + w - 16 - (10 - j) * 10}" y="${y + 10}" width="7" height="4" rx="1" fill="${j < on ? "#8fd3ff" : "#323946"}"/>`).join("");
    const screw = cx => `<circle cx="${cx}" cy="${y + 12}" r="2.4" fill="#3a414e"/><path d="M${cx - 1.4} ${y + 12}h2.8" stroke="#0b0d14" stroke-width=".8"/>`;
    return `<g>
      <rect x="${x0}" y="${y}" width="${w}" height="${U}" rx="2" fill="url(#face)"/>
      <rect x="${x0}" y="${y}" width="${w}" height="1" fill="rgb(255 255 255 / .1)"/>
      <rect x="${x0}" y="${y + U - 1}" width="${w}" height="1" fill="rgb(0 0 0 / .45)"/>
      ${screw(x0 + 8)}${screw(x0 + w - 8)}
      <text x="${x0 + 20}" y="${y + 16}" class="rk-n">${12 - i}</text>
      <rect x="${x0 + 40}" y="${y + 6}" width="84" height="12" rx="2" fill="#11141c" stroke="rgb(238 240 245 / .08)"/>
      <text x="${x0 + 46}" y="${y + 15.5}" class="rk-l">${SHORT[t]}</text>
      <circle cx="${x0 + 136}" cy="${y + 12}" r="2.4" fill="#4cc38a"/>
      <circle cx="${x0 + 146}" cy="${y + 12}" r="2.4" fill="${stFill}"/>
      <rect x="${x0 + 158}" y="${y + 7}" width="28" height="10" rx="5" fill="none" stroke="#3a414e"/>
      ${segs}
    </g>`;
  }).join("");
  const H = top + 12 * (U + G) + 24;
  return `<svg class="hero-rack" viewBox="0 0 ${W} ${H}" role="img" aria-label="Rack com 12 unidades, uma por tema; os LEDs acesos mostram o seu domínio em cada uma">
    <defs>
      <linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b313c"/><stop offset="1" stop-color="#232832"/></linearGradient>
      <linearGradient id="cab" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#171a22"/><stop offset=".5" stop-color="#1e222b"/><stop offset="1" stop-color="#161920"/></linearGradient>
      <style>.rk-n{font:400 11px "IBM Plex Mono",monospace;fill:#7a8296}.rk-l{font:500 11px "IBM Plex Mono",monospace;fill:#d7dbe4}</style>
    </defs>
    <ellipse cx="${W / 2}" cy="${H - 8}" rx="${W / 2 - 24}" ry="8" fill="rgb(0 0 0 / .5)"/>
    <rect x="16" y="4" width="${W - 32}" height="${H - 20}" rx="8" fill="url(#cab)" stroke="rgb(238 240 245 / .08)"/>
    <rect x="28" y="${top - 8}" width="8" height="${12 * (U + G) + 12}" rx="1" fill="#0d1017"/>
    <rect x="${W - 36}" y="${top - 8}" width="8" height="${12 * (U + G) + 12}" rx="1" fill="#0d1017"/>
    ${Array.from({ length: 36 }, (_, k) => `<rect x="30" y="${top - 4 + k * 9.3}" width="4" height="4" fill="#07080d"/><rect x="${W - 34}" y="${top - 4 + k * 9.3}" width="4" height="4" fill="#07080d"/>`).join("")}
    ${units}
  </svg>`;
}
