// A prancha: o organismo no centro e, em volta, um anel com um trecho para cada subtema e um pedaço
// para cada questão. O anel e as linhas não se mexem; só o organismo vive.
import { base, organismo } from './base.js';
import { SUBTEMAS } from './subtemas.js';
import { RAIO, DOBRA, arco, escala, ponto, repartir } from './anel.js';
import { subtemas } from './progresso.js';
import { $, $$, esc, plural } from './util.js';

const ENTRE_QUESTOES = 1.4; // graus, menos quando são muitas
const MARCAS = { ok: ['certa', 'certas'], errou: ['errada', 'erradas'], nunca: ['ainda não vista', 'ainda não vistas'] };
const contar = (marcas, tipo) => marcas.filter((m) => m === tipo).length;
const dizer = (marcas) => Object.entries(MARCAS).map(([k, [um, varios]]) => { const n = contar(marcas, k); return n ? plural(n, um, varios) : ''; }).filter(Boolean).join(', ');
const curto = (marcas) => (contar(marcas, 'nunca') === marcas.length ? plural(marcas.length, 'nova', 'novas') : `${contar(marcas, 'ok')} de ${plural(marcas.length, 'certa', 'certas')}`);

/**
 * Monta a prancha de um assunto em `caixa`. As marcas chegam depois, com as questões: `marcar()`.
 * @param {HTMLElement} caixa @param {string} id
 */
export function prancha(caixa, id) {
  const nomes = SUBTEMAS[id] ?? [];
  const partes = repartir(nomes.length);
  const etiquetas = (lado) => {
    const deste = partes.map((p, i) => ({ ...p, i })).filter((p) => p.lado === lado).sort((a, b) => a.y - b.y);
    return `<ul class="chamadas" data-lado="${lado}">${deste.map(({ i, y }) => `<li style="--y:${(y / 4).toFixed(2)}%"><a href="#visita-${id}~${i}" data-sub="${i}"><b>${esc(nomes[i])}</b><span></span></a></li>`).join('')}</ul>`;
  };
  const linha = ({ meio, lado, y }) => `<polyline points="${ponto(meio, RAIO + 8)} ${ponto(meio, DOBRA)} ${lado ? 408 : -8},${y}"/>`;
  caixa.classList.add('prancha');
  caixa.innerHTML = `${nomes.length ? etiquetas(0) : ''}<div class="org" data-vivo="${esc(id)}" style="--escala:${escala(id).toFixed(3)}"></div>${nomes.length ? etiquetas(1) : ''}`;
  caixa.classList.toggle('so', !nomes.length);
  const org = $('.org', caixa);
  const o = organismo(org, id, { detalhe: 'cheio', interativo: true, campo: !nomes.length });
  if (!nomes.length) return { marcar() {}, destruir: () => o.destruir() };

  org.insertAdjacentHTML('afterbegin', '<svg class="disco" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="174"/></svg>');
  org.insertAdjacentHTML('beforeend', `<svg class="anel" viewBox="0 0 400 400" aria-hidden="true">${partes.map((p, i) => `<g data-arco="${i}">${linha(p)}<g class="questoes"><path class="nunca" d="${arco(p.de, p.ate)}"/></g><path class="toque" d="${arco(p.de, p.ate)}"/></g>`).join('')}</svg>`);
  const anel = $('.anel', org);

  function marcar() {
    const porNome = new Map(subtemas(id).map((s) => [s.nome, s.marcas]));
    nomes.forEach((nome, i) => {
      const marcas = porNome.get(nome) ?? [];
      if (!marcas.length) return;
      const { de, ate } = partes[i];
      const vao = Math.min(ENTRE_QUESTOES, 0.35 * (ate - de) / marcas.length);
      const passo = (ate - de + vao) / marcas.length;
      $(`[data-arco="${i}"] .questoes`, anel).innerHTML = marcas.map((m, k) => {
        const [a, b] = [de + k * passo, de + (k + 1) * passo - vao];
        return `<path class="${m}" d="${arco(a, b)}"/>${m === 'errou' ? `<path class="vao" d="${arco(a + Math.min(0.6, (b - a) / 4), b - Math.min(0.6, (b - a) / 4))}"/>` : ''}`;
      }).join('');
      const a = $(`[data-sub="${i}"]`, caixa);
      $('span', a).textContent = curto(marcas);
      a.setAttribute('aria-label', `Praticar ${nome}: ${dizer(marcas)}`);
    });
  }

  // Etiqueta e trecho do anel respondem juntos ao mouse e ao foco.
  const realcar = (e) => {
    const i = e.type === 'pointerout' || e.type === 'focusout' ? null : e.target.closest('[data-sub],[data-arco]')?.dataset;
    const n = i?.sub ?? i?.arco;
    anel.classList.toggle('escolhendo', n != null);
    $$('[data-arco]', anel).forEach((g) => g.classList.toggle('este', g.dataset.arco === n));
    $$('[data-sub]', caixa).forEach((a) => a.classList.toggle('este', a.dataset.sub === n));
  };
  for (const tipo of ['pointerover', 'pointerout', 'focusin', 'focusout']) caixa.addEventListener(tipo, realcar);
  anel.addEventListener('click', (e) => { const g = e.target.closest('[data-arco]'); if (g) $(`[data-sub="${g.dataset.arco}"]`, caixa).click(); });
  if (base.questoes.length) marcar();
  return { marcar, destruir: () => o.destruir() };
}
