// O flashcard de uma questão errada: o que se pede à IA, o que se aceita dela e a proposta
// de quando ela não está ligada. Vale no navegador e no servidor.

/** @typedef {{ frente: string, verso: string }} Cartao */
/** @typedef {{ t: string, p: string[], f?: string }} Essencial */

const tabela = (/** @type {string} */ de, /** @type {string} */ para) => Object.fromEntries([...de].map((c, i) => [c, [...para][i]]));
const ALTOS = tabela("0123456789+-()n", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁽⁾ⁿ");
const BAIXOS = tabela("0123456789+-()", "₀₁₂₃₄₅₆₇₈₉₊₋₍₎");
const trocar = (x, t, marca) => ([...x].every((c) => t[c]) ? [...x].map((c) => t[c]).join("") : `${marca}${x.length > 1 ? `(${x})` : x}`);
const juntar = (x) => (/^[\p{L}\d,.²³°√]+$/u.test(x) ? x : `(${x})`);

/** As marcas do conteúdo (`^{}`, `_{}`, `{a//b}`, `√{}`) em texto comum, para caber num campo de escrever. @param {string} s */
export function simples(s) {
  let t = String(s ?? "").replace(/−/g, "-");
  for (let antes = ""; antes !== t;) {
    antes = t;
    t = t.replace(/([\^_√]?)\{([^{}]*)\}/g, (_, m, x) => {
      if (m === "^") return trocar(x, ALTOS, "^");
      if (m === "_") return trocar(x, BAIXOS, "_");
      if (m === "√") return `√${juntar(x.replace("//", "/"))}`;
      const [a, b] = x.split("//");
      return b === undefined ? x : `${juntar(a)}/${juntar(b)}`;
    });
  }
  return t;
}

/** O essencial em linhas de texto comum. @param {Essencial | null | undefined} e */
export const emLinhas = (e) => (e ? [e.t, ...e.p, ...(e.f ? [e.f] : [])].map(simples).join("\n") : "");

const limpo = (s) => simples(s).replace(/\[\[[^\]]*\]\]/g, "(figura)").trim();

/**
 * O pedido à IA. Vai o que a questão tem de escrito e já conferido; ela só transforma em cartão.
 * @param {Record<string, any>} q
 * @param {number | null | undefined} marcada a alternativa escolhida, na numeração da questão
 * @param {Essencial | null | undefined} essencial
 * @param {string} [anterior] a frente que a pessoa não quis
 */
export function pedido(q, marcada, essencial, anterior = "") {
  const escolha = marcada == null ? "Deixou em branco." : `Marcou: ${limpo(q.alternativas[marcada])}`;
  const outra = anterior.trim() ? `- Ele não quis este cartão: "${anterior.trim().slice(0, 300)}". Escreva outro, por outro ângulo do mesmo ponto.\n` : "";
  return `Você escreve flashcards para um estudante que se prepara para o Enem. Ele acabou de errar a questão abaixo. Escreva um cartão sobre o ponto que faltou para acertar, para ele rever no Anki daqui a semanas.

Como deve ser:
- A frente é uma pergunta só, de até 140 letras, terminada em "?". Ela se entende sozinha, sem a questão à vista, e não fala em questão, alternativa, gráfico, figura ou texto.
- Cobre a ideia que resolve a questão: o porquê, a diferença entre duas coisas parecidas, a condição, o passo da conta. Nada que se responda com sim ou não, nem lista de vários itens.
- O verso é a resposta direta, de até 200 letras, em uma ou duas frases.
- Só afirme o que está na explicação ou no essencial, ou decorre deles.
- Português do Brasil simples. Sem travessão, Markdown, HTML ou LaTeX. Potência, índice e raiz em caracteres comuns: x², H₂O, √2. Fração com barra: a/b.
${outra}
<questao>
${limpo([q.enunciado, q.comando].filter(Boolean).join("\n").split("\n").filter((l) => !l.startsWith("§")).join("\n"))}
</questao>
<alternativas>
${q.alternativas.map((/** @type {string} */ a, /** @type {number} */ i) => `${i === q.correta ? "Certa: " : "Errada: "}${limpo(a)}`).join("\n")}
</alternativas>
<estudante>
${escolha}
</estudante>
<explicacao>
${limpo(q.explicacao)}
${q.armadilha ? `Erro comum: ${limpo(q.armadilha)}` : ""}
</explicacao>
<essencial>
${emLinhas(essencial)}
</essencial>

Responda só com um JSON neste formato: {"frente": "pergunta", "verso": "resposta"}`;
}

export const ESQUEMA = {
  type: "object",
  properties: { frente: { type: "string" }, verso: { type: "string" } },
  required: ["frente", "verso"],
  additionalProperties: false,
};

/** O cartão que veio da IA, ou nulo se não serve. @param {any} x @returns {Cartao | null} */
export function lerResposta(x) {
  const [frente, verso] = [x?.frente, x?.verso].map((s) => (typeof s === "string" ? simples(s).replace(/\s*\u2014\s*/g, ", ").trim() : ""));
  return frente && verso && frente.length <= 400 && verso.length <= 800 ? { frente, verso } : null;
}

/** Sem a IA, o cartão sai do essencial da questão. @param {Record<string, any>} q @param {Essencial | null | undefined} e @returns {Cartao} */
export function reserva(q, e) {
  if (!e) return { frente: "", verso: limpo(q.explicacao) };
  return { frente: `Explique com as suas palavras: ${simples(e.t).replace(/[.?]$/, "")}`, verso: [e.p[0], e.f].filter(Boolean).map((x) => simples(x ?? "")).join("\n") };
}
