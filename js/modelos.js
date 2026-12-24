// Modelos de prova. As questões são sempre do banco do Plantão; o modelo define
// só a proporção entre as matérias e o tempo.
import { ASSUNTOS, COM_QUESTOES } from './assuntos.js';
import { base } from './base.js';

export const MODELOS = [
  { id: 'med', nome: 'Med Performance', sobre: 'Seleção do Versa: 30 de Natureza e 15 de Matemática', receita: { bio: 10, qui: 10, fis: 10, mat: 15 }, min: 180 },
  { id: 'enem', nome: 'Enem', sobre: 'O 2º dia inteiro: 45 de Natureza e 45 de Matemática', receita: { bio: 15, qui: 15, fis: 15, mat: 45 }, min: 300, pesos: 'enem' },
  { id: 'fuvest', nome: 'Fuvest', sobre: 'Natureza e Matemática da 1ª fase, na proporção de 2027', receita: { bio: 10, qui: 9, fis: 8, mat: 6 }, min: 132 },
  { id: 'unicamp', nome: 'Unicamp', sobre: 'Natureza e Matemática da 1ª fase', receita: { bio: 7, qui: 7, fis: 7, mat: 12 }, min: 132 },
  { id: 'famerp', nome: 'Famerp', sobre: 'Dez de cada matéria', receita: { bio: 10, qui: 10, fis: 10, mat: 10 }, min: 160 },
  { id: 'ufu', nome: 'UFU', sobre: 'Natureza e Matemática, sem Humanas e Linguagens', receita: { bio: 5, qui: 5, fis: 5, mat: 10 }, min: 88 },
  { id: 'rapida', nome: 'Rápida', sobre: 'Três de cada, para um dia apertado', receita: { bio: 3, qui: 3, fis: 3, mat: 3 }, min: 36 },
];

export const total = (receita) => COM_QUESTOES.reduce((s, m) => s + (receita?.[m] || 0), 0);
export const doTema = (m) => ASSUNTOS.filter((a) => a.materia === m).map((a) => a.id);

/** Quantas questões existem na matéria, contando só os assuntos escolhidos (null = todos). */
export const disponiveis = (m, assuntos) =>
  base.questoes.filter((q) => q.assunto.startsWith(`${m}-`) && (!assuntos || assuntos.includes(q.assunto))).length;

/** Aceita só o que faz sentido, porque o modelo pode vir de outro aparelho ou de versão antiga. */
export function validar(x) {
  if (!x || typeof x !== 'object' || typeof x.nome !== 'string' || !x.nome.trim()) return null;
  const conhecidos = new Set(ASSUNTOS.map((a) => a.id));
  const assuntos = Array.isArray(x.assuntos) ? x.assuntos.filter((a) => conhecidos.has(a)) : null;
  const receita = Object.fromEntries(COM_QUESTOES.map((m) => {
    const n = Math.floor(Number(x.receita?.[m]) || 0);
    return [m, Math.max(0, Math.min(n, disponiveis(m, assuntos)))];
  }));
  if (!total(receita)) return null;
  const min = Number(x.min);
  return { id: String(x.id ?? ''), nome: x.nome.trim().slice(0, 40), receita, assuntos, min: min > 0 ? Math.round(min) : null, meu: true };
}

export const meusModelos = () => (Array.isArray(base.dep.config.modelos) ? base.dep.config.modelos : []).map(validar).filter((m) => m?.id);

export function tempoPorExtenso(min) {
  if (!min) return 'sem limite de tempo';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

/** Última vez em que cada questão apareceu, para a prova preferir as inéditas. */
export function vistas() {
  const r = {};
  for (const s of base.dep.sessoes) for (const i of s.itens) if (i.q) r[i.q] = Math.max(r[i.q] ?? 0, s.inicio);
  return r;
}
