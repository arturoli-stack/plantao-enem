// Memória dos pacientes. Funções puras: tudo é recalculado a partir dos eventos
// (sessões e erros registrados), sem guardar estado nem ler o relógio.

/** @typedef {import("./formato.js").Item} Item */
/** @typedef {import("./dados.js").Sessao} Sessao */
/** @typedef {import("./dados.js").Erro} Erro */

/**
 * O que já aconteceu com uma questão ou com um cartão.
 * @typedef {object} Registro
 * @property {number} n vezes respondida
 * @property {number} c vezes certa
 * @property {number} seguidas certas desde o último erro
 * @property {number | null} ult quando foi a última
 * @property {boolean} ok resultado da última
 */

/**
 * @typedef {object} Paciente
 * @property {string} id id do assunto
 * @property {number} agora instante a que vida, retenção e volta se referem
 * @property {boolean} admitido falso enquanto não houver nenhum registro do assunto
 * @property {number} vida de 0 a 1: domínio vezes retenção
 * @property {number} retencao de 0 a 1: quanto da memória resta agora
 * @property {number} dominio de 0 a 1: acerto recente
 * @property {number} estabilidade dias até a retenção cair para 0,9
 * @property {number | null} entrada primeiro registro
 * @property {number | null} ultima último registro, de qualquer tipo
 * @property {number | null} ultimoEstudo última visita, ronda ou lista
 * @property {number | null} volta quando pede a próxima visita
 * @property {number} ancora instante em que a retenção valeria 1; serve para projetar a curva
 * @property {number} visitas
 * @property {number} respondidas
 * @property {number} acertos
 * @property {Record<string, Registro>} itens
 * @property {Record<string, Registro>} cartoes
 */

/** @typedef {{ sessoes?: Partial<Sessao>[], erros?: Partial<Erro>[], assuntos?: (string | { id: string })[] }} Eventos */
/** @typedef {{ ts: number, chave: string, itens: Item[], estudo: boolean, anotavel: boolean }} EventoSessao */
/** @typedef {{ ts: number, chave: string, peso: number }} EventoErro */
/** @typedef {EventoSessao | EventoErro} Evento */
/** @typedef {{ certas: number, total: number, dia: number, errosNoDia: number }} Conta evidência acumulada de um assunto */

const HORA = 3600000;
export const DIA = 24 * HORA;
const VIRADA = 4; // hora em que o dia de estudo vira
const CORTE_VOLTA = 0.7;

// Curva do FSRS: S é o número de dias até a retenção cair para 0,9.
const FATOR = 19 / 81;

const S_MIN = 0.2;
const S_MAX = 365;
const S_INICIAL_ERRANDO = 0.25;
const S_INICIAL_ACERTANDO = 1.1;
const S_QUEDA = 0.35; // o que sobra da estabilidade quando sai tudo errado e se esperava tudo certo
const ESQUECE_ITEM = 0.88; // quanto o histórico de acertos pesa a cada questão nova
const TETO_DOMINIO = 10; // uma lista de 40 não pode apagar todo o histórico do assunto
const SUAVIZA = 0.5; // força do palpite inicial de 50% no domínio

// Quantas questões erradas vale um erro registrado à mão.
const PESO_ERRO = { conteudo: 2, interpretacao: 1.5, duvida: 1.5, conta: 1, tempo: 1 };

/** @param {unknown} x @returns {x is number} */
const finito = (x) => typeof x === "number" && Number.isFinite(x);
/** @param {unknown} x @returns {x is string} */
const texto = (x) => typeof x === "string" && x !== "";
/** @param {number} x @param {number} min @param {number} max */
const limitar = (x, min, max) => Math.min(max, Math.max(min, x));

/** @param {number} dias @param {number} S */
const retencaoEm = (dias, S) => 1 / Math.sqrt(1 + (FATOR * Math.max(0, dias)) / S);
/** @param {number} R @param {number} S */
const diasAte = (R, S) => ((1 / (R * R) - 1) * S) / FATOR;

/**
 * Começo e fim do dia de estudo que contém `t`, na hora do aparelho. Ele vira às 4 da
 * manhã, para quem passa da meia-noite estudando não mudar de dia no meio.
 * @param {number} t
 */
export function inicioDoEstudo(t) {
  const d = new Date(t);
  if (d.getHours() < VIRADA) d.setDate(d.getDate() - 1); // pela hora do relógio: na mudança de horário o dia não tem 24 h
  return d.setHours(VIRADA, 0, 0, 0);
}
/** @param {number} t */
const fimDoEstudo = (t) => new Date(inicioDoEstudo(t)).setHours(24 + VIRADA, 0, 0, 0);

// ---------- eventos ----------

/** @param {Eventos["assuntos"]} assuntos */
function idsDosAssuntos(assuntos) {
  const ids = (Array.isArray(assuntos) ? assuntos : []).map((a) => (texto(a) ? a : a?.id));
  return new Set(ids.filter(texto));
}

/**
 * Cópias do mesmo registro contam uma vez. Se divergirem, a escolha não pode
 * depender de qual chegou primeiro.
 * @template {{ id?: string, apagado?: boolean }} T
 * @param {T[] | undefined} lista
 */
function semRepetir(lista) {
  /** @type {Map<string, T>} */
  const porId = new Map();
  for (const x of Array.isArray(lista) ? lista : []) {
    if (!x || typeof x !== "object" || !texto(x.id) || x.apagado) continue;
    const outro = porId.get(x.id);
    if (!outro || JSON.stringify(x) > JSON.stringify(outro)) porId.set(x.id, x);
  }
  return porId.values();
}

/**
 * Deixar em branco na prova não diz nada sobre o assunto. As primeiras provas não
 * traziam a marca nem a alternativa; nelas o tempo zero denuncia a questão nem aberta.
 * @param {Partial<Sessao>} sessao
 * @param {Item} item
 */
export const emBranco = (sessao, item) =>
  sessao.tipo === "prova" && item.ok === false && (item.branco === true || (item.ms === 0 && item.r == null));

// Uma sessão que durasse mais que isto tem o relógio trocado. Prova sem limite pode ficar dias aberta.
const DURA_NO_MAXIMO = DIA;
const PROVA_NO_MAXIMO = 30 * DIA;

/**
 * Quando a sessão conta: no fim, se ele fizer sentido.
 * @param {Partial<Sessao>} s
 * @returns {number | null}
 */
export function momentoDaSessao(s) {
  if (!finito(s.inicio)) return finito(s.fim) ? s.fim : null;
  return finito(s.fim) && s.fim >= s.inicio && s.fim - s.inicio < (s.tipo === "prova" ? PROVA_NO_MAXIMO : DURA_NO_MAXIMO) ? s.fim : s.inicio;
}

/**
 * Eventos de cada assunto, em ordem. Evento de relógio adiantado vale como "agora",
 * mas mantém a ordem original entre os demais.
 * @param {Eventos} eventos
 * @param {number} agora
 * @returns {Map<string, Evento[]>}
 */
function eventosPorAssunto({ sessoes, erros, assuntos } = {}, agora) {
  /** @type {Map<string, Evento[]>} */
  const mapa = new Map([...idsDosAssuntos(assuntos)].map((id) => [id, []]));

  for (const s of semRepetir(sessoes)) {
    const ts = momentoDaSessao(s);
    if (ts === null || !Array.isArray(s.itens)) continue;
    /** @type {Map<string, Item[]>} */
    const grupos = new Map();
    for (const item of s.itens) {
      if (!item || typeof item.ok !== "boolean" || !mapa.has(item.a) || emBranco(s, item)) continue;
      const grupo = grupos.get(item.a);
      if (grupo) grupo.push(item);
      else grupos.set(item.a, [item]);
    }
    // Uma prova mostra onde falta estudar, mas uma ou duas questões do assunto não são estudo.
    const estudo = s.tipo !== "prova";
    const anotavel = s.tipo === "lista" || s.tipo === "prova";
    for (const [a, itens] of grupos) mapa.get(a)?.push({ ts, chave: `s:${s.id}`, itens, estudo, anotavel });
  }

  for (const e of semRepetir(erros)) {
    if (!finito(e.ts) || !texto(e.a) || e.q) continue; // flashcard de uma questão daqui: o erro já contou na sessão
    mapa.get(e.a)?.push({ ts: e.ts, chave: `e:${e.id}`, peso: PESO_ERRO[e.tipo ?? "conteudo"] ?? PESO_ERRO.conteudo });
  }

  for (const lista of mapa.values()) {
    lista.sort((x, y) => x.ts - y.ts || (x.chave < y.chave ? -1 : 1));
    for (const ev of lista) ev.ts = Math.min(ev.ts, agora);
  }
  return mapa;
}

// ---------- modelo ----------

/** @param {string} id @param {number} agora @returns {Paciente} */
const novoPaciente = (id, agora) => ({
  id,
  agora,
  admitido: false,
  vida: 0,
  retencao: 0,
  dominio: 0,
  estabilidade: 0,
  entrada: null,
  ultima: null,
  ultimoEstudo: null,
  volta: null,
  ancora: 0,
  visitas: 0,
  respondidas: 0,
  acertos: 0,
  itens: {},
  cartoes: {},
});

/** @returns {Conta} */
const novaConta = () => ({ certas: 0, total: 0, dia: -Infinity, errosNoDia: 0 });

/**
 * Junta `quantas` questões com nota `nota` ao histórico. Cada questão apaga um pouco do
 * que veio antes, e o total tende a um limite: dez questões valem o mesmo numa lista só
 * ou em cinco rondas. Como o total nunca encolhe, o palpite inicial nunca volta a pesar,
 * e um acerto não pode baixar a vida.
 * @param {Paciente} p
 * @param {Conta} conta
 * @param {number} nota
 * @param {number} quantas
 */
function somarDominio(p, conta, nota, quantas) {
  const resto = ESQUECE_ITEM ** Math.min(quantas, TETO_DOMINIO);
  const novas = (1 - resto) / (1 - ESQUECE_ITEM);
  conta.certas = conta.certas * resto + nota * novas;
  conta.total = conta.total * resto + novas;
  p.dominio = (conta.certas + SUAVIZA / 2) / (conta.total + SUAVIZA);
}

/**
 * Soma erros aos do dia e devolve quantos já havia nele.
 * @param {Conta} conta
 * @param {number} ts
 * @param {number} novos
 */
function somarErros(conta, ts, novos) {
  const mesmoDia = ts - conta.dia < DIA;
  const antes = mesmoDia ? conta.errosNoDia : 0;
  if (novos) {
    conta.errosNoDia = antes + novos;
    if (!mesmoDia) conta.dia = ts;
  }
  return antes;
}

/** @param {Paciente} p @param {number} t */
const retencaoDe = (p, t) => (p.admitido ? retencaoEm((t - p.ancora) / DIA, p.estabilidade) : 0);
/** @param {Paciente} p @param {number} t */
const vidaDe = (p, t) => p.dominio * retencaoDe(p, t);

/**
 * Muda a estabilidade e reposiciona a âncora para a retenção valer R em t.
 * @param {Paciente} p
 * @param {number} t
 * @param {number} R
 * @param {number} S
 */
function ancorar(p, t, R, S) {
  p.estabilidade = limitar(S, S_MIN, S_MAX);
  p.ancora = t - diasAte(R, p.estabilidade) * DIA;
}

/** @param {Paciente} p @param {Conta} conta @param {EventoSessao} ev */
function aplicarSessao(p, conta, ev) {
  const n = ev.itens.length;
  const certas = ev.itens.filter((i) => i.ok).length;
  const nota = certas / n;
  // Uma ou duas questões soltas refrescam menos que uma visita inteira.
  const peso = Math.min(1, 0.6 + 0.1 * n);
  const antes = retencaoDe(p, ev.ts);

  let S;
  if (p.admitido) {
    const ganho = 1 + 1.1 * p.estabilidade ** -0.15 * (Math.exp(2 * (1 - antes)) - 1);
    // A vida de antes é a nota esperada. Errar o que já se esperava errar não encurta a
    // memória do assunto: só encurta o que falta para chegar ao esperado.
    const falta = Math.max(0, p.dominio * antes - nota);
    S = p.estabilidade * ganho ** (nota * peso) * S_QUEDA ** (falta * peso);
  } else {
    S = S_INICIAL_ERRANDO * (S_INICIAL_ACERTANDO / S_INICIAL_ERRANDO) ** (nota * peso);
  }
  // Só acerto renova a memória de quem já está na ala; senão errar subiria a vida.
  const renova = p.admitido ? peso * nota : peso;
  ancorar(p, ev.ts, antes + (1 - antes) * renova, S);
  somarDominio(p, conta, nota, n);
  if (ev.anotavel) somarErros(conta, ev.ts, n - certas);

  if (ev.estudo) p.ultimoEstudo = ev.ts;
  p.visitas += 1;
  p.respondidas += n;
  p.acertos += certas;
  for (const item of ev.itens) {
    const [grupo, id] = texto(item.q) ? [p.itens, item.q] : [p.cartoes, item.e];
    if (!texto(id)) continue;
    const reg = (grupo[id] ??= { n: 0, c: 0, seguidas: 0, ult: null, ok: false });
    reg.n += 1;
    reg.c += item.ok ? 1 : 0;
    reg.seguidas = item.ok ? reg.seguidas + 1 : 0;
    reg.ult = ev.ts;
    reg.ok = item.ok;
  }
}

/**
 * Registrar um erro não é estudar: a retenção não se renova, só o domínio e a
 * estabilidade caem. Quem anota só vê os erros, nunca os acertos, e muitas vezes copia
 * os de uma lista ou prova que já entrou. Por isso cada erro que o dia já contou no
 * assunto corta pela metade o peso do seguinte.
 * @param {Paciente} p
 * @param {Conta} conta
 * @param {EventoErro} ev
 */
function aplicarErro(p, conta, ev) {
  const peso = ev.peso / 2 ** somarErros(conta, ev.ts, 1);
  if (p.admitido) ancorar(p, ev.ts, retencaoDe(p, ev.ts), p.estabilidade * S_QUEDA ** (peso / 4));
  else ancorar(p, ev.ts, 1, S_INICIAL_ERRANDO);
  somarDominio(p, conta, 0, peso);
}

/** @param {Paciente} p @param {Conta} conta @param {Evento} ev */
function aplicar(p, conta, ev) {
  if ("itens" in ev) aplicarSessao(p, conta, ev);
  else aplicarErro(p, conta, ev);
  p.admitido = true;
  p.entrada ??= ev.ts;
  p.ultima = ev.ts;
}

/**
 * A volta é quando a vida cruza 0,7, mas nunca antes do dia seguinte ao último estudo:
 * repetir o assunto no mesmo dia quase não rende.
 * @param {Paciente} p
 */
function fechar(p) {
  if (p.ultima === null) return p;
  p.retencao = retencaoDe(p, p.agora);
  p.vida = vidaDe(p, p.agora);
  const cruzamento =
    p.dominio > CORTE_VOLTA ? p.ancora + diasAte(CORTE_VOLTA / p.dominio, p.estabilidade) * DIA : p.ultima;
  const descanso = p.ultimoEstudo === null ? p.ultima : p.ultimoEstudo + DIA;
  p.volta = Math.ceil(Math.max(p.ultima, cruzamento, descanso));
  return p;
}

// ---------- o que as telas usam ----------

/**
 * Estado de cada assunto em `agora`.
 * @param {Eventos} eventos
 * @param {number} agora
 * @returns {Map<string, Paciente>}
 */
export function calcular(eventos, agora) {
  const pacientes = new Map();
  for (const [id, lista] of eventosPorAssunto(eventos, agora)) {
    const p = novoPaciente(id, agora);
    const conta = novaConta();
    for (const ev of lista) aplicar(p, conta, ev);
    pacientes.set(id, fechar(p));
  }
  return pacientes;
}

/** @param {number} total @param {number} passos */
const passoDe = (total, passos) => total / Math.max(1, passos - 1);

/**
 * Vida daqui para a frente, se ninguém o atender.
 * @param {Paciente | undefined} paciente
 * @param {number} agora
 * @param {number} [dias]
 * @param {number} [passos]
 */
export function curva(paciente, agora, dias = 30, passos = 60) {
  const passo = passoDe(dias * DIA, passos);
  return Array.from({ length: passos }, (_, i) => {
    const t = agora + i * passo;
    return { t, vida: paciente?.admitido ? vidaDe(paciente, t) : 0 };
  });
}

/**
 * Vida do primeiro registro até agora. Pontos igualmente espaçados mais o antes e o
 * depois de cada evento, para o gráfico mostrar o degrau no lugar certo.
 * @param {Eventos} eventos
 * @param {string} idAssunto
 * @param {number} agora
 * @param {number} [passos]
 */
export function historico(eventos, idAssunto, agora, passos = 60) {
  const lista = eventosPorAssunto(eventos, agora).get(idAssunto) ?? [];
  if (!lista.length) return [];
  const p = novoPaciente(idAssunto, agora);
  const conta = novaConta();
  const inicio = lista[0].ts;
  const passo = passoDe(agora - inicio, passos);
  /** @type {{ t: number, vida: number }[]} */
  const pontos = [];
  let proximo = 0;
  for (let i = 0; i < passos; i++) {
    const t = i === passos - 1 ? agora : inicio + i * passo;
    while (proximo < lista.length && lista[proximo].ts <= t) {
      const ev = lista[proximo++];
      if (p.admitido) pontos.push({ t: ev.ts, vida: vidaDe(p, ev.ts) });
      aplicar(p, conta, ev);
      pontos.push({ t: ev.ts, vida: vidaDe(p, ev.ts) });
    }
    if (pontos[pontos.length - 1].t < t) pontos.push({ t, vida: vidaDe(p, t) });
  }
  return pontos;
}

/**
 * @param {number} vida
 * @param {boolean} admitido
 * @returns {"espera" | "critico" | "instavel" | "estavel" | "pleno"}
 */
export function estado(vida, admitido) {
  if (!admitido) return "espera";
  if (vida < 0.4) return "critico";
  if (vida < CORTE_VOLTA) return "instavel";
  if (vida < 0.9) return "estavel";
  return "pleno";
}

/**
 * A volta dele cai hoje ou já passou? Vale o dia inteiro: quem volta às 18 h já pode ser
 * atendido de manhã.
 * @param {Pick<Paciente, "admitido" | "volta" | "agora">} p
 */
export const pedeVisita = (p) => p.admitido && !((p.volta ?? 0) > fimDoEstudo(p.agora));

/**
 * Admitidos, do mais urgente ao menos: primeiro quem espera a visita há mais tempo.
 * Quem é atendido vai para o fim da fila, então ninguém fica esquecido, o que
 * aconteceria se a ordem fosse só pela vida mais baixa.
 * @template {Pick<Paciente, "id" | "admitido" | "vida" | "volta">} P
 * @param {P[] | Map<string, P>} pacientes
 * @returns {P[]}
 */
export function prioridade(pacientes) {
  const lista = Array.isArray(pacientes) ? pacientes : [...(pacientes?.values() ?? [])];
  return lista
    .filter((p) => p?.admitido)
    .sort((x, y) => (x.volta ?? 0) - (y.volta ?? 0) || x.vida - y.vida || (x.id < y.id ? -1 : 1));
}
