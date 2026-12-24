// O essencial do ponto exato que cada questão cobrou, lido logo depois da resposta. Vem num arquivo
// por matéria, pedido só quando há questão dela; como foi escrito: revisao/essencial/REGRAS.md.
import { pegar } from './base.js';
import { fmt } from './util.js';

const arquivos = new Map();
function arquivo(m) {
  if (!arquivos.has(m)) arquivos.set(m, pegar(`essencial-${m}`).catch((e) => { arquivos.delete(m); throw e; }));
  return arquivos.get(m);
}
const materiaDe = (q) => q.assunto.slice(0, 3);
/** Traz antes o das próximas questões, para ele já estar aqui na hora da resposta. */
export const adiantarEssencial = (questoes) => { for (const m of new Set(questoes.filter(Boolean).map(materiaDe))) arquivo(m).catch(() => {}); };

/** O essencial da questão, ou nulo sem conexão. */
export async function essencialDe(q) {
  try { const { cartoes, questoes } = await arquivo(materiaDe(q)); return cartoes[questoes[q.id]] ?? null; } catch { return null; }
}
/** Escreve em `caixa` o essencial da questão. Sem conexão a caixa fica vazia: a explicação já está na tela. */
export async function essencial(caixa, q) {
  const c = await essencialDe(q);
  if (!c || !caixa.isConnected) return;
  caixa.innerHTML = `<section class="essencial"><p class="sec pq">O essencial</p><h3>${fmt(c.t)}</h3>${c.p.map((x) => `<p>${fmt(x)}</p>`).join('')}${c.f ? `<p class="relacao">${fmt(c.f)}</p>` : ''}</section>`;
}
