// Depósito de dados: responde na hora com a cópia do aparelho e sincroniza com
// a nuvem quando ela existe. A nuvem é o servidor do Plantão (servidor.js) ou, dentro do
// claude.ai, o banco de lá. O que é um registro está em formato.js.
//
// A fila de envio é a diferença entre a cópia local e a última versão confirmada da
// nuvem: não precisa ser salva e não tem como se perder.
//
// A cópia do aparelho é só um adianto. No iPhone a página roda em moldura de
// outro site, e o Safari apaga esse armazenamento quando fecha.

import { emBranco, juntar as juntarRascunho, normalizar as normalizarRascunho, tudoEm } from "./andamento.js";
import {
  MODELO, canon, configParaTela, copiar, igual, juntar, modelosDe, nomeDoc, normalizar, objeto, paraTela, texto, textoDe,
} from "./formato.js";
import { usarServidor } from "./servidor.js";

/** @typedef {import("./formato.js").Sessao} Sessao */
/** @typedef {import("./formato.js").Erro} Erro */
/** @typedef {import("./formato.js").Proprio} Proprio */
/** @typedef {import("./andamento.js").Rascunho} Rascunho */

/**
 * Situação da primeira leitura da nuvem. Enquanto não for "feita", uma tela vazia não quer
 * dizer que não há registros. "demora" começa depois de 10 s sem resposta.
 * @typedef {"buscando" | "demora" | "feita" | "sem-nuvem"} Leitura
 */

/**
 * @typedef {object} Deposito
 * @property {Sessao[]} sessoes da mais antiga à mais nova
 * @property {Erro[]} erros do mais antigo ao mais novo
 * @property {Proprio[]} proprios
 * @property {Record<string, any>} config
 * @property {Map<string, Rascunho>} rascunhos em andamento em qualquer aparelho, menos os que já viraram registro
 * @property {"nuvem" | "local"} modo
 * @property {Leitura} leitura
 * @property {number} pendentes registros que a nuvem ainda não tem
 * @property {boolean} semCopia o navegador recusou guardar algum registro neste aparelho
 * @property {string | null} problema código do último erro da nuvem ou da recusa de um registro
 * @property {(evento: "mudou" | "modo" | "rascunho", fn: (detalhe: any) => void) => () => void} ao devolve a função que para de ouvir
 * @property {(s: Partial<Sessao>) => Sessao} salvarSessao
 * @property {(id: string) => void} apagarSessao
 * @property {(id: string) => boolean} entregue se alguém terminou essa sessão, ou a excluiu depois
 * @property {(r: Rascunho) => boolean} registrado se tudo o que há no rascunho já está num registro
 * @property {(e: Partial<Erro>) => Erro} salvarErro
 * @property {(id: string, arquivado?: boolean) => Erro | null} arquivarErro
 * @property {(id: string) => void} apagarErro
 * @property {(p: Partial<Proprio>) => Proprio} salvarProprio
 * @property {(id: string) => void} apagarProprio
 * @property {(parcial: Record<string, any>) => Record<string, any>} salvarConfig muda só as chaves dadas
 * @property {(r: Rascunho) => void} guardarRascunho vai para a nuvem em até 15 s, ou quando a página sai da vista
 * @property {() => string} exportar
 * @property {(json: string | object) => { sessoes: number, erros: number, proprios: number, ignorados: number }} importar
 * @property {() => void} fechar
 */

const PREFIXO = "plantao.v1.";
const COLECOES = ["sessoes", "erros", "proprios", "config"];
const PAGINA = 500;
const LEITURA_GRANDE = 1000; // máximo de documentos que uma consulta entrega
const ESPACO_RASCUNHO = 15000;
const VALIDADE_VAZIO = 12 * 3600000; // rascunho sem resposta nenhuma sai da nuvem depois disso
const SEM_VOLTA = new Set(["revoked", "not_granted", "capability_disabled", "capability_removed"]);
// Repetir não adianta, e o problema é só daquele registro.
const RECUSAS = new Set(["invalid_argument", "transform_error", "quota_exceeded"]);
const SEM_RESPOSTA = { code: "unavailable", message: "sem resposta" };

function novoId(prefixo) {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `${prefixo}-${uuid ?? Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
}

// ---------- depósito ----------

function comPrazo(promessa, ms) {
  let relogio;
  const prazo = new Promise((_, recusar) => {
    relogio = setTimeout(() => recusar(SEM_RESPOSTA), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(relogio));
}

function armazemDoNavegador() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** @returns {Deposito} */
function criarDeposito({ armazem, usar, agora, ritmo, prazo }) {
  const local = Object.fromEntries(COLECOES.map((c) => [c, new Map()]));
  const nuvem = Object.fromEntries(COLECOES.map((c) => [c, new Map()]));
  const completas = new Set(); // coleções já lidas por inteiro da nuvem
  const parciais = new Set(); // coleções que não cabem numa consulta
  const entregues = new Map(); // coleção → quantos documentos a escuta entregou por último
  const paginando = new Set();
  const publicos = {};
  const recusados = new Map(); // documento → { texto, codigo } que a nuvem não aceitou
  const presos = new Map(); // documento → escrita que passou do prazo sem resposta
  const guardado = {}; // texto que este aparelho tem, por coleção
  const naoCoube = new Set(); // coleções que o navegador recusou guardar
  const ouvintes = { mudou: new Set(), modo: new Set(), rascunho: new Set() };
  const cancelamentos = new Map();
  const escutas = new Map(); // coleção → a escuta que vale
  const relogios = new Set();
  /** @type {any} */
  let db = null;
  /** @type {Deposito["modo"]} */
  let modo = "local";
  /** @type {Leitura} */
  let leitura = "buscando";
  /** Último erro de ligação com a nuvem. @type {string | null} */
  let falha = null;
  let falhas = 0;
  let conectando = false;
  let enviando = false;
  let fechado = false;
  /** @type {any} */
  let relogioEnvio = null;
  /** @type {any} */
  let relogioLeitura = null;

  function emitir(evento, detalhe) {
    for (const fn of [...ouvintes[evento]]) {
      try {
        fn(detalhe);
      } catch (e) {
        console.error(e);
      }
    }
  }

  function definirModo(novo) {
    if (fechado || modo === novo) return;
    modo = novo;
    emitir("modo", modo);
  }

  function definirLeitura(nova) {
    if (fechado || leitura === nova || leitura === "feita") return;
    cancelar(relogioLeitura);
    leitura = nova;
    emitir("modo", modo);
  }

  function agendar(fn, ms) {
    const r = setTimeout(() => {
      relogios.delete(r);
      if (!fechado) fn();
    }, ms);
    relogios.add(r);
    return r;
  }

  function cancelar(r) {
    clearTimeout(r);
    relogios.delete(r);
  }

  const espera = (tentativa) => Math.min(60000, ritmo * 2 ** Math.min(tentativa, 10)) * (0.8 + Math.random() * 0.4);

  // ---------- cópia do aparelho ----------

  function incorporar(colecao, registros) {
    let mudou = false;
    for (const r of registros) {
      const atual = local[colecao].get(r.id);
      if (atual && igual(atual, r)) continue;
      const novo = atual ? juntar(colecao, atual, r) : r;
      if (atual && igual(atual, novo)) continue;
      local[colecao].set(r.id, novo);
      mudou = true;
    }
    if (mudou) delete publicos[colecao];
    return mudou;
  }

  /** Devolve null quando o texto é o mesmo que este depósito já conhece. */
  function lerArmazem(colecao) {
    let bruto = null;
    try {
      bruto = armazem?.getItem(PREFIXO + colecao) ?? null;
      if (bruto !== null && bruto === guardado[colecao]) return null;
      const lidos = bruto ? JSON.parse(bruto).map((x) => normalizar(colecao, x)).filter(Boolean) : [];
      guardado[colecao] = bruto;
      return lidos;
    } catch {
      try {
        if (bruto) armazem.setItem(`${PREFIXO}${colecao}.ilegivel`, bruto);
      } catch {}
      return [];
    }
  }

  // Relê antes de gravar porque outra aba pode ter salvado nesse meio-tempo.
  function persistir(colecao) {
    incorporar(colecao, lerArmazem(colecao) ?? []);
    try {
      const inteiro = `[${[...local[colecao].values()].map(textoDe).join(",")}]`;
      if (inteiro !== guardado[colecao]) armazem.setItem(PREFIXO + colecao, inteiro);
      guardado[colecao] = inteiro;
      naoCoube.delete(colecao);
    } catch {
      naoCoube.add(colecao);
    }
  }

  function receberDeFora(colecao, registros, origem) {
    if (!incorporar(colecao, registros)) return;
    if (origem !== "aba") persistir(colecao);
    emitir("mudou", { colecao, origem });
  }

  const copias = new WeakMap();
  function publico(colecao) {
    if (!publicos[colecao]) {
      const quando = (r) => (colecao === "sessoes" ? r.inicio : r.ts);
      publicos[colecao] = [...local[colecao].values()]
        .filter((r) => !r.apagado)
        .sort((x, y) => quando(x) - quando(y) || (x.id < y.id ? -1 : 1))
        .map((r) => {
          if (!copias.has(r)) copias.set(r, paraTela(r));
          return copias.get(r);
        });
    }
    return publicos[colecao];
  }

  // ---------- envio ----------

  function pendencias() {
    const lista = [];
    for (const colecao of COLECOES) {
      for (const [id, reg] of local[colecao]) {
        const remoto = nuvem[colecao].get(id);
        if (!remoto || !(igual(reg, remoto) || igual(juntar(colecao, reg, remoto), remoto))) lista.push([colecao, id]);
      }
    }
    return lista;
  }

  /** O código com que a nuvem recusou o registro como ele está agora. */
  function recusaDe(colecao, id) {
    const r = recusados.get(`${colecao}/${id}`);
    return r && r.texto === textoDe(local[colecao].get(id)) ? r.codigo : null;
  }

  const enviaveis = () => pendencias().filter(([c, id]) => completas.has(c) && !recusaDe(c, id));
  const livre = ([c, id]) => !presos.has(`${c}/${id}`);

  // Uma escrita por vez em cada documento: a que não responde segura só o dela.
  async function escrever(chave, promessa) {
    try {
      await comPrazo(promessa, prazo);
    } catch (e) {
      if (e === SEM_RESPOSTA) {
        presos.set(chave, promessa);
        const soltar = () => {
          if (presos.get(chave) !== promessa) return;
          presos.delete(chave);
          enviar();
        };
        promessa.then(soltar, soltar);
        agendar(soltar, prazo * 4);
      }
      throw e;
    }
  }

  async function gravar(colecao, id) {
    const chave = `${colecao}/${id}`;
    const ref = db.collection(colecao).doc(nomeDoc(id));
    // Ler antes evita passar por cima do que outro aparelho acabou de gravar, e mostra se uma
    // escrita que ficou sem resposta chegou lá.
    const snap = await comPrazo(ref.get(), prazo);
    if (snap.metadata?.fromCache) throw SEM_RESPOSTA;
    const remoto = snap.exists ? normalizar(colecao, { id, ...snap.data() }) : null;
    if (remoto) {
      receberDeFora(colecao, [remoto], "nuvem");
      if (igual(local[colecao].get(id), remoto)) {
        nuvem[colecao].set(id, remoto);
        presos.delete(chave);
        return;
      }
    }
    if (presos.has(chave)) return;
    const reg = local[colecao].get(id);
    try {
      await escrever(chave, ref.set(copiar(reg)));
      nuvem[colecao].set(id, reg);
    } catch (/** @type {any} */ e) {
      if (!RECUSAS.has(e?.code)) throw e;
      // Um registro inaceitável não pode travar os outros.
      recusados.set(chave, { texto: textoDe(reg), codigo: e.code });
    }
  }

  async function enviar() {
    if (enviando || !db || fechado) return;
    enviando = true;
    cancelar(relogioEnvio);
    let enviou = false;
    try {
      let lista = enviaveis();
      while (lista.length) {
        for (const [colecao, id] of lista) {
          if (!db || fechado) return;
          await gravar(colecao, id);
          enviou = true;
        }
        falha = null;
        falhas = 0;
        definirModo("nuvem");
        lista = enviaveis().filter(livre);
      }
      limparRascunhos();
    } catch (e) {
      falhar(e);
      if (db) relogioEnvio = agendar(enviar, espera(falhas++));
    } finally {
      enviando = false;
    }
    // Quem mostra "enviando" precisa saber que acabou, mesmo sem mudar de modo.
    if (enviou && !fechado) emitir("modo", modo);
  }

  function falhar(e) {
    falha = e?.code ?? "unavailable";
    if (SEM_VOLTA.has(falha ?? "")) desligar();
    definirModo("local");
  }

  function desligar() {
    db = null;
    for (const fn of cancelamentos.values()) fn();
    cancelamentos.clear();
    escutas.clear();
    for (const r of relogios) clearTimeout(r);
    relogios.clear();
    relogioRascunhos = null;
    definirLeitura("sem-nuvem");
  }

  // ---------- leitura ----------

  function confirmarLeitura(colecao, mapa) {
    nuvem[colecao] = mapa;
    completas.add(colecao);
    falha = null;
    if (completas.size === COLECOES.length) definirLeitura("feita");
    definirModo("nuvem");
    enviar();
  }

  // A plataforma entrega o mesmo objeto enquanto o documento não muda.
  const lidos = new WeakMap();
  function lerDoc(colecao, doc) {
    const corpo = doc.data();
    if (!objeto(corpo)) return null;
    if (!lidos.has(corpo)) lidos.set(corpo, normalizar(colecao, { id: doc.id, ...corpo }));
    return lidos.get(corpo);
  }

  function lerDocs(colecao, docs) {
    const mapa = new Map();
    for (const doc of docs) {
      const r = lerDoc(colecao, doc);
      if (r) mapa.set(r.id, mapa.has(r.id) ? juntar(colecao, mapa.get(r.id), r) : r);
    }
    return mapa;
  }

  function receber(colecao, snap) {
    const mapa = lerDocs(colecao, snap.docs);
    entregues.set(colecao, snap.docs.length);
    receberDeFora(colecao, [...mapa.values()], "nuvem");
    const cheia = snap.docs.length >= LEITURA_GRANDE && !snap.metadata.inteira;
    if (cheia && !parciais.has(colecao)) {
      acompanharRecentes(colecao);
      lerPaginas(colecao);
      return;
    }
    if (snap.metadata.fromCache) return;

    // Escrita própria ainda não confirmada não conta como salva na nuvem.
    for (const doc of snap.docs) {
      if (!doc.metadata.hasPendingWrites) continue;
      const id = lerDoc(colecao, doc)?.id;
      const confirmado = nuvem[colecao].get(id);
      if (confirmado) mapa.set(id, confirmado);
      else mapa.delete(id);
    }
    if (!cheia) {
      confirmarLeitura(colecao, mapa);
      return;
    }
    for (const [id, r] of mapa) nuvem[colecao].set(id, r);
    if (completas.has(colecao)) enviar();
  }

  // Uma coleção que não cabe numa consulta passa a ser acompanhada pelas alterações mais
  // novas. Sem isso, o que é feito em outro aparelho cairia fora da janela.
  function acompanharRecentes(colecao) {
    if (parciais.has(colecao)) return;
    parciais.add(colecao);
    cancelamentos.get(colecao)?.();
    cancelamentos.delete(colecao);
    escutar(colecao);
  }

  // Usada quando a escuta não entrega a coleção inteira. A API não tem cursor:
  // a página seguinte começa depois do último id.
  async function lerPaginas(colecao, tentativa = 0) {
    if (!db || paginando.has(colecao)) return;
    paginando.add(colecao);
    try {
      const mapa = new Map();
      /** @type {string | null} */
      let ultimo = null;
      for (;;) {
        let consulta = db.collection(colecao).orderBy("id").limit(PAGINA);
        if (ultimo !== null) consulta = consulta.where("id", ">", ultimo);
        const snap = await comPrazo(consulta.get(), prazo);
        if (snap.metadata.fromCache) throw SEM_RESPOSTA;
        for (const [id, r] of lerDocs(colecao, snap.docs)) mapa.set(id, r);
        const fim = snap.docs.at(-1)?.data().id;
        if (snap.docs.length < PAGINA || typeof fim !== "string" || fim === ultimo) break;
        ultimo = fim;
      }
      if (!db || fechado) return;
      receberDeFora(colecao, [...mapa.values()], "nuvem");
      if (mapa.size > Math.max(PAGINA, entregues.get(colecao) ?? 0)) acompanharRecentes(colecao);
      confirmarLeitura(colecao, mapa);
    } catch (e) {
      falhar(e);
      if (db) agendar(() => completas.has(colecao) || lerPaginas(colecao, tentativa + 1), espera(tentativa));
    } finally {
      paginando.delete(colecao);
    }
  }

  function escutar(colecao, tentativa = 0) {
    const tudo = () => db.collection(colecao);
    abrirEscuta(
      colecao,
      () => (parciais.has(colecao) ? tudo().orderBy("mod", "desc").limit(LEITURA_GRANDE) : tudo()),
      (snap) => {
        tentativa = 0;
        receber(colecao, snap);
      },
      (e) => {
        falhar(e);
        if (db) agendar(() => escutas.has(colecao) || escutar(colecao, tentativa + 1), espera(tentativa + 1));
      },
    );
  }

  /** Liga uma escuta no lugar da que houver com o mesmo nome. O que a antiga ainda entregar é ignorado. */
  function abrirEscuta(nome, consulta, aoReceber, aoFalhar) {
    if (!db) return;
    const esta = {};
    escutas.set(nome, esta);
    const vale = () => db && !fechado && escutas.get(nome) === esta;
    const falhou = (e) => {
      if (!vale()) return;
      escutas.delete(nome);
      cancelamentos.delete(nome);
      aoFalhar(e);
    };
    try {
      const parar = consulta().onSnapshot((snap) => vale() && aoReceber(snap), falhou);
      if (vale()) cancelamentos.set(nome, parar);
      else parar();
    } catch (e) {
      falhou(e);
    }
  }

  async function conectar() {
    if (conectando || db || fechado) return;
    conectando = true;
    try {
      db = (await usar()) ?? null;
    } catch {
      db = null;
    }
    conectando = false;
    if (fechado) return;
    if (!db) {
      definirLeitura("sem-nuvem");
      return;
    }
    for (const colecao of COLECOES) {
      escutar(colecao);
      agendar(() => completas.has(colecao) || lerPaginas(colecao), prazo / 3);
    }
    escutarRascunhos();
    if (meus.size) espacarRascunhos();
  }

  // ---------- em andamento ----------
  // Um documento por rascunho, para um aparelho nunca gravar por cima do de outro. Só vai
  // para a nuvem o que foi mexido nesta página, e o documento sai quando a sessão dele chega
  // lá. Nada aqui muda `modo`, `problema` ou `pendentes`: falhar com um rascunho não pode
  // parar os registros nem assustar quem já está com tudo salvo.

  const andamentos = new Map(); // id → rascunho, junto com o que veio da nuvem
  const remotos = new Map(); // id → a versão que a nuvem tem
  const meus = new Set(); // mexidos nesta página
  /** @type {any} */
  let relogioRascunhos = null;
  let enviandoRascunhos = false;
  let outraVez = false; // pediram envio com um em curso

  const RASCUNHOS = "rascunhos";

  function entregue(id) {
    const s = local.sessoes.get(id);
    return Boolean(s) && !s.rascunho;
  }

  const registrado = (r) => entregue(r.id) || tudoEm(r, local.sessoes.get(r.id));

  function juntarAndamento(r) {
    const antes = andamentos.get(r.id);
    const novo = antes ? juntarRascunho(antes, r) : r;
    if (antes && igual(antes, novo)) return false;
    andamentos.set(r.id, novo);
    return true;
  }

  function guardarRascunho(dados) {
    const r = normalizarRascunho(copiar(dados));
    if (!r) return;
    juntarAndamento(r);
    meus.add(r.id);
    espacarRascunhos();
  }

  function espacarRascunhos(ms = ESPACO_RASCUNHO) {
    if (db) relogioRascunhos ??= agendar(enviarRascunhos, ms);
  }

  async function enviarRascunhos() {
    cancelar(relogioRascunhos);
    relogioRascunhos = null;
    outraVez = enviandoRascunhos;
    if (!db || enviandoRascunhos) return;
    enviandoRascunhos = true;
    try {
      for (const id of meus) {
        const r = andamentos.get(id);
        if (registrado(r) || (remotos.has(id) && igual(remotos.get(id), r))) continue;
        const ref = db.collection(RASCUNHOS).doc(nomeDoc(id));
        const snap = await comPrazo(ref.get(), prazo);
        if (snap.metadata?.fromCache) throw SEM_RESPOSTA;
        const remoto = snap.exists ? normalizarRascunho(snap.data()) : null;
        if (remoto) juntarAndamento(remoto);
        const junto = andamentos.get(id);
        if (!remoto || !igual(remoto, junto)) await comPrazo(ref.set(copiar(junto)), prazo);
        remotos.set(id, junto);
      }
    } catch {
      espacarRascunhos(espera(4));
    } finally {
      enviandoRascunhos = false;
      if (outraVez) enviarRascunhos();
    }
  }

  /** Rascunho todo registrado não serve mais a ninguém; o que ficou em branco, só enquanto é novo. */
  const inutil = (r) => (registrado(r) && nuvem.sessoes.has(r.id)) || (emBranco(r) && agora() - r.quando > VALIDADE_VAZIO);

  function limparRascunhos() {
    for (const [id, r] of remotos) {
      if (!inutil(r)) continue;
      remotos.delete(id);
      apagarRascunho(id);
    }
  }

  async function apagarRascunho(id) {
    if (!db) return;
    const ref = db.collection(RASCUNHOS).doc(nomeDoc(id));
    try {
      // Ele pode ter crescido em outro aparelho sem este saber.
      const r = normalizarRascunho((await comPrazo(ref.get(), prazo)).data());
      if (r && juntarAndamento(r)) emitir("rascunho", { origem: "nuvem" });
      if (r && inutil(r)) await ref.delete();
    } catch {} // o que sobrar não atrapalha: quem ler confere a sessão
  }

  function receberRascunhos(snap) {
    let mudou = false;
    const vistos = new Set();
    for (const doc of snap.docs) {
      const r = normalizarRascunho(doc.data());
      if (!r) continue;
      vistos.add(r.id);
      if (juntarAndamento(r)) mudou = true;
      if (!snap.metadata.fromCache && !doc.metadata.hasPendingWrites) remotos.set(r.id, r);
    }
    if (!snap.metadata.fromCache) {
      for (const id of remotos.keys()) if (!vistos.has(id)) remotos.delete(id);
      // Um envio repetido pela plataforma pode ter trazido de volta uma versão velha.
      if ([...meus].some((id) => remotos.has(id) && !igual(remotos.get(id), andamentos.get(id)))) espacarRascunhos();
      limparRascunhos();
    }
    if (mudou) emitir("rascunho", { origem: "nuvem" });
  }

  function escutarRascunhos(tentativa = 0) {
    abrirEscuta(
      RASCUNHOS,
      () => db.collection(RASCUNHOS),
      (snap) => {
        tentativa = 0;
        receberRascunhos(snap);
      },
      () => agendar(() => escutas.has(RASCUNHOS) || escutarRascunhos(tentativa + 1), espera(tentativa + 3)),
    );
  }

  // ---------- escrita ----------

  // Só o motivo ou o chute que mudou ganha marca nova, acima da que tinha; os outros mantêm a sua.
  function carimbarMarcas(reg, atual) {
    const itens = reg.itens.map((i, n) => {
      const antes = atual?.itens?.[n];
      const mesma = antes?.q === i.q ? antes : null;
      const { motivo = null, mm, mc, ...resto } = i;
      const trocouMotivo = motivo !== (mesma?.motivo ?? null);
      const trocouChute = Boolean(i.chute) !== Boolean(mesma?.chute);
      const marca = (trocou, antiga = 0) => (trocou ? Math.max(reg.mod, antiga + 1) : antiga);
      const [doMotivo, doChute] = [marca(trocouMotivo, mesma?.mm), marca(trocouChute, mesma?.mc)];
      return { ...resto, ...((doMotivo || motivo) && { motivo, mm: doMotivo || reg.mod }), ...(doChute && { mc: doChute }) };
    });
    return { ...reg, itens };
  }

  function salvar(colecao, dados) {
    const atual = local[colecao].get(dados.id);
    const g = (atual?.g ?? 0) + (atual?.apagado && !dados.apagado ? 1 : 0);
    // Nunca abaixo da versão conhecida, mesmo que o outro relógio esteja adiantado.
    const mod = Math.max(agora(), (atual?.mod ?? 0) + 1);
    let reg = normalizar(colecao, copiar({ ...dados, mod, g }));
    if (!reg) throw new Error(`Registro inválido em ${colecao}.`);
    if (reg.itens) reg = carimbarMarcas(reg, atual);
    const mudou = incorporar(colecao, [reg]);
    persistir(colecao);
    enviar();
    // Ninguém mandou fechar esta sessão: as telas precisam saber que ela existe.
    if (mudou && reg.rascunho) emitir("mudou", { colecao, origem: "rascunho" });
    const ficou = local[colecao].get(dados.id);
    return ficou.apagado ? null : paraTela(ficou);
  }

  const vivo = (colecao, id) => {
    const r = local[colecao].get(id);
    return r && !r.apagado ? r : null;
  };

  const apagar = (colecao, id) => {
    if (vivo(colecao, id)) salvar(colecao, { id, apagado: true });
  };

  // A tela entrega a lista inteira de modelos; daqui sai só o que entrou, mudou ou saiu.
  function trocaDeModelos(lista) {
    const conhecidos = modelosDe(local.config.get("geral")?.valores ?? {}).filter((m) => texto(m?.id));
    const restam = new Map(conhecidos.map((m) => [m.id, m]));
    const troca = {};
    for (const m of lista) {
      if (!texto(m?.id)) continue;
      if (canon(restam.get(m.id)) !== canon(m)) troca[MODELO + m.id] = m;
      restam.delete(m.id);
    }
    for (const id of restam.keys()) troca[MODELO + id] = null;
    return troca;
  }

  function salvarConfig(parcial) {
    if (!objeto(parcial)) throw new Error("Configuração inválida.");
    const atual = local.config.get("geral");
    const { modelos, ...soltas } = copiar(parcial);
    const valores = Array.isArray(modelos) ? { ...soltas, ...trocaDeModelos(modelos) } : soltas;
    const mods = {};
    for (const k of Object.keys(valores)) {
      if (atual && Object.hasOwn(atual.valores, k) && canon(atual.valores[k]) === canon(valores[k])) delete valores[k];
      else mods[k] = Math.max(agora(), (atual?.mods[k] ?? 0) + 1);
    }
    if (Object.keys(valores).length) {
      incorporar("config", [{ id: "geral", valores, mods }]);
      persistir("config");
      enviar();
    }
    return deposito.config;
  }

  // ---------- cópia de segurança ----------

  function exportar() {
    const vivos = (c) => [...local[c].values()].filter((r) => !r.apagado);
    return JSON.stringify({
      app: "plantao",
      versao: 1,
      exportadoEm: agora(),
      sessoes: vivos("sessoes"),
      erros: vivos("erros"),
      proprios: vivos("proprios"),
      config: deposito.config,
    });
  }

  function importar(json) {
    let arquivo = json;
    try {
      if (typeof arquivo !== "string") arquivo = JSON.stringify(arquivo) ?? "null";
      for (let i = 0; i < 2 && typeof arquivo === "string"; i++) arquivo = JSON.parse(arquivo);
    } catch {
      throw new Error("O arquivo não é um JSON válido.");
    }
    if (!objeto(arquivo) || arquivo.app !== "plantao") throw new Error("Este arquivo não é uma cópia do Plantão.");
    if (arquivo.versao !== 1) throw new Error("Esta cópia é de uma versão que o app não conhece.");
    const colecoes = ["sessoes", "erros", "proprios"];
    if (colecoes.some((c) => !Array.isArray(arquivo[c])) || !objeto(arquivo.config ?? {})) {
      throw new Error("A cópia está incompleta ou danificada.");
    }

    const resumo = { sessoes: 0, erros: 0, proprios: 0, ignorados: 0 };
    for (const c of colecoes) {
      const validos = [];
      for (const bruto of arquivo[c]) {
        const r = normalizar(c, bruto);
        if (!r || r.apagado) {
          resumo.ignorados += 1;
          continue;
        }
        const atual = local[c].get(r.id);
        if (!atual || atual.apagado) resumo[c] += 1;
        // Restaurar uma cópia traz de volta o que foi excluído depois dela.
        validos.push(atual?.apagado ? { ...r, g: Math.max(r.g, atual.g + 1) } : r);
      }
      if (incorporar(c, validos)) persistir(c);
    }
    // Os modelos da cópia entram sem tirar os que só existem aqui.
    const { modelos, ...config } = arquivo.config ?? {};
    const vindos = Array.isArray(modelos) ? modelos : [];
    const daqui = (deposito.config.modelos ?? []).filter((m) => !vindos.some((v) => v?.id === m?.id));
    salvarConfig({ ...config, modelos: [...daqui, ...vindos] });
    emitir("mudou", { colecao: null, origem: "importacao" });
    enviar();
    return resumo;
  }

  // ---------- eventos da janela ----------

  const aoArmazenar = (ev) => {
    const colecao = COLECOES.find((c) => ev.key === PREFIXO + c);
    if (!colecao || ev.storageArea !== armazem) return;
    const vindos = lerArmazem(colecao);
    if (!vindos) return;
    receberDeFora(colecao, vindos, "aba");
    // A outra aba pode ter gravado sem conhecer o que só esta tem.
    const la = new Map(vindos.map((r) => [r.id, r]));
    if ([...local[colecao]].some(([id, r]) => !la.has(id) || !igual(la.get(id), r))) persistir(colecao);
    enviar();
  };
  const aoMudarVista = () => {
    // Página que sai da vista pode não voltar: o que falta vai agora.
    if (globalThis.document?.visibilityState === "hidden") enviarRascunhos();
    else aoVoltar();
  };
  const aoVoltar = () => {
    for (const colecao of [...naoCoube]) persistir(colecao);
    // Uma chamada se perdeu ou faltou espaço na conta: agora pode dar certo.
    presos.clear();
    for (const [chave, r] of recusados) if (r.codigo === "quota_exceeded") recusados.delete(chave);
    if (db) {
      // Quem esperava a próxima tentativa, que pode demorar um minuto, tenta agora.
      for (const colecao of COLECOES) if (!escutas.has(colecao)) escutar(colecao);
      if (!escutas.has(RASCUNHOS)) escutarRascunhos();
      enviar();
    } else if (!SEM_VOLTA.has(falha ?? "")) conectar();
  };
  globalThis.addEventListener?.("storage", aoArmazenar);
  globalThis.addEventListener?.("online", aoVoltar);
  globalThis.document?.addEventListener("visibilitychange", aoMudarVista);

  /** @type {Deposito} */
  const deposito = {
    get sessoes() {
      return publico("sessoes");
    },
    get erros() {
      return publico("erros");
    },
    get proprios() {
      return publico("proprios");
    },
    get config() {
      return configParaTela(local.config.get("geral")?.valores ?? {});
    },
    get rascunhos() {
      return new Map([...andamentos].filter(([, r]) => !registrado(r)).map(([id, r]) => [id, copiar(r)]));
    },
    get modo() {
      return modo;
    },
    get leitura() {
      return leitura;
    },
    get pendentes() {
      return pendencias().length;
    },
    get semCopia() {
      return naoCoube.size > 0;
    },
    get problema() {
      return falha ?? pendencias().map(([c, id]) => recusaDe(c, id)).find(Boolean) ?? null;
    },
    ao(evento, fn) {
      if (!ouvintes[evento]) throw new Error(`Evento desconhecido: ${evento}`);
      ouvintes[evento].add(fn);
      return () => ouvintes[evento].delete(fn);
    },
    salvarSessao: (s) => salvar("sessoes", { ...s, id: s?.id || novoId("s") }),
    apagarSessao: (id) => apagar("sessoes", id),
    entregue,
    registrado,
    salvarErro: (e) => salvar("erros", { ...e, id: e?.id || novoId("e"), ts: e?.ts ?? agora() }),
    arquivarErro(id, arquivado = true) {
      const e = vivo("erros", id);
      return e ? salvar("erros", { ...e, arquivado }) : null;
    },
    apagarErro: (id) => apagar("erros", id),
    salvarProprio: (p) => salvar("proprios", { ...p, id: p?.id || novoId("meu"), ts: p?.ts ?? agora() }),
    apagarProprio: (id) => apagar("proprios", id),
    salvarConfig,
    guardarRascunho,
    exportar,
    importar,
    fechar() {
      desligar();
      fechado = true;
      globalThis.removeEventListener?.("storage", aoArmazenar);
      globalThis.removeEventListener?.("online", aoVoltar);
      globalThis.document?.removeEventListener("visibilitychange", aoMudarVista);
    },
  };

  for (const c of COLECOES) incorporar(c, lerArmazem(c) ?? []);
  relogioLeitura = agendar(() => definirLeitura("demora"), prazo / 3);
  conectar();
  return deposito;
}

/** @type {Deposito | null} */
let unico = null;

/**
 * Sem opções devolve sempre o mesmo depósito. As opções existem para os testes.
 * @param {{ armazem?: Pick<Storage, "getItem" | "setItem"> | null, usar?: () => Promise<any>, agora?: () => number, ritmo?: number, prazo?: number }} [opcoes]
 * @returns {Promise<Deposito>}
 */
export async function abrir(opcoes) {
  if (!opcoes && unico) return unico;
  const deposito = criarDeposito({
    armazem: armazemDoNavegador(),
    usar: () => (globalThis.claude?.use ? globalThis.claude.use("db") : Promise.resolve(null)),
    agora: Date.now,
    ritmo: 2000,
    prazo: 30000,
    ...opcoes,
  });
  if (!opcoes) unico = deposito;
  return deposito;
}
