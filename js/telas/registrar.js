import { MATERIAS } from '../assuntos.js';
import { base, todos, assunto, organismo, recalcular, avisarSemCopia } from '../base.js';
import { errosRecentes, linhas } from '../registros.js';
import { comoEsta, registrado } from '../progresso.js';
import { TIPOS_ERRO } from './paciente.js';
import { $, $$, esc, ic, novoId, guarda, avisar } from '../util.js';

export const opcoes = (sel) => Object.entries(MATERIAS).map(([m, n]) => {
  const l = todos().filter((a) => a.materia === m);
  return l.length ? `<optgroup label="${n}">${l.map((a) => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}</optgroup>` : '';
}).join('');

// As duas abas falam do mesmo assunto: trocar de uma para a outra não o perde. O endereço
// acompanha a escolha, senão excluir um registro ou recarregar voltaria ao assunto de antes.
export function levarAssunto(tela, id) {
  $$('.duplo a', tela).forEach((a) => { a.href = `#${a.dataset.aba}-${id}`; });
  const aba = location.hash.match(/^#(registrar|lista)-/)?.[1];
  if (aba && location.hash !== `#${aba}-${id}`) try { history.replaceState(null, '', `#${aba}-${id}`); } catch { /* moldura que não deixa mudar o endereço */ }
}
export const abasDeRegistro = (qual) => `<div class="tempo duplo">${[['registrar', 'Um erro'], ['lista', 'Uma lista']].map(([k, n]) => `<a href="#${k}" data-aba="${k}" ${k === qual ? 'aria-current="true"' : ''}>${n}</a>`).join('')}</div>`;

export function registrar(tela, id) {
  const r = guarda.ler('erro') ?? {};
  const sel = assunto(id)?.id ?? assunto(r.a)?.id ?? todos()[0].id;
  tela.innerHTML = `<section class="faixa registro" id="reg"><div class="reg-cab"><h1>Registrar um erro</h1><p class="sec" style="margin-top:14px">De qualquer prova ou lista. O paciente sente na hora, e o erro volta para você nas visitas dele.</p>${abasDeRegistro('registrar')}</div>
    <div class="ao-lado"><div class="org" id="org"></div><p><b id="quem"></b><span id="como" aria-live="polite"></span></p></div>
    <form class="form bloco-notas" id="f"><label class="larg" for="f-a">Assunto<select id="f-a" name="a">${opcoes(sel)}</select></label>
    <fieldset class="larg"><legend>O que aconteceu</legend><div class="tipos">${Object.entries(TIPOS_ERRO).map(([k, v], i) => `<label for="f-t-${k}"><input type="radio" id="f-t-${k}" name="tipo" value="${k}" ${k === r.tipo || (!TIPOS_ERRO[r.tipo] && !i) ? 'checked' : ''}><span>${ic(k)}${v}</span></label>`).join('')}</div></fieldset>
    <label class="larg" for="f-f">O que a questão cobrou<textarea id="f-f" name="frente" required maxlength="1500">${esc(r.frente)}</textarea></label>
    <label class="larg" for="f-v">O que você deveria ter percebido<textarea id="f-v" name="verso" maxlength="1500">${esc(r.verso)}</textarea></label>
    <label class="larg" for="f-o">De onde veio (opcional)<input id="f-o" name="origem" maxlength="80" placeholder="Fuvest 2025, questão 32" value="${esc(r.origem)}"></label>
    <div class="linha larg"><button class="bt pri">Registrar</button><a class="bt nu" href="#novo">${ic('mais')}Outro assunto</a></div></form></section><section class="faixa" id="ultimos"></section>`;
  const ultimos = () => { const l = errosRecentes(5); $('#ultimos', tela).innerHTML = l.length ? `<div class="cab"><h2>Últimos erros</h2></div>${linhas(l)}` : ''; };
  ultimos();
  const f = $('#f', tela);
  const org = organismo($('#org', tela), sel, { detalhe: 'cheio' });
  const pintar = () => $('#reg', tela).style.setProperty('--cor', `var(--${assunto(f.elements.a.value)?.materia ?? 'tinta'})`);
  // Quem está ao lado do bloco; depois de registrar, mostra de quanto para quanto ele foi.
  function acompanhar(antes) {
    const id = f.elements.a.value;
    const p = base.pacientes.get(id);
    levarAssunto(tela, id);
    $('#org', tela).dataset.vivo = id;
    $('#quem', tela).textContent = assunto(id)?.nome ?? '';
    $('#como', tela).textContent = comoEsta(p, antes);
  }
  acompanhar();
  pintar();
  const ler = () => Object.fromEntries(new FormData(f));
  f.addEventListener('input', () => guarda.gravar('erro', ler()));
  f.elements.a.addEventListener('change', () => { org.definir({ id: f.elements.a.value }); pintar(); acompanhar(); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = ler();
    if (!d.frente.trim()) { avisar('Escreva o que a questão cobrou.'); f.elements.frente.focus(); return; }
    const botao = $('.pri', f);
    botao.disabled = true;
    try {
      await base.dep.salvarErro({ id: novoId('e'), a: d.a, ts: Date.now(), tipo: d.tipo, frente: d.frente.trim(), verso: d.verso.trim(), origem: d.origem.trim(), arquivado: false });
      guarda.gravar('erro', { a: d.a, tipo: d.tipo, origem: d.origem });
      f.elements.frente.value = '';
      f.elements.verso.value = '';
      const p0 = base.pacientes.get(d.a);
      const antes = p0?.admitido ? p0.vida : null;
      recalcular();
      ultimos();
      $('#ultimos li', tela)?.classList.add('novo');
      acompanhar(antes);
      org.definir({});
      org.pulsar('errado');
      if (!avisarSemCopia()) avisar(registrado(d.a, antes), 4000);
      f.elements.frente.focus();
    } catch { avisar('Não foi possível salvar. O texto continua aqui.'); }
    botao.disabled = false;
  });
  return () => org.destruir();
}

export function novo(tela) {
  const semente = novoId('meu');
  tela.innerHTML = `<section class="faixa"><div style="max-width:680px"><a class="voltar" href="#ala">${ic('voltar')}Ala</a><h1>Novo paciente</h1><p class="sec" style="margin:14px 0 30px">Para um assunto que o Plantão ainda não tem. Ele ganha uma forma só dele e é atendido com os erros que você registrar.</p>
    <form class="form" id="f"><label for="n-n">Nome do assunto<input id="n-n" name="nome" required maxlength="40" autocomplete="off"></label>
    <label for="n-m">Matéria<select id="n-m" name="materia">${Object.entries(MATERIAS).map(([k, v]) => `<option value="${k}" ${k === 'hum' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <div class="linha larg"><button class="bt pri">Criar</button></div></form></div></section>`;
  $('#f', tela).addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (!d.nome.trim()) { avisar('Escreva o nome do assunto.'); e.target.elements.nome.focus(); return; }
    await base.dep.salvarProprio({ id: semente, nome: d.nome.trim(), materia: d.materia, ts: Date.now() });
    location.hash = `p-${semente}`;
  });
}
