import { SUBTEMAS } from '../subtemas.js';
import { MATERIAS, COM_QUESTOES, NO_ENEM } from '../assuntos.js';
import { base, todos, atendivel, organismo } from '../base.js';
import { estado, curva, pedeVisita } from '../nucleo/memoria.js';
import { NOME_ESTADO } from './ala.js';
import { todosRegistros, linhas } from '../registros.js';
import { mostrarFila } from '../flashcard.js';
import { respostas, visitasPorDia, feitasPorDia, semanas, semNoticia, recusado, LUGAR } from '../progresso.js';
import { TIPOS_ERRO } from './paciente.js';
import { $, $$, DIA, VERSAO, esc, pct, pctVida, plural, diasEntre, dataCurta, partido, guarda } from '../util.js';

function colunas(valores, rotulo, dica) {
  const max = Math.max(1, ...valores.map((v) => v.n));
  return `<div class="dias">${valores.map((v, i) => `<div class="${i % 7 && i !== valores.length - 1 ? 'oculta' : ''} ${v.n === max && valores.findIndex((x) => x.n === max) === i ? 'maior' : ''}" title="${dica(v)}"><i class="${v.n ? '' : 'z'}" style="height:${v.n / max * 100}%"></i><small>${v.n || ''}</small><span>${rotulo(v, i)}</span></div>`).join('')}</div>`;
}

export function situacao() {
  const { modo, pendentes, semCopia } = base.dep;
  if (modo === 'nuvem' && !pendentes) return `Tudo o que está aqui já está salvo ${LUGAR.em}.`;
  if (semCopia && pendentes) return 'Este navegador não deixou salvar. O que é novo some se você fechar a página.';
  if (pendentes && recusado()) return `${plural(pendentes, 'registro não entrou', 'registros não entraram')} ${LUGAR.em} e ${pendentes === 1 ? 'está' : 'estão'} só neste aparelho.`;
  return modo === 'nuvem' ? `Enviando ${LUGAR.para}.` : 'Salvo neste navegador.';
}

// Quatro semanas em colunas; com menos de 5 questões a semana fica vazada, porque não diz muito.
function linhaDeEvolucao(m, s) {
  const { n, c } = s.agora;
  const compara = n >= 10 && s.antes.n >= 10 ? `Era ${pct(s.antes.c / s.antes.n)} nas quatro semanas anteriores.` : '';
  const fala = s.colunas.map((x, i) => `${['há 21 a 27 dias', 'há 14 a 20', 'há 7 a 13', 'últimos 7 dias'][i]} ${x.n ? pct(x.c / x.n) : 'sem questões'}`).join(', ');
  return `<div class="m-${m}"><div><b>${MATERIAS[m]}</b><span>${n ? `${pct(c / n)} em 28 dias, ${plural(n, 'questão', 'questões')}` : 'sem questões em 28 dias'}</span>${compara ? `<span>${compara}</span>` : ''}</div><div class="quatro" role="img" aria-label="${fala}">${s.colunas.map((x) => `<i title="${x.n ? `${pct(x.c / x.n)} de ${x.n}` : 'sem questões'}"><i class="${x.n < 5 ? 'pouco' : ''}" style="height:${x.n ? Math.max(6, x.c / x.n * 100) : 0}%"></i></i>`).join('')}</div></div>`;
}

let mostrados = 8;
// Hoje, dois prazos curtos e as provas marcadas em `config.datas`: [{ nome, dia: 'AAAA-MM-DD' }].
function prazos(agora) {
  const provas = (Array.isArray(base.dep.config.datas) ? base.dep.config.datas : []).map((x) => {
    if (!/^\d{4}-\d{2}-\d{2}/.test(x?.dia ?? '')) return null;
    const [a, m, d] = String(x.dia).slice(0, 10).split('-').map(Number);
    const t = new Date(a, m - 1, d);
    if (t.getMonth() !== m - 1 || t.getDate() !== d) return null; // 31/02 viraria 3 de março
    return { dias: diasEntre(agora, t.getTime()), rotulo: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`, nome: String(x?.nome ?? '') };
  }).filter((x) => x && x.dias > 0 && x.dias < 400).sort((x, y) => x.dias - y.dias).slice(0, 2);
  return [{ dias: 0, rotulo: 'Hoje' }, { dias: 7, rotulo: '7 dias' }, { dias: 30, rotulo: '30 dias' }, ...provas].filter((x, i, l) => l.findIndex((y) => y.dias === x.dias && !y.nome === !x.nome) === i);
}
let daqui = 0;
let escolhido = 'Hoje';
let materia = 'bio'; // a última aberta; o menu volta a ela

const ABAS = { desempenho: 'Desempenho', registros: 'Registros' };
const topo = (aba) => `<div class="mapa-cab"><h1>Mapa</h1><div class="tempo duplo" role="group" aria-label="O que ver">${[['assuntos', 'Assuntos', materia], ...Object.entries(ABAS).map(([k, n]) => [k, n, k])].map(([k, n, rota]) => `<a href="#mapa-${rota}" ${k === aba ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</div></div>`;

/** O Mapa em três partes: os assuntos, uma matéria por vez; o desempenho; e os registros. */
export function mapa(tela, _id, parte) {
  if (parte === 'desempenho') return desempenho(tela);
  if (parte === 'registros') return registros(tela);
  if (parte in MATERIAS) materia = parte;
  return assuntos(tela);
}

const ORDENS = { enem: 'Mais cobrados', vida: 'Mais esquecidos' };
let procura = ''; // o que está escrito na busca; dura enquanto se está no Mapa
const semAcento = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

function assuntos(tela) {
  const agora = Date.now();
  const datas = prazos(agora);
  const pac = todos().map((a) => [a, base.pacientes.get(a.id)]).filter(([, p]) => p);
  const mats = Object.keys(MATERIAS).filter((m) => COM_QUESTOES.includes(m) || pac.some(([a]) => a.materia === m));
  if (!mats.includes(materia)) materia = mats[0];
  const calmo = tela.classList.contains('calmo');
  if (!calmo) procura = '';
  let ordem = guarda.ler('ordem') === 'vida' ? 'vida' : 'enem';
  const peso = ([a]) => -(NO_ENEM[a.id] ?? 0);
  const memoria = ([, p]) => (p.admitido ? p.vida : 2); // quem espera não foi esquecido: vem depois
  const ordenar = (l) => [...l].sort((x, y) => (ordem === 'vida' && memoria(x) - memoria(y)) || peso(x) - peso(y));
  const dela = pac.filter(([a]) => a.materia === materia);
  const dentro = dela.filter(([, p]) => p.admitido);
  if (!calmo || !datas.some((x) => x.rotulo === escolhido)) escolhido = 'Hoje';
  daqui = datas.find((x) => x.rotulo === escolhido).dias;
  // Vida de cada um daqui a alguns dias, se ninguém for atendido até lá.
  const vidaEm = (p) => (daqui ? curva(p, agora, daqui, 2).at(-1).vida : p.vida);
  // A mesma regra do botão da ala e do gráfico de visitas, para os três dizerem o mesmo número.
  const pede = (a, p) => p.admitido && pedeVisita({ ...p, agora: agora + daqui * DIA }) && atendivel(a.id);
  const resumo = (achados) => {
    if (achados) return achados.length ? plural(achados.length, 'assunto', 'assuntos') : 'Nada com esse nome.';
    if (!dentro.length) return pac.some(([, p]) => p.admitido) ? 'Nenhum destes entrou na ala ainda.' : semNoticia()?.texto ?? 'Atenda o primeiro paciente e ele começa a ganhar cor.';
    const n = dentro.filter(([a, p]) => pede(a, p)).length;
    const quem = datas.find((x) => x.rotulo === escolhido);
    if (!daqui) return n ? `${n} de ${dela.length} ${n === 1 ? 'pede' : 'pedem'} visita hoje.` : 'Ninguém aqui pede visita hoje.';
    const la = quem.nome ? `Na ${quem.nome}, ${quem.rotulo}` : `Em ${daqui} dias`;
    return `${la}, sem visitas até lá: ${n ? `${n} de ${dela.length} ${n === 1 ? 'vai pedir' : 'vão pedir'} atenção.` : 'ninguém vai pedir atenção.'}`;
  };

  tela.innerHTML = `<section class="faixa mapa-tela">${topo('assuntos')}
    <div class="materias" role="group" aria-label="Matéria">${mats.map((m) => `<a class="m-${m}" href="#mapa-${m}" ${m === materia ? 'aria-current="page"' : ''}>${MATERIAS[m]}</a>`).join('')}</div>
    <div class="mapa-linha"><p class="sec" id="resumo" aria-live="polite"></p><input id="busca" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" maxlength="40" placeholder="Buscar assunto" aria-label="Buscar assunto ou subtema, em todas as matérias" value="${esc(procura)}"></div>
    <div class="casas"></div>
    <div class="mapa-pe"><div class="tempo" role="group" aria-label="Ordem">${Object.entries(ORDENS).map(([k, n]) => `<button type="button" data-ordem="${k}" aria-pressed="${k === ordem}">${n}</button>`).join('')}</div>${dentro.length ? `<div class="futuro"><p class="sec pq" id="rotulo-futuro">Sem revisar, como fica</p><div class="tempo" role="group" aria-labelledby="rotulo-futuro">${datas.map((x) => `<button type="button" data-daqui="${x.rotulo}" aria-pressed="${x.rotulo === escolhido}" ${x.nome ? `title="${esc(x.nome)}" aria-label="${esc(x.nome)}, ${x.rotulo}"` : ''}>${x.rotulo}</button>`).join('')}</div></div>` : ''}</div></section>`;

  // Com mais de quatro matérias a fila rola no celular: a aberta fica à vista.
  const fila = $('.materias', tela);
  fila.scrollLeft = $('[aria-current]', fila).offsetLeft - fila.offsetLeft - 40;

  // Pelo nome ou por um subtema; o subtema achado aparece no lugar da porcentagem.
  function achar() {
    const t = semAcento(procura);
    if (!t) return null;
    return ordenar(pac).map(([a, p]) => {
      const sub = (SUBTEMAS[a.id] ?? []).find((x) => semAcento(x).includes(t));
      return semAcento(a.nome).includes(t) ? [a, p] : sub ? [a, p, sub] : null;
    }).filter(Boolean);
  }
  let laminas = [];
  function pintar() {
    laminas.forEach(({ el, a, p, sub }) => {
      const chama = Boolean(pede(a, p));
      el.classList.toggle('pede', chama);
      el.setAttribute('aria-label', `${a.nome}: ${p.admitido ? `${NOME_ESTADO[estado(vidaEm(p), true)]}, ${pctVida(vidaEm(p))}` : 'na espera'}${chama ? ', pede visita' : ''}${sub ? `, tem ${sub}` : ''}`);
      $('span', el).textContent = sub ?? (p.admitido ? pctVida(vidaEm(p)) : 'na espera');
    });
  }
  function mostrar() {
    const achados = achar();
    laminas.forEach(({ o }) => o.destruir());
    const lista = achados ?? ordenar(dela);
    $('.casas', tela).innerHTML = lista.map(([a, p]) => `<a href="#p-${esc(a.id)}" data-lamina="${esc(a.id)}" class="m-${a.materia}${p.admitido ? '' : ' esp'}"><div class="org" data-org="${esc(a.id)}"></div><b>${esc(partido(a.nome))}</b><span></span></a>`).join('');
    laminas = $$('[data-lamina]', tela).map((el, n) => { const [a, p, sub] = lista[n]; return { el, a, p, sub, o: organismo($('.org', el), a.id, daqui && p.admitido ? { vida: vidaEm(p) } : {}) }; });
    pintar();
    $('#resumo', tela).textContent = resumo(achados);
    fila.classList.toggle('apagada', Boolean(achados));
  }
  mostrar();
  $('#busca', tela).addEventListener('input', (e) => { procura = e.target.value; mostrar(); });
  $('.mapa-pe', tela).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (b.dataset.ordem) { ordem = b.dataset.ordem; guarda.gravar('ordem', ordem); mostrar(); return; }
    escolhido = b.dataset.daqui;
    daqui = datas.find((x) => x.rotulo === escolhido).dias;
    $('#resumo', tela).textContent = resumo(achar());
    laminas.forEach(({ p, o }) => { if (p.admitido) o.definir({ vida: daqui ? vidaEm(p) : undefined }); });
    pintar();
  });
  return () => laminas.forEach(({ o }) => o.destruir());
}

function desempenho(tela) {
  const agora = Date.now();
  const itens = respostas(56);
  const tem = base.dep.sessoes.length || base.dep.erros.length;
  const evolucao = COM_QUESTOES.map((m) => [m, semanas(itens, m)]);
  // Motivos vêm dos erros registrados à mão e da correção das provas.
  const motivos = [...base.dep.erros.filter((e) => !e.q).map((e) => e.tipo), ...base.dep.sessoes.flatMap((s) => s.itens.map((i) => i.motivo)).filter(Boolean)];
  const porTipo = Object.entries(TIPOS_ERRO).map(([k, n]) => [n, motivos.filter((x) => x === k).length]).sort((a, b) => b[1] - a[1]);
  tela.innerHTML = `<section class="faixa mapa-tela">${topo('desempenho')}${tem ? '' : `<p class="sec" style="margin-top:28px">${semNoticia()?.texto ?? 'Os números aparecem depois da primeira visita.'}</p>`}</section>${tem ? `
  <section class="faixa painel"><h2>Seu acerto por matéria</h2><p class="sec">Últimas quatro semanas, uma coluna para cada.</p><div class="evolucao">${evolucao.map(([m, s]) => linhaDeEvolucao(m, s)).join('')}</div>${evolucao.some(([, s]) => s.colunas.some((x) => x.n > 0 && x.n < 5)) ? '<p class="sec pq" style="margin-top:12px">Coluna só com contorno: menos de 5 questões na semana.</p>' : ''}</section>
  <section class="faixa painel"><h2>Questões por dia</h2><p class="sec">Últimos 28 dias.</p>${colunas(feitasPorDia(agora, 28), (v, i) => (i % 7 === 0 ? new Date(v.t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'numeric' }) : i === 27 ? 'hoje' : ''), (v) => `${dataCurta(v.t)}: ${v.n}`)}</section>
  <section class="faixa painel"><h2>Próximas visitas</h2><p class="sec">Quantos pacientes pedem visita em cada um dos próximos 14 dias.</p>${colunas(visitasPorDia(agora, 14), (v, i) => (i ? new Date(v.t).getDate() : 'hoje'), (v) => `${dataCurta(v.t)}: ${v.n}`)}</section>
  <section class="faixa painel"><h2>Por que você erra</h2>${motivos.length ? `<div class="barras">${porTipo.map(([n, q]) => `<div class="barra" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 28px"><span>${n}</span><i><b style="width:${q / motivos.length * 100}%"></b></i><span>${q}</span></div>`).join('')}</div>` : '<p class="sec">Aparece quando você registrar um erro ou marcar o motivo na correção de uma prova.</p>'}</section>` : ''}`;
  return undefined;
}

function registros(tela) {
  tela.innerHTML = `<section class="faixa mapa-tela">${topo('registros')}<div id="fila"></div><div id="registros"></div>
    <p class="sec pq" id="situacao">${situacao()}</p><p class="sec pq">Versão ${VERSAO}</p><p class="sec pq">Questões com o ano: provas do Enem, Inep, licença CC BY-ND 3.0.</p></section>`;
  const listar = () => {
    const quantos = base.dep.sessoes.length + base.dep.erros.length;
    $('#registros', tela).innerHTML = quantos ? `<p class="sec">Excluir um registro desfaz o efeito dele nos pacientes.</p>${linhas(todosRegistros(mostrados))}${quantos > mostrados ? '<button class="bt" id="mais-reg" style="margin-top:20px">Mostrar mais</button>' : ''}` : `<p class="sec">${semNoticia()?.texto ?? 'Cada visita, prova, lista e erro aparece aqui.'}</p>`;
    $('#mais-reg', tela)?.addEventListener('click', (e) => {
      const havia = mostrados;
      mostrados += 20;
      listar();
      // Quem veio pelo teclado segue do primeiro registro novo; o botão que tinha o foco foi refeito.
      if (!e.detail) $$('#registros [data-excluir]', tela)[havia]?.focus({ preventScroll: true });
    });
  };
  listar();
  mostrarFila($('#fila', tela));
  return undefined;
}
