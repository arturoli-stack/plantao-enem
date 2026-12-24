// Contas que mostram a evolução. Tudo sai dos registros; nada aqui é salvo.
import { base, todos, assunto, atendivel } from './base.js';
import { emBranco, momentoDaSessao, estado, inicioDoEstudo } from './nucleo/memoria.js';
import { pendentes } from './nucleo/sessao.js';
import { DIA, esc, fmt, ic, pctVida, quando, diasEntre } from './util.js';

export const META_PADRAO = 60;
export const meta = () => { const m = Math.round(Number(base.dep.config.meta)); return m > 0 && m <= 500 ? m : META_PADRAO; };

/**
 * Respostas a questões, do Plantão ou de listas de fora. Cartões e questões em branco não contam.
 * `dias` poupa trabalho depois de meses de uso: deixa de fora as sessões mais velhas que isso, com folga.
 */
export function respostas(dias = Infinity) {
  const desde = Date.now() - (dias + 2) * DIA;
  return base.dep.sessoes.flatMap((s) => {
    const t = momentoDaSessao(s) ?? s.inicio;
    return t < desde ? [] : s.itens.filter((i) => !i.e && !emBranco(s, i)).map((i) => ({ ...i, t }));
  });
}
/** Questões de um paciente e quantas certas. Cartões de erro contam para a vida, mas não são questões. */
export function questoesDe(p) {
  const cartoes = Object.values(p.cartoes);
  return { n: p.respondidas - cartoes.reduce((s, x) => s + x.n, 0), c: p.acertos - cartoes.reduce((s, x) => s + x.c, 0) };
}
/** Dias de estudo entre dois momentos. Como na memória, o dia vira às 4 h. */
const diasDeEstudo = (a, b) => diasEntre(inicioDoEstudo(a), inicioDoEstudo(b));
export const feitasHoje = () => { const agora = Date.now(); return respostas(1).filter((i) => diasDeEstudo(i.t, agora) === 0).length; };

const somarDias = (ms, n) => { const d = new Date(inicioDoEstudo(ms)); d.setDate(d.getDate() + n); return d.getTime(); };
/** Quantos pedem visita em cada um dos próximos dias. O primeiro é hoje, com quem já esperava. */
export function visitasPorDia(agora, dias) {
  const r = Array.from({ length: dias }, (_, k) => ({ t: somarDias(agora, k), n: 0 }));
  for (const { id } of todos()) {
    const p = base.pacientes.get(id);
    if (!p?.admitido || !atendivel(id)) continue;
    const k = Math.max(0, diasDeEstudo(agora, p.volta ?? agora));
    if (k < dias) r[k].n += 1;
  }
  return r;
}
/** Quantas questões em cada um dos últimos dias. O último é hoje. */
export function feitasPorDia(agora, dias) {
  const r = Array.from({ length: dias }, (_, k) => ({ t: somarDias(agora, k - dias + 1), n: 0 }));
  for (const i of respostas(dias)) { const k = dias - 1 + diasDeEstudo(agora, i.t); if (k >= 0 && k < dias) r[k].n += 1; }
  return r;
}
/** O dia da próxima visita, como a ala conta: quem volta antes das 4 h já é atendido hoje. */
export const quandoVolta = (p) => { const agora = Date.now(); return quando(inicioDoEstudo(Math.max(p.volta ?? agora, agora)), inicioDoEstudo(agora)); };

export function diasFora() {
  const ultima = Math.max(...base.dep.sessoes.map((s) => momentoDaSessao(s) ?? 0));
  return ultima > 0 ? Math.max(0, diasDeEstudo(ultima, Date.now())) : 0;
}
/** Depois de uns dias sem abrir, a ronda vem curta e na frente. */
export const voltando = () => diasFora() >= 4;

/** Marca ou desmarca uma resposta certa como chute. Falso se a sessão foi excluída. */
export function marcarChute(id, n, sim) {
  const atual = base.dep.sessoes.find((s) => s.id === id);
  if (!atual?.itens[n]) return false;
  const c = structuredClone(atual);
  if (sim) c.itens[n].chute = true; else delete c.itens[n].chute;
  base.dep.salvarSessao(c);
  return true;
}
export const botaoChute = (sim) => `<button type="button" class="bt nu" id="chute" style="margin-left:0" aria-pressed="${Boolean(sim)}">${ic('duvida')}Foi no chute</button>`;

export function quantasRefazer() {
  // Antes de as questões chegarem, valem todas as respondidas; depois, só as que ainda estão no banco.
  const banco = base.questoes.length ? base.questoes : [...new Set(base.dep.sessoes.flatMap((s) => s.itens.map((i) => i.q)).filter(Boolean))].map((id) => ({ id }));
  return pendentes(banco, base.dep.sessoes).length;
}

/** O que o banco tem de um assunto, ou de um subtema dele: total, ainda não vistas e quantas são do Enem. */
export function acervo(id, sub) {
  const vistas = base.pacientes.get(id)?.itens ?? {};
  const l = base.questoes.filter((q) => q.assunto === id && (!sub || q.sub === sub));
  return { total: l.length, novas: l.filter((q) => !vistas[q.id]).length, enem: l.filter((q) => q.enem).length };
}

const conta = (l) => ({ n: l.length, c: l.filter((i) => i.ok).length });
/** Últimas quatro semanas da matéria (a mais antiga primeiro), o total delas e o das quatro anteriores. */
export function semanas(lista, materia) {
  const agora = Date.now();
  const v = lista.filter((i) => (assunto(i.a)?.materia ?? i.a.slice(0, 3)) === materia).map((i) => ({ ...i, d: diasDeEstudo(i.t, agora) }));
  const entre = (de, ate) => conta(v.filter((i) => i.d >= de && i.d < ate));
  return { colunas: [21, 14, 7, 0].map((d) => entre(d, d + 7)), agora: entre(0, 28), antes: entre(28, 56) };
}
/** Respostas de um assunto, da mais antiga à mais nova. Listas ficam de fora: a ordem delas não é conhecida. */
export const sequencia = (id) => base.dep.sessoes.filter((s) => s.tipo !== 'lista').flatMap((s) => s.itens.filter((i) => i.a === id && !emBranco(s, i)).map((i) => i.ok));

/**
 * Os subtemas de um assunto, com uma marca por questão, pela última resposta dada a ela:
 * `ok`, `errou` ou `nunca`. Vem primeiro o que tem erro, depois o que falta ver.
 */
export function subtemas(id) {
  const vistas = base.pacientes.get(id)?.itens ?? {};
  const grupos = new Map();
  for (const q of base.questoes) {
    if (q.assunto !== id || !q.sub) continue;
    if (!grupos.has(q.sub)) grupos.set(q.sub, []);
    grupos.get(q.sub).push(!vistas[q.id] ? 'nunca' : vistas[q.id].ok ? 'ok' : 'errou');
  }
  const urgencia = (l) => (l.includes('errou') ? 0 : l.includes('nunca') ? 1 : 2);
  const ordem = ['ok', 'errou', 'nunca'];
  return [...grupos].map(([nome, marcas]) => ({ nome, marcas: marcas.sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b)) }))
    .sort((a, b) => urgencia(a.marcas) - urgencia(b.marcas));
}

/** O que ele já trazia de antes do Plantão: { fonte, itens: { assunto: [certas, feitas] } }. */
export function partida(id) {
  const p = base.dep.config.partida;
  const [c, n] = Array.isArray(p?.itens?.[id]) ? p.itens[id] : [];
  return n > 0 && c >= 0 && c <= n ? { c, n, fonte: String(p.fonte ?? '') } : null;
}

/** Onde os registros moram: no servidor do Plantão ou, dentro do claude.ai, na conta de lá. */
export const LUGAR = globalThis.claude?.use ? { em: 'na sua conta', para: 'para a sua conta' } : { em: 'no servidor', para: 'para o servidor' };

/** A nuvem não aceita o registro, e tentar de novo não resolve. */
export const recusado = () => ['invalid_argument', 'transform_error', 'quota_exceeded'].includes(base.dep.problema);
export function salvo() {
  const { modo, pendentes: faltam, semCopia } = base.dep;
  if (semCopia && (faltam || modo !== 'nuvem')) return modo === 'nuvem' && !recusado() ? `Enviando ${LUGAR.para}. Não feche a página.` : 'Este navegador não deixou salvar. Não feche a página.';
  if (faltam && recusado()) return `Salvo só neste aparelho. O registro não entrou ${LUGAR.em}.`;
  if (modo === 'nuvem') return faltam ? `Salvo neste aparelho. Enviando ${LUGAR.para}.` : `Salvo ${LUGAR.em}.`;
  return 'Salvo neste navegador.';
}
/** Aparelho sem cópia: até a conta responder, tela vazia não quer dizer que nada foi feito. */
export function semNoticia() {
  if (base.dep.sessoes.length || base.dep.erros.length) return null;
  return {
    buscando: { titulo: 'Buscando seus registros', texto: `Eles ficam ${LUGAR.em} e já aparecem aqui.` },
    demora: { titulo: 'Seus registros ainda não chegaram', texto: `Eles ficam ${LUGAR.em}. Confira a conexão; o que você responder agora se junta a eles depois.` },
  }[base.dep.leitura] ?? null;
}
const perdido = () => base.dep.semCopia && (base.dep.pendentes || base.dep.modo !== 'nuvem');
const miolo = () => `${ic(perdido() ? 'falha' : 'certo')}<span>${salvo()}</span>`;
export const linhaSalvo = () => `<p class="salvo ${perdido() ? 'perdido' : ''}" role="status">${miolo()}</p>`;
/** O envio termina com a tela já montada: a linha acompanha. */
export const acertarSalvo = (p) => { p.classList.toggle('perdido', Boolean(perdido())); p.innerHTML = miolo(); };

/** Resumo do assunto. Usado na ficha e, recolhido, depois de cada resposta. */
export function lamina(id) {
  const l = base.laminas.get(id);
  if (!l) return '';
  const lista = (t, x) => `<div class="bloco"><h2>${t}</h2><ul class="ideias">${x.map((k) => `<li>${fmt(k)}</li>`).join('')}</ul></div>`;
  return `<div class="duas" data-lamina-de="${esc(id)}"><div>${lista('O essencial', l.essencia)}${lista('Onde se erra', l.armadilhas)}</div>
    <div>${l.formulas.length ? `<div class="bloco relacoes"><h2>Relações</h2><dl class="formulas">${l.formulas.map((f) => `<div><dt>${fmt(f.f)}</dt><dd>${fmt(f.d)}</dd></div>`).join('')}</dl></div>` : ''}
    <div class="bloco"><h2>Como cai</h2><p style="margin-top:14px">${fmt(l.cai)}</p></div></div></div>`;
}

// Sem verbo conjugado nem adjetivo solto: serve a "Genética", a "Soluções" e ao nome que ele criar.
export const FORMA = { critico: 'quase sem forma', instavel: 'pela metade', estavel: 'em boa forma', pleno: 'com a forma inteira' };
/** Como o assunto saiu da visita. `era` é undefined quando ele acabou de entrar na ala. */
export function formaDepois(era, vida) {
  const e = estado(vida, true);
  if (e === 'pleno') return FORMA.pleno;
  const caiu = era != null && vida < era - 0.005;
  if (e === 'estavel') return caiu ? 'ainda em boa forma' : FORMA.estavel;
  if (era == null) return e === 'critico' ? 'ainda sem forma' : 'ganhando forma';
  if (caiu) return 'perdendo a forma';
  return vida > era + 0.005 ? 'ganhando forma' : FORMA[e];
}

export const mudancaDeVida = (antes, depois) => (pctVida(antes) === pctVida(depois) ? `Vida: ${pctVida(depois)}` : `Vida: ${pctVida(antes)}\u00a0→\u00a0${pctVida(depois)}`);
/** Ao lado do desenho em Registrar. `antes` só vem quando acabou de mudar. */
export const comoEsta = (p, antes) => (!p?.admitido ? 'na espera' : antes != null && pctVida(antes) !== pctVida(p.vida) ? mudancaDeVida(antes, p.vida) : `${pctVida(p.vida)} de vida`);
/** O que dizer depois de registrar. `antes` é null quando o assunto acabou de entrar na ala. */
export const registrado = (id, antes) => (antes == null ? `Registrado. Novo paciente na ala: ${assunto(id).nome}.` : `Registrado em ${assunto(id).nome}. ${mudancaDeVida(antes, base.pacientes.get(id).vida)}.`);
