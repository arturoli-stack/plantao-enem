import { MATERIAS, COM_QUESTOES, PESOS, PESOS_ENEM } from '../assuntos.js';
import { base, assunto, conteudo, avisarSemCopia, vigiarRascunho } from '../base.js';
import { limiteDaProva, lerProva, gravarProva, provaEntregue, sessaoDaProva, emOutroAparelho, continuarAqui } from '../rascunhos.js';
import { montarProva } from '../nucleo/sessao.js';
import { vistas, tempoPorExtenso } from '../modelos.js';
import { capa } from './capa.js';
import { alternativas, enunciado, corrigir, pintar, escolher, cortar, daTecla } from './atendimento.js';
import { adiantar, figuras } from '../figuras.js';
import { essencial } from '../essencial.js';
import { abrirFlash, botaoFlash } from '../flashcard.js';
import { linhaSalvo, marcarChute, botaoChute } from '../progresso.js';
import { TIPOS_ERRO } from './paciente.js';
import { $, $$, esc, fmt, erroComum, ic, pct, novoId, confirmar, avisar, semTela, semQuestoes, entrar, trocarTela, mostrador, irAoTitulo, daEntrada, lembrarNaEntrada } from '../util.js';

export function prova(tela) {
  let limpar = () => {};
  let fechado = false;
  const mudar = (f) => { limpar(); limpar = f() ?? (() => {}); scrollTo(0, 0); if (!tela.classList.contains('calmo')) irAoTitulo(tela); };
  // Entre capa, prova e resultado o mostrador é o mesmo objeto.
  const relogio = () => $$('[data-relogio]', tela).find((e) => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 60 && r.top < innerHeight - 40; }) ?? null;
  const trocar = (f) => trocarTela(() => { tela.classList.remove('calmo'); mudar(f); }, { antes: relogio(), depois: relogio });
  tela.innerHTML = '<p class="carregando">Preparando</p>';
  conteudo().then(() => {
    if (fechado) return;
    const st = lerProva();
    // A correção que estava aberta volta ao recarregar, na mesma questão.
    const { prova: id, n } = daEntrada();
    const feita = !st && id && base.dep.sessoes.find((s) => s.id === id);
    if (feita) { mudar(() => corrigida(tela, feita, trocar, n)); $('#ver', tela).scrollIntoView(); } else mudar(() => (st ? fazer(tela, st, trocar) : abrirCapa(tela, trocar)));
  }, () => { if (!fechado) semQuestoes(tela); })
    .catch((e) => { console.error(e); if (!fechado) semTela(tela); });
  return () => { fechado = true; limpar(); };
}

const corrigida = (tela, s, trocar, n) => resultado(tela, reabrir(s), structuredClone(s), () => trocar(() => abrirCapa(tela, trocar)), n);

function abrirCapa(tela, trocar) {
  if (daEntrada().prova) lembrarNaEntrada(null);
  const fora = emOutroAparelho().find((r) => r.tipo === 'prova');
  const continuar = fora && {
    texto: fora.vencida ? 'O tempo acabou. Ver a correção' : `Continuar ${fora.nome}, ${fora.feitas} de ${fora.total}`,
    fazer() {
      const st = continuarAqui(fora.id) && lerProva();
      if (st) trocar(() => fazer(tela, st, trocar)); else avisar('Já foi encerrada em outro aparelho.');
    },
  };
  return capa(tela, (modelo) => {
    const itens = montarProva(base.questoes, `prova-${Date.now()}`, { receita: modelo.receita, assuntos: modelo.assuntos, vistas: vistas(), pesos: modelo.pesos === 'enem' ? PESOS_ENEM : PESOS })
      .map((i) => ({ q: i.questao.id, questao: i.questao, ordem: i.ordem, r: null, m: false, ms: 0 }));
    if (!itens.length) return;
    trocar(() => fazer(tela, { id: novoId('s'), nome: modelo.nome, min: modelo.min, inicio: Date.now(), atual: 0, itens }, trocar));
  }, (s) => trocar(() => corrigida(tela, s, trocar)), continuar);
}

// Uma prova já feita volta com as respostas que foram guardadas nela.
const reabrir = (s) => ({ ...s, itens: s.itens.map((i) => { const questao = base.questoes.find((q) => q.id === i.q); return { questao, r: i.r ?? null, branco: i.branco === true, ordem: questao && Array.isArray(i.o) && i.o.length === questao.alternativas.length ? i.o : questao?.alternativas.map((_, k) => k) }; }) });

function fazer(tela, st, trocar) {
  let desde = Date.now();
  let entregue = false;
  let livre = 0;
  // Outra aba pode ter entregue esta mesma prova; regravar o rascunho a traria de volta.
  const vigiar = vigiarRascunho();
  const salvar = () => { if (!provaEntregue(st.id)) vigiar(gravarProva(st)); };
  const contar = () => { const n = Date.now(); st.itens[st.atual].ms += Math.max(0, Math.min(n - desde, 60e3 * 30)); desde = n; };
  tela.innerHTML = `<div class="prova"><div id="corpo"></div><aside><div class="relogio" id="rel" role="timer" data-relogio>${mostrador(st.itens.length, [{ cor: 'tinta', de: 0, ate: 1, chave: 'resta' }])}<span></span></div><p class="ritmo" id="ritmo" hidden></p><div class="mapa" id="mapa"></div><button class="bt" id="entregar">Entregar</button></aside></div>`;
  const corpo = $('#corpo', tela);

  // Os botões do mapa nascem uma vez: refeitos a cada resposta, tirariam o foco de quem usa teclado.
  $('#mapa', tela).innerHTML = st.itens.map((_, n) => `<button type="button" data-n="${n}">${n + 1}</button>`).join('');
  const casas = $$('#mapa button', tela);
  function mapa() {
    casas.forEach((b, n) => {
      const i = st.itens[n];
      const falta = i.p != null; // escolhida, sem confirmar
      b.classList.toggle('feita', i.r != null);
      b.classList.toggle('falta', falta);
      b.classList.toggle('aqui', n === st.atual);
      b.classList.toggle('marcada', Boolean(i.m));
      b.setAttribute('aria-label', `Questão ${n + 1}${falta ? ', falta confirmar' : i.r != null ? ', respondida' : ''}${i.m ? ', para rever' : ''}`);
      b.setAttribute('aria-current', String(n === st.atual));
    });
  }
  function marcar() {
    const i = st.itens[st.atual];
    const fim = st.atual === st.itens.length - 1;
    pintar(corpo, i);
    $('#prox', corpo).textContent = i.p != null ? (fim ? 'Confirmar resposta' : 'Confirmar e seguir') : fim ? 'Entregar' : 'Próxima';
    mapa();
  }
  function mostrar(n) {
    contar();
    const lado = Math.sign(n - st.atual);
    livre = performance.now() + 400;
    st.atual = n;
    salvar(); // antes de desenhar: pode trazer resposta dada em outro aparelho
    const i = st.itens[n];
    corpo.innerHTML = `<h1 class="sec pq rotulo" style="margin-bottom:12px">Questão ${n + 1}, ${MATERIAS[i.questao.assunto.slice(0, 3)]}</h1>${enunciado(i.questao)}<div class="alts">${alternativas(i.questao, i.ordem)}</div>
      <div class="linha" style="margin-top:26px"><button class="bt" id="ant" ${n ? '' : 'disabled'}>Anterior</button><button class="bt pri" id="prox"></button><button class="bt nu" id="marcar" aria-pressed="${Boolean(i.m)}">${ic('marca')}Rever depois</button></div>`;
    marcar();
    figuras(corpo);
    adiantar(st.itens.slice(n + 1, n + 4).map((x) => x.questao));
    scrollTo(0, 0);
    if (lado) entrar(corpo, lado * 24);
  }
  const ir = (n) => { mostrar(n); irAoTitulo(corpo); };
  async function entregar(forcado) {
    if (entregue) return;
    if (!forcado) {
      const falta = st.itens.filter((i) => i.r == null).length;
      const rever = st.itens.filter((i) => i.m).length;
      const soltas = st.itens.filter((i) => i.p != null).length;
      const aviso = soltas ? ` ${soltas === 1 ? 'Uma escolha não foi confirmada e não conta' : `${soltas} escolhas não foram confirmadas e não contam`}.` : '';
      if (falta === st.itens.length) {
        if (!await confirmar({ titulo: 'Descartar a prova?', texto: `Nada foi respondido, então não há o que corrigir.${aviso}`, sim: 'Descartar', nao: 'Voltar' }) || entregue) return;
        entregue = true;
        gravarProva(null);
        trocar(() => abrirCapa(tela, trocar));
        return;
      }
      if (!await confirmar({ titulo: 'Entregar a prova?', texto: (falta ? `${falta === 1 ? 'Uma questão está' : `${falta} questões estão`} em branco. Isso conta como erro na nota, mas não mexe nos pacientes.` : 'Todas as questões foram respondidas.') + aviso + (rever ? ` Você marcou ${rever === 1 ? 'uma' : rever} para rever.` : ''), sim: 'Entregar', nao: 'Voltar' }) || entregue) return;
    }
    entregue = true;
    contar();
    clearInterval(tique);
    if (st.itens.every((i) => i.r == null)) { gravarProva(null); trocar(() => abrirCapa(tela, trocar)); return; }
    const s = sessaoDaProva(st);
    base.dep.salvarSessao(s);
    gravarProva(null);
    avisarSemCopia();
    if (tela.contains(corpo)) trocar(() => resultado(tela, { ...st, itens: st.itens.map((i) => ({ ...i, branco: i.r == null })) }, s));
  }
  function tempo() {
    if (!entregue && provaEntregue(st.id)) {
      entregue = true;
      clearInterval(tique);
      gravarProva(null);
      document.querySelector('dialog[open]')?.close('nao');
      trocar(() => abrirCapa(tela, trocar));
      return;
    }
    const limite = limiteDaProva(st);
    const r = limite ? Math.max(0, limite - Date.now()) : Date.now() - st.inicio;
    const s = limite ? Math.ceil(r / 1000) : Math.floor(r / 1000);
    const el = $('#rel', tela);
    $('span', el).textContent = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    el.classList.toggle('fimzinho', Boolean(limite) && r < Math.min(15 * 6e4, (limite - st.inicio) / 6));
    const resta = limite ? r / (limite - st.inicio) : 1;
    el.style.setProperty('--resta', resta.toFixed(4));
    $('[data-arco]', el).style.strokeDasharray = `${(resta * 100).toFixed(2)} 100`;
    const feitas = st.itens.filter((i) => i.r != null).length;
    const pede = limite ? Math.min(st.itens.length, Math.floor((Date.now() - st.inicio) / (limite - st.inicio) * st.itens.length)) : 0;
    const texto = pede >= 1 ? `${feitas} ${feitas === 1 ? 'respondida' : 'respondidas'}. Mínimo para dar tempo: ${pede}.` : '';
    if ($('#ritmo', tela).textContent !== texto) { $('#ritmo', tela).textContent = texto; $('#ritmo', tela).hidden = !texto; }
    if (limite && !r) { document.querySelector('dialog[open]')?.close('nao'); avisar('O tempo da prova acabou.'); entregar(true); }
  }
  const tique = setInterval(tempo, 500);
  const clique = (e) => {
    const b = e.target.closest('button');
    if (!b || entregue) return;
    const i = st.itens[st.atual];
    if (b.classList.contains('alt') || b.dataset.corte) {
      if (performance.now() < livre) return;
      if (b.dataset.corte) cortar(i, +b.dataset.corte); else escolher(i, +b.dataset.k);
      contar(); // se a página fechar aqui, o tempo desta questão já está guardado
      salvar();
      marcar();
    } else if (b.dataset.n) ir(+b.dataset.n);
    else if (b.id === 'ant') ir(st.atual - 1);
    else if (b.id === 'prox') {
      // Um segundo toque em Confirmar cairia no Próxima da questão seguinte.
      if (performance.now() < livre) return;
      if (i.p != null) {
        i.r = i.p;
        delete i.p;
        livre = performance.now() + 400;
        contar();
        salvar();
        marcar();
        if (st.atual === st.itens.length - 1) return;
      }
      if (st.atual < st.itens.length - 1) ir(st.atual + 1); else entregar();
    }
    else if (b.id === 'marcar') { i.m = !i.m; b.setAttribute('aria-pressed', String(i.m)); salvar(); mapa(); }
    else if (b.id === 'entregar') entregar();
  };
  // As mesmas teclas do atendimento, com o foco na questão.
  const tecla = (e) => {
    if (entregue || e.repeat || e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]') || !corpo.contains(document.activeElement)) return;
    const alt = $$('.alt', corpo)[daTecla(e)];
    if (alt) (e.shiftKey ? alt.nextElementSibling : alt).click();
    else if (e.key === 'Enter' && st.itens[st.atual].p != null && document.activeElement === $('h1', corpo)) { e.preventDefault(); $('#prox', corpo).click(); }
  };
  const caixa = tela.firstElementChild;
  caixa.addEventListener('click', clique);
  document.addEventListener('keydown', tecla);
  mostrar(st.atual);
  tempo();
  return () => { clearInterval(tique); document.removeEventListener('keydown', tecla); if (!entregue) { contar(); salvar(); } };
}

// Onde o tempo foi gasto: média por matéria e as questões que mais demoraram.
function ritmo(s, linhas) {
  const min = (ms) => (ms / 6e4).toFixed(1).replace('.', ',');
  const vistas = s.itens.filter((i) => !i.branco && i.ms > 0);
  if (vistas.length < 3) return '';
  const media = (l) => l.reduce((t, i) => t + i.ms, 0) / l.length;
  const porMateria = linhas.map(([m]) => [m, vistas.filter((i) => i.a.startsWith(m))]).filter(([, l]) => l.length).map(([m, l]) => [m, media(l)]);
  const teto = Math.max(...porMateria.map(([, v]) => v));
  const n = Math.min(5, Math.floor(vistas.length / 2));
  const lentas = [...vistas].sort((a, b) => b.ms - a.ms).slice(0, n);
  const erradas = lentas.filter((i) => !i.ok).length;
  const brancas = s.itens.filter((i) => i.branco).length;
  const frase = n >= 2 ? `As ${n} questões mais demoradas levaram ${Math.round(lentas.reduce((t, i) => t + i.ms, 0) / 6e4)} min, e você ${erradas ? `errou ${erradas}` : 'acertou todas'}.` : '';
  return `<section class="faixa"><div class="cab"><h2>Seu ritmo</h2><p class="sec pq">${min(media(vistas))} min por questão${brancas ? `, ${brancas} em branco` : ''}</p></div><div class="barras" style="max-width:680px">${porMateria.map(([m, v]) => `<div class="barra m-${m}"><span>${MATERIAS[m]}</span><i><b style="width:${v / teto * 100}%"></b></i><span>${min(v)} min</span></div>`).join('')}</div>${frase ? `<p style="margin-top:20px">${frase}</p>` : ''}</section>`;
}

// O que revisar depois da prova: só os assuntos com erro ou em branco, do que mais errou ao que menos.
function porAssunto(st, s) {
  const grupos = new Map();
  s.itens.forEach((i, n) => {
    if (!grupos.has(i.a)) grupos.set(i.a, { total: 0, falhas: [] });
    const g = grupos.get(i.a);
    g.total += 1;
    if (!i.ok) g.falhas.push(n);
  });
  const lista = [...grupos].filter(([a, g]) => g.falhas.length && assunto(a)).sort(([, x], [, y]) => y.falhas.length - x.falhas.length || y.falhas.length / y.total - x.falhas.length / x.total);
  if (!lista.length) return '';
  const linha = ([a, g]) => {
    const subs = [...new Set(g.falhas.map((n) => st.itens[n].questao?.sub).filter(Boolean))];
    return `<li class="m-${a.slice(0, 3)}"><div><a href="#p-${esc(a)}">${esc(assunto(a).nome)}</a><span>${g.falhas.length} de ${g.total}${subs.length ? `: ${esc(subs.join(', '))}` : ''}</span></div><div class="nums">${g.falhas.map((n) => `<button type="button" data-questao="${n}" aria-label="Ver a questão ${n + 1}">${n + 1}</button>`).join('')}</div></li>`;
  };
  return `<section class="faixa"><div class="cab"><h2>O que revisar</h2><p class="sec pq">Erradas e em branco, por assunto.</p></div><ul class="revisar">${lista.map(linha).join('')}</ul></section>`;
}

function resultado(tela, st, s, voltar, inicial) {
  const falhas = s.itens.flatMap((i, n) => (i.ok ? [] : [n]));
  const certos = s.itens.filter((i) => i.ok).length;
  const min = Math.max(0, Math.round((s.fim - s.inicio) / 6e4)); // o relógio pode ter sido atrasado
  const linhas = COM_QUESTOES.map((m) => { const v = s.itens.filter((i) => i.a.startsWith(m)); return [m, v.filter((i) => i.ok).length, v.length]; }).filter(([, , n]) => n);
  // Cada matéria ocupa a sua parte da volta e acende até onde houve acerto.
  let volta = 0;
  const arcos = linhas.map(([m, c, n]) => { const de = volta / s.itens.length; volta += n; return { cor: m, chave: m, de, ate: de + c / s.itens.length }; });
  tela.innerHTML = `<section class="faixa resultado"><div><h1>${certos} de ${s.itens.length}</h1><p class="sec" style="margin:12px 0 36px">${esc(s.nome || 'Prova')}, em ${min ? tempoPorExtenso(min) : 'menos de 1 min'}. ${voltar ? '' : 'O que você respondeu já mexeu nos pacientes.'}</p>
    <div class="barras" style="max-width:680px">${linhas.map(([m, c, n]) => `<div class="barra m-${m}"><span>${MATERIAS[m]}</span><i><b style="width:${n ? c / n * 100 : 0}%"></b></i><span>${c} de ${n}, ${pct(n ? c / n : 0)}</span></div>`).join('')}</div>
    ${voltar ? '' : linhaSalvo()}<div class="linha" style="margin-top:26px">${voltar ? '<button class="bt pri" id="provas">Voltar às provas</button>' : '<a class="bt pri" href="#ala">Voltar à ala</a>'}${s.itens.some((i) => !i.ok) ? `<a class="bt" href="#refazer">${ic('ronda')}Refazer pendentes</a>` : ''}</div></div><div class="mesa" data-relogio>${mostrador(s.itens.length, arcos)}<span class="hora">${pct(certos / s.itens.length)}</span></div></section>
    ${porAssunto(st, s)}${ritmo(s, linhas)}<section class="faixa"><div class="cab"><h2>Correção</h2></div><div class="mapa solta" style="max-width:680px">${s.itens.map((i, n) => `<button type="button" class="${i.ok ? 'ok' : 'no'}" data-n="${n}" aria-label="Questão ${n + 1}, ${i.ok ? 'certa' : i.branco ? 'em branco' : 'errada'}">${n + 1}</button>`).join('')}</div><div id="ver"></div></section>`;
  // De errada em errada, sem voltar ao mapa. De uma certa, segue para a vizinha errada.
  function pulo(n) {
    const antes = falhas.findLast((k) => k < n);
    const depois = falhas.find((k) => k > n);
    if (antes == null && depois == null) return '';
    const vez = falhas.indexOf(n) + 1;
    return `<div class="linha pulo"><button type="button" class="bt" id="errada-ant" aria-label="Errada anterior" data-ir="${antes}" ${antes == null ? 'disabled' : ''}>Anterior</button><button type="button" class="bt" id="errada-seg" data-ir="${depois}" ${depois == null ? 'disabled' : ''}>Próxima errada</button>${vez ? `<span class="sec pq">${vez} de ${falhas.length}</span>` : ''}</div>`;
  }
  let vista = 0; // a questão aberta na correção
  const ver = (n) => {
    lembrarNaEntrada({ prova: s.id, n });
    vista = n;
    const i = st.itens[n];
    const v = $('#ver', tela);
    $$('.mapa button', tela).forEach((b, k) => b.classList.toggle('aqui', k === n));
    if (!i.questao) { v.innerHTML = '<p class="sec" style="margin-top:24px">Esta questão saiu do banco.</p>' + pulo(n); return; }
    const motivo = s.itens[n].motivo;
    v.innerHTML = `<p class="sec pq" style="margin:24px 0 12px">Questão ${n + 1}, ${esc(assunto(i.questao.assunto).nome)}${i.branco ? ', em branco' : ''}</p>${enunciado(i.questao)}<div class="alts" style="max-width:760px">${alternativas(i.questao, i.ordem)}</div><div class="ret"><p>${fmt(i.questao.explicacao)}</p>${erroComum(i.questao.armadilha)}${s.itens[n].ok ? '' : `<div class="linha">${botaoFlash()}</div>`}</div><div id="flashcard"></div><div id="essencial"></div>${!s.itens[n].ok && !i.branco && i.r == null ? '<p class="sec pq" style="margin-top:16px">Sua resposta não foi salva nesta prova.</p>' : ''}${!s.itens[n].ok && !i.branco ? `<fieldset class="motivo"><legend>Por que você errou esta?</legend><div class="tipos">${Object.entries(TIPOS_ERRO).map(([k, t]) => `<label for="mo-${k}"><input type="radio" name="motivo" id="mo-${k}" value="${k}" data-n="${n}" ${k === motivo ? 'checked' : ''}><span>${ic(k)}${t}</span></label>`).join('')}</div><button type="button" class="bt nu" id="limpar" data-n="${n}" ${motivo ? '' : 'hidden'}>Limpar</button></fieldset>` : ''}${s.itens[n].ok ? `<div class="linha" style="margin-top:16px" data-chute="${n}">${botaoChute(s.itens[n].chute)}</div>` : ''}${pulo(n)}`;
    figuras(v);
    corrigir(v, i.questao, i.r);
    essencial($('#essencial', v), i.questao);
  };
  $('.mapa', tela).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) ver(+b.dataset.n); });
  $('.revisar', tela)?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-questao]');
    if (!b) return;
    ver(+b.dataset.questao);
    const titulo = $('#ver p', tela);
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
    $('#ver', tela).scrollIntoView();
  });
  // Parte sempre do registro atual: a prova pode ter sido excluída ou anotada em outro aparelho.
  function anotar(n, motivo) {
    const atual = base.dep.sessoes.find((x) => x.id === s.id);
    if (!atual) { avisar('Esta prova foi excluída.'); return; }
    const c = structuredClone(atual);
    for (const i of [c.itens[n], s.itens[n]]) { if (motivo) i.motivo = motivo; else delete i.motivo; }
    base.dep.salvarSessao(c);
    const b = $('#limpar', tela);
    if (b) b.hidden = !motivo;
  }
  $('#ver', tela).addEventListener('change', (e) => {
    if (e.target.name === 'motivo') anotar(+e.target.dataset.n, e.target.value);
  });
  $('#ver', tela).addEventListener('click', (e) => {
    const outra = e.target.closest('[data-ir]');
    if (outra) {
      const v = $('#ver', tela);
      ver(+outra.dataset.ir);
      const titulo = $('p', v);
      titulo.tabIndex = -1;
      titulo.focus({ preventScroll: true });
      v.scrollIntoView();
      entrar(v, outra.id === 'errada-seg' ? 24 : -24);
      return;
    }
    const b = e.target.closest('#limpar');
    if (e.target.closest('#flash')) { const i = st.itens[vista]; abrirFlash($('#flashcard', tela), i.questao, i.r); return; }
    const c = e.target.closest('#chute');
    if (c) {
      const n = +c.parentElement.dataset.chute;
      const sim = !s.itens[n].chute;
      if (!marcarChute(s.id, n, sim)) { avisar('Esta prova foi excluída.'); return; }
      if (sim) s.itens[n].chute = true; else delete s.itens[n].chute;
      c.setAttribute('aria-pressed', String(sim));
    }
    if (b) {
      anotar(+b.dataset.n, null);
      $$('[name=motivo]', tela).forEach((x) => { x.checked = false; });
      $('[name=motivo]', tela)?.focus({ preventScroll: true }); // o botão acabou de sumir
    }
  });
  $('#provas', tela)?.addEventListener('click', voltar);
  ver(s.itens[inicial] ? inicial : falhas[0] ?? 0);
}
