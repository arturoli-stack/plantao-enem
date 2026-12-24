// Atendimentos e provas em andamento. Cada toque fica no aparelho; uma cópia vai, espaçada,
// para a nuvem, porque no iPhone a do aparelho some quando o Safari fecha.
//
// O rascunho tem o id da sessão que vai virar, então dois aparelhos que terminem a mesma
// prova gravam o mesmo registro. Três regras evitam que um desfaça o que o outro fez:
//  1. Duas cópias se juntam questão a questão; em cada uma vale a resposta mais nova.
//  2. A sessão que se fecha sozinha (tempo esgotado, atendimento abandonado) leva a marca
//     `rascunho`: perde para a que alguém terminou e se junta às iguais a ela do mesmo jeito.
//  3. Rascunho de outro aparelho só se continua. Fechar, só 12 horas depois da última mexida.

import { finito, idLimpo, objeto, permutacao } from "./formato.js";

/** @typedef {import("./dados.js").Deposito} Deposito */
/** @typedef {import("./formato.js").Item} Item */
/** @typedef {import("./formato.js").Sessao} Sessao */
/** @typedef {import("./sessao.js").Questao} Questao */

/**
 * Questão de uma prova. `r` é a alternativa escolhida; `m`, se está marcada para rever;
 * `t`, quando a resposta mudou; `p`, a escolhida que ainda não foi confirmada e não conta;
 * `x`, as cortadas.
 * @typedef {{ q: string, ordem: number[], r: number | null, m: boolean, ms: number, t?: number, p?: number, x?: number[], questao?: Questao }} Marcada
 *
 * `min` nulo é prova sem limite de tempo.
 * @typedef {{ id: string, nome: string, min: number | null, inicio: number, atual: number, itens: Marcada[] }} Prova
 *
 * `chave` é o id do assunto, "ronda" ou "refazer". Em `itens`, o que se pergunta; em
 * `sessao.itens`, o que já foi respondido.
 * @typedef {{ chave: string, sessao: Sessao, itens: ({ q: string, o: number[] } | { e: string })[] }} Atendimento
 *
 * @typedef {{ aparelho: string, quando: number }} Marca de quem foi a última mexida, e quando
 * @typedef {(Prova & Marca & { tipo: "prova" }) | (Atendimento & Marca & { tipo: "atendimento", id: string })} Rascunho
 *
 * @typedef {{ id: string, tipo: "prova" | "atendimento", chave: string, nome: string, feitas: number, total: number, quando: number, vencida: boolean }} Resumo
 * @typedef {{ ler: (nome: string) => any, gravar: (nome: string, valor: any) => void }} Gaveta armazenamento do aparelho
 */

const VALIDADE = 12 * 3600000;
// Provas começadas antes de haver modelos não guardavam nome nem tempo: eram todas desta.
const NOME_PADRAO = "Med Performance";
const MIN_PADRAO = 180;

// ---------- formato ----------

/** @param {any} i @returns {Marcada | null} */
function marcada(i) {
  if (!objeto(i) || !idLimpo(i.q) || !permutacao(i.ordem)) return null;
  const existe = (/** @type {any} */ k) => Number.isInteger(k) && k >= 0 && k < i.ordem.length;
  const x = Array.isArray(i.x) ? [...new Set(i.x.filter(existe))] : [];
  return {
    q: i.q, ordem: i.ordem, r: existe(i.r) ? i.r : null, m: i.m === true, ms: finito(i.ms) && i.ms > 0 ? i.ms : 0,
    ...(finito(i.t) && { t: i.t }), ...(existe(i.p) && { p: i.p }), ...(x.length && { x }),
  };
}

/** @param {any} i */
const pergunta = (i) => objeto(i) && (idLimpo(i.e) || (idLimpo(i.q) && permutacao(i.o)));

/**
 * Aceita só o que as telas sabem retomar, seja da nuvem, seja da gaveta de qualquer versão.
 * @param {any} x
 * @returns {Rascunho | null}
 */
export function normalizar(x) {
  if (!objeto(x)) return null;
  const aparelho = idLimpo(x.aparelho) ? x.aparelho : "";
  if (x.tipo === "prova") {
    const itens = Array.isArray(x.itens) ? x.itens.map(marcada) : [];
    if (!idLimpo(x.id) || !finito(x.inicio) || !itens.length || itens.includes(null)) return null;
    const min = "min" in x ? (x.min > 0 ? x.min : null) : MIN_PADRAO;
    const nome = typeof x.nome === "string" ? x.nome : NOME_PADRAO;
    return { tipo: "prova", id: x.id, nome, min, inicio: x.inicio, atual: itens[x.atual] ? x.atual : 0, itens: /** @type {Marcada[]} */ (itens), aparelho, quando: finito(x.quando) ? x.quando : x.inicio };
  }
  const { chave, sessao: s, itens } = x;
  if (!idLimpo(chave) || !objeto(s) || !idLimpo(s.id) || !finito(s.inicio) || !Array.isArray(s.itens) || !s.itens.every((i) => objeto(i) && idLimpo(i.a))) return null;
  if (!Array.isArray(itens) || !itens.length || !itens.every(pergunta)) return null;
  return { tipo: "atendimento", id: s.id, chave, sessao: /** @type {Sessao} */ (s), itens, aparelho, quando: finito(x.quando) ? x.quando : s.inicio };
}

/** @param {{ min: number | null, inicio: number }} prova quando o tempo dela acaba; null se não acaba */
export const limiteDaProva = (prova) => (prova.min ? prova.inicio + prova.min * 60000 : null);

/** @param {Rascunho} r */
const respostas = (r) => (r.tipo === "prova" ? r.itens.filter((i) => i.r !== null).length : r.sessao.itens.length);

/** @param {Rascunho} r */
export const emBranco = (r) => respostas(r) === 0;

/** Se alguém já respondeu alguma coisa nele, mesmo que tenha desmarcado depois. @param {Rascunho} r */
const tocado = (r) => (r.tipo === "prova" ? r.itens.some((i) => i.t) : r.sessao.itens.length > 0);

/** Tempo gasto respondendo. @param {Sessao} s */
const gasto = (s) => s.itens.reduce((t, i) => t + (i.ms || 0), 0);

/**
 * Se a sessão que se fechou sozinha já tem todas as respostas do rascunho.
 * @param {Rascunho} r
 * @param {Sessao | undefined} s
 */
export function tudoEm(r, s) {
  if (!s) return false;
  if (r.tipo === "atendimento") return r.sessao.itens.length <= s.itens.length;
  return r.itens.every((i, n) => (i.t ?? 0) <= (s.itens[n]?.t ?? 0));
}

/**
 * Junta duas cópias do mesmo rascunho. O resultado é o mesmo em qualquer ordem.
 * @param {Rascunho} x
 * @param {Rascunho} y
 * @returns {Rascunho}
 */
export function juntar(x, y) {
  const d = x.quando - y.quando || (JSON.stringify(x) >= JSON.stringify(y) ? 1 : -1);
  const [nova, velha] = d > 0 ? [x, y] : [y, x];
  // No atendimento a resposta não se troca nem se tira: a cópia mais adiantada contém a outra.
  if (nova.tipo === "atendimento" || velha.tipo === "atendimento") return respostas(velha) > respostas(nova) ? velha : nova;
  const itens = nova.itens.map((i, n) => {
    const j = velha.itens[n];
    return j?.q === i.q && (j.t ?? 0) > (i.t ?? 0) ? { ...i, r: j.r, t: j.t } : i;
  });
  return { ...nova, itens };
}

// ---------- este aparelho ----------

/**
 * O que este aparelho faz com o seu rascunho e com os dos outros.
 * @param {object} ambiente
 * @param {() => Deposito} ambiente.dep
 * @param {Gaveta} ambiente.gaveta
 * @param {(id: string) => Questao | undefined} ambiente.questao
 * @param {() => number} ambiente.agora
 */
export function criarAndamento({ dep, gaveta, questao, agora }) {
  /** @type {string | null} */
  let aparelho = null;
  /** Resposta de cada questão da tela na última gravação, para saber o que mudou nela. @type {WeakMap<Marcada, number | null>} */
  const conhecidas = new WeakMap();

  function esteAparelho() {
    aparelho ??= gaveta.ler("aparelho");
    if (!idLimpo(aparelho)) {
      aparelho = `a-${agora().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      gaveta.gravar("aparelho", aparelho);
    }
    return aparelho;
  }

  /** A marca de uma mexida agora, sempre depois da última conhecida, mesmo com o outro relógio adiantado. @param {string} id */
  const marca = (id) => ({ aparelho: esteAparelho(), quando: Math.max(agora(), (dep().rascunhos.get(id)?.quando ?? 0) + 1) });

  /** @param {"prova" | "atendimento"} tipo */
  function naGaveta(tipo) {
    const bruto = gaveta.ler(tipo);
    return normalizar(objeto(bruto) ? { ...bruto, tipo } : null);
  }

  /** O rascunho com o que já foi respondido dele em outra aba ou em outro aparelho. @param {Rascunho} r */
  function comOsOutros(r) {
    const daGaveta = naGaveta(r.tipo);
    const deFora = dep().rascunhos.get(r.id);
    const junto = daGaveta?.id === r.id ? juntar(r, daGaveta) : r;
    return deFora ? juntar(junto, deFora) : junto;
  }

  /**
   * Lê o rascunho da gaveta e a limpa quando ele não serve mais. Sessão fechada sozinha em
   * outro aparelho não o encerra: quem está com ele aberto ainda pode terminar.
   * @param {"prova" | "atendimento"} tipo
   */
  function lerGaveta(tipo) {
    const r = naGaveta(tipo);
    if (r && !dep().entregue(r.id)) return comOsOutros(r);
    if (gaveta.ler(tipo) !== null) gaveta.gravar(tipo, null);
    return null;
  }

  /**
   * Esvazia a gaveta, a não ser que haja nela resposta que ainda não virou registro: a tela
   * que mandou esvaziar pode ser de uma aba que não a conhecia.
   * @param {"prova" | "atendimento"} tipo
   */
  function esvaziar(tipo) {
    const r = naGaveta(tipo);
    if (!r || emBranco(r) || dep().registrado(r)) gaveta.gravar(tipo, null);
    return true;
  }

  /**
   * Devolve falso quando a resposta só existe na página: o aparelho recusou e não há nuvem.
   * @param {Rascunho} r
   * @param {boolean} [mudou]
   */
  function guardar(r, mudou = true) {
    // A gaveta pode estar com o de outra aba; as respostas dele não saem dela sem destino.
    const antes = naGaveta(r.tipo);
    if (antes && antes.id !== r.id && tocado(antes) && !dep().registrado(antes)) {
      if (antes.tipo === "atendimento") dep().salvarSessao(sessaoDoAtendimento(antes));
      else dep().guardarRascunho(antes);
    }
    gaveta.gravar(r.tipo, r);
    if (mudou && tocado(r)) dep().guardarRascunho(r);
    return gaveta.ler(r.tipo)?.quando === r.quando || dep().modo === "nuvem";
  }

  // ---------- atendimento ----------

  const lerAtendimento = () => /** @type {Extract<Rascunho, { tipo: "atendimento" }> | null} */ (lerGaveta("atendimento"));

  /** @param {Atendimento | null} r */
  function gravarAtendimento(r) {
    if (!r) return esvaziar("atendimento");
    return guardar(comOsOutros({ ...r, tipo: "atendimento", id: r.sessao.id, ...marca(r.sessao.id) }));
  }

  /** Dá para continuar? Vale por 12 horas desde a última resposta. @param {(Atendimento & { quando?: number }) | null} r */
  const vigente = (r) => r !== null && agora() - (r.quando ?? r.sessao.inicio) < VALIDADE && r.sessao.itens.length < r.itens.length;

  /** @param {Extract<Rascunho, { tipo: "atendimento" }>} r @returns {Sessao} */
  const sessaoDoAtendimento = (r) => ({ ...r.sessao, fim: r.sessao.inicio + gasto(r.sessao), rascunho: true });

  /** Guarda o que foi respondido no atendimento deste aparelho e o tira da gaveta. */
  function encerrarAtendimento() {
    const r = lerAtendimento();
    if (r && !emBranco(r)) dep().salvarSessao(sessaoDoAtendimento(r));
    gravarAtendimento(null);
  }

  // ---------- prova ----------

  /** Entregue ou excluída, em qualquer aparelho. @param {string} id */
  const provaEntregue = (id) => dep().entregue(id);

  /** Põe as questões no lugar dos ids. @param {Prova} r @returns {Prova | null} null quando alguma saiu do banco */
  function comQuestoes({ id, nome, min, inicio, atual, itens }) {
    const cheios = itens.map((i) => ({ ...i, questao: questao(i.q) }));
    if (!cheios.every((i) => i.questao?.alternativas.length === i.ordem.length)) return null;
    for (const i of cheios) conhecidas.set(i, i.r);
    return { id, nome, min, inicio, atual, itens: cheios };
  }

  /**
   * Precisa do conteúdo já carregado. Limpa a gaveta e devolve null quando o rascunho não serve.
   * Com questão que falta aqui, as respostas vão para a nuvem: a aba pode ser mais velha que o banco.
   */
  function lerProva() {
    const r = lerGaveta("prova");
    const st = r?.tipo === "prova" ? comQuestoes(r) : null;
    if (r && !st) {
      if (tocado(r)) dep().guardarRascunho(r);
      gaveta.gravar("prova", null);
    }
    return st;
  }

  /** Acrescenta à prova da tela as respostas mais novas dadas em outro aparelho. @param {Prova} st @param {Rascunho} r a mesma prova, já junta */
  function acertarTela(st, r) {
    if (r.tipo !== "prova") return;
    st.itens.forEach((i, n) => {
      const la = r.itens[n];
      if (la?.q !== i.q || (la.t ?? 0) <= (i.t ?? 0)) return;
      Object.assign(i, { r: la.r, t: la.t });
      conhecidas.set(i, la.r);
    });
  }

  /** Carimba o que mudou na tela e junta com os outros aparelhos. @param {Prova} st */
  function versaoDaTela(st) {
    let mudou = false;
    for (const i of st.itens) {
      if ((conhecidas.get(i) ?? null) === i.r && (i.r === null || i.t)) continue;
      i.t = Math.max(agora(), (i.t ?? 0) + 1);
      conhecidas.set(i, i.r);
      mudou = true;
    }
    const { id, nome, min, inicio, atual } = st;
    const itens = st.itens.map(({ q, ordem, r, m, ms, t, p, x }) => ({ q, ordem, r, m, ms, ...(t && { t }), ...(p != null && { p }), ...(x?.length && { x }) }));
    const r = comOsOutros({ tipo: "prova", id, nome, min, inicio, atual, itens, ...marca(id) });
    acertarTela(st, r);
    return { r, mudou };
  }

  /** @param {Prova | null} st */
  function gravarProva(st) {
    if (!st) return esvaziar("prova");
    const { r, mudou } = versaoDaTela(st);
    return guardar(r, mudou);
  }

  /** @param {Prova} st com as questões @returns {Sessao} */
  function sessaoDaProva(st) {
    versaoDaTela(st);
    const limite = limiteDaProva(st);
    const esgotou = limite !== null && agora() >= limite;
    return {
      id: st.id,
      tipo: "prova",
      nome: st.nome,
      inicio: st.inicio,
      fim: esgotou ? limite : agora(),
      ...(esgotou && { rascunho: true }),
      itens: st.itens.map((i) => ({
        q: i.q, e: null, a: i.questao?.assunto ?? "", ok: i.r === i.questao?.correta, ms: i.ms, r: i.r, o: i.ordem,
        ...(i.r === null && { branco: /** @type {true} */ (true) }),
        ...(esgotou && i.t && { t: i.t }),
      })),
    };
  }

  /** Entrega a prova deste aparelho se o tempo dela acabou. Precisa do conteúdo. Diz se entregou. */
  function entregarVencida() {
    const st = lerProva();
    const limite = st && limiteDaProva(st);
    if (!st || !limite || agora() < limite) return false;
    const respondeu = st.itens.some((i) => i.r !== null);
    if (respondeu) dep().salvarSessao(sessaoDaProva(st));
    gravarProva(null);
    return respondeu;
  }

  // ---------- outros aparelhos ----------

  /** O que uma visita anterior deixou só na gaveta, por falta de rede ou de tempo, vai para a nuvem. */
  function compartilhar() {
    for (const r of [lerGaveta("atendimento"), lerGaveta("prova")]) if (r && tocado(r)) dep().guardarRascunho(r);
  }

  /** Os que não estão na gaveta daqui. Antes de ler a nuvem inteira não se sabe quais já acabaram. */
  function dosOutros() {
    if (dep().leitura !== "feita") return [];
    const daqui = new Set([gaveta.ler("prova")?.id, gaveta.ler("atendimento")?.sessao?.id]);
    return [...dep().rascunhos.values()].filter((r) => !emBranco(r) && !daqui.has(r.id));
  }

  /** Prova com questão que este aparelho não tem. Sem nenhuma delas, o conteúdo é que ainda não chegou. @param {Prova} r */
  const faltaQuestao = (r) => r.itens.some((i) => !questao(i.q)) && r.itens.some((i) => questao(i.q));

  /** Só cabe uma prova por vez em cada aparelho. @param {Rascunho} r */
  const cabeAqui = (r) => r.tipo === "atendimento" || (gaveta.ler("prova") === null && !faltaQuestao(r));

  /** @param {Rascunho} r @returns {Resumo} */
  function resumir(r) {
    const limite = r.tipo === "prova" ? limiteDaProva(r) : null;
    const [nome, chave] = r.tipo === "prova" ? [r.nome, "prova"] : ["", r.chave];
    return { id: r.id, tipo: r.tipo, chave, nome, feitas: respostas(r), total: r.itens.length, quando: r.quando, vencida: limite !== null && agora() >= limite };
  }

  /** A prova começada neste aparelho, mesmo sem resposta: o tempo dela está correndo. Não precisa do conteúdo. */
  function provaDaqui() {
    const r = lerGaveta("prova");
    return r && resumir(r);
  }

  /** O que se pode continuar aqui, do mais novo ao mais velho. @returns {Resumo[]} */
  const emOutroAparelho = () =>
    dosOutros()
      .filter(cabeAqui)
      .sort((x, y) => y.quando - x.quando)
      .map(resumir);

  /**
   * Traz para este aparelho um rascunho dos outros. O atendimento que estava aqui é
   * encerrado, como em qualquer troca.
   * @param {string} id
   * @returns {string | null} o endereço da tela que continua, ou null se ele já acabou
   */
  function continuarAqui(id) {
    const r = dep().rascunhos.get(id);
    if (!r || !cabeAqui(r)) return null;
    if (r.tipo === "atendimento") encerrarAtendimento();
    guardar({ ...r, ...marca(id) });
    if (r.tipo === "prova") return "#prova";
    return ["ronda", "refazer"].includes(r.chave) ? `#${r.chave}` : `#visita-${r.chave}`;
  }

  /** Vira registro o que outro aparelho largou há mais de 12 horas. Prova sem limite espera. Precisa do conteúdo. */
  function recolherAbandonados() {
    for (const r of dosOutros()) {
      if (agora() - r.quando < VALIDADE) continue;
      if (r.tipo === "atendimento") {
        dep().salvarSessao(sessaoDoAtendimento(r));
        continue;
      }
      const limite = limiteDaProva(r);
      const st = limite !== null && agora() >= limite ? comQuestoes(r) : null;
      if (st) dep().salvarSessao(sessaoDaProva(st));
    }
  }

  return {
    lerAtendimento, gravarAtendimento, vigente, encerrarAtendimento,
    provaEntregue, lerProva, gravarProva, sessaoDaProva, entregarVencida,
    compartilhar, provaDaqui, emOutroAparelho, continuarAqui, recolherAbandonados,
  };
}
