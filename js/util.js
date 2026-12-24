export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const DIA = 864e5;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Marcação do conteúdo: ^{} e _{}, fração {a//b} e raiz √{} viram elementos, o resto é texto.
// O número não se separa da unidade nem do cifrão na quebra de linha.
const UNIDADE = /(\d) (?=(?:[kcmnµ]?m|[kmµ]?g|mL|L|mol|k?J|k?Pa|k?W|kWh|k?V|N|Hz|s|h|min|°C|K|UT|atm|UA)(?![\p{L}\d]))/gu;
const MARCAS = { '^': (x) => `<sup>${x}</sup>`, _: (x) => `<sub>${x}</sub>`, '√': (x) => `<span class="raiz">√<span>${x}</span></span>` };
function marca(t) {
  const x = t.slice(t.indexOf('{') + 1, -1);
  if (MARCAS[t[0]]) return MARCAS[t[0]](x);
  const [a, b] = x.split('//');
  return b === undefined ? x : `<span class="frac"><span>${a}</span><i>/</i><span>${b}</span></span>`;
}
/** De dentro para fora: a raiz pode ter fração, e a fração, expoente. */
function porDentro(t) {
  const novo = t.replace(/[\^_√]?\{[^{}]*\}/g, marca);
  return novo === t ? t : porDentro(novo);
}
export const fmt = (s) => porDentro(esc(s).replace(UNIDADE, '$1\u00a0').replace(/R\$ (?=\d)/g, 'R$\u00a0')
  .replace(/(\p{L})\u20d7/gu, '<span class="vetor">$1</span>')); // a seta do vetor não existe na maioria das letras: é desenhada

export const erroComum = (s) => (s ? `<p class="sec">Erro comum: ${fmt(/^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s)}</p>` : '');

const TRACOS = {
  ala: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  mapa: '<circle cx="7" cy="8" r="4"/><circle cx="17.500" cy="6.500" r="2.500"/><circle cx="15.500" cy="16" r="5"/><circle cx="5.500" cy="18" r="2"/>',
  prova: '<circle cx="12" cy="13" r="8"/><path d="M12 8.5V13l3 2M9.5 2.5h5"/>',
  registrar: '<path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.500 19z"/><path d="M14.500 6l3.500 3.500"/>',
  certo: '<path d="M4.500 12.500l5 5 10-11"/>',
  falha: '<path d="M6 6l12 12M18 6L6 18"/>',
  voltar: '<path d="M14.500 5l-7 7 7 7"/>',
  seguir: '<path d="M4.500 12h15M13 5.500l6.500 6.500-6.500 6.500"/>',
  ronda: '<path d="M20 12a8 8 0 1 1-2.500-5.800"/><path d="M20.500 3v4.500H16"/>',
  corte: '<circle cx="6.500" cy="7" r="2.500"/><circle cx="6.500" cy="17" r="2.500"/><path d="M8.700 8.300L20 16.500M8.700 15.700L20 7.500"/>',
  marca: '<path d="M6.500 3.500h11v17L12 16.500l-5.500 4z"/>',
  lixo: '<path d="M4.500 6.500h15M9 6.500V4h6v2.500M6.500 6.500l1 14h9l1-14"/>',
  conteudo: '<path d="M12 6.500C10 5 7 4.500 3.500 4.500v13.500c3.500 0 6.500.500 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500zM12 6.500V20"/>',
  interpretacao: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  conta: '<path d="M4 7.500h6M7 4.500v6M14 7.500h6M4.500 14.500l5 5M9.500 14.500l-5 5M14 15.500h6M14 18.500h6"/>',
  tempo: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  duvida: '<path d="M12 20.500V13M12 13C12 9 6 9.500 6 4.500M12 13c0-4 6-3.500 6-8.500M3.500 7L6 4.500 8.500 7M15.500 7L18 4.500 20.500 7"/>',
  menos: '<path d="M5 12h14"/>',
  arquivo: '<path d="M4 4.500h16v4.500H4zM5.500 9v10.500h13V9M9.500 13h5"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
};
export const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${TRACOS[n]}</svg>`;

export const novoId = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const pct = (v) => `${Math.round(v * 100)}%`;
// Vida arredonda para baixo: 69,6% ainda é instável e não pode aparecer como 70%.
export const pctVida = (v) => `${Math.floor(v * 100 + 1e-9)}%`;
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export const inicioDoDia = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
// Diferença em dias de calendário; o arredondamento absorve mudança de horário de verão.
export const diasEntre = (a, b) => Math.round((inicioDoDia(b) - inicioDoDia(a)) / DIA);
// Um formatador só: criar outro a cada data pesava no Mapa, que escreve dezenas.
const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
export const dataCurta = (ms) => { const d = new Date(ms); return Number.isNaN(d.getTime()) ? '' : DIA_E_MES.format(d).replace('.', ''); };

export function quando(ms, agora = Date.now()) {
  if (!ms) return 'nunca';
  const d = diasEntre(agora, ms);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d === -1) return 'ontem';
  if (d < 0) return d > -45 ? `há ${-d}\u00a0dias` : dataCurta(ms); // número e unidade não se separam na virada da linha
  return d < 45 ? `em ${d}\u00a0dias` : dataCurta(ms);
}

/** Quem usa teclado segue do título da tela, e o leitor de tela diz onde se chegou. */
export function irAoTitulo(raiz) {
  const h = $('h1', raiz);
  if (h) h.tabIndex = -1;
  (h ?? raiz).focus({ preventScroll: true });
}

/** No lugar de uma tela que não pôde ser montada: o menu volta e há por onde seguir. */
export function semTela(tela, titulo = 'Esta tela não abriu', texto = 'Tente de novo. Seus registros continuam salvos.') {
  document.body.classList.remove('foco');
  tela.innerHTML = `<div class="faixa"><h1>${titulo}</h1><p class="sec" style="margin:14px 0 24px">${texto}</p><div class="linha"><button class="bt pri" id="de-novo">Tentar de novo</button><a class="bt" href="#ala">Voltar à ala</a></div></div>`;
  $('#de-novo', tela).addEventListener('click', () => dispatchEvent(new HashChangeEvent('hashchange')));
}
export const semQuestoes = (tela) => semTela(tela, 'As questões não carregaram', 'Confira a conexão e tente de novo.');

/**
 * O que esta entrada do histórico guarda além do endereço. Vale ao recarregar e ao voltar:
 * `fim`, atendimento já terminado; `prova` e `n`, a correção aberta e a questão dela.
 */
export const daEntrada = () => { try { return history.state ?? {}; } catch { return {}; } };
export function lembrarNaEntrada(dados, endereco = '') { try { history.replaceState(dados, '', endereco); } catch { /* moldura que não deixa mudar o endereço */ } }

let relogio;
export function avisar(texto, ms = 3200, acao = null) {
  const el = $('#aviso');
  const parar = () => clearTimeout(relogio);
  // Escondido, o aviso fica vazio: um "Desfazer" invisível ainda receberia foco.
  const sumir = () => { el.classList.remove('on', 'com-acao'); parar(); relogio = setTimeout(() => { el.textContent = ''; }, 300); };
  const contar = () => { if (el.classList.contains('on')) { parar(); relogio = setTimeout(sumir, ms); } };
  el.textContent = texto;
  el.classList.toggle('com-acao', Boolean(acao));
  if (acao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = acao.rotulo;
    b.onclick = () => { sumir(); acao.fn(); };
    b.onfocus = parar;
    b.onblur = contar;
    el.append(b);
  }
  // O prazo não corre com o ponteiro ou o foco no aviso.
  el.onpointerenter = parar;
  el.onpointerleave = contar;
  el.classList.add('on');
  contar();
}

export const guarda = {
  ler(k) { try { return JSON.parse(localStorage.getItem('plantao.v1.ui.' + k)); } catch { return null; } },
  gravar(k, v) { try { v == null ? localStorage.removeItem('plantao.v1.ui.' + k) : localStorage.setItem('plantao.v1.ui.' + k, JSON.stringify(v)); } catch { /* navegação privada */ } },
};

export function confirmar({ titulo, texto, sim, nao = 'Cancelar' }) {
  return new Promise((ok) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h2>${esc(titulo)}</h2><p>${esc(texto)}</p><div class="linha"><button class="bt pri" value="sim">${esc(sim)}</button><button class="bt" value="nao">${esc(nao)}</button></div></form>`;
    d.addEventListener('close', () => { ok(d.returnValue === 'sim'); d.remove(); });
    document.body.append(d);
    d.showModal();
  });
}

// ---------- movimento ----------

/** O número que aparece no fim do Mapa; o de package.json é o mesmo (testes/unidade/versao.test.js). */
export const VERSAO = '2.0';

export const semMovimento = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const CURVA = 'cubic-bezier(.2,.7,.2,1)';

/** Entrada curta de um elemento que acabou de trocar de conteúdo. */
export function entrar(el, dx = 0, ms = 200) {
  if (!el || semMovimento()) return;
  el.animate([{ opacity: 0, transform: `translateX(${dx}px)` }, { opacity: 1, transform: 'none' }], { duration: ms, easing: CURVA });
}

let vez = 0;
let emCurso = null;
export const emTroca = () => Boolean(emCurso);
/** Quem redesenha na hora invalida a troca que ainda não aconteceu. */
export function cancelarTroca() { vez += 1; emCurso?.skipTransition(); }

// No WebKit (Safari e qualquer navegador do iPhone) a troca nativa às vezes derruba a página inteira.
const trocaNativa = () => Boolean(document.startViewTransition) && !navigator.vendor.startsWith('Apple');

const LADO = { frente: 28, tras: -28 };
/**
 * Troca o conteúdo da tela com continuidade. `antes` é o elemento que segue para a tela nova
 * e `depois()` diz quem o recebe lá. Um segundo toque durante a troca muda de tela na hora.
 */
export function trocarTela(fazer, { tipo = 'fundo', antes = null, depois, esperar } = {}) {
  const correndo = emCurso;
  cancelarTroca();
  const minha = vez;
  if (correndo || semMovimento() || document.hidden || !trocaNativa()) {
    fazer();
    if (!correndo) entrar($('#tela'), LADO[tipo]);
    return;
  }
  const raiz = document.documentElement;
  let novo = null;
  raiz.dataset.ida = tipo;
  if (antes) antes.style.viewTransitionName = 'seguido';
  const t = document.startViewTransition(async () => {
    if (antes) antes.style.viewTransitionName = '';
    if (minha !== vez) return;
    fazer();
    if (esperar) await Promise.race([esperar().catch(() => {}), new Promise((ok) => { setTimeout(ok, 250); })]);
    if (minha !== vez) return;
    novo = depois?.() ?? null;
    if (novo) novo.style.viewTransitionName = 'seguido';
  });
  emCurso = t;
  t.ready.catch(() => { /* troca pulada: a tela já mudou */ });
  t.updateCallbackDone.catch((e) => console.error(e));
  const fim = () => {
    if (novo) novo.style.viewTransitionName = '';
    if (emCurso === t) { emCurso = null; delete raiz.dataset.ida; }
  };
  t.finished.then(fim, fim);
}

// Durante a troca o navegador entrega o toque à página inteira, não ao que está sob o dedo.
// Aqui a troca é encerrada e o toque chega a quem devia.
let toque = null;
addEventListener('pointerdown', (e) => {
  toque = emCurso && e.isPrimary && e.button === 0 && e.target === document.documentElement ? { x: e.clientX, y: e.clientY } : null;
  if (toque) emCurso.skipTransition();
}, true);
addEventListener('pointerup', (e) => {
  const t = toque;
  toque = null;
  if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) return;
  const entregar = (resta) => {
    const alvo = document.elementFromPoint(t.x, t.y);
    if (alvo === document.documentElement && resta) { requestAnimationFrame(() => entregar(resta - 1)); return; }
    const c = alvo?.closest('a,button,label,input,select,textarea');
    if (c?.matches('input,select,textarea')) c.focus();
    c?.click();
  };
  entregar(8);
}, true);

/** Mostrador da prova: um anel com um trecho por questão, na cor dos arcos. `arcos`: [{ cor, de, ate, chave }] em frações da volta. */
export const mostrador = (marcas, arcos) => `<svg class="mostrador" viewBox="0 0 400 400" aria-hidden="true"><circle class="trilho" cx="200" cy="200" r="187"/>${arcos.map((a) => `<circle class="arco" data-arco="${a.chave ?? ''}" cx="200" cy="200" r="187" pathLength="100" style="${tracoDoArco(a)}"/>`).join('')}<circle class="escala" cx="200" cy="200" r="187" ${marcasDe(marcas)} transform="rotate(-90 200 200)"/></svg>`;
// O vão entre os trechos tem a mesma largura, sejam 4 ou 90 questões.
const larguraDaMarca = (n) => Math.min(0.5, n * 0.0031);
const marcasDe = (n) => { const k = Math.max(1, n); return `pathLength="${k}" stroke-dasharray="${larguraDaMarca(k)} ${1 - larguraDaMarca(k)}" stroke-dashoffset="${larguraDaMarca(k) / 2}"`; };
const tracoDoArco = ({ cor, de, ate }) => {
  const tam = Math.max(0, (ate - de) * 100);
  return `stroke:var(--${cor});stroke-dasharray:${tam.toFixed(2)} 100;transform:rotate(${(de * 360 - 90).toFixed(2)}deg);opacity:${tam ? 1 : 0}`;
};
/** Muda um mostrador que já está na tela, para os arcos andarem até o lugar novo. */
export function acertarMostrador(svg, marcas, arcos) {
  const k = Math.max(1, marcas);
  $('.escala', svg).setAttribute('pathLength', k);
  $('.escala', svg).setAttribute('stroke-dasharray', `${larguraDaMarca(k)} ${1 - larguraDaMarca(k)}`);
  $('.escala', svg).setAttribute('stroke-dashoffset', larguraDaMarca(k) / 2);
  arcos.forEach((a) => { const c = $(`[data-arco="${a.chave ?? ''}"]`, svg); if (c) c.style.cssText = tracoDoArco(a); });
}

// Nome comprido quebra no lugar certo na coluna estreita do celular.
const PARTIDO = { Estequiometria: 'Estequio\u00admetria', Termoquímica: 'Termo\u00adquímica', Eletroquímica: 'Eletro\u00adquímica', Trigonometria: 'Trigono\u00admetria', Eletricidade: 'Eletri\u00adcidade', Hidrostática: 'Hidros\u00adtática', Cinemática: 'Cine\u00admática', probabilidade: 'probabi\u00adlidade', Porcentagem: 'Porcen\u00adtagem', Exponencial: 'Expo\u00adnencial', Metabolismo: 'Meta\u00adbolismo', energético: 'ener\u00adgético', Fisiologia: 'Fisio\u00adlogia' };
export const partido = (nome) => nome.split(' ').map((x) => PARTIDO[x] ?? x).join(' ');
