// O que é um registro: a forma que ele tem, como duas cópias se juntam e o que as telas
// recebem dele. Funções puras, sem armazenamento nem nuvem.
//
// Cada registro carrega `mod` (momento da alteração), `g` (geração) e, se foi excluído,
// `apagado`. Juntar duas cópias dá o mesmo resultado em qualquer ordem, então aparelhos e
// abas convergem sem coordenação.

/** @typedef {"conteudo" | "interpretacao" | "conta" | "tempo" | "duvida"} Motivo */

/**
 * Uma resposta.
 * @typedef {object} Item
 * @property {string | null} q id da questão; nulo em cartão e em lista feita fora
 * @property {string | null} e id do erro anotado, quando é cartão
 * @property {string} a id do assunto
 * @property {boolean} ok
 * @property {number} [ms] tempo gasto
 * @property {number | null} [r] em prova, a alternativa escolhida
 * @property {number[]} [o] em prova, a ordem em que as alternativas apareceram
 * @property {true} [branco] deixada em branco na prova
 * @property {true} [chute] certa sem certeza: volta para as pendentes, e a vida não muda
 * @property {Motivo} [motivo] por que errou, marcado na correção
 * @property {number} [t] em prova que se fechou sozinha, quando a resposta foi dada
 */

/**
 * @typedef {object} Sessao
 * @property {string} id
 * @property {"visita" | "ronda" | "prova" | "cartoes" | "lista"} tipo "lista" é o que foi feito fora do app
 * @property {number} inicio
 * @property {number} fim
 * @property {Item[]} itens
 * @property {string} [nome] da prova
 * @property {string} [origem] de onde veio a lista; "refazer" na ronda de erradas
 * @property {true} [rascunho] fechou-se sozinha: o tempo acabou ou o atendimento foi abandonado
 * @property {boolean} [apagado]
 */

/** @typedef {{ id: string, a: string, ts: number, tipo: Motivo, frente: string, verso: string, origem: string, arquivado: boolean, q?: string, apagado?: boolean }} Erro `q`: a questão daqui de que saiu o flashcard; erro de fora não tem */
/** @typedef {{ id: string, nome: string, materia: "bio" | "qui" | "fis" | "mat" | "hum" | "lin", ts: number }} Proprio */

// "lista" é o que foi feito fora do app: itens sem questão, só assunto e acerto.
const TIPOS_SESSAO = ["visita", "ronda", "prova", "cartoes", "lista"];
const TIPOS_ERRO = ["conteudo", "interpretacao", "conta", "tempo", "duvida"];
const MATERIAS = ["bio", "qui", "fis", "mat", "hum", "lin"];

/** @param {unknown} x @returns {x is Record<string, any>} */
export const objeto = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
/** @param {unknown} x @returns {x is number} */
export const finito = (x) => typeof x === "number" && Number.isFinite(x);
const numero = (x) => (finito(x) && x > 0 ? x : 0);
export const texto = (x) => (typeof x === "string" ? x : "");
export const copiar = (x) => JSON.parse(JSON.stringify(x));

// Texto igual para conteúdo igual, seja qual for a ordem das chaves.
const canones = new WeakMap();
export function canon(x) {
  if (!x || typeof x !== "object") return JSON.stringify(x) ?? "null";
  if (!canones.has(x)) {
    const partes = Array.isArray(x)
      ? `[${x.map(canon)}]`
      : `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`)}}`;
    canones.set(x, partes);
  }
  return canones.get(x);
}

// Texto que vai para o aparelho. O Safari conta em dobro a gravação que tiver um só
// caractere fora do Latin-1, como as aspas curvas do teclado do iPhone.
const textos = new WeakMap();
export function textoDe(r) {
  if (!textos.has(r)) {
    textos.set(r, JSON.stringify(r).replace(/[\u0100-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`));
  }
  return textos.get(r);
}
export const igual = (x, y) => x === y || textoDe(x) === textoDe(y) || canon(x) === canon(y);

// A nuvem só aceita alguns caracteres no nome do documento.
export const nomeDoc = (id) => id.replace(/[^A-Za-z0-9_-]/g, (c) => `~${c.charCodeAt(0).toString(16)}`);

/** Id com sinal de marcação não é do app e poderia virar código numa tela. @param {unknown} x @returns {x is string} */
export const idLimpo = (x) => typeof x === "string" && x !== "" && !/[<>"'&]/.test(x);
/** Os números de 0 a n - 1, cada um uma vez. @param {unknown} o @returns {o is number[]} */
export const permutacao = (o) => Array.isArray(o) && o.length > 1 && [...o].sort((x, y) => x - y).every((x, i) => x === i);

// ---------- formato ----------

// Estes campos vão parar na tela: só entra o que tem a forma certa. `mm` é o momento em
// que o motivo foi marcado; antes da 2.0 ele valia o da sessão inteira. `mc` é o do chute,
// marcado ou desmarcado; registro anterior à 1.99 não tem.
function itemDe(i, mod) {
  if (!objeto(i) || !texto(i.a) || typeof i.ok !== "boolean") return null;
  const { ms, r, o, branco, chute, motivo, mm, mc, t, ...resto } = i;
  /** @type {Record<string, any>} */
  const item = { ...resto, q: texto(i.q) || null, e: texto(i.e) || null };
  if (finito(ms) && ms >= 0) item.ms = ms;
  if (r === null || (Number.isInteger(r) && r >= 0)) item.r = r;
  if (permutacao(o)) item.o = o;
  if (branco === true) item.branco = true;
  if (chute === true) item.chute = true;
  if (numero(mc)) item.mc = mc;
  if (numero(t)) item.t = t;
  if (TIPOS_ERRO.includes(motivo) || (motivo === null && numero(mm))) {
    item.motivo = motivo;
    item.mm = numero(mm) || mod;
  }
  return item;
}

const FORMATO = {
  sessoes(x, mod) {
    if (!TIPOS_SESSAO.includes(x.tipo) || !finito(x.inicio) || !Array.isArray(x.itens)) return null;
    const { nome, origem, rascunho, ...resto } = x;
    return {
      ...resto,
      ...(texto(nome) && { nome }),
      ...(texto(origem) && { origem }),
      ...(rascunho === true && { rascunho }),
      fim: finito(x.fim) ? x.fim : x.inicio,
      itens: x.itens.map((i) => itemDe(i, mod)).filter(Boolean),
    };
  },
  erros(x) {
    if (!texto(x.a) || !finito(x.ts)) return null;
    return {
      ...x,
      tipo: TIPOS_ERRO.includes(x.tipo) ? x.tipo : "conteudo",
      frente: texto(x.frente),
      verso: texto(x.verso),
      origem: texto(x.origem),
      arquivado: x.arquivado === true,
    };
  },
  proprios(x) {
    const nome = texto(x.nome).trim();
    return nome && MATERIAS.includes(x.materia) ? { ...x, nome, ts: numero(x.ts) } : null;
  },
  config(x) {
    if (!objeto(x.valores)) return null;
    const mods = objeto(x.mods) ? x.mods : {};
    const chaves = Object.keys(x.valores);
    return { id: "geral", valores: x.valores, mods: Object.fromEntries(chaves.map((k) => [k, numero(mods[k])])) };
  },
};

export function normalizar(colecao, bruto) {
  if (!objeto(bruto) || !idLimpo(bruto.id) || nomeDoc(bruto.id).length > 200) return null;
  if (colecao === "config") return FORMATO.config(bruto);
  const meta = { mod: numero(bruto.mod), g: numero(bruto.g) };
  if (bruto.apagado === true) return { id: bruto.id, apagado: true, ...meta };
  const { apagado, ...resto } = bruto;
  const reg = FORMATO[colecao](resto, meta.mod);
  return reg && { ...reg, ...meta };
}

// ---------- junção ----------

function juntarConfig(x, y) {
  const r = { id: "geral", valores: {}, mods: {} };
  for (const k of new Set([...Object.keys(x.valores), ...Object.keys(y.valores)])) {
    const mx = x.mods[k] ?? -1;
    const my = y.mods[k] ?? -1;
    const deX = mx > my || (mx === my && canon(x.valores[k]) >= canon(y.valores[k]));
    r.valores[k] = (deX ? x : y).valores[k];
    r.mods[k] = Math.max(mx, my);
  }
  return r;
}

const respondidas = (s) => s.itens.filter((i) => !i.branco).length;

// Geração maior vence; na mesma geração a exclusão vence qualquer edição, mesmo a feita
// depois num aparelho que ainda não sabia dela. Entre sessões, a que alguém terminou vence
// a que se fechou sozinha, e a que tem mais respostas vence a que parou antes.
function comparar(x, y) {
  const d = x.g - y.g || Number(Boolean(x.apagado)) - Number(Boolean(y.apagado));
  if (d || x.apagado || !x.itens) return d || x.mod - y.mod;
  return Number(!x.rascunho) - Number(!y.rascunho) || respondidas(x) - respondidas(y) || x.mod - y.mod;
}

// O que tem marca própria não desempata: cada um se resolve em `completar`.
const semMarcas = (s) => canon({ ...s, itens: s.itens?.map(({ motivo, mm, mc, chute, ...i }) => (chute && !mc ? { ...i, chute } : i)) ?? null });

// Duas cópias da mesma sessão se completam questão a questão: de cada uma valem o motivo e o
// chute marcados por último e, se as duas se fecharam sozinhas, também a resposta dada por último.
function completar(vale, outra) {
  const sozinhas = Boolean(vale.rascunho && outra.rascunho);
  let mudou = false;
  const itens = vale.itens.map((i, n) => {
    const j = outra.itens[n];
    if (!j || j.q !== i.q) return i;
    const resposta = sozinhas && (j.t ?? 0) > (i.t ?? 0) ? j : i;
    const marca = (j.mm ?? 0) > (i.mm ?? 0) || (j.mm && j.mm === i.mm && canon(j.motivo) > canon(i.motivo)) ? j : i;
    const doChute = (j.mc ?? 0) > (i.mc ?? 0) || (j.mc && j.mc === i.mc && j.chute && !i.chute) ? j : i;
    if (resposta === i && marca === i && doChute === i) return i;
    mudou = true;
    const { motivo, mm, mc, chute, ...resto } = resposta;
    const chutou = doChute.mc ? doChute.chute : chute;
    return { ...resto, ...((marca.mm || marca.motivo) && { motivo: marca.motivo, mm: marca.mm }), ...(chutou && { chute: chutou }), ...(doChute.mc && { mc: doChute.mc }) };
  });
  const mod = sozinhas ? Math.max(vale.mod, outra.mod) : vale.mod;
  return mudou || mod !== vale.mod ? { ...vale, mod, itens } : vale;
}

export function juntar(colecao, x, y) {
  if (x === y) return x;
  if (colecao === "config") return juntarConfig(x, y);
  const d = comparar(x, y) || (semMarcas(x) >= semMarcas(y) ? 1 : -1);
  const [vale, outra] = d > 0 ? [x, y] : [y, x];
  return colecao === "sessoes" && x.g === y.g && !vale.apagado ? completar(vale, outra) : vale;
}

// ---------- o que as telas recebem ----------

export const semMeta = ({ mod, g, ...resto }) => resto;

export function paraTela(r) {
  const c = copiar(semMeta(r));
  for (const i of c.itens ?? []) {
    delete i.mm;
    delete i.mc;
    if (i.motivo === null) delete i.motivo;
  }
  return c;
}

// Cada modelo de prova tem a sua chave, para um aparelho não apagar o modelo guardado em
// outro. Até a 1.3 eles ficavam juntos em `modelos`, que continua a ser lido.
export const MODELO = "modelo:";
export function modelosDe(valores) {
  const antigos = (Array.isArray(valores.modelos) ? valores.modelos : []).filter((m) => !Object.hasOwn(valores, MODELO + m?.id));
  const novos = Object.keys(valores).filter((k) => k.startsWith(MODELO) && valores[k]).sort();
  return [...antigos, ...novos.map((k) => valores[k])];
}

export function configParaTela(valores) {
  const soltas = Object.entries(valores).filter(([k]) => k !== "modelos" && !k.startsWith(MODELO));
  const temModelos = soltas.length < Object.keys(valores).length;
  return copiar({ ...Object.fromEntries(soltas), ...(temModelos && { modelos: modelosDe(valores) }) });
}
