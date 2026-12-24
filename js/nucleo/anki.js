// O que o Anki recebe. A conversa é com o AnkiConnect, o complemento que abre uma porta no
// próprio computador; `pedir` faz a chamada, e quem a faz é o servidor ou o navegador.

/** @typedef {{ id: string, m: string, a: string, frente: string, verso: string, essencial?: string, origem?: string }} Ficha */

export const TIPO = "Plantão";
export const PORTA = "http://127.0.0.1:8765";
/** O Anki não respondeu: fechado, ou sem o complemento. */
export const FECHADO = "anki_fechado";
/** A pessoa disse não à pergunta que o Anki faz. */
export const NEGADO = "anki_negado";

const MATERIAS = { bio: "Biologia", qui: "Química", fis: "Física", mat: "Matemática" };
const CSS = `.card{max-width:36em;margin:0 auto;padding:24px 16px;font:20px/1.5 Georgia,serif;text-align:left}
hr{margin:20px 0;border:0;border-top:1px solid #8884}
.essencial{margin-top:24px;padding-top:16px;border-top:1px solid #8884;font-size:16px;opacity:.8}
.origem{margin-top:20px;font:13px sans-serif;opacity:.55}`;

const html = (s = "") => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c).replace(/\r?\n/g, "<br>");
/** @param {Ficha} f */
const baralho = (f) => `Plantão::${MATERIAS[f.m] ?? "Outros"}`;
/** @param {Ficha} f */
const etiquetas = (f) => ["plantao", f.a, ...(/^Enem \d{4}$/.test(f.origem ?? "") ? [String(f.origem).toLowerCase().replace(" ", "-")] : [])];

/** @param {Ficha} f */
const nota = (f) => ({
  deckName: baralho(f),
  modelName: TIPO,
  fields: { Frente: html(f.frente), Verso: html(f.verso), Essencial: html(f.essencial), Origem: html(f.origem) },
  tags: etiquetas(f),
  options: { allowDuplicate: false },
});

/** Só o que tem a forma de um cartão, e de tamanho razoável. @param {any} f @returns {f is Ficha} */
export const fichaValida = (f) => Boolean(f) && ["id", "m", "a", "frente", "verso"].every((k) => typeof f[k] === "string" && f[k])
  && [f.essencial, f.origem].every((x) => x === undefined || typeof x === "string") && JSON.stringify(f).length < 12000 && /^[\w-]+$/.test(f.a);

/**
 * Põe os cartões no Anki. Quem já estava lá conta como repetido, e também sai da fila.
 * @param {Ficha[]} fichas
 * @param {(acao: string, dados?: object) => Promise<any>} pedir recusa com `{ codigo }` se o Anki não respondeu
 * @returns {Promise<{ entregues: string[], repetidos: string[], recusados: { id: string, motivo: string }[] }>}
 */
export async function entregar(fichas, pedir) {
  if (!(await pedir("modelNames")).includes(TIPO)) {
    await pedir("createModel", {
      modelName: TIPO,
      inOrderFields: ["Frente", "Verso", "Essencial", "Origem"],
      css: CSS,
      isCloze: false,
      cardTemplates: [{
        Name: "Cartão",
        Front: "{{Frente}}",
        Back: '{{FrontSide}}<hr id="answer">{{Verso}}{{#Essencial}}<div class="essencial">{{Essencial}}</div>{{/Essencial}}{{#Origem}}<div class="origem">{{Origem}}</div>{{/Origem}}',
      }],
    });
  }
  for (const deck of new Set(fichas.map(baralho))) await pedir("createDeck", { deck });
  /** @type {{ entregues: string[], repetidos: string[], recusados: { id: string, motivo: string }[] }} */
  const r = { entregues: [], repetidos: [], recusados: [] };
  for (const f of fichas) {
    try {
      await pedir("addNote", { note: nota(f) });
      r.entregues.push(f.id);
    } catch (e) {
      if (e?.codigo) {
        // Fechou no meio: os que já entraram precisam sair da fila.
        if (!r.entregues.length && !r.repetidos.length) throw e;
        return r;
      }
      if (/duplicate/i.test(e?.message ?? "")) r.repetidos.push(f.id);
      else r.recusados.push({ id: f.id, motivo: e?.message ?? String(e) });
    }
  }
  return r;
}

/** Uma chamada ao AnkiConnect. @param {string} porta @param {string} acao @param {object} [dados] @param {RequestInit} [opcoes] */
export async function chamar(porta, acao, dados = {}, opcoes = {}) {
  let r;
  try {
    r = await fetch(porta, { method: "POST", body: JSON.stringify({ action: acao, version: 6, params: dados }), ...opcoes });
  } catch {
    throw { codigo: FECHADO };
  }
  if (!r.ok) throw { codigo: r.status === 403 ? NEGADO : FECHADO };
  const { result, error } = await r.json();
  if (error) throw new Error(error);
  return result;
}

const celula = (s) => html(s).replace(/\t/g, " ");
/** Os mesmos cartões em arquivo, para o Anki importar. @param {Ficha[]} fichas */
export const emArquivo = (fichas) => `${["#separator:tab", "#html:true", "#columns:Frente\tVerso\tBaralho\tEtiquetas", "#deck column:3", "#tags column:4",
  ...fichas.map((f) => [celula(f.frente), [f.verso, f.essencial, f.origem].filter(Boolean).map(celula).join("<br><br>"), baralho(f), etiquetas(f).join(" ")].join("\t"))].join("\n")}\n`;
