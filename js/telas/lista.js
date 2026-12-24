// Questões feitas fora do Plantão: entram no volume do dia e mexem no paciente.
import { base, todos, assunto, organismo, recalcular, avisarSemCopia } from '../base.js';
import { listasRecentes, linhas } from '../registros.js';
import { feitasHoje, meta, comoEsta, registrado } from '../progresso.js';
import { opcoes, abasDeRegistro, levarAssunto } from './registrar.js';
import { $, esc, novoId, guarda, avisar } from '../util.js';

const MAXIMO = 200;

export function lista(tela, id) {
  const r = guarda.ler('lista') ?? {};
  const sel = assunto(id)?.id ?? assunto(r.a)?.id ?? todos()[0].id;
  tela.innerHTML = `<section class="faixa registro" id="reg"><div class="reg-cab"><h1>Registrar uma lista</h1><p class="sec" style="margin-top:14px">Questões que você fez em outro lugar. Elas contam no seu dia e o paciente reage ao resultado.</p>${abasDeRegistro('lista')}</div>
    <div class="ao-lado"><div class="org" id="org"></div><p><b id="quem"></b><span id="como" aria-live="polite"></span></p></div>
    <form class="form bloco-notas" id="f"><label class="larg" for="l-a">Assunto<select id="l-a" name="a">${opcoes(sel)}</select></label>
    <div class="larg trio"><label for="l-n">Feitas<input id="l-n" name="n" type="number" inputmode="numeric" min="1" max="${MAXIMO}" required value="${esc(r.n)}"></label>
    <label for="l-c">Certas<input id="l-c" name="c" type="number" inputmode="numeric" min="0" max="${MAXIMO}" required value="${esc(r.c)}"></label>
    <label for="l-m">Minutos<input id="l-m" name="min" type="number" inputmode="numeric" min="1" max="600" value="${esc(r.min)}"></label></div>
    <label class="larg" for="f-o">De onde veio (opcional)<input id="f-o" name="origem" maxlength="80" placeholder="Ferretto, lista de Óptica" value="${esc(r.origem)}"></label>
    <p class="larg queixa" id="falha" role="alert" hidden></p>
    <div class="linha larg"><button class="bt pri">Registrar</button></div></form></section>
    <section class="faixa meta"><p><b id="hoje"></b><span class="sec">hoje</span></p><label for="l-meta">Meta por dia<input id="l-meta" type="number" inputmode="numeric" min="1" max="500" value="${meta()}"></label></section>
    <section class="faixa" id="ultimos"></section>`;
  const f = $('#f', tela);
  const org = organismo($('#org', tela), sel, { detalhe: 'cheio' });
  const ultimos = () => { const l = listasRecentes(5); $('#ultimos', tela).innerHTML = l.length ? `<div class="cab"><h2>Últimas listas</h2></div>${linhas(l)}` : ''; $('#hoje', tela).textContent = `${feitasHoje()} de ${meta()}`; };
  function acompanhar(antes) {
    const aid = f.elements.a.value;
    const p = base.pacientes.get(aid);
    levarAssunto(tela, aid);
    $('#reg', tela).style.setProperty('--cor', `var(--${assunto(aid)?.materia ?? 'tinta'})`);
    $('#org', tela).dataset.vivo = aid;
    $('#quem', tela).textContent = assunto(aid)?.nome ?? '';
    $('#como', tela).textContent = comoEsta(p, antes);
  }
  ultimos();
  acompanhar();
  const ler = () => Object.fromEntries(new FormData(f));
  const reclamar = (t, campo) => { $('#falha', tela).textContent = t; $('#falha', tela).hidden = !t; if (t) f.elements[campo].focus(); };
  f.addEventListener('input', () => { guarda.gravar('lista', ler()); reclamar(''); });
  f.elements.a.addEventListener('change', () => { org.definir({ id: f.elements.a.value }); acompanhar(); });
  $('#l-meta', tela).addEventListener('change', (e) => {
    const m = Math.round(Number(e.target.value));
    if (m > 0 && m <= 500) base.dep.salvarConfig({ meta: m });
    e.target.value = meta();
    ultimos();
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = ler();
    const n = Math.round(Number(d.n));
    const c = Math.round(Number(d.c));
    if (!(n >= 1 && n <= MAXIMO)) { reclamar(`Informe de 1 a ${MAXIMO} questões.`, 'n'); return; }
    if (!(c >= 0 && c <= n) || d.c === '') { reclamar('As certas não podem passar das feitas.', 'c'); return; }
    const ms = Number(d.min) > 0 ? Number(d.min) * 6e4 / n : 0;
    const agora = Date.now();
    const antes = base.pacientes.get(d.a);
    base.dep.salvarSessao({ id: novoId('l'), tipo: 'lista', origem: d.origem.trim(), inicio: agora, fim: agora, itens: Array.from({ length: n }, (_, i) => ({ q: null, e: null, a: d.a, ok: i < c, ms })) });
    guarda.gravar('lista', { a: d.a, origem: d.origem });
    for (const k of ['n', 'c', 'min']) f.elements[k].value = '';
    recalcular();
    ultimos();
    $('#ultimos li', tela)?.classList.add('novo');
    acompanhar(antes?.admitido ? antes.vida : null);
    org.definir({});
    org.pulsar(c / n >= 0.6 ? 'certo' : 'errado');
    if (!avisarSemCopia()) avisar(registrado(d.a, antes?.admitido ? antes.vida : null), 4000);
  });
  return () => org.destruir();
}
