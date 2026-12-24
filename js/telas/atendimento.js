import { base, todos, assunto as assuntoAtual, calcularCom, recalcular, organismo, conteudo, avisarSemCopia, vigiarRascunho } from '../base.js';
import { SUBTEMAS } from '../subtemas.js';
import { lerAtendimento, gravarAtendimento, encerrarAtendimento, vigente } from '../rascunhos.js';
import { montarVisita, montarRonda, montarRefazer } from '../nucleo/sessao.js';
import { adiantar, figuras, lugar } from '../figuras.js';
import { adiantarEssencial, essencial } from '../essencial.js';
import { abrirFlash, botaoFlash } from '../flashcard.js';
import { acervo, linhaSalvo, mudancaDeVida, formaDepois, quandoVolta, voltando, marcarChute, botaoChute } from '../progresso.js';
import { $, $$, esc, fmt, erroComum, ic, pctVida, novoId, plural, confirmar, avisar, semTela, semQuestoes, entrar, trocarTela, lembrarNaEntrada } from '../util.js';

const LETRAS = 'ABCDE';
// Um segundo toque no mesmo lugar cairia numa alternativa da pergunta seguinte.
const CARENCIA = 400;

/** Texto com as figuras da prova no lugar de cada [[nome]]. */
const rico = (q, t) => t.split(/\[\[(.+?)\]\]/).map((x, i) => (i % 2 ? lugar(q, x) : fmt(x))).join('');
export const alternativas = (q, ordem) => ordem.map((k, i) =>
  `<div class="opcao"><button type="button" class="alt" data-k="${k}" aria-pressed="false"><b>${LETRAS[i]}</b><span>${rico(q, q.alternativas[k])}</span></button><button type="button" class="corte" data-corte="${k}" data-letra="${LETRAS[i]}">${ic('corte')}</button></div>`).join('');
/**
 * O que o aluno já fez na questão: `p` é a escolhida que falta confirmar, `r` a confirmada
 * e `x` as cortadas. Tocar só escolhe; nada conta antes da confirmação.
 */
export function pintar(raiz, { p, r, x = [] }) {
  $$('.opcao', raiz).forEach((o) => {
    const [alt, corte] = o.children;
    const k = +alt.dataset.k;
    const fora = x.includes(k);
    o.classList.toggle('cortada', fora);
    alt.classList.toggle('posta', p == null && k === r);
    alt.setAttribute('aria-pressed', String(k === (p ?? r)));
    corte.setAttribute('aria-label', `${fora ? 'Devolver' : 'Cortar'} a alternativa ${corte.dataset.letra}`);
    corte.title = fora ? 'Devolver' : 'Cortar';
  });
}
/** Escolhe ou solta. Tocar numa cortada a devolve, sem escolher. */
export function escolher(i, k) {
  if (i.x?.includes(k)) cortar(i, k);
  else if (k === i.p || k === i.r) delete i.p;
  else i.p = k;
}
/** Corta ou devolve. A cortada deixa de ser a resposta. */
export function cortar(i, k) {
  if (i.x?.includes(k)) { i.x = i.x.filter((n) => n !== k); return; }
  i.x = [...(i.x ?? []), k];
  if (i.p === k) delete i.p;
  if (i.r === k) i.r = null;
}
/** Qual alternativa a tecla pede, de A a E ou de 1 a 5; -1 se nenhuma. */
export const daTecla = (e) => (e.key.length !== 1 ? -1 : '12345'.includes(e.key) ? +e.key - 1 : LETRAS.indexOf(e.key.toUpperCase()));
const tabela = ([cabeca, ...linhas]) => `<div class="quadro-q"><table><thead><tr>${cabeca.map((c) => `<th scope="col">${fmt(c)}</th>`).join('')}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${fmt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
/** Questão do Enem: o ano em cima e o texto como está na prova. Linha com § é a fonte, em letra miúda. */
function daProva(q) {
  const FIGURA = /^\[\[([^\]]+)\]\]$/;
  // Linha curta e sem ponto logo depois da figura é o nome do eixo ou da figura.
  const legenda = (l, antes) => FIGURA.test(antes ?? '') && l.length < 60 && !/([.:;,?!]| por| é)$/.test(l);
  const bloco = (l, i, linhas) => {
    const so = l.match(FIGURA);
    if (so) return lugar(q, so[1], true);
    return l.startsWith('§') ? `<p class="fonte">${rico(q, l.slice(1))}</p>` : `<p${i < linhas.length - 1 && legenda(l, linhas[i - 1]) ? ' class="legenda-fig"' : ''}>${rico(q, l)}</p>`;
  };
  return `<p class="selo">Enem ${q.enem}</p><div class="enun real" data-q="${q.id}">${q.enunciado.split('\n').map(bloco).join('')}</div>`;
}
/** O texto, o que ele mostra (tabela ou figura) e, no fim, a pergunta, como no Enem. */
export const enunciado = (q) => (q.enem ? daProva(q) : `<div class="enun">${fmt(q.enunciado)}</div>${q.tabela ? tabela(q.tabela) : ''}${q.figura ? `<div class="fig">${q.figura}</div>` : ''}${q.comando ? `<div class="comando">${fmt(q.comando)}</div>` : ''}`);
export function corrigir(raiz, q, escolhida) {
  $$('.corte', raiz).forEach((b) => b.remove());
  $$('.alt', raiz).forEach((b) => {
    const k = +b.dataset.k;
    b.disabled = true;
    b.removeAttribute('aria-pressed');
    if (k === q.correta) b.parentElement.classList.remove('cortada');
    const c = k === q.correta ? 'certa' : k === escolhida ? 'falha' : 'fora';
    b.classList.add(c);
    if (c !== 'fora') b.insertAdjacentHTML('beforeend', `<span role="img" aria-label="${c === 'certa' ? 'Correta' : 'Sua resposta, incorreta'}">${ic(c === 'certa' ? 'certo' : 'falha')}</span>`);
  });
}

// Só ids e respostas vão para o aparelho; as questões são reencontradas ao retomar.
const compactar = (itens) => itens.map((i) => (i.tipo === 'cartao' ? { e: i.erro.id } : { q: i.questao.id, o: i.ordem }));
function expandir(itens) {
  const r = itens.map((i) => {
    if (i.e) { const erro = base.dep.erros.find((x) => x.id === i.e); return erro && { tipo: 'cartao', erro }; }
    const questao = base.questoes.find((x) => x.id === i.q);
    return questao && Array.isArray(i.o) && i.o.length === questao.alternativas.length && { tipo: 'questao', questao, ordem: i.o };
  });
  return r.every(Boolean) ? r : null;
}
const donoDe = (i) => (i.tipo === 'cartao' ? i.erro.a : i.questao.assunto);

/** Só as questões cuja última resposta foi errada ou em branco. */
export const refazerErradas = (tela) => atendimento(tela, undefined, 'refazer');

/** Só um subtema do assunto, tocado na prancha: `#visita-bio-genetica~3`, pela ordem de subtemas.js. */
export function treino(tela, id, parte) {
  const sub = SUBTEMAS[id]?.[+parte];
  if (!sub) { location.replace(assuntoAtual(id) ? `#p-${id}` : '#ala'); return undefined; }
  return atendimento(tela, id, { chave: `${id}~${+parte}`, sub });
}

/** Quantas o aluno pode pedir de uma vez num assunto. Assunto pequeno oferece todas. */
const VISITA = 5;
const TAMANHOS = [VISITA, 10, 20, 40];
const TETO = 60;
export const tamanhos = (total) => [...TAMANHOS.filter((n) => n < total), ...(total <= TETO ? [total] : [])];

/** O assunto com mais questões que a visita comum: `#visita-bio-genetica=20`. */
export function listaDoAssunto(tela, id, parte) {
  const n = Math.min(TETO, +parte);
  if (!assuntoAtual(id) || n < 1) { location.replace(assuntoAtual(id) ? `#p-${id}` : '#ala'); return undefined; }
  return atendimento(tela, id, { chave: `${id}=${n}`, n });
}

export function atendimento(tela, id, modo = 'ronda') {
  let desmontar = () => {};
  let fechado = false;
  tela.innerHTML = '<p class="carregando">Preparando</p>';
  conteudo().then(() => { if (!fechado) desmontar = iniciar(tela, id, modo) ?? desmontar; }, () => { if (!fechado) semQuestoes(tela); })
    .catch((e) => { console.error(e); if (!fechado) semTela(tela); });
  return () => { fechado = true; desmontar(); };
}

function iniciar(tela, id, modo) {
  // Um paciente próprio pode ser removido em outro aparelho no meio do atendimento.
  const nomes = new Map(todos().map((a) => [a.id, a]));
  const assunto = (x) => assuntoAtual(x) ?? nomes.get(x);
  if (id && !assunto(id)) { location.replace('#ala'); return; }
  const parte = typeof modo === 'object' ? modo : null;
  const sub = parte?.sub ?? null;
  const quantas = parte?.n ?? VISITA;
  const chave = parte?.chave ?? id ?? modo;
  const refazer = !id && modo === 'refazer';
  const salvo = lerAtendimento();
  let sessao;
  let itens = salvo?.chave === chave && vigente(salvo) ? expandir(salvo.itens) : null;
  if (itens) sessao = salvo.sessao;
  else {
    encerrarAtendimento();
    recalcular();
    const semente = `${chave}-${Date.now()}`;
    itens = id
      ? montarVisita(base.pacientes.get(id), sub ? base.questoes.filter((q) => q.sub === sub) : base.questoes, sub ? [] : base.dep.erros, quantas, semente)
      : refazer ? montarRefazer(base.questoes, base.dep.sessoes, 10, semente)
      : montarRonda([...base.pacientes.values()], base.questoes, base.dep.erros, voltando() ? 5 : 10, semente);
    if (!itens.length) { if (refazer) avisar('Nenhuma pendente para refazer agora.'); location.replace(id ? `#p-${id}` : '#ala'); return; }
    sessao = { id: novoId('s'), tipo: id ? 'visita' : 'ronda', ...(refazer && { origem: 'refazer' }), inicio: Date.now(), fim: 0, itens: [] };
  }
  // Só agora: começar este atendimento pode ter fechado outro, que também mudou as vidas.
  const antes = new Map([...base.pacientes].map(([k, p]) => [k, p.admitido ? p.vida : undefined]));
  document.body.classList.add('foco');
  tela.innerHTML = `<div class="sess" id="caixa"><div class="sess-topo"><button class="icb" id="sair" aria-label="Sair do atendimento">${ic('falha')}</button><div class="passos${itens.length > 20 ? ' muitos' : ''}" id="passos"></div>${itens.length > 10 ? '<span class="sec pq conta" id="conta" aria-hidden="true"></span>' : ''}</div>
    <div class="sess-org"><div class="org" id="org"></div><div class="leg"><b id="nome" style="font-weight:500"></b><span class="sec" id="vida"></span></div></div>
    <div class="sess-corpo" id="corpo"></div></div>`;
  const corpo = $('#corpo', tela);
  const org = organismo($('#org', tela), donoDe(itens[sessao.itens.length]), { vida: vidaDe(donoDe(itens[sessao.itens.length])), detalhe: 'cheio', aoVivo: true });
  let respondeu = false;
  let feito = {}; // escolha e cortes da questão na tela
  let desde = 0;
  let livre = 0;
  let acabou = false;
  let encerrou = false;
  let orgFim = null;

  function vidaDe(aid) {
    if (!sessao.itens.length) return antes.get(aid) ?? 0;
    return calcularCom([{ ...sessao, fim: Date.now() }]).get(aid)?.vida ?? 0;
  }
  const vigiar = vigiarRascunho();
  const salvarRascunho = () => vigiar(gravarAtendimento({ chave, sessao, itens: compactar(itens) }));

  function passos() {
    $('#passos', tela).innerHTML = itens.map((_, i) => { const r = sessao.itens[i]; return `<i class="${r ? (r.ok ? 'ok' : 'no') : i === sessao.itens.length ? 'at' : ''}"></i>`; }).join('');
    $('#passos', tela).setAttribute('aria-label', [`${sessao.itens.length} de ${itens.length} respondidas`, ...sessao.itens.map((r) => (r.ok ? 'certa' : 'errada'))].join(', '));
    $('#passos', tela).setAttribute('role', 'img');
    if ($('#conta', tela)) $('#conta', tela).textContent = `${Math.min(sessao.itens.length + 1, itens.length)} de ${itens.length}`;
  }
  function perguntar() {
    const item = itens[sessao.itens.length];
    const a = assunto(donoDe(item));
    respondeu = false;
    feito = {};
    desde = Date.now();
    livre = performance.now() + CARENCIA;
    passos();
    $('#caixa', tela).className = `sess m-${a.materia}`;
    $('#nome', tela).textContent = sub ?? a.nome;
    const v = vidaDe(a.id);
    $('#vida', tela).textContent = `${pctVida(v)} de vida`;
    org.definir({ id: a.id, vida: v });
    $('#org', tela).dataset.vivo = a.id;
    if (item.tipo === 'cartao') {
      corpo.innerHTML = `<p class="sec pq" style="margin-bottom:12px">Um erro seu</p><div class="enun" tabindex="-1">${esc(item.erro.frente)}</div><div id="resp"><button class="bt pri" id="mostrar">Mostrar a resposta</button></div>`;
    } else {
      corpo.innerHTML = `${enunciado(item.questao)}<div class="alts">${alternativas(item.questao, item.ordem)}</div><div class="confirma"><button type="button" class="bt pri" id="confirmar" disabled>Confirmar resposta</button></div><div id="resp" role="status"></div><div id="flashcard"></div><div id="essencial"></div>`;
      marcar();
      figuras(corpo);
      $('.enun', corpo).tabIndex = -1;
    }
    $('.enun', corpo).focus({ preventScroll: true });
    scrollTo(0, 0);
    if (sessao.itens.length) entrar(corpo, 24);
  }
  function registrar(ok) {
    const item = itens[sessao.itens.length];
    const a = donoDe(item);
    respondeu = true;
    sessao.itens.push({ q: item.questao?.id ?? null, e: item.erro?.id ?? null, a, ok, ms: Math.max(0, Math.min(Date.now() - desde, 30 * 6e4)) }); // o relógio pode ter sido atrasado
    salvarRascunho();
    passos();
    const v = vidaDe(a);
    org.definir({ vida: v });
    org.pulsar(ok ? 'certo' : 'errado');
    $('#vida', tela).textContent = `${pctVida(v)} de vida`;
    // A última resposta já fecha a sessão: ninguém precisa tocar em Concluir para ela contar.
    if (sessao.itens.length === itens.length) gravar();
  }
  const rotulo = () => (sessao.itens.length < itens.length ? 'Continuar' : 'Concluir');
  function marcar() {
    pintar(corpo, feito);
    $('#confirmar', corpo).disabled = feito.p == null;
  }
  function confirmarResposta() {
    if (respondeu || feito.p == null) return;
    // Um segundo toque no mesmo lugar pularia a explicação.
    livre = performance.now() + CARENCIA;
    $('.confirma', corpo).remove();
    responder(feito.p);
  }
  function responder(k) {
    const q = itens[sessao.itens.length].questao;
    const ok = k === q.correta;
    const v0 = vidaDe(q.assunto);
    const novato = !base.pacientes.get(q.assunto)?.admitido && !sessao.itens.some((i) => i.a === q.assunto);
    corrigir(corpo, q, k);
    registrar(ok);
    $('#resp', corpo).innerHTML = `<div class="ret"><h3>${ok ? 'Certo' : 'Não foi dessa vez'}<span class="efeito">${novato ? `Entrou na ala com ${pctVida(vidaDe(q.assunto))} de vida` : mudancaDeVida(v0, vidaDe(q.assunto))}</span></h3><p>${fmt(q.explicacao)}</p>${erroComum(q.armadilha)}<div class="linha"><button class="bt pri" id="seguir">${rotulo()}${ic('seguir')}</button>${ok ? botaoChute() : botaoFlash()}</div></div>`;
    essencial($('#essencial', corpo), q);
    const b = $('#seguir', corpo);
    b.focus({ preventScroll: true });
    $('.ret', corpo).scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
  // A última resposta já fechou a sessão; as outras ainda estão no rascunho.
  function chutar(b) {
    const n = sessao.itens.length - 1;
    const sim = !sessao.itens[n].chute;
    if (acabou && !marcarChute(sessao.id, n, sim)) { avisar('Este registro foi excluído.'); return; }
    if (sim) sessao.itens[n].chute = true; else delete sessao.itens[n].chute;
    if (!acabou) salvarRascunho();
    b.setAttribute('aria-pressed', String(sim));
  }
  function avancar() { if (sessao.itens.length < itens.length) perguntar(); else concluir(); }

  function gravar() {
    if (acabou) return;
    acabou = true;
    lembrarNaEntrada({ fim: true });
    sessao.fim = Date.now();
    if (sessao.itens.length) base.dep.salvarSessao(sessao);
    gravarAtendimento(null);
    avisarSemCopia();
  }
  function concluir() {
    if (!tela.contains(corpo) || encerrou) return;
    encerrou = true;
    const org0 = $('#org', tela);
    trocarTela(mostrarFim, { antes: org0.getBoundingClientRect().bottom > 40 ? org0 : null, depois: () => $('#orgfim', tela) });
  }
  function mostrarFim() {
    if (!tela.contains(corpo)) return;
    recalcular();
    const vida = (x) => base.pacientes.get(x)?.vida ?? 0;
    const certos = sessao.itens.filter((i) => i.ok).length;
    const ids = [...new Set(sessao.itens.map((i) => i.a))];
    const foco = id ?? ids.reduce((m, x) => (vida(x) - (antes.get(x) ?? 0) > vida(m) - (antes.get(m) ?? 0) ? x : m));
    const p = base.pacientes.get(foco) ?? { vida: 0, volta: null };
    const a = assunto(foco);
    // Quem quer mais segue daqui, com o mesmo tamanho de lista.
    const resta = id && !id.startsWith('meu-') ? acervo(id, sub) : null;
    const mais = resta && Math.min(quantas, resta.novas || resta.total);
    const titulo = id ? `${a.nome} ${formaDepois(antes.get(id), p.vida)}` : refazer ? 'Pendentes refeitas' : 'Ronda completa';
    org.destruir();
    tela.innerHTML = `<div class="fim m-${a.materia}"><div class="org" id="orgfim" data-vivo="${esc(foco)}"></div><div><h1 tabindex="-1">${esc(titulo)}</h1><p class="sec" style="margin-top:14px">Você acertou ${certos} de ${sessao.itens.length}${sub ? ` em ${esc(sub)}` : ''}.${id ? ` Próxima visita: ${quandoVolta(p)}.` : refazer ? ' Questão certa sai das pendentes.' : ''}</p>
      <ul>${ids.map((x, i) => `<li style="--i:${i}"><span>${esc(assunto(x).nome)}</span><span>${pctVida(antes.get(x) ?? 0)} → ${pctVida(vida(x))}</span><i class="salto" style="--cor:var(--${assunto(x).materia});--de:${(antes.get(x) ?? 0) * 100}%;--ate:${vida(x) * 100}%"></i></li>`).join('')}</ul>
      ${resta ? `<p class="sec resta">${resta.novas ? `Ainda há ${plural(resta.novas, 'questão nova', 'questões novas')} ${sub ? 'neste subtema' : 'neste assunto'}.` : `Você já viu todas as ${resta.total}. Se continuar, elas se repetem.`}</p>` : ''}
      ${linhaSalvo()}<div class="linha">${mais ? `<button class="bt pri" id="outra">${resta.novas ? `Fazer mais ${mais}` : `Repetir ${mais}`}</button><a class="bt" href="#ala">Voltar à ala</a>` : '<a class="bt pri" href="#ala">Voltar à ala</a>'}${id ? `<a class="bt" href="#p-${id}">Ver ${esc(a.nome)}</a>` : `<button class="bt" id="outra">${refazer ? 'Refazer mais' : 'Outra ronda'}</button>`}</div></div></div>`;
    orgFim = organismo($('#orgfim', tela), foco, { vida: antes.get(foco) ?? 0, detalhe: 'cheio', interativo: true, reserva: a, aoVivo: true });
    setTimeout(() => orgFim?.definir({ vida: p.vida }), 350);
    $('#outra', tela)?.addEventListener('click', () => { lembrarNaEntrada(null); dispatchEvent(new HashChangeEvent('hashchange')); });
    $('h1', tela).focus({ preventScroll: true });
    scrollTo(0, 0);
  }
  async function sair() {
    if (sessao.itens.length && !acabou) {
      if (!await confirmar({ titulo: 'Sair do atendimento?', texto: 'O que você já respondeu fica salvo.', sim: 'Sair', nao: 'Continuar' })) return;
      gravar();
    } else if (!acabou) gravarAtendimento(null);
    location.hash = id ? `p-${id}` : 'ala';
  }

  const clique = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'sair') { sair().catch(() => avisar('Não foi possível salvar agora.')); return; }
    if (performance.now() < livre) return;
    if (b.id === 'mostrar') livre = performance.now() + CARENCIA;
    if (b.classList.contains('alt')) { escolher(feito, +b.dataset.k); marcar(); }
    else if (b.dataset.corte) { cortar(feito, +b.dataset.corte); marcar(); }
    else if (b.id === 'confirmar') confirmarResposta();
    else if (b.id === 'seguir') avancar();
    else if (b.id === 'chute') chutar(b);
    else if (b.id === 'flash') abrirFlash($('#flashcard', corpo), itens[sessao.itens.length - 1].questao, feito.p);
    else if (b.id === 'mostrar') {
      $('#resp', corpo).innerHTML = `<div class="ret"><div class="cartao">${esc(itens[sessao.itens.length].erro.verso || 'Sem resposta anotada.')}</div><div class="linha"><button class="bt pri" id="lembrei">Lembrei</button><button class="bt" id="esqueci">Esqueci</button></div></div>`;
      $('#lembrei', corpo).focus();
    } else if ((b.id === 'lembrei' || b.id === 'esqueci') && !respondeu) { registrar(b.id === 'lembrei'); avancar(); }
  };
  const tecla = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]')) return;
    const n = daTecla(e);
    const alts = $$('.alt', corpo);
    // As letras só valem com o foco na questão: quem dita por voz não responde sem querer.
    if (n >= 0 && !respondeu && alts[n] && corpo.contains(document.activeElement)) { (e.shiftKey ? cortar : escolher)(feito, +alts[n].dataset.k); marcar(); }
    else if (e.key === 'Enter' && $('#confirmar', corpo) && document.activeElement === $('.enun', corpo) && performance.now() >= livre) { e.preventDefault(); confirmarResposta(); }
    else if (e.key === 'Escape' && !acabou) sair();
  };
  function desmontar() {
    tela.removeEventListener('click', clique);
    document.removeEventListener('keydown', tecla);
    document.body.classList.remove('foco');
    org.destruir();
    orgFim?.destruir();
    orgFim = null;
  }
  tela.addEventListener('click', clique);
  document.addEventListener('keydown', tecla);
  try {
    salvarRascunho();
    adiantar(itens.map((i) => i.questao));
    adiantarEssencial(itens.map((i) => i.questao));
    perguntar();
  } catch (e) { desmontar(); throw e; }
  return desmontar;
}
