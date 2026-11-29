# 12U · Treino NOC N2 · N3

Treinador para as provas NOC N2 e N3: lembrança escrita antes das alternativas, nível de certeza, repetição espaçada, incidentes guiados, modo Explique e simulado cronometrado.

Site estático, sem build e sem dependências. Para rodar localmente (precisa de servidor por causa dos módulos ES):

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

No Windows sem Python nem Node, use o servidor em PowerShell que vem junto:

```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

## Estrutura

```
index.html              casca da página (topo, abas, área de conteúdo)
css/
  tokens.css            cores, fontes, raios e sombras (tema claro e escuro)
  layout.css            topo, abas, grades e responsivo
  components.css        botões, chips, painéis, medidores, rack, listas
  question.css          card de questão, terminal, alternativas, feedback
js/
  main.js               entrada: KPIs do topo e navegação por #hash
  store.js              progresso no localStorage e repetição espaçada
  card.js               motor de questão (escrever → responder com certeza → regra)
  rack.js               rack de domínio (painel lateral e desenho do topo)
  ai.js                 funções de IA (correção, tutor, geração de questões)
  ui.js                 utilitários e ícones SVG
  data/
    topics.js           os 12 temas
    questions.js        questões fixas
    generators.js       questões com números novos a cada vez
    incidents.js        incidentes guiados
    explain.js          perguntas do modo Explique
    index.js            junta tudo num catálogo
  views/
    treino.js  incidentes.js  explique.js  simulado.js  progresso.js
```

## Adicionar uma questão

Em `js/data/questions.js`, acrescente um objeto:

| campo | significado |
|---|---|
| `id` | único, ex. `px11` |
| `t` | tema (chave de `topics.js`: `px`, `ceph`, `stor`, `bkp`, `mig`, `l2`, `rt`, `lnx`, `win`, `svc`, `cap`, `inc`) |
| `l` | `N2` ou `N3` |
| `k` | `mc` escolha única · `multi` marque todas · `tf` V/F · `cmd` digitar comando · `order` ordenar |
| `q` | enunciado |
| `out` | (opcional) saída de comando mostrada como terminal |
| `o`, `a` | alternativas e índice correto (lista de índices em `multi`; em `tf`, 0 = V, 1 = F) |
| `w` | por que cada alternativa está certa ou errada (mesma ordem de `o`) |
| `p` | a regra por trás, mostrada no feedback |
| `acc`, `ex`, `ci` | em `cmd`: regex aceitas, resposta exemplo, `ci: 1` ignora maiúsculas |
| `s` | em `order`: etapas já na ordem correta (o app embaralha) |

## Rodar com IA no seu computador

Precisa de Node 18+ e de uma chave da API da Anthropic (console.anthropic.com). A chave fica só no servidor local, nunca no navegador.

1. Copie `.env.example` para `.env` e coloque a chave: `ANTHROPIC_API_KEY=sk-ant-...`
2. Rode `node server.mjs`
3. Abra http://localhost:8000

O `.env` está no `.gitignore`: nunca suba a chave para o GitHub. O uso da API é cobrado à parte da assinatura do Claude.

## IA

`js/ai.js` usa a capacidade `sample` quando aberto pelo link publicado no claude.ai (sem chave), ou o `server.mjs` quando roda local com chave. Sem nenhum dos dois (ex.: `npx serve`, GitHub Pages), os botões de IA (`.ai-only`) ficam escondidos e o resto funciona igual.

- **Corrigir minha explicação**: compara o que você escreveu antes das alternativas com a regra e sugere Bateu / Em parte / Não bateu.
- **Avaliar com IA** (modo Explique): marca os pontos essenciais cobertos e aponta erros técnicos.
- **Tutor**: conversa socrática depois da resposta; pergunta em vez de entregar.
- **Questões novas com IA**: gera 6 questões nos dois temas mais fracos e as coloca na repetição espaçada (ficam em `aiq` no localStorage, até 60). Não entram no simulado nem no cálculo de domínio.

## Repetição espaçada

Cada questão tem uma caixa de 1 a 6. Errou: volta para a caixa 1 e reaparece na mesma sessão. Acertou com certeza (e a explicação escrita bateu): sobe uma caixa. Intervalos: 1, 2, 4, 8, 16 e 32 dias. Errar marcando "tenho certeza" conta como **conceito trocado**.

## Design

Visual revisado com o processo do [unslop](https://github.com/heydamir/unslop), de Damir Sokolovsky (@heydamir), CC BY 4.0. A direção está no topo de `css/tokens.css`.
