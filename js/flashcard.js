// O flashcard de uma questão errada: a IA propõe, a pessoa edita, e ele vai para o Anki ou fica aqui.
// Com o Anki fechado, o cartão espera neste aparelho e vai quando der.
import { base } from './base.js';
import { essencialDe } from './essencial.js';
import { pedido, lerResposta, reserva, emLinhas } from './nucleo/cartao.js';
import { PORTA, NEGADO, chamar, entregar, emArquivo } from './nucleo/anki.js';
import { $, $$, avisar, guarda, novoId, plural } from './util.js';

const noClaude = () => Boolean(globalThis.claude?.use);
const comServidor = () => !noClaude() && base.dep.modo === 'nuvem';

export const botaoFlash = () => '<button type="button" class="bt" id="flash">Criar flashcard</button>';

async function noServidor(caminho, corpo, signal) {
  const r = await fetch(`api/${caminho}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), signal });
  const dados = await r.json();
  if (!r.ok) throw { codigo: dados.codigo };
  return dados;
}

/** O cartão que a IA propõe. Recusa com `{ codigo: 'sem_ia' }` onde ela não existe. */
async function propor(q, marcada, essencial, anterior, signal) {
  if (noClaude()) {
    const sample = await globalThis.claude.use('sample');
    if (!sample) throw { codigo: 'sem_ia' };
    const cartao = lerResposta(await sample.json(pedido(q, marcada, essencial, anterior), { signal, cache: false }));
    if (!cartao) throw { codigo: 'ia_falhou' };
    return cartao;
  }
  if (!comServidor()) throw { codigo: 'sem_ia' };
  return noServidor('cartao', { q: q.id, a: q.assunto, marcada, anterior }, signal);
}
const SEM_IA = ['sem_ia', 'not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];

// ---------- a fila do Anki ----------

export const fila = () => { const l = guarda.ler('anki'); return Array.isArray(l) ? l : []; };
const guardarFila = (l) => guarda.gravar('anki', l.length ? l : null);

async function direto(fichas) {
  const { permission } = await chamar(PORTA, 'requestPermission');
  if (permission !== 'granted') throw { codigo: NEGADO };
  return entregar(fichas, (acao, dados) => chamar(PORTA, acao, dados));
}
let enviando = null;
/** Manda tudo o que espera. Devolve o que entrou, ou o `codigo` de por que não deu. */
export function enviarFila() {
  enviando ??= (async () => {
    const lista = fila().slice(0, 50);
    if (!lista.length) return { entregues: [], repetidos: [], recusados: [] };
    // Dentro do claude.ai a página não alcança o computador: ali só sai por arquivo.
    if (noClaude()) return { codigo: 'sem_caminho' };
    try {
      const r = await (comServidor() ? noServidor('anki', { cartoes: lista }) : direto(lista));
      const foram = new Set([...r.entregues, ...r.repetidos]);
      guardarFila(fila().filter((f) => !foram.has(f.id)));
      return r;
    } catch (e) {
      return { codigo: e?.codigo ?? 'falhou' };
    }
  })().finally(() => { enviando = null; });
  return enviando;
}
/** Quem ficou esperando vai sozinho quando o Plantão abre ou volta à vista. No site, só a pedido: o Anki pergunta antes. */
export function ligarFila() {
  const tentar = async () => {
    if (document.hidden || !comServidor() || !fila().length) return;
    const n = (await enviarFila()).entregues?.length;
    if (n) avisar(n === 1 ? 'O flashcard que esperava foi para o Anki.' : `${n} flashcards que esperavam foram para o Anki.`);
  };
  tentar();
  base.dep.ao('modo', tentar);
  document.addEventListener('visibilitychange', tentar);
}

async function baixar(lista) {
  const [nome, texto] = ['flashcards-plantao.txt', emArquivo(lista)];
  if (noClaude()) {
    const downloads = await globalThis.claude.use('downloads');
    if (!downloads) throw new Error('sem download');
    await downloads.save({ filename: nome, data: texto });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}

const PORQUE = {
  [NEGADO]: 'O Anki não deu permissão. Envie de novo e aceite na janela que ele abre.',
  sem_caminho: 'Daqui não dá para falar com o Anki. Baixe o arquivo e importe nele.',
  falhou: 'Não deu para enviar agora. Tente de novo.',
};
// No site aberto, o Safari e os navegadores do iPhone barram a conversa com o computador; Chrome e Edge perguntam.
const semAnki = (codigo) => PORQUE[codigo] ?? `O Anki não respondeu. Ele precisa estar aberto, com o AnkiConnect instalado.${comServidor() ? '' : ' No celular e no Safari, use o arquivo.'}`;

/** Os cartões que esperam o Anki, na aba Registros. Sem nenhum, a caixa fica vazia. */
export function mostrarFila(caixa) {
  const desenhar = (baixou = false) => {
    const n = fila().length;
    caixa.innerHTML = n ? `<div class="espera"><p>${plural(n, 'flashcard espera', 'flashcards esperam')} o Anki.</p><div class="linha">${noClaude() ? '' : '<button type="button" class="bt" id="fila-enviar">Enviar agora</button>'}<button type="button" class="bt" id="fila-baixar">Baixar arquivo</button>${baixou ? '<button type="button" class="bt nu" id="fila-tirar">Já importei</button>' : ''}</div></div>` : '';
  };
  desenhar();
  caixa.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'fila-tirar') { guardarFila([]); desenhar(); return; }
    if (b.id === 'fila-baixar') {
      try { await baixar(fila()); desenhar(true); } catch { avisar('O arquivo não foi salvo.'); }
      return;
    }
    b.disabled = true;
    const r = await enviarFila();
    if (!caixa.isConnected) return;
    desenhar();
    avisar(r.codigo ? semAnki(r.codigo) : r.recusados.length ? `O Anki recusou: ${r.recusados[0].motivo}` : 'Enviados ao Anki.', r.codigo ? 6000 : 3200);
  });
}

// ---------- o cartão na tela ----------

/** Abre o cartão em `caixa`, já pedindo a proposta. `marcada` é a alternativa escolhida, nula em branco. */
export async function abrirFlash(caixa, q, marcada = null) {
  caixa.innerHTML = `<section class="flash"><p class="sec pq" id="flash-diz" role="status"></p>
    <label for="flash-f">Frente</label><textarea id="flash-f" maxlength="400"></textarea>
    <label for="flash-v">Verso</label><textarea id="flash-v" maxlength="800"></textarea>
    <div class="linha"><button type="button" class="bt pri" id="flash-anki">Enviar ao Anki</button><button type="button" class="bt" id="flash-aqui">Guardar no Plantão</button><button type="button" class="bt nu" id="flash-outra">Outra versão</button><button type="button" class="bt nu" id="flash-fechar">Cancelar</button></div></section>`;
  const raiz = caixa.firstElementChild;
  const [frente, verso] = [$('#flash-f', raiz), $('#flash-v', raiz)];
  const diz = (t) => { $('#flash-diz', raiz).textContent = t; };
  const ocupado = (sim) => { raiz.setAttribute('aria-busy', String(sim)); $$('textarea,button:not(#flash-fechar)', raiz).forEach((x) => { x.disabled = sim; }); };
  const controle = new AbortController();
  // As teclas do atendimento (Esc sai dele) não valem para quem está escrevendo.
  raiz.addEventListener('keydown', (e) => e.stopPropagation());
  let essencial = null;

  async function escrever(anterior = '') {
    ocupado(true);
    diz('A IA está escrevendo o cartão.');
    let nota = 'Escrito pela IA a partir da explicação. Confira e mude o que quiser.';
    let cartao = null;
    try { cartao = await propor(q, marcada, essencial, anterior, controle.signal); } catch (e) {
      if (controle.signal.aborted) return;
      if (SEM_IA.includes(e?.codigo ?? e?.code)) {
        nota = 'A IA não está ligada aqui. Este veio do essencial da questão; mude o que quiser.';
        $('#flash-outra', raiz).hidden = true;
      } else nota = anterior ? 'A IA não respondeu agora. O cartão continua como estava.' : 'A IA não respondeu agora. Este veio do essencial da questão; mude o que quiser.';
    }
    if (!raiz.isConnected) return;
    if (!cartao && !anterior) cartao = reserva(q, essencial);
    if (cartao) { frente.value = cartao.frente; verso.value = cartao.verso; }
    ocupado(false);
    diz(nota);
  }
  function fechar(texto) {
    controle.abort();
    caixa.innerHTML = texto ? '<p class="sec pq flash-fim" role="status"></p>' : '';
    if (texto) caixa.firstChild.textContent = texto;
    const b = document.getElementById('flash');
    if (b && texto) b.hidden = true;
    (texto ? document.getElementById('seguir') : b)?.focus({ preventScroll: true });
  }
  const pronto = () => {
    if (frente.value.trim() && verso.value.trim()) return true;
    diz('Escreva a frente e o verso.');
    (frente.value.trim() ? verso : frente).focus();
    return false;
  };
  raiz.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'flash-fechar') fechar();
    else if (b.id === 'flash-outra') escrever(frente.value.trim() || ' ');
    else if (!pronto()) return;
    else if (b.id === 'flash-aqui') {
      base.dep.salvarErro({ id: novoId('e'), a: q.assunto, q: q.id, ts: Date.now(), tipo: 'conteudo', frente: frente.value.trim(), verso: verso.value.trim(), origem: q.enem ? `Enem ${q.enem}` : '', arquivado: false });
      fechar('Guardado no Plantão. Volta como pergunta nas visitas deste assunto.');
    } else if (b.id === 'flash-anki') {
      const ficha = { id: novoId('f'), m: q.assunto.slice(0, 3), a: q.assunto, frente: frente.value.trim(), verso: verso.value.trim(), essencial: emLinhas(essencial), origem: q.enem ? `Enem ${q.enem}` : 'Plantão' };
      guardarFila([...fila(), ficha]);
      if (!fila().some((f) => f.id === ficha.id)) { diz('Este navegador não deixou guardar o cartão.'); return; }
      ocupado(true);
      diz('Enviando ao Anki.');
      let r = await enviarFila();
      // Um envio que já corria saiu sem este cartão.
      if (!r.codigo && fila().some((f) => f.id === ficha.id) && !r.recusados.some((x) => x.id === ficha.id)) r = await enviarFila();
      if (!raiz.isConnected) return;
      const recusa = r.recusados?.find((x) => x.id === ficha.id);
      if (recusa) {
        guardarFila(fila().filter((f) => f.id !== ficha.id));
        ocupado(false);
        diz(`O Anki recusou o cartão: ${recusa.motivo}`);
      } else if (r.codigo) fechar(`${semAnki(r.codigo)} O cartão ficou esperando em Mapa, Registros.`);
      else fechar(r.repetidos.includes(ficha.id) ? 'Este cartão já estava no Anki.' : 'Está no Anki.');
    }
  });
  ocupado(true);
  diz('A IA está escrevendo o cartão.');
  raiz.scrollIntoView({ block: 'nearest' });
  essencial = await essencialDe(q);
  if (raiz.isConnected) escrever();
}
