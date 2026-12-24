import { base, assunto, conteudo, recalcular } from './base.js';
import { ligarExclusao } from './registros.js';
import { ligarFila } from './flashcard.js';
import { porEmDia, lerAtendimento, vigente, encerrarAtendimento, emOutroAparelho } from './rascunhos.js';
import { abrir } from './nucleo/dados.js';
import { ala } from './telas/ala.js';
import { paciente } from './telas/paciente.js';
import { atendimento, refazerErradas, treino, listaDoAssunto } from './telas/atendimento.js';
import { prova } from './telas/prova.js';
import { mapa, situacao } from './telas/mapa.js';
import { registrar, novo } from './telas/registrar.js';
import { lista } from './telas/lista.js';
import { guia } from './telas/guia.js';
import { acertarSalvo, feitasHoje, meta } from './progresso.js';
import { $, $$, ic, avisar, semTela, semMovimento, trocarTela, cancelarTroca, emTroca, inicioDoDia, daEntrada, lembrarNaEntrada } from './util.js';

const tela = $('#tela');
const ROTAS = [
  [/^p-(.+)$/, paciente, 'ala'],
  [/^visita-([^~]+)~(\d+)$/, treino],
  [/^visita-([^=]+)=(\d+)$/, listaDoAssunto],
  [/^visita-(.+)$/, atendimento],
  [/^ronda$/, atendimento],
  [/^refazer$/, refazerErradas],
  [/^prova$/, prova, 'prova'],
  [/^(?:mapa|panorama)(?:-(.+))?$/, mapa, 'mapa'],
  [/^registrar(?:-(.+))?$/, registrar, 'registrar'],
  [/^lista(?:-(.+))?$/, lista, 'registrar'],
  [/^novo$/, novo, 'ala'],
  [/^guia(?:-(.+))?$/, guia, 'guia'],
];
const MENU = { ala: 'Ala', prova: 'Prova', mapa: 'Mapa', registrar: 'Registrar erro' };
// Telas que mostram dados e podem ser refeitas quando chega algo de outro aparelho.
const VIVAS = [ala, paciente, mapa];

let desmontar;
let atual;
let faltando = null;
let assinatura;
let onde = null; // rota que está na tela
let tocado = null; // organismo do último cartão tocado
const alturas = new Map(); // onde a pessoa estava na Ala e no Mapa antes de abrir um paciente

// O que a página de um paciente mostra; se não mudou, refazer só atrapalharia o laboratório em uso.
function resumo(id) {
  const p = base.pacientes.get(id);
  return JSON.stringify([inicioDoDia(Date.now()), p?.ultima, p?.respondidas, p?.acertos, base.dep.erros.filter((e) => e.a === id)]);
}
function naoAchado() {
  tela.innerHTML = '<div class="faixa"><h1>Este paciente não está aqui</h1><p class="sec" style="margin:14px 0 24px">Ele foi removido, ou foi criado em outro aparelho e ainda não chegou neste.</p><a class="bt pri" href="#ala">Voltar à ala</a></div>';
}

// ---------- menu ----------
$('#nav').innerHTML = `<i class="cursor" aria-hidden="true"></i>${Object.entries(MENU).map(([k, n]) => `<a href="#${k}" data-secao="${k}">${ic(k)}${k === 'registrar' ? '<span>Registrar</span>' : n}</a>`).join('')}`;
function cursor() {
  const a = $('#nav [aria-current]');
  $('#nav').classList.toggle('sem', !a);
  if (!a?.offsetWidth) return;
  $('#nav').style.setProperty('--x', `${a.offsetLeft}px`);
  $('#nav').style.setProperty('--l', `${a.offsetWidth}px`);
}
function marcarMenu(secao) {
  $$('#nav a').forEach((a) => { if (a.dataset.secao === secao) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('.ajuda').toggleAttribute('aria-current', secao === 'guia');
  cursor();
}
new ResizeObserver(cursor).observe($('#nav'));
// Tocar na aba em que já se está volta ao topo.
$('#nav').addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (a && a.getAttribute('href') === location.hash) scrollTo({ top: 0, behavior: semMovimento() ? 'auto' : 'smooth' });
});

// ---------- toque duplo ----------
// Excluído um item, o de baixo sobe e o segundo toque, no mesmo ponto, levaria ele junto; o
// Desfazer só traria o último. Fica antes de quem exclui: na captura, nada passa adiante.
let tirou = { t: -Infinity };
document.addEventListener('click', (e) => {
  if (!e.detail || !e.target.closest('[data-excluir],[data-arq],[data-tirar]')) return;
  const antes = tirou;
  tirou = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  if (e.timeStamp - antes.t < 500 && Math.hypot(e.clientX - antes.x, e.clientY - antes.y) < 30) e.stopPropagation();
}, true);

// ---------- teclado ----------
// Enter segurado não aperta o botão que acabou de aparecer sob o foco.
let apertado = null;
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (!e.repeat) apertado = e.target;
  else if (e.target !== apertado) e.preventDefault();
}, true);
$('.pular').addEventListener('click', (e) => {
  e.preventDefault(); // o endereço é a rota: seguir o link trocaria de tela
  const alvo = $('.enun', tela) ?? $('h1', tela) ?? tela;
  alvo.tabIndex = -1;
  alvo.focus();
});

// ---------- rotas ----------
function rota() {
  let h = '';
  try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* endereço malformado: fica na ala */ }
  const [padrao, montarTela, secao] = ROTAS.find(([r]) => r.test(h)) ?? [null, ala, 'ala'];
  // No Mapa o que vem depois do hífen é a aba, não um paciente.
  const [, id, parte] = montarTela === mapa ? [h, undefined, padrao.exec(h)[1]] : padrao?.exec(h) ?? [];
  return { h, montarTela, secao, id, parte, fundo: [atendimento, refazerErradas, treino, listaDoAssunto].includes(montarTela) ? 2 : montarTela === paciente || montarTela === novo ? 1 : 0 };
}
function direcao(de, para) {
  if (!de || de.fundo !== para.fundo) return !de || para.fundo > de.fundo ? 'fundo' : 'volta';
  const secoes = Object.keys(MENU);
  const d = secoes.indexOf(para.secao) - secoes.indexOf(de.secao);
  return d > 0 ? 'frente' : d < 0 ? 'tras' : 'fundo';
}
// Recarregar ou voltar a um atendimento terminado abriria outro, que ninguém pediu.
function pularTerminado() { if (daEntrada().fim) lembrarNaEntrada(null, '#ala'); }
// O desenho deste paciente que está à vista agora.
function desenhoDe(id) {
  if (!id) return null;
  const nome = CSS.escape(id);
  const vistos = $$(`[data-org="${nome}"],[data-vivo="${nome}"]`, tela).filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 60 && r.top < innerHeight - 20; });
  return vistos.includes(tocado) ? tocado : vistos[0] ?? null;
}

function ir() {
  pularTerminado();
  const de = onde;
  const para = rota();
  // Mesmo endereço numa tela de dados: algo mudou nela, não é uma ida a outro lugar.
  if (de?.h === para.h && VIVAS.includes(atual)) { refazer(); return; }
  // Trocar de aba no Mapa e no guia é imediato, e o foco fica na aba.
  if (de?.montarTela === para.montarTela && [mapa, guia].includes(para.montarTela)) { navegar(); $(`#tela a[href="#${CSS.escape(para.h)}"]`)?.focus({ preventScroll: true }); return; }
  const id = para.id ?? de?.id;
  trocarTela(() => navegar(), { tipo: direcao(de, para), antes: desenhoDe(id), depois: () => desenhoDe(id), esperar: conteudo });
}

function navegar({ manter = false } = {}) {
  $$('dialog[open]').forEach((d) => d.close('nao'));
  const de = onde;
  const { montarTela, secao, id, parte } = onde = rota();
  const pelaTroca = document.activeElement?.id === 'troca';
  if (!manter && de && (de.montarTela === ala || de.montarTela === mapa)) { alturas.clear(); alturas.set(de.montarTela, scrollY); }
  // Do paciente para a lista de onde ele saiu: volta ao mesmo ponto.
  const volta = !manter && de?.montarTela === paciente && alturas.has(montarTela);
  desmontar?.();
  desmontar = undefined;
  faltando = id?.startsWith('meu-') && !assunto(id) ? id : null;
  atual = faltando ? naoAchado : montarTela;
  recalcular();
  assinatura = atual === paciente ? resumo(id) : null;
  marcarMenu(secao);
  tela.classList.toggle('calmo', manter || volta);
  try { desmontar = atual(tela, id, parte); } catch (e) { console.error(e); semTela(tela); }
  if (manter) return;
  scrollTo(0, volta ? alturas.get(montarTela) : 0);
  const cartao = volta && $(`a[href="#${CSS.escape(de.h)}"]`, tela);
  (cartao || (pelaTroca && $('#troca', tela)) || tela).focus({ preventScroll: true });
}

// ---------- refazer sem sair do lugar ----------
const podeRefazer = () => VIVAS.includes(atual) || atual === registrar || atual === lista || (atual === prova && $('.capa', tela));
function lembrarFoco() {
  const e = document.activeElement;
  if (!e || e === tela || !tela.contains(e)) return () => {};
  const sel = e.id ? `#${CSS.escape(e.id)}` : e.tagName.toLowerCase() + [...e.attributes].filter((a) => a.name === 'href' || a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  const escrita = e.matches('textarea,input:not([type]),input[type=text]') ? [e.value, e.selectionStart, e.selectionEnd] : null;
  // O item excluído ou arquivado some: o foco fica no que tomou o lugar dele.
  const tipo = ['data-excluir', 'data-arq'].find((a) => e.hasAttribute(a));
  const lugar = tipo ? $$(`[${tipo}]`, tela).indexOf(e) : -1;
  return () => {
    const n = $(sel, tela) ?? (tipo ? $$(`[${tipo}]`, tela).slice(0, lugar + 1).at(-1) : null);
    if (!n) { if (!tela.contains(document.activeElement)) tela.focus({ preventScroll: true }); return; }
    if (n === document.activeElement) return;
    if (escrita) { n.value = escrita[0]; n.setSelectionRange(escrita[1], escrita[2]); }
    n.focus({ preventScroll: true });
  };
}
function refazer() {
  // No meio de um atendimento ou de uma prova, refazer tiraria a pessoa da questão.
  if (!podeRefazer()) { recalcular(); return; }
  cancelarTroca();
  const y = scrollY;
  const foco = lembrarFoco();
  const h = location.hash;
  // Parte do conteúdo entra logo depois; sem segurar a altura, a página subiria.
  tela.style.minHeight = `${tela.offsetHeight}px`;
  navegar({ manter: true });
  scrollTo(0, y);
  foco();
  conteudo().catch(() => {}).then(() => {
    if (location.hash === h) { scrollTo(0, y); foco(); }
    requestAnimationFrame(() => { tela.style.minHeight = ''; });
  });
}

// Refazer a tela com o dedo num botão engoliria o toque.
let apertando = false;
for (const e of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(e, () => { apertando = e === 'pointerdown'; }, true);
addEventListener('blur', () => { apertando = false; }); // só o da janela: o de um botão não sobe até aqui

let espera;
function chegou() {
  recalcular();
  if (faltando) { if (assunto(faltando)) navegar(); return; }
  if (atual === lista) $('#hoje', tela).textContent = `${feitasHoje()} de ${meta()}`;
  if (atual === registrar || atual === lista || !podeRefazer()) return;
  if (atual === paciente && assinatura === resumo(location.hash.slice(3))) return;
  clearTimeout(espera);
  espera = setTimeout(() => { if (emTroca() || apertando) chegou(); else if (atual !== registrar && atual !== lista && podeRefazer()) refazer(); }, 60);
}

// O Safari roda os módulos sem esperar as folhas de estilo; sem elas, cor e medida saem erradas.
// A página também só aparece depois delas, então esperar aqui não atrasa nada.
const comEstilo = () => new Promise((ok) => {
  const ver = () => {
    if (document.readyState !== 'complete' && !getComputedStyle(document.documentElement).getPropertyValue('--bio')) return;
    document.removeEventListener('load', ver, true);
    ok();
  };
  document.addEventListener('load', ver, true); // cada folha que chega
  addEventListener('load', ver, { once: true }); // e a página inteira, se alguma faltar
  ver();
});

try {
  base.dep = await abrir();
  await comEstilo();
  base.dep.ao('mudou', chegou);
  let { leitura } = base.dep;
  base.dep.ao('modo', () => {
    const el = $('#situacao');
    if (el) el.textContent = situacao();
    $$('.salvo').forEach(acertarSalvo);
    // A primeira resposta da conta muda o que uma ala vazia quer dizer.
    if (leitura === base.dep.leitura) return;
    leitura = base.dep.leitura;
    if (!base.dep.sessoes.length && !base.dep.erros.length) chegou();
  });
  // O botão de continuar aparece assim que a conta diz o que ficou aberto em outro aparelho.
  const idsDeFora = () => emOutroAparelho().map((r) => r.id).join();
  let deFora = idsDeFora();
  const verDeFora = () => {
    const ids = idsDeFora();
    if (ids === deFora) return;
    deFora = ids;
    if (atual === ala || (atual === prova && $('.capa', tela))) chegou();
  };
  base.dep.ao('rascunho', verDeFora);
  base.dep.ao('modo', verDeFora);
  conteudo().then(verDeFora, () => {}); // só com as questões se sabe quais provas dá para continuar
  ligarExclusao(refazer);
  ligarFila();
  history.scrollRestoration = 'manual';
  tela.addEventListener('click', (e) => { tocado = e.target.closest('a')?.querySelector('[data-org]') ?? null; }, true);
  addEventListener('hashchange', ir);
  // A memória cai com o tempo: ao voltar para a aba depois de um intervalo, refaz as contas.
  let saiu = Date.now();
  document.addEventListener('visibilitychange', () => { if (document.hidden) saiu = Date.now(); else if (Date.now() - saiu > 6e5) chegou(); });
  // Antes do primeiro desenho: um atendimento abandonado já conta quando a ala aparece.
  const largado = lerAtendimento();
  if (largado && !vigente(largado)) encerrarAtendimento();
  pularTerminado();
  navegar();
  requestAnimationFrame(() => requestAnimationFrame(() => $('#nav').classList.add('pronto')));
  porEmDia().then((entregou) => {
    if (!entregou) return;
    avisar('O tempo da prova acabou. Ela foi entregue com o que você respondeu.', 7000);
    chegou();
  }).catch(() => { /* sem conteúdo agora: cada tela avisa e tenta de novo */ });
} catch (e) {
  console.error(e);
  tela.innerHTML = '<div class="faixa"><h1>O Plantão não abriu</h1><p class="sec" style="margin-top:14px">Recarregue a página. Seus registros continuam salvos.</p></div>';
}
