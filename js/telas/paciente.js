import { MATERIAS, NO_ENEM } from '../assuntos.js';
import { base, todos, assunto, atendivel, conteudo } from '../base.js';
import { prancha } from '../prancha.js';
import { estado, curva, historico } from '../nucleo/memoria.js';
import { botaoExcluir, avisarComVolta } from '../registros.js';
import { acervo, lamina, partida, questoesDe, quandoVolta, sequencia } from '../progresso.js';
import { LABS } from '../labs/index.js';
import { NOME_ESTADO } from './ala.js';
import { tamanhos } from './atendimento.js';
import { $, $$, esc, ic, pct, pctVida, quando, plural, confirmar, avisar, DIA, dataCurta } from '../util.js';

export const TIPOS_ERRO = { conteudo: 'Não sabia o conteúdo', interpretacao: 'Interpretei errado', conta: 'Conta ou atenção', tempo: 'Faltou tempo', duvida: 'Fiquei entre duas' };

function trocar(id) {
  return `<label class="trocar" for="troca"><span>Trocar de assunto</span><select id="troca">${Object.entries(MATERIAS).map(([m, n]) => { const l = todos().filter((a) => a.materia === m); return l.length ? `<optgroup label="${n}">${l.map((a) => `<option value="${esc(a.id)}" ${a.id === id ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>`;
}

// De onde vem a vida: acerto recente vezes memória, e as últimas respostas.
function origemDaVida(p, id) {
  const s = sequencia(id);
  const dez = s.slice(-10);
  const antes = s.slice(-20, -10);
  const certas = (l) => l.filter(Boolean).length;
  const barra = (n, v) => `<div class="barra"><span>${n}</span><i><b style="width:${pct(v)}"></b></i><span>${pctVida(v)}</span></div>`;
  return `<div class="origem"><div><div class="barras">${barra('Acerto recente', p.dominio)}${barra('Memória hoje', p.retencao)}${barra('Vida', p.vida)}</div><p class="sec pq">Memória é quanto o assunto ainda está fresco hoje. A vida é acerto vezes memória: acertar aumenta, errar diminui.</p></div>
    ${dez.length ? `<div><div class="serie" role="img" aria-label="${dez.map((ok) => (ok ? 'certa' : 'errada')).join(', ')}">${dez.map((ok) => `<i class="${ok ? 'ok' : ''}"></i>`).join('')}</div><p class="sec pq">${dez.length === 1 ? `Última resposta no Plantão: ${dez[0] ? 'certa' : 'errada'}.` : `Últimas ${dez.length} no Plantão: ${plural(certas(dez), 'certa', 'certas')}.`}${antes.length === 10 ? ` Nas 10 anteriores: ${certas(antes)}.` : ''}</p></div>` : ''}</div>`;
}

// Quem é atendido só com os erros registrados tem cartões revistos, e nenhuma questão.
function contagem(p) {
  const { n, c } = questoesDe(p);
  if (n) return `${plural(n, 'questão respondida', 'questões respondidas')}, ${plural(c, 'certa', 'certas')}`;
  return p.respondidas ? `${plural(p.respondidas, 'cartão de erro revisto', 'cartões de erro revistos')}, ${plural(p.acertos, 'lembrado', 'lembrados')}` : 'Nenhuma questão respondida ainda';
}

function desenharCurva(caixa, p, id) {
  const agora = Date.now();
  const W = caixa.clientWidth;
  const H = caixa.clientHeight;
  if (!W) return;
  const frente = 21;
  const antes = historico({ sessoes: base.dep.sessoes, erros: base.dep.erros, assuntos: todos() }, id, agora, 90);
  const t0 = Math.max(Math.min(antes[0]?.t ?? agora, agora - 3 * DIA), agora - 60 * DIA);
  const t1 = agora + frente * DIA;
  const base0 = H - 26;
  const x = (t) => 4 + (t - t0) / (t1 - t0) * (W - 8);
  const y = (v) => 12 + (1 - v) * (base0 - 12);
  const cam = (pts) => pts.filter((k) => k.t >= t0).map((k, i) => `${i ? 'L' : 'M'}${x(k.t).toFixed(1)} ${y(k.vida).toFixed(1)}`).join('');
  const futuro = curva(p, agora, frente, 60);
  // Dois pontos no mesmo instante são o antes e o depois de um registro.
  const degraus = antes.filter((k, i) => k.t >= t0 && (i === 0 || antes[i - 1].t === k.t));
  const marcas = [[agora, 'hoje', 'middle'], [t1, dataCurta(t1), 'end']];
  if (x(agora) > 90) marcas.unshift([t0, dataCurta(t0), 'start']);
  caixa.innerHTML = `<svg role="img" aria-label="Curva da vida: hoje em ${pctVida(p.vida)}, em ${frente} dias ${pctVida(futuro.at(-1)?.vida ?? 0)} sem nova visita">
    <line x1="0" x2="${W}" y1="${base0}" y2="${base0}" stroke="var(--traco)"/>
    <line x1="0" x2="${W}" y1="${y(0.7)}" y2="${y(0.7)}" stroke="var(--traco)" stroke-dasharray="4 5"/><text x="${W}" y="${y(0.7) + (futuro.at(-1).vida >= 0.7 ? 15 : -6)}" text-anchor="end">70%</text>
    <line x1="${x(agora)}" x2="${x(agora)}" y1="8" y2="${base0}" stroke="var(--traco)"/>
    <path class="area" d="${cam(antes)}L${x(agora).toFixed(1)} ${base0}L${x(Math.max(t0, antes[0]?.t ?? agora)).toFixed(1)} ${base0}Z" fill="var(--cor)" opacity=".09"/>
    <path class="futuro" d="${cam(futuro)}" fill="none" stroke="var(--inerte)" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>
    <path class="passado" pathLength="1" d="${cam(antes)}" fill="none" stroke="var(--cor)" stroke-width="2.500" stroke-linejoin="round"/>
    <g class="hoje">${degraus.map((k) => `<circle cx="${x(k.t).toFixed(1)}" cy="${y(k.vida).toFixed(1)}" r="3.500" fill="var(--fundo)" stroke="var(--cor)" stroke-width="2"/>`).join('')}</g>
    <circle class="hoje" cx="${x(agora)}" cy="${y(p.vida)}" r="5.500" fill="var(--cor)"/>
    ${marcas.map(([t, s, a]) => `<text x="${a === 'start' ? 0 : a === 'end' ? W : x(t)}" y="${H - 6}" text-anchor="${a}">${s}</text>`).join('')}</svg>`;
}

export function paciente(tela, id) {
  const a = assunto(id);
  const p = base.pacientes.get(id);
  if (!a || !p) { location.replace('#ala'); return; }
  const proprio = a.id.startsWith('meu-');
  const erros = base.dep.erros.filter((e) => e.a === id && !e.arquivado).sort((x, y) => y.ts - x.ts);
  const pode = atendivel(id);
  tela.innerHTML = `<div class="m-${a.materia}">
  <section class="ficha">
    <div class="rumo"><a class="voltar" href="#ala">${ic('voltar')}Ala</a>${trocar(id)}</div>
    <div class="dizeres"><h1>${esc(a.nome)}</h1><p class="materia-nome">${MATERIAS[a.materia]}</p>${NO_ENEM[id] ? `<p class="sec pq no-enem">${plural(NO_ENEM[id], 'questão', 'questões')} nos últimos 5 Enem</p>` : ''}
      ${p.admitido ? `<dl class="dados"><div><dd>${pctVida(p.vida)}</dd><dt>${NOME_ESTADO[estado(p.vida, true)]}</dt></div><div><dd>${quando(p.ultima)}</dd><dt>último contato</dt></div><div><dd>${quandoVolta(p)}</dd><dt>próxima visita</dt></div></dl>` : '<p class="espera">Na sala de espera.</p>'}${partida(id) ? `<p class="sec pq partida">Antes do Plantão: ${pct(partida(id).c / partida(id).n)} em ${plural(partida(id).n, 'questão', 'questões')}${partida(id).fonte ? ` (${esc(partida(id).fonte)})` : ''}.</p>` : ''}
      <div class="linha">${pode ? `<a class="bt pri" id="atender" href="#visita-${id}">Atender</a>` : ''}<a class="bt" href="#registrar-${id}">${ic('registrar')}Registrar erro</a>${proprio ? `<button class="bt nu" id="alta">${ic('lixo')}Remover</button>` : ''}</div>
      ${proprio ? '' : '<div class="acervo" id="acervo"></div>'}
      ${pode ? '' : '<p class="sec pq" style="margin-top:16px">Este paciente é atendido com os erros que você registrar nele.</p>'}
    </div>
    <div class="quadro"><div id="grande"></div>${proprio ? '' : '<p class="sec pq chave-anel" aria-hidden="true"><i class="ok"></i>certa<i class="errou"></i>errada<i></i>não vista<span>Toque num subtema para praticar só ele.</span></p>'}</div>
  </section>
  ${p.admitido ? `<section class="faixa"><div class="cab"><h2>Vida</h2><p class="sec pq">${contagem(p)}</p></div>${origemDaVida(p, id)}<div class="curva" id="curva"></div><p class="sec pq" style="margin-top:12px">Cada ponto é um registro: visita, ronda, prova, lista ou erro. O tracejado é a previsão.</p></section>` : ''}
  ${LABS[id] ? `<section class="faixa"><div class="cab"><h2>${esc(LABS[id].titulo)}</h2></div><div class="palco"><div id="lab"></div></div></section>` : ''}
  <section class="faixa" id="lamina" ${proprio ? 'hidden' : ''}></section>
  <section class="faixa" ${erros.length ? '' : 'hidden'}><div class="cab"><h2>Erros registrados</h2></div><div id="erros">${erros.map((e) => `<div class="erro"><div><p>${esc(e.frente)}</p><p class="sec">${esc(e.verso)}</p><p class="sec pq">${e.q ? 'Flashcard' : esc(TIPOS_ERRO[e.tipo] ?? '')}${e.origem ? `, ${esc(e.origem)}` : ''}, ${quando(e.ts)}</p></div><div class="linha" style="gap:0"><button class="icb" data-arq="${esc(e.id)}" aria-label="Arquivar este erro" title="Já aprendi: não perguntar mais">${ic('arquivo')}</button>${botaoExcluir('erros', e.id, `Erro: ${a.nome}`)}</div></div>`).join('')}</div></section></div>`;

  const desenho = prancha($('#grande', tela), id);
  const caixa = $('#curva', tela);
  const obs = caixa && new ResizeObserver(() => desenharCurva(caixa, p, id));
  obs?.observe(caixa);
  let fechado = false;
  // Quantas questões há aqui, e quantas fazer de uma vez.
  function mostrarAcervo() {
    const { total, novas, enem } = acervo(id);
    const opcoes = tamanhos(total);
    $('#acervo', tela).innerHTML = `<p id="quantas">Quantas questões agora</p><div class="tempo" role="group" aria-labelledby="quantas">${opcoes.map((n, i) => `<button type="button" data-quantas="${n}" aria-pressed="${i === 0}">${n === total ? 'Todas' : n}</button>`).join('')}</div>
      <p class="sec pq">${plural(total, 'questão', 'questões')} neste assunto, ${enem} do Enem. ${novas === total ? 'Nenhuma vista ainda' : novas ? `Faltam ${novas} que você não viu` : 'Você já viu todas'}.</p>`;
  }
  $('#acervo', tela)?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quantas]');
    if (!b) return;
    $$('[data-quantas]', tela).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const n = +b.dataset.quantas;
    $('#atender', tela).href = n === 5 ? `#visita-${id}` : `#visita-${id}=${n}`;
    $('#atender', tela).textContent = n === 5 ? 'Atender' : `Atender com ${n}`;
  });
  $('#troca', tela).addEventListener('change', (e) => { location.hash = `p-${e.target.value}`; });
  const fecharLab = LABS[id]?.montar($('#lab', tela));
  if (!proprio) {
    conteudo().then(() => {
      if (fechado) return;
      $('#lamina', tela).innerHTML = lamina(id);
      desenho.marcar();
      mostrarAcervo();
    }).catch(() => avisar('O resumo não carregou. Recarregue a página.'));
  }
  tela.firstElementChild.addEventListener('click', async (e) => {
    const arq = e.target.closest('[data-arq]');
    if (arq) { await base.dep.arquivarErro(arq.dataset.arq); avisarComVolta('Arquivado. Não volta mais nas visitas.', e.detail ? 8000 : 30000, () => base.dep.arquivarErro(arq.dataset.arq, false)); dispatchEvent(new HashChangeEvent('hashchange')); }
    if (e.target.closest('#alta') && await confirmar({ titulo: `Remover ${a.nome}?`, texto: 'Os erros registrados nele também saem.', sim: 'Remover' })) {
      const dele = base.dep.erros.filter((k) => k.a === id);
      for (const x of dele) base.dep.apagarErro(x.id);
      base.dep.apagarProprio(id);
      location.hash = 'ala';
      avisarComVolta(`${a.nome} removido`, 8000, () => {
        base.dep.salvarProprio(a);
        for (const x of dele) base.dep.salvarErro(x);
      });
    }
  });
  return () => { fechado = true; desenho.destruir(); obs?.disconnect(); fecharLab?.(); };
}
