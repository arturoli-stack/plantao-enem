// Tudo o que foi registrado, em linhas que podem ser excluídas. A exclusão vale
// na hora e pode ser desfeita, então não pede confirmação.
import { base, assunto } from './base.js';
import { $, esc, ic, quando, avisar } from './util.js';

const nomeDe = (id) => assunto(id)?.nome ?? 'assunto removido';
const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dia = (ms) => `${quando(ms)}, ${hora(ms)}`;

export const nomeDaProva = (s) => s.nome || 'Prova';

function daSessao(s) {
  const certas = s.itens.filter((i) => i.ok).length;
  const nome = s.tipo === 'prova' ? nomeDaProva(s) : s.tipo === 'lista' ? `Lista: ${nomeDe(s.itens[0]?.a)}` : s.origem === 'refazer' ? 'Pendentes refeitas' : s.tipo === 'ronda' ? 'Ronda' : `Visita: ${nomeDe(s.itens[0]?.a)}`;
  return { colecao: 'sessoes', tipo: s.tipo, id: s.id, t: s.inicio, icone: s.tipo === 'prova' ? 'prova' : s.tipo === 'ronda' ? 'ronda' : s.tipo === 'lista' ? 'registrar' : 'ala', nome, sobre: `Acertou ${certas} de ${s.itens.length}, ${s.tipo === 'lista' && s.origem ? `${s.origem}, ` : ''}${dia(s.inicio)}` };
}
const doErro = (e) => ({ colecao: 'erros', id: e.id, t: e.ts, icone: 'registrar', nome: `${e.q ? 'Flashcard' : 'Erro'}: ${nomeDe(e.a)}`, sobre: `${e.frente.slice(0, 90)}${e.frente.length > 90 ? '…' : ''}`, quando: dia(e.ts) });

// Formatar data e hora custa caro: ordena os registros crus e só escreve os `n` que vão aparecer.
const sessoes = (quais) => base.dep.sessoes.filter(quais).map((s) => ({ t: s.inicio, linha: () => daSessao(s) }));
const erros = () => base.dep.erros.map((e) => ({ t: e.ts, linha: () => doErro(e) }));
const recentes = (crus, n) => crus.sort((a, b) => b.t - a.t).slice(0, n).map((x) => x.linha());

export const errosRecentes = (n) => recentes(erros(), n);
export const listasRecentes = (n) => recentes(sessoes((s) => s.tipo === 'lista'), n);
export const todosRegistros = (n) => recentes([...sessoes(() => true), ...erros()], n);

export const botaoExcluir = (colecao, id, nome) =>
  `<button type="button" class="icb" data-excluir="${colecao}" data-id="${esc(id)}" data-nome="${esc(nome)}" aria-label="Excluir ${esc(nome)}" title="Excluir">${ic('lixo')}</button>`;

export const linhas = (lista) => `<ul class="registros">${lista.map((r) => `<li>${ic(r.icone)}<div><b>${esc(r.nome)}</b><span>${esc(r.sobre)}${r.quando ? `<br>${esc(r.quando)}` : ''}</span></div>${botaoExcluir(r.colecao, r.id, r.nome)}</li>`).join('')}</ul>`;

let redesenhar = () => {};
/** Aviso com Desfazer. A tela que o mostrou pode já não ser a que está aberta. */
export const avisarComVolta = (texto, ms, desfazer) => avisar(texto, ms, { rotulo: 'Desfazer', fn: () => { desfazer(); redesenhar(); } });

/** Atende o toque em qualquer botão de excluir da página. `refazer` redesenha a tela atual. */
export function ligarExclusao(refazer) {
  redesenhar = refazer;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-excluir]');
    if (!b) return;
    const { excluir: colecao, id } = b.dataset;
    const copia = base.dep[colecao].find((x) => x.id === id);
    if (!copia) return;
    const [apagar, salvar] = colecao === 'erros' ? ['apagarErro', 'salvarErro'] : ['apagarSessao', 'salvarSessao'];
    base.dep[apagar](id);
    refazer();
    // Quem excluiu pelo teclado ou pela voz leva mais tempo até o botão.
    avisarComVolta('Registro excluído', e.detail ? 8000 : 30000, () => {
      base.dep[salvar](copia);
      setTimeout(() => $(`#tela [data-excluir][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }));
    });
  });
}
