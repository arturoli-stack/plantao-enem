// Estado compartilhado pelas telas: depósito, pacientes calculados, conteúdo e organismos.
import { escala } from './anel.js';
import { ASSUNTOS, COM_QUESTOES } from './assuntos.js';
import { calcular } from './nucleo/memoria.js';
import { montar } from './organismo/motor.js';
import { $$, avisar } from './util.js';

export const base = { dep: null, pacientes: new Map(), questoes: [], laminas: new Map() };

export const todos = () => [...ASSUNTOS, ...(base.dep?.proprios ?? [])];
export const assunto = (id) => todos().find((a) => a.id === id);

export const calcularCom = (extra = []) => calcular(
  { sessoes: [...base.dep.sessoes, ...extra], erros: base.dep.erros, assuntos: todos() }, Date.now());
const SO_AQUI = 'Este navegador não deixou salvar. Não feche a página.';
/** O navegador pode recusar a gravação (modo privado, disco cheio). Sem nuvem, isso é perda certa. */
export function avisarSemCopia() {
  const falhou = base.dep.semCopia && (base.dep.modo !== 'nuvem' || base.dep.problema);
  if (falhou) avisar(SO_AQUI, 9000);
  return falhou;
}
/** Para o rascunho de uma prova ou atendimento: avisa uma vez, para não interromper cada questão. */
export function vigiarRascunho() {
  let avisou = false;
  return (guardou) => { if (guardou === false && !avisou) { avisou = true; avisar('Este navegador não deixou salvar. Não feche nem recarregue a página.', 9000); } };
}
// Paciente próprio só tem o que atender enquanto houver erro ativo nele.
export const atendivel = (id) => !id.startsWith('meu-') || base.dep.erros.some((e) => e.a === id && !e.arquivado);

export function recalcular() { base.pacientes = calcularCom(); }

export async function pegar(nome) {
  const r = await fetch(`dados/${nome}.json`);
  if (!r.ok) throw new Error(`${nome}: ${r.status}`);
  return r.json();
}
let pedido;
export function conteudo() {
  pedido ??= Promise.all([
    Promise.all(COM_QUESTOES.flatMap((m) => [pegar(`questoes-${m}`), pegar(`enem-${m}`)])),
    Promise.all(COM_QUESTOES.map((m) => pegar(`laminas-${m}`))),
  ]).then(([q, l]) => {
    base.questoes = q.flat();
    base.laminas = new Map(l.flat().map((x) => [x.assunto, x]));
  }).catch((e) => { pedido = null; throw e; });
  return pedido;
}

const cores = () => {
  const alvo = document.createElement('i');
  document.body.append(alvo);
  const ler = (v) => { alvo.style.color = `var(--${v})`; return getComputedStyle(alvo).color; };
  const r = Object.fromEntries(['bio', 'qui', 'fis', 'mat', 'hum', 'lin', 'inerte'].map((v) => [v, ler(v)]));
  alvo.remove();
  return r;
};
let paleta;
const vivos = new Set();

// Nem o pior caso some da tela: a vida desenhada começa num piso em que a forma ainda se adivinha.
const visivel = (v) => 0.3 + 0.7 * v;

function aparencia(a, p, vida) {
  // Quem ainda espera aparece como desenho a lápis: inteiro, mas sem corante.
  const espera = p ? !p.admitido && vida == null : false;
  return { forma: a.id, cor: espera ? paleta.inerte : paleta[a.materia], corInerte: paleta.inerte, vida: espera ? 1 : visivel(vida ?? p?.vida ?? 1) };
}

// O disco com o anel de fora: aqui o anel mostra quanto de vida há; na prancha, as questões.
const CAMPO = `<svg class="campo" viewBox="0 0 400 400" aria-hidden="true"><circle class="fundo" cx="200" cy="200" r="174"/><circle class="trilho" cx="200" cy="200" r="187"/><circle class="arco" cx="200" cy="200" r="187" pathLength="100" transform="rotate(-90 200 200)"/></svg>`;

/** Desenha um organismo num elemento `.org`. `vida` força um valor; sem ele vale o do paciente. */
export function organismo(caixa, id, { vida, detalhe = 'mini', interativo = false, reserva, aoVivo = false, campo = true } = {}) {
  paleta ??= cores();
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const cheio = detalhe === 'cheio' && campo;
  caixa.innerHTML = cheio ? CAMPO : '';
  caixa.append(canvas);
  const arco = caixa.querySelector('.arco');
  let atual = { id, vida, aoVivo };
  let dono = assunto(id) ?? reserva;
  const ver = () => aparencia(dono = assunto(atual.id) ?? dono, base.pacientes.get(atual.id), atual.vida);
  function moldura() {
    const p = base.pacientes.get(atual.id);
    caixa.style.setProperty('--cor', `var(--${dono.materia})`);
    if (cheio) caixa.style.setProperty('--escala', escala(atual.id).toFixed(3));
    if (!arco) return;
    const v = p?.admitido || atual.aoVivo ? atual.vida ?? p?.vida ?? 0 : 0;
    arco.style.strokeDasharray = `${Math.round(v * 1000) / 10} 100`;
    arco.style.opacity = v > 0.005 ? 1 : 0;
  }
  moldura(); // antes do desenho, que mede a tela: o arco já nasce no lugar
  const m = montar(canvas, { ...ver(), semente: atual.id, detalhe, interativo });
  const o = {
    definir(novo) { atual = { ...atual, ...novo }; m.definir(ver()); moldura(); },
    pulsar: (t) => m.pulsar(t),
    destruir() { vivos.delete(o); m.destruir(); },
  };
  vivos.add(o);
  return o;
}
export const organismos = (raiz) => $$('[data-org]', raiz).map((c) => organismo(c, c.dataset.org));

// Sem organismo na tela, a paleta é lida de novo quando houver um: até lá o estilo pode não ter chegado.
const repintar = () => { paleta = vivos.size ? cores() : null; vivos.forEach((o) => o.definir({})); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repintar);
new MutationObserver(repintar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
