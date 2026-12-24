// Capa da prova, em três abas: modelos prontos, montar a própria e provas feitas.
// O mostrador em cima é sempre o da prova que o botão começa.
import { MATERIAS, COM_QUESTOES, ASSUNTOS } from '../assuntos.js';
import { base, organismo } from '../base.js';
import { MODELOS, total, doTema, disponiveis, validar, meusModelos, tempoPorExtenso } from '../modelos.js';
import { botaoExcluir, nomeDaProva } from '../registros.js';
import { $, $$, esc, ic, plural, quando, guarda, novoId, avisar, semMovimento, mostrador, acertarMostrador } from '../util.js';

const RITMOS = [[0, 'Sem limite'], [2, '2 min por questão'], [3, '3 min'], [4, '4 min']];
const FORMAS = { bio: 'bio-doencas', qui: 'qui-ligacoes', fis: 'fis-ondas', mat: 'mat-espacial' };

const faixa = (receita) => `<div class="mistura" role="img" aria-label="${COM_QUESTOES.filter((m) => receita[m]).map((m) => `${receita[m]} de ${MATERIAS[m]}`).join(', ')}">${COM_QUESTOES.filter((m) => receita[m]).map((m) => `<i class="m-${m}" style="flex:${receita[m]}"></i>`).join('')}</div>`;
const legenda = (receita) => `<ul class="legenda">${COM_QUESTOES.filter((m) => receita[m]).map((m) => `<li class="m-${m}"><b>${receita[m]}</b> ${MATERIAS[m]}</li>`).join('')}</ul>`;
// A volta inteira do mostrador é a prova: cada matéria toma a sua parte.
function arcosDe(receita) {
  const n = total(receita) || 1;
  let soma = 0;
  return COM_QUESTOES.map((m) => { const de = soma / n; soma += receita[m] || 0; return { cor: m, chave: m, de, ate: soma / n }; });
}
const horaCurta = (min) => (min ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}` : 'livre');
const resumo = (x) => `${plural(total(x.receita), 'questão', 'questões')}, ${tempoPorExtenso(x.min)}`;

const ABAS = { modelos: 'Modelos', montar: 'Montar', feitas: 'Feitas' };
let aba = 'modelos'; // a última aberta: quem volta de uma prova antiga cai na lista

let refazerCartoes = null; // da capa que está na tela: o Desfazer pode ter nascido em outra

/** `continuar`: prova começada em outro aparelho, { texto, fazer }. */
export function capa(tela, comecar, abrir, continuar) {
  const salvo = guarda.ler('montador') ?? {};
  const mont = {
    receita: Object.fromEntries(COM_QUESTOES.map((m) => [m, Math.max(0, Math.floor(Number(salvo.receita?.[m] ?? 5)) || 0)])),
    fora: new Set(Array.isArray(salvo.fora) ? salvo.fora : []),
    ritmo: RITMOS.some(([r]) => r === salvo.ritmo) ? salvo.ritmo : 3,
    aberta: null,
  };
  const modelos = () => [...MODELOS, ...meusModelos()];
  let escolhido = modelos().find((x) => x.id === guarda.ler('modelo')) ?? MODELOS[0];
  const feitas = base.dep.sessoes.filter((s) => s.tipo === 'prova').sort((a, b) => b.inicio - a.inicio);

  if (aba === 'feitas' && !feitas.length) aba = 'modelos';
  const abas = Object.entries(ABAS).filter(([k]) => k !== 'feitas' || feitas.length);

  tela.innerHTML = `<div class="abas-prova"><div class="tempo" role="group" aria-label="O que ver">${abas.map(([k, n]) => `<button type="button" data-aba="${k}" aria-pressed="${k === aba}">${n}</button>`).join('')}</div></div>
  <section class="capa" data-parte="modelos montar"><div id="ficha" aria-live="polite"></div>
    <div class="mesa" id="mesa" data-relogio>${mostrador(total(escolhido.receita), arcosDe(escolhido.receita))}<div class="quarteto">${COM_QUESTOES.map((m) => `<div class="org" data-m="${m}"></div>`).join('')}</div><span class="hora" aria-hidden="true"></span></div></section>
  <section class="faixa" data-parte="modelos"><h2 class="so-leitor">Modelos</h2><div class="modelos" id="modelos" role="group" aria-label="Modelos de prova"></div></section>
  <section class="faixa" data-parte="montar"><h2 class="so-leitor">Montar a minha</h2>
    <div class="montador"><div id="materias"></div><div class="fecho" id="fecho">
      <fieldset><legend>Tempo</legend><div class="tipos">${RITMOS.map(([r, x]) => `<label for="r-${r}"><input type="radio" id="r-${r}" name="ritmo" value="${r}" ${r === mont.ritmo ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div></fieldset>
      <form id="guardar"><label for="nome-modelo">Salvar como modelo<input id="nome-modelo" maxlength="40" placeholder="Física de segunda" autocomplete="off"></label><button class="bt">Salvar</button></form></div></div></section>
  ${feitas.length ? `<section class="faixa" data-parte="feitas"><div class="cab"><h1>Provas feitas</h1></div><div class="barras feitas">${feitas.slice(0, 20).map((s) => { const c = s.itens.filter((i) => i.ok).length; return `<div class="barra"><span><button type="button" class="abrir" data-prova="${esc(s.id)}">${esc(nomeDaProva(s))}</button><br><small>${quando(s.inicio)}</small></span><i><b style="width:${c / Math.max(1, s.itens.length) * 100}%"></b></i><span>${c} de ${s.itens.length}</span>${botaoExcluir('sessoes', s.id, nomeDaProva(s))}</div>`; }).join('')}</div></section>` : ''}`;
  const orgs = $$('.quarteto [data-m]', tela).map((c) => organismo(c, FORMAS[c.dataset.m], { vida: 1, detalhe: 'cheio', campo: false }));

  // ---------- modelo escolhido ----------
  function ficha() {
    const x = atual();
    $('#ficha', tela).innerHTML = `<h1>${esc(x.nome)}</h1><p style="margin:14px 0 24px"><span id="resumo-prova"></span>. <span class="sec">${esc(aba === 'montar' ? 'Escolha quantas de cada matéria e, se quiser, só alguns assuntos' : x.sobre ?? 'Modelo seu')}.</span></p><div id="legenda"></div>
      <div class="linha" style="margin-top:28px"><button class="bt pri" id="comecar">Começar a prova</button>${continuar ? `<button class="bt" id="continuar">${esc(continuar.texto)}</button>` : ''}</div><p class="sec pq" style="margin-top:16px">Sem calculadora. O gabarito só aparece no fim.</p>`;
    acertarFicha();
  }
  // Só valores: quem digita um número e toca em Começar em seguida não pode perder o toque.
  function acertarFicha() {
    const x = atual();
    const n = total(x.receita);
    $('#resumo-prova', tela).textContent = n ? resumo(x) : 'Nenhuma questão ainda';
    $('#legenda', tela).innerHTML = legenda(x.receita);
    $('#comecar', tela).disabled = !n;
    $$('.quarteto [data-m]', tela).forEach((c) => { c.style.opacity = x.receita[c.dataset.m] ? 1 : 0.18; });
    acertarMostrador($('.mostrador', tela), total(x.receita), arcosDe(x.receita));
    $('#mesa .hora', tela).textContent = horaCurta(x.min);
  }
  function cartoes() {
    $('#modelos', tela).innerHTML = modelos().map((x) => `<div class="modelo ${x.id === escolhido.id ? 'on' : ''}"><button type="button" data-modelo="${esc(x.id)}" aria-pressed="${x.id === escolhido.id}"><b>${esc(x.nome)}</b><span>${resumo(x)}</span>${faixa(x.receita)}</button>${x.meu ? `<button type="button" class="icb" data-tirar="${esc(x.id)}" aria-label="Excluir o modelo ${esc(x.nome)}" title="Excluir">${ic('lixo')}</button>` : ''}</div>`).join('');
  }
  function abrirAba(qual) {
    aba = qual;
    $$('[data-parte]', tela).forEach((s) => { s.hidden = !s.dataset.parte.split(' ').includes(aba); });
    $$('[data-aba]', tela).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.aba === aba)));
    $('.capa', tela).classList.toggle('montando', aba === 'montar');
    ficha();
  }
  function escolher(id) {
    escolhido = modelos().find((x) => x.id === id) ?? MODELOS[0];
    guarda.gravar('modelo', escolhido.id);
    ficha();
    cartoes();
  }

  // ---------- montador ----------
  const dentro = (m) => doTema(m).filter((a) => !mont.fora.has(a));
  const maximo = (m) => disponiveis(m, dentro(m));
  const assuntosEscolhidos = () => (mont.fora.size ? COM_QUESTOES.flatMap(dentro) : null);
  function montado(nome = 'Minha prova') {
    const n = total(mont.receita);
    return { id: 'montada', nome, receita: { ...mont.receita }, assuntos: assuntosEscolhidos(), min: mont.ritmo ? n * mont.ritmo : null };
  }
  const atual = () => (aba === 'montar' ? montado() : escolhido);
  function materias() {
    $('#materias', tela).innerHTML = COM_QUESTOES.map((m) => {
      const aberta = mont.aberta === m;
      return `<div class="materia m-${m}"><div class="materia-topo"><b>${MATERIAS[m]}</b>
        <button type="button" class="assuntos-bt" data-abrir="${m}" aria-expanded="${aberta}"></button>
        <div class="passo"><button type="button" data-soma="-1" data-m="${m}" aria-label="Menos uma de ${MATERIAS[m]}">${ic('menos')}</button><input id="n-${m}" data-n="${m}" type="number" inputmode="numeric" min="0" aria-label="Questões de ${MATERIAS[m]}"><button type="button" data-soma="1" data-m="${m}" aria-label="Mais uma de ${MATERIAS[m]}">${ic('mais')}</button></div></div>
        ${aberta ? `<div class="escolhas">${ASSUNTOS.filter((a) => a.materia === m).map((a) => `<label for="a-${a.id}"><input type="checkbox" id="a-${a.id}" data-assunto="${a.id}" ${mont.fora.has(a.id) ? '' : 'checked'}><span>${esc(a.nome)}<small>${disponiveis(m, [a.id])}</small></span></label>`).join('')}</div>` : ''}</div>`;
    }).join('');
    atualizar();
  }
  // Muda só valores, sem trocar elementos.
  function atualizar() {
    for (const m of COM_QUESTOES) {
      const max = maximo(m);
      const n = mont.receita[m] = Math.min(mont.receita[m], max);
      const de = dentro(m).length;
      const campo = $(`#n-${m}`, tela);
      campo.max = max;
      campo.value = n;
      $(`[data-soma="-1"][data-m="${m}"]`, tela).disabled = n <= 0;
      $(`[data-soma="1"][data-m="${m}"]`, tela).disabled = n >= max;
      $(`[data-abrir="${m}"]`, tela).textContent = de === doTema(m).length ? 'Todos os assuntos' : de ? plural(de, 'assunto', 'assuntos') : 'Nenhum assunto';
    }
    guarda.gravar('montador', { receita: mont.receita, fora: [...mont.fora], ritmo: mont.ritmo });
    $('#guardar button', tela).disabled = !total(mont.receita);
    if (aba === 'montar') acertarFicha();
  }
  const focar = (s) => $(s, tela)?.focus({ preventScroll: true });

  const clique = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (b.id === 'comecar') comecar(atual());
    else if (b.id === 'continuar') continuar.fazer();
    else if (d.aba) abrirAba(d.aba);
    else if (d.prova) { const s = base.dep.sessoes.find((x) => x.id === d.prova); if (s) abrir(structuredClone(s)); }
    else if (d.modelo) {
      escolher(d.modelo);
      focar(`[data-modelo="${CSS.escape(d.modelo)}"]`);
      scrollTo({ top: 0, behavior: semMovimento() ? 'auto' : 'smooth' });
    } else if (d.tirar) {
      const antes = base.dep.config.modelos;
      const x = antes.find((k) => String(k?.id) === d.tirar);
      base.dep.salvarConfig({ modelos: antes.filter((k) => k !== x) });
      escolher(escolhido.id);
      avisar('Modelo excluído', 8000, { rotulo: 'Desfazer', fn: () => { base.dep.salvarConfig({ modelos: [...(base.dep.config.modelos ?? []), x] }); refazerCartoes?.(); } });
    } else if (d.soma) {
      mont.receita[d.m] = Math.max(0, Math.min(maximo(d.m), mont.receita[d.m] + Number(d.soma)));
      atualizar();
      if (b.disabled) focar(`#n-${d.m}`);
    } else if (d.abrir) {
      mont.aberta = mont.aberta === d.abrir ? null : d.abrir;
      materias();
      focar(`[data-abrir="${d.abrir}"]`);
    }
  };
  const mudou = (e) => {
    const d = e.target.dataset;
    if (d.n) {
      mont.receita[d.n] = Math.max(0, Math.min(maximo(d.n), Math.floor(Number(e.target.value)) || 0));
      atualizar();
    } else if (d.assunto) {
      if (e.target.checked) mont.fora.delete(d.assunto); else mont.fora.add(d.assunto);
      atualizar();
    } else if (e.target.name === 'ritmo') {
      mont.ritmo = Number(e.target.value);
      atualizar();
    }
  };
  const guardar = (e) => {
    e.preventDefault();
    const nome = $('#nome-modelo', tela).value.trim();
    if (!nome) { focar('#nome-modelo'); return; }
    const x = validar({ ...montado(nome), id: novoId('m') });
    if (!x) return;
    base.dep.salvarConfig({ modelos: [...(base.dep.config.modelos ?? []), { id: x.id, nome: x.nome, receita: x.receita, assuntos: x.assuntos, min: x.min }] });
    $('#nome-modelo', tela).value = '';
    escolher(x.id);
    abrirAba('modelos');
    focar(`[data-modelo="${CSS.escape(x.id)}"]`);
    avisar(`Modelo salvo: ${x.nome}`);
  };
  tela.addEventListener('click', clique);
  tela.addEventListener('change', mudou);
  tela.addEventListener('submit', guardar);
  abrirAba(aba);
  cartoes();
  materias();
  refazerCartoes = cartoes;
  return () => {
    refazerCartoes = null;
    tela.removeEventListener('click', clique);
    tela.removeEventListener('change', mudou);
    tela.removeEventListener('submit', guardar);
    orgs.forEach((o) => o.destruir());
  };
}
