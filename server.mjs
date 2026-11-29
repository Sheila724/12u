// Servidor local do Treino NOC com IA pela API da Anthropic.
// A chave fica só aqui no servidor (variável de ambiente ou arquivo .env); o navegador nunca a vê.
//
// Uso (PowerShell):
//   $env:ANTHROPIC_API_KEY="sk-ant-..."; node server.mjs
// ou crie um arquivo .env nesta pasta com:  ANTHROPIC_API_KEY=sk-ant-...
// Depois abra http://localhost:8000
//
// Opcionais: PORT (padrão 8000), ANTHROPIC_MODEL (padrão claude-sonnet-5-5)

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// lê .env simples (CHAVE=valor), sem sobrescrever o que já veio do ambiente
const envFile = path.join(ROOT, ".env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = Number(process.env.PORT) || 8000;
const KEY = process.env.ANTHROPIC_API_KEY || "";
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const API = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com") + "/v1/messages";

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon"
};

const send = (res, code, body, type = "application/json; charset=utf-8") => {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

async function readBody(req, limit = 512 * 1024) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error("grande demais"); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function callClaude({ messages, maxTokens }) {
  const r = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: Math.min(Number(maxTokens) || 4096, 8192), messages })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = r.status === 429 ? "rate_limited" : r.status === 401 || r.status === 403 ? "bad_key" : "api_error";
    return { status: r.status === 429 ? 429 : 502, body: { code, message: data?.error?.message || `HTTP ${r.status}` } };
  }
  const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("");
  return { status: 200, body: { text, truncated: data.stop_reason === "max_tokens" } };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname === "/api/ai/health") return send(res, KEY ? 200 : 503, { ok: !!KEY, model: MODEL });
    if (url.pathname === "/api/ai") {
      if (req.method !== "POST") return send(res, 405, { code: "method" });
      if (!KEY) return send(res, 503, { code: "no_key", message: "ANTHROPIC_API_KEY não configurada" });
      const { messages, maxTokens } = await readBody(req);
      const ok = Array.isArray(messages) && messages.length && messages.every(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string");
      if (!ok) return send(res, 400, { code: "bad_request" });
      const r = await callClaude({ messages, maxTokens });
      return send(res, r.status, r.body);
    }

    // arquivos estáticos, só de dentro desta pasta
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep) || path.basename(file).startsWith(".")) return send(res, 404, "404", "text/plain");
    const st = await stat(file).catch(() => null);
    if (!st || !st.isFile()) return send(res, 404, "404", "text/plain");
    send(res, 200, await readFile(file), MIME[path.extname(file).toLowerCase()] || "application/octet-stream");
  } catch (e) {
    send(res, 500, { code: "server_error", message: String(e.message || e) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Treino NOC em http://localhost:${PORT}`);
  console.log(KEY ? `IA ligada (modelo ${MODEL})` : "IA desligada: defina ANTHROPIC_API_KEY ou crie um arquivo .env");
});
