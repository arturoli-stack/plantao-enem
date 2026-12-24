// Quem atender e com quais questões: visitas, rondas, erradas e provas. Funções puras:
// a mesma semente e os mesmos dados dão sempre a mesma sessão.

import { DIA, inicioDoEstudo, momentoDaSessao, pedeVisita, prioridade } from "./memoria.js";

/** @typedef {import("./memoria.js").Paciente} Paciente */
/** @typedef {import("./memoria.js").Registro} Registro */
/** @typedef {import("./dados.js").Sessao} Sessao */
/** @typedef {import("./dados.js").Erro} Erro */

/**
 * @typedef {object} Questao
 * @property {string} id
 * @property {string} assunto
 * @property {string} [sub] subtema, escrito igual em todas as questões dele
 * @property {number} [nivel] de 1 a 3
 * @property {string[]} alternativas
 * @property {number} [correta]
 * @property {number} [enem] ano da prova, nas questões do Enem
 * @property {boolean} [ordem] verdadeiro quando as alternativas não podem ser embaralhadas
 */

/** @typedef {{ tipo: "questao", questao: Questao, ordem: number[] }} ItemQuestao */
/** @typedef {{ tipo: "cartao", erro: Erro }} ItemCartao */
/** @typedef {ItemQuestao | ItemCartao} ItemDeSessao */
/** @typedef {() => number} Sorteio */

const CARTOES_POR_ASSUNTO = 2;
const ASSUNTOS_POR_RONDA = 5;
const NOVOS_POR_RONDA = 2;
/** @type {Record<string, number>} */
const PROVA = { bio: 10, qui: 10, fis: 10, mat: 15 };

// ---------- listas ----------

/** @param {string | number} semente @returns {Sorteio} */
function criarSorteio(semente) {
  let h = 2166136261;
  for (const c of String(semente ?? 0)) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @template T @param {T[]} lista @param {Sorteio} sorteio */
function embaralhar(lista, sorteio) {
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/**
 * Embaralha dando às questões do Enem o dobro da chance de sair antes: são o que mais se parece
 * com a prova, e assim elas são maioria também nas matérias em que o banco tem mais das outras.
 * @template T @param {T[]} lista @param {Sorteio} sorteio
 */
const preferirEnem = (lista, sorteio) => lista
  .map((x) => ({ x, k: sorteio() ** (/** @type {{ enem?: number }} */ (x).enem ? 0.5 : 1) }))
  .sort((a, b) => b.k - a.k)
  .map(({ x }) => x);

/** @template {{ id: string }} T @param {T[] | undefined} lista @returns {T[]} */
const unicos = (lista) => [...new Map((lista ?? []).filter((x) => x?.id).map((x) => [x.id, x])).values()];

/** @template T @param {T[]} lista @param {(x: T) => string} chave @returns {Map<string, T[]>} */
function agrupar(lista, chave) {
  const grupos = new Map();
  for (const x of lista) {
    const k = chave(x);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(x);
  }
  return grupos;
}

/**
 * Reordena em rodadas: ninguém repete a chave antes de as outras terem passado. Dentro
 * da rodada vale a ordem que a lista já tinha.
 * @template T
 * @param {T[]} lista
 * @param {(x: T) => string} chave
 * @returns {T[]}
 */
function emRodadas(lista, chave) {
  const vezes = new Map();
  return lista
    .map((x) => {
      const k = chave(x);
      const rodada = vezes.get(k) ?? 0;
      vezes.set(k, rodada + 1);
      return { x, rodada };
    })
    .sort((a, b) => a.rodada - b.rodada)
    .map(({ x }) => x);
}

/** @param {string} idAssunto */
const materiaDe = (idAssunto) => idAssunto.split("-")[0];

/** @param {Paciente[] | Map<string, Paciente>} pacientes */
const emLista = (pacientes) => (Array.isArray(pacientes) ? pacientes : [...(pacientes?.values() ?? [])]);

// ---------- o que perguntar ----------

/**
 * Separa pelo que já aconteceu, cada grupo do mais antigo ao mais novo. `descansa` diz
 * quem fica à parte, para só aparecer se faltar o resto.
 * @template {{ id: string }} T
 * @param {T[]} lista
 * @param {Record<string, Registro>} vistos
 * @param {(v: Registro) => boolean} descansa
 * @param {Sorteio} sorteio
 */
function separar(lista, vistos, descansa, sorteio) {
  /** @param {T} x */
  const quando = (x) => vistos[x.id]?.ult ?? 0;
  /** @type {{ erradas: T[], ineditas: T[], certas: T[], descansam: T[] }} */
  const grupos = { erradas: [], ineditas: [], certas: [], descansam: [] };
  for (const x of preferirEnem(lista, sorteio).sort((a, b) => quando(a) - quando(b))) {
    const v = vistos[x.id];
    grupos[!v ? "ineditas" : descansa(v) ? "descansam" : v.ok ? "certas" : "erradas"].push(x);
  }
  return grupos;
}

/**
 * O que há para perguntar de um assunto, na ordem em que convém.
 * @param {Paciente} paciente
 * @param {Questao[]} questoes só as do assunto
 * @param {Erro[]} erros só os do assunto
 * @param {Sorteio} sorteio
 */
function material(paciente, questoes, erros, sorteio) {
  const { agora, itens = {}, cartoes = {} } = paciente;
  const hoje = inicioDoEstudo(agora);
  // Repetir no mesmo dia só testa a lembrança da resposta.
  /** @param {Registro} v */
  const deHoje = (v) => (v.ult ?? 0) >= hoje;
  // Cartão lembrado espera 2, 4, 8 dias, para não ocupar toda visita do assunto; esquecido, recomeça.
  /** @param {Registro} v */
  const aindaLembra = (v) => deHoje(v) || (v.ok && agora - (v.ult ?? 0) < 2 ** v.seguidas * DIA);

  const q = separar(questoes, itens, deHoje, sorteio);
  const c = separar(erros.filter((e) => !e.arquivado), cartoes, aindaLembra, sorteio);
  // Uma errada de outro dia volta em cada visita; o resto é inédito enquanto houver,
  // porque questão nova ensina mais que a repetida.
  // Os subtemas variam dentro de cada grupo: variar não pode adiantar o que já foi acertado.
  const novas = [...q.erradas.slice(0, 1), ...q.ineditas];
  const vistas = [...q.erradas.slice(1), ...q.certas];
  /** @param {Questao} x */
  const sub = (x) => x.sub ?? x.id;
  return {
    questoes: [...emRodadas(novas, sub), ...emRodadas(vistas, sub), ...q.descansam],
    cartoes: [...c.erradas, ...c.ineditas, ...c.certas],
    cartoesDeReserva: c.descansam,
  };
}

/** @param {Questao} questao @param {Sorteio} sorteio @returns {ItemQuestao} */
function itemQuestao(questao, sorteio) {
  const indices = questao.alternativas.map((_, i) => i);
  return { tipo: "questao", questao, ordem: questao.ordem ? indices : embaralhar(indices, sorteio) };
}

/** @param {Erro} erro @returns {ItemCartao} */
const itemCartao = (erro) => ({ tipo: "cartao", erro });

// ---------- visita ----------

/**
 * Itens de um assunto só, das questões fáceis às difíceis, com até dois erros que ele anotou.
 * @param {Paciente} paciente
 * @param {Questao[]} questoes
 * @param {Erro[]} erros
 * @param {number} [n]
 * @param {string | number} [semente]
 * @returns {ItemDeSessao[]}
 */
export function montarVisita(paciente, questoes, erros, n = 5, semente = 0) {
  const sorteio = criarSorteio(semente);
  const m = material(
    paciente,
    unicos(questoes).filter((q) => q.assunto === paciente.id),
    unicos(erros).filter((e) => e.a === paciente.id),
    sorteio,
  );

  // Assunto sem questões suficientes (pacientes próprios) se completa com cartões.
  const minimoCartoes = Math.min(CARTOES_POR_ASSUNTO, m.cartoes.length, Math.floor(n / 2));
  const escolhidas = m.questoes.slice(0, n - minimoCartoes);
  const cartoes = [...m.cartoes, ...m.cartoesDeReserva].slice(0, Math.max(minimoCartoes, n - escolhidas.length));

  /** @type {ItemDeSessao[]} */
  const visita = escolhidas.sort((x, y) => (x.nivel ?? 2) - (y.nivel ?? 2)).map((q) => itemQuestao(q, sorteio));
  for (const erro of cartoes) {
    visita.splice(Math.floor(sorteio() * (visita.length + 1)), 0, itemCartao(erro));
  }
  return visita;
}

// ---------- quem atender ----------

/**
 * Quem ainda não entrou, começando pela matéria com menos gente na ala.
 * @param {Paciente[]} todos
 */
function naEspera(todos) {
  const dentro = agrupar(todos.filter((p) => p.admitido), (p) => materiaDe(p.id));
  /** @param {Paciente} p */
  const lotacao = (p) => dentro.get(materiaDe(p.id))?.length ?? 0;
  return todos.filter((p) => !p.admitido).sort((x, y) => lotacao(x) - lotacao(y));
}

/** @param {Paciente} p */
const vistoHoje = (p) => (p.ultimoEstudo ?? 0) >= inicioDoEstudo(p.agora);

/**
 * Quem o app chama agora. O dia começa por quem pede visita; até a sala de espera esvaziar, metade dos atendidos do dia é
 * gente nova: chamando só quem já entrou, o aluno passaria semanas nos primeiros assuntos.
 * @param {Paciente[] | Map<string, Paciente>} pacientes só os que têm o que atender
 * @param {string[]} [preferidos] ids que entram primeiro
 * @returns {Paciente | null} null quando todos já entraram e ninguém pede visita hoje
 */
export function proximo(pacientes, preferidos = []) {
  const todos = emLista(pacientes);
  const pede = prioridade(todos).find(pedeVisita);
  const espera = naEspera(todos);
  const novo = preferidos.map((id) => espera.find((p) => p.id === id)).find(Boolean) ?? espera[0];
  if (!novo || !pede) return pede ?? novo ?? null;
  const vistos = todos.filter(vistoHoje);
  const novos = vistos.filter((p) => (p.entrada ?? 0) >= inicioDoEstudo(p.agora));
  return novos.length * 2 < vistos.length ? novo : pede;
}

/**
 * Cinco assuntos intercalados: quem pede visita há mais tempo e, enquanto houver sala de
 * espera, dois que ainda não entraram. Quem não pede visita hoje só completa, e quem já
 * foi visto hoje fica para o fim, senão rondas seguidas cairiam sempre nos mesmos.
 * @param {Paciente[] | Map<string, Paciente>} pacientes
 * @param {Questao[]} questoes
 * @param {Erro[]} erros
 * @param {number} [n]
 * @param {string | number} [semente]
 * @returns {ItemDeSessao[]}
 */
export function montarRonda(pacientes, questoes, erros, n = 10, semente = 0) {
  const sorteio = criarSorteio(semente);
  const todos = emLista(pacientes);
  const doAssunto = agrupar(unicos(questoes), (q) => q.assunto);
  const errosDele = agrupar(unicos(erros), (e) => e.a);

  /** @param {Paciente[]} grupo */
  const comMaterial = (grupo) =>
    grupo
      .map((p) => material(p, doAssunto.get(p.id) ?? [], errosDele.get(p.id) ?? [], sorteio))
      .filter((m) => m.questoes.length || m.cartoes.length);
  /** @param {Paciente} p */
  const vistoEm = (p) => (vistoHoje(p) ? p.ultimoEstudo ?? 0 : 0);
  const admitidos = prioridade(todos);
  const pedem = comMaterial(admitidos.filter(pedeVisita));
  const descansam = comMaterial(admitidos.filter((p) => !pedeVisita(p)).sort((x, y) => vistoEm(x) - vistoEm(y)));
  const novos = comMaterial(emRodadas(naEspera(embaralhar(todos, sorteio)), (p) => materiaDe(p.id)));

  const vagas = Math.min(ASSUNTOS_POR_RONDA, n);
  const daAla = Math.max(0, vagas - Math.min(NOVOS_POR_RONDA, novos.length));
  const filas = [
    ...pedem.slice(0, daAla),
    ...novos.slice(0, NOVOS_POR_RONDA),
    ...pedem.slice(daAla),
    ...novos.slice(NOVOS_POR_RONDA),
    ...descansam,
  ].map((m, i) => {
    /** @type {ItemDeSessao[]} */
    const fila = m.questoes.map((q) => itemQuestao(q, sorteio));
    // O cartão entra cedo em metade dos assuntos, para a ronda não virar só cartões.
    fila.splice(i % 2 ? 2 : 1, 0, ...m.cartoes.slice(0, CARTOES_POR_ASSUNTO).map(itemCartao));
    return fila;
  });

  const ativas = filas.splice(0, vagas);
  /** @type {ItemDeSessao[]} */
  const ronda = [];
  while (ronda.length < n && ativas.length) {
    for (let i = 0; i < ativas.length && ronda.length < n; i++) {
      ronda.push(...ativas[i].splice(0, 1));
      if (ativas[i].length) continue;
      const [outra] = filas.splice(0, 1);
      if (outra) ativas[i] = outra;
      else ativas.splice(i--, 1);
    }
  }
  return ronda;
}

// ---------- erradas ----------

/**
 * Questões cuja última resposta foi errada, em branco ou no chute. Acertar depois tira da lista.
 * Vêm da mais antiga à mais nova, alternando matérias e assuntos: as erradas de uma
 * prova têm todas o mesmo horário, e sem alternar sairiam só as da primeira matéria.
 * @template {{ id: string, assunto?: string }} Q
 * @param {Q[]} questoes
 * @param {Sessao[]} sessoes
 * @returns {Q[]}
 */
export function pendentes(questoes, sessoes) {
  /** @type {Map<string, { t: number, ok: boolean }>} */
  const ultima = new Map();
  for (const s of sessoes) {
    const t = momentoDaSessao(s) ?? 0;
    for (const i of s.itens) {
      if (i.q && t >= (ultima.get(i.q)?.t ?? 0)) ultima.set(i.q, { t, ok: i.ok && !i.chute });
    }
  }
  /** @param {Q} q */
  const quando = (q) => ultima.get(q.id)?.t ?? 0;
  /** @param {Q} q */
  const assunto = (q) => q.assunto ?? q.id;
  const erradas = unicos(questoes)
    .filter((q) => ultima.get(q.id)?.ok === false)
    .sort((x, y) => quando(x) - quando(y) || (x.id < y.id ? -1 : 1));
  return emRodadas(emRodadas(erradas, assunto), (q) => materiaDe(assunto(q)));
}

/**
 * @param {Questao[]} questoes
 * @param {Sessao[]} sessoes
 * @param {number} [n]
 * @param {string | number} [semente]
 */
export function montarRefazer(questoes, sessoes, n = 10, semente = 0) {
  const sorteio = criarSorteio(semente);
  return embaralhar(pendentes(questoes, sessoes).slice(0, n), sorteio).map((q) => itemQuestao(q, sorteio));
}

// ---------- prova ----------

/**
 * Reparte `n` vagas pelos grupos conforme o peso. Cada grupo leva a sua parte exata,
 * arredondada para cima ou para baixo por sorteio. O que faltar em um sai dos outros.
 * @template T
 * @param {T[][]} grupos
 * @param {(grupo: T[]) => number} peso
 * @param {number} n
 * @param {Sorteio} sorteio
 * @returns {T[]}
 */
function repartir(grupos, peso, n, sorteio) {
  const passo = grupos.reduce((s, g) => s + peso(g), 0) / n;
  // Marcas igualmente espaçadas numa régua em que cada grupo ocupa o seu peso.
  let marca = sorteio() * passo;
  let fim = 0;
  /** @type {T[]} */
  const dentro = [];
  /** @type {T[][]} */
  const sobras = [];
  for (const g of grupos) {
    fim += peso(g);
    let vagas = 0;
    for (; marca < fim; marca += passo) vagas++;
    dentro.push(...g.slice(0, vagas));
    sobras.push(g.slice(vagas));
  }
  for (let k = 0; dentro.length < n && sobras.some((s) => k < s.length); k++) dentro.push(...sobras.flatMap((s) => s.slice(k, k + 1)));
  return dentro.slice(0, n);
}

/**
 * Prova com questões de cada matéria, assuntos na proporção dos pesos e subtemas variados.
 * @param {Questao[]} questoes
 * @param {string | number} [semente]
 * @param {object} [opcoes]
 * @param {Record<string, number>} [opcoes.receita] quantas de cada matéria
 * @param {string[] | null} [opcoes.assuntos] limita o sorteio; null vale todos
 * @param {Record<string, number>} [opcoes.vistas] última vez de cada questão, para as inéditas virem primeiro
 * @param {Record<string, number>} [opcoes.pesos] quanto cada assunto pesa no sorteio; quem falta vale o mesmo que os outros da matéria
 */
export function montarProva(questoes, semente = 0, { receita = PROVA, assuntos = null, vistas = {}, pesos = {} } = {}) {
  const sorteio = criarSorteio(semente);
  const permitidas = unicos(questoes).filter((q) => !assuntos || assuntos.includes(q.assunto));
  const porMateria = agrupar(permitidas, (q) => materiaDe(q.assunto));

  /** @param {string} materia */
  const escolher = (materia) => {
    const sorteadas = preferirEnem(porMateria.get(materia) ?? [], sorteio).sort((x, y) => (vistas[x.id] ?? 0) - (vistas[y.id] ?? 0));
    /** @param {Questao[]} l */
    const variar = (l) => emRodadas(l, (q) => q.sub ?? q.id);
    const porAssunto = [...agrupar(sorteadas, (q) => q.assunto).values()]
      .map((l) => [...variar(l.filter((q) => !vistas[q.id])), ...variar(l.filter((q) => vistas[q.id]))]);
    const n = receita[materia] ?? 0;
    return n > 0 ? repartir(embaralhar(porAssunto, sorteio), (l) => pesos[l[0].assunto] ?? 1, n, sorteio) : [];
  };

  const natureza = embaralhar(["bio", "qui", "fis"].flatMap(escolher), sorteio);
  const matematica = embaralhar(escolher("mat"), sorteio);
  return [...natureza, ...matematica].map((q) => itemQuestao(q, sorteio));
}
