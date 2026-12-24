import { MATERIAS, COM_QUESTOES } from '../assuntos.js';
import { base, todos, assunto, atendivel, organismo, organismos } from '../base.js';
import { lerAtendimento, vigente, provaDaqui, emOutroAparelho, continuarAqui } from '../rascunhos.js';
import { estado, inicioDoEstudo, prioridade } from '../nucleo/memoria.js';
import { proximo } from '../nucleo/sessao.js';
import { FORMA, feitasHoje, meta, quantasRefazer, questoesDe, quandoVolta, semNoticia, voltando } from '../progresso.js';
import { $, $$, esc, ic, pct, pctVida, quando, plural, guarda, avisar, semMovimento, partido } from '../util.js';

export const NOME_ESTADO = { espera: 'Na espera', critico: 'Crítico', instavel: 'Instável', estavel: 'Estável', pleno: 'Pleno' };

// O atendimento deste aparelho que parou no meio.
const noMeio = () => { const r = lerAtendimento(); return vigente(r) && r.sessao.itens.length ? r : null; };

function destaque() {
  const quem = [...base.pacientes.values()].filter((p) => assunto(p.id) && atendivel(p.id));
  const [primeiroDaFila] = prioridade(quem);
  if (!primeiroDaFila) {
    const [primeiro, ...outros] = sugestoes();
    return {
      id: primeiro.id, vida: 1, titulo: 'A ala está esperando o primeiro paciente',
      texto: `Cada paciente é um assunto. Você responde, ele ganha cor e forma, e cada resposta fica salva. Comece por ${primeiro.nome}: são cinco questões.`,
      acoes: `<a class="bt pri" href="#visita-${primeiro.id}">Atender ${esc(primeiro.nome)}</a><a class="bt" href="#guia">Como funciona</a>`,
      depois: outros.length ? `<div class="linha">${outros.map((a) => `<a class="bt" href="#visita-${a.id}">${esc(a.nome)}</a>`).join('')}</div>` : '',
      ...semNoticia(),
    };
  }
  const meio = noMeio();
  const ronda = meio?.chave === 'ronda' ? `Continuar a ronda, ${meio.sessao.itens.length} de ${meio.itens.length}` : voltando() ? 'Fazer uma ronda curta' : 'Fazer a ronda';
  const p = proximo(quem, sugestoes().map((x) => x.id));
  if (!p) {
    const q = assunto(primeiroDaFila.id);
    return {
      id: q.id, titulo: 'A ala está em ordem',
      texto: `O próximo a pedir atenção é ${q.nome}, ${quandoVolta(primeiroDaFila)}.`,
      acoes: `<a class="bt pri" href="#ronda">${ic('ronda')}${ronda}</a><a class="bt" href="#p-${q.id}">Ver ${esc(q.nome)}</a>`,
    };
  }
  const a = assunto(p.id);
  const { n, c } = questoesDe(p);
  const [um, dois] = voltando() ? ['bt', 'bt pri'] : ['bt pri', 'bt'];
  const botoes = [`<a class="${um}" href="#visita-${a.id}">Atender</a>`, `<a class="${dois}" href="#ronda">${ic('ronda')}${ronda}</a>`];
  const acoes = (voltando() ? botoes.reverse() : botoes).join('');
  if (!p.admitido) return { id: a.id, titulo: `${a.nome} na sala de espera`, texto: 'Ainda não entrou na ala. São cinco questões.', acoes };
  return {
    id: a.id, titulo: `${a.nome} ${FORMA[estado(p.vida, true)]}`,
    dados: [[pctVida(p.vida), 'de vida'], [quando(p.ultima), 'último contato'], n ? [`${c} de ${n}`, n === 1 ? 'certa' : 'certas'] : null],
    acoes,
  };
}

function sugestoes() {
  const escolhidas = (Array.isArray(base.dep.config.sugestoes) ? base.dep.config.sugestoes : []).map(assunto).filter(Boolean);
  return escolhidas.length ? escolhidas : ['bio-genetica', 'fis-dinamica', 'qui-solucoes', 'mat-plana'].map(assunto);
}

const MISTOS = { ronda: 'a ronda', refazer: 'as pendentes' };
const nomeDoRascunho = (r) => (r.tipo === 'prova' ? (/prova/i.test(r.nome) ? r.nome : `a prova ${r.nome}`) : MISTOS[r.chave] ?? assunto(r.chave.split(/[~=]/)[0])?.nome); // depois do til vem o subtema; depois do igual, o tamanho da lista
const chamar = (x) => (x.vencida ? `Ver a correção de ${esc(x.nome)}` : `Continuar ${esc(nomeDoRascunho(x))}, ${x.feitas} de ${x.total}`);
// O que ficou pela metade, aqui ou em outro aparelho. No iPhone, "outro" é quase sempre este
// mesmo, antes de o Safari fechar. A ronda some daqui quando a capa já oferece continuá-la.
function aberto(acoes = '') {
  const r = noMeio();
  const daqui = r && !(r.chave === 'ronda' && acoes.includes('#ronda')) && nomeDoRascunho({ chave: r.chave });
  const link = daqui ? `<a class="bt" href="#${MISTOS[r.chave] ? r.chave : `visita-${esc(r.chave)}`}">Continuar ${esc(daqui)}, ${r.sessao.itens.length} de ${r.itens.length}</a>` : '';
  const prova = provaDaqui();
  const correndo = prova ? `<a class="bt" href="#prova">${chamar(prova)}</a>` : '';
  return correndo + link + emOutroAparelho().filter(nomeDoRascunho).slice(0, 2).map((x) => `<button type="button" class="bt" data-continuar="${esc(x.id)}">${chamar(x)}</button>`).join('');
}

const cartao = (a, p) => `<a class="pac m-${a.materia}" data-m="${a.materia}" data-e="${estado(p.vida, p.admitido)}" href="#p-${a.id}"><div class="org" data-org="${a.id}"></div><b>${esc(partido(a.nome))}</b>${p.admitido ? `<span class="est e-${estado(p.vida, true)}">${NOME_ESTADO[estado(p.vida, true)]}</span><i class="nivel"><i style="width:${pct(p.vida)}"></i></i>` : ''}</a>`;

const NOMES = { critico: ['crítico', 'críticos'], instavel: ['instável', 'instáveis'], estavel: ['estável', 'estáveis'], pleno: ['pleno', 'plenos'], espera: ['na espera', 'na espera'] };
// O dia numa linha: volume, listas de fora e o que ficou errado.
function dia() {
  // As do atendimento parado no meio já contam no dia; a vida e as pendentes mudam quando ele termina.
  const parado = noMeio();
  const n = feitasHoje() + (parado && parado.sessao.inicio >= inicioDoEstudo(Date.now()) ? parado.sessao.itens.filter((i) => i.q).length : 0);
  const m = meta();
  const r = quantasRefazer();
  return `<section class="faixa dia"><div class="volume"><p><b>${n}</b> ${n === 1 ? 'questão' : 'questões'} hoje, meta de ${m}</p><i><i style="width:${Math.min(100, n / m * 100)}%"></i></i></div><div class="linha"><a class="bt" href="#lista">${ic('mais')}Registrar uma lista</a>${r ? `<a class="bt" href="#refazer">${ic('ronda')}Refazer ${plural(r, 'pendente', 'pendentes')}</a>` : ''}</div></section>`;
}

let salaAberta = false; // a sala de espera abre só quando se quer ver: os mesmos assuntos estão no Mapa
let soEstado = ''; // estado escolhido na régua; dura enquanto se está na ala

// Quantos pacientes há em cada estado, numa linha só. Tocar num estado mostra só ele.
function pulso() {
  const n = { critico: 0, instavel: 0, estavel: 0, pleno: 0, espera: 0 };
  todos().forEach((a) => { const p = base.pacientes.get(a.id); if (p) n[estado(p.vida, p.admitido)] += 1; });
  if (n.espera === todos().length) return '';
  const ha = Object.entries(n).filter(([, q]) => q);
  return `<section class="faixa pulso"><div class="regua" aria-hidden="true">${ha.map(([k, q]) => `<i class="e-${k}" data-e="${k}" style="flex:${q}"></i>`).join('')}</div><div class="estados" role="group" aria-label="Filtrar por estado">${ha.map(([k, q]) => `<button type="button" class="e-${k}" data-estado="${k}" aria-pressed="false"><b>${q}</b> ${NOMES[k][q === 1 ? 0 : 1]}</button>`).join('')}</div><p class="sec pq">Crítico: vida abaixo de 40%. Instável: de 40 a 69%. Estável: de 70 a 89%. Pleno: 90% ou mais.</p></section>`;
}

export function ala(tela) {
  const d = destaque();
  const a = assunto(d.id);
  if (!tela.classList.contains('calmo')) soEstado = '';
  // Enquanto a conta não responde, a sala de espera listaria quem pode já estar na ala.
  if (base.dep.leitura === 'buscando' && semNoticia()) {
    tela.innerHTML = `<section class="leito m-${a.materia}"><div class="org" id="grande" data-vivo="${esc(d.id)}"></div><div><h1>${esc(d.titulo)}</h1><p class="sec">${esc(d.texto)}</p><div class="linha">${aberto()}</div></div></section>`;
    const unico = organismo($('#grande', tela), d.id, { vida: d.vida, detalhe: 'cheio', interativo: true });
    return () => unico.destruir();
  }
  tela.innerHTML = `
  <section class="leito m-${a.materia}">
    <div class="org" id="grande" data-vivo="${esc(d.id)}"></div>
    <div><h1>${esc(d.titulo)}</h1>${d.texto ? `<p class="sec">${esc(d.texto)}</p>` : ''}${d.dados ? `<dl class="dados">${d.dados.filter(Boolean).map(([v, r]) => `<div><dd>${esc(v)}</dd><dt>${esc(r)}</dt></div>`).join('')}</dl>` : ''}<div class="linha">${d.acoes}${aberto(d.acoes)}</div>${d.depois ?? ''}</div>
  </section>
  ${base.dep.sessoes.length || base.dep.erros.length || noMeio() ? dia() : ''}${pulso()}
  <section class="faixa" id="ala-dentro"><div class="cab"><h2 id="titulo-ala"></h2><div class="fichas" role="group" aria-label="Filtrar por matéria" id="filtro"></div></div>
    <div class="grade" id="internos"></div></section>
  <section class="faixa" id="sala"><div class="cab"><h2>Sala de espera</h2><button type="button" class="bt" id="abrir-sala"></button><a class="bt nu" href="#novo">${ic('mais')}Novo paciente</a></div>
    <div class="grade menor" id="espera"></div></section>`;
  $('.leito', tela).addEventListener('click', (e) => {
    const b = e.target.closest('[data-continuar]');
    if (!b) return;
    const rota = continuarAqui(b.dataset.continuar);
    if (rota) location.hash = rota; else avisar('Já foi encerrado em outro aparelho.');
  });
  const grande = organismo($('#grande', tela), d.id, { vida: d.vida, detalhe: 'cheio', interativo: true });
  const pares = todos().map((x) => [x, base.pacientes.get(x.id)]).filter(([, p]) => p);
  const presentes = Object.keys(MATERIAS).filter((m) => COM_QUESTOES.includes(m) || pares.some(([x]) => x.materia === m));
  const dentro = pares.filter(([, p]) => p.admitido).sort((x, y) => x[1].vida - y[1].vida);
  const fora = pares.filter(([, p]) => !p.admitido);
  const titulo = $('#titulo-ala', tela);
  let filtro = guarda.ler('filtro') ?? '';
  if (!presentes.includes(filtro)) filtro = '';
  if (![...dentro, ...fora].some(([, p]) => estado(p.vida, p.admitido) === soEstado)) soEstado = '';

  $('#filtro', tela).innerHTML = ['', ...presentes].map((m) => `<button type="button" data-m="${m}" class="${m ? `m-${m}` : ''}">${m ? '<i></i>' : ''}${m ? MATERIAS[m] : 'Todas'}</button>`).join('');
  $('#internos', tela).innerHTML = `${dentro.map(([x, p]) => cartao(x, p)).join('')}<p class="vazio"></p>`;
  $('#espera', tela).innerHTML = `${fora.map(([x, p]) => cartao(x, p)).join('')}<p class="vazio"></p>`;
  const cartoes = $$('.pac', tela);

  // Os mesmos cartões ficam na sala e andam até o lugar novo; nenhum organismo é refeito.
  function filtrar(mover = true) {
    const antes = new Map(mover && !semMovimento() ? cartoes.filter((c) => !c.hidden).map((c) => [c, c.getBoundingClientRect()]) : []);
    cartoes.forEach((c) => { c.hidden = Boolean((filtro && c.dataset.m !== filtro) || (soEstado && c.dataset.e !== soEstado)); });
    const n = $$('#internos .pac:not([hidden])', tela).length;
    $('#internos .vazio', tela).hidden = n > 0;
    $('#internos .vazio', tela).textContent = soEstado ? 'Ninguém aqui com essa escolha.' : 'Escolha alguém da sala de espera.';
    const naSala = $$('#espera .pac:not([hidden])', tela).length;
    const recolhe = dentro.length > 0 && naSala > 0 && soEstado !== 'espera';
    const abrir = $('#abrir-sala', tela);
    abrir.hidden = !recolhe;
    abrir.textContent = salaAberta ? 'Recolher' : `Ver ${naSala === 1 ? 'o que espera' : `os ${naSala}`}`;
    abrir.setAttribute('aria-expanded', String(salaAberta));
    $('#espera', tela).hidden = recolhe && !salaAberta;
    $('#espera .vazio', tela).textContent = filtro ? `Ninguém de ${MATERIAS[filtro]} na espera.` : 'Todos já estão na ala.';
    $('#espera .vazio', tela).hidden = $$('#espera .pac:not([hidden])', tela).length > 0;
    $('#sala', tela).hidden = Boolean(soEstado && soEstado !== 'espera');
    $('#internos', tela).hidden = soEstado === 'espera';
    $('#sala h2', tela).hidden = soEstado === 'espera';
    titulo.textContent = soEstado === 'espera' ? `${$$('#espera .pac:not([hidden])', tela).length} na espera` : soEstado ? `${n} ${NOMES[soEstado][n === 1 ? 0 : 1]}` : n ? `${plural(n, 'paciente', 'pacientes')} na ala` : filtro ? `Ninguém de ${MATERIAS[filtro]} na ala` : 'Ninguém na ala';
    $$('#filtro button', tela).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === filtro)));
    $$('[data-estado]', tela).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.estado === soEstado)));
    $$('.regua i', tela).forEach((i) => i.classList.toggle('fora', Boolean(soEstado) && i.dataset.e !== soEstado));
    if (!mover || semMovimento()) return;
    const cabe = (r) => r.bottom > 0 && r.top < innerHeight;
    cartoes.forEach((c) => {
      if (c.hidden) return;
      const r = c.getBoundingClientRect();
      const de = antes.get(c);
      if (!cabe(r) && !(de && cabe(de))) return;
      if (!de) c.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' });
      else if (de.x !== r.x || de.y !== r.y) c.animate([{ transform: `translate(${de.x - r.x}px,${de.y - r.y}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
    });
  }
  filtrar(false);
  const minis = [...organismos($('#internos', tela)), ...organismos($('#espera', tela))];

  $('#filtro', tela).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    filtro = b.dataset.m;
    guarda.gravar('filtro', filtro);
    filtrar();
  });
  $('#abrir-sala', tela).addEventListener('click', () => { salaAberta = !salaAberta; filtrar(false); });
  $('.estados', tela)?.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    soEstado = soEstado === b.dataset.estado ? '' : b.dataset.estado;
    filtrar();
    if (titulo.getBoundingClientRect().top > innerHeight * 0.6) $('.pulso', tela).scrollIntoView({ block: 'start', behavior: semMovimento() ? 'auto' : 'smooth' });
  });
  return () => { grande.destruir(); minis.forEach((m) => m.destruir()); };
}
