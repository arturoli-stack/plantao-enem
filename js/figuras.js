// As figuras das questões do Enem. Vêm em pacotes por ano e matéria, pedidos só quando
// uma questão os usa: juntas pesam mais que o resto do aplicativo inteiro.
import { pegar } from './base.js';
import { $$ } from './util.js';

const pacotes = new Map();
function pacote(nome) {
  if (!pacotes.has(nome)) pacotes.set(nome, pegar(`figuras/${nome}`).catch((e) => { pacotes.delete(nome); throw e; }));
  return pacotes.get(nome);
}
const pacoteDe = (q) => `${q.enem}-${q.assunto.slice(0, 3)}`;

/** Põe as figuras nos lugares que o enunciado e as alternativas deixaram, já do tamanho certo. */
export function figuras(raiz) {
  $$('img[data-fig]:not([src])', raiz).forEach(async (img) => {
    try {
      img.src = `data:image/webp;base64,${(await pacote(img.dataset.pacote))[img.dataset.fig]}`;
    } catch {
      img.alt = 'A figura não carregou. Confira a conexão e abra a questão de novo.';
      img.classList.add('faltou');
    }
  });
}
/** Traz antes as figuras das próximas questões, para a tela não esperar por elas. */
export const adiantar = (questoes) => { for (const q of questoes) if (q?.figuras) pacote(pacoteDe(q)).catch(() => {}); };

const PONTO = 1.5; // um ponto da prova impressa, na tela
const MINIMO = 0.7; // no celular a figura encolhe até aqui; mais estreita que isso, ela rola de lado
/** O lugar de uma figura. `tipo`: `t` traço, que se inverte no escuro; `f` foto, que ganha fundo branco. */
export function lugar(q, nome, solta) {
  const [w, h, tipo] = q.figuras[nome];
  const img = `<img data-fig="${nome}" data-pacote="${pacoteDe(q)}" class="${tipo === 't' ? 'traco' : 'foto'}" width="${Math.round(w * PONTO)}" height="${Math.round(h * PONTO)}" alt="Figura da prova"${solta ? ` style="--min:${Math.round(w * MINIMO)}px"` : ''}>`;
  return solta ? `<div class="fig-prova">${img}</div>` : img;
}
