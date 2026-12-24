// As contas do anel da prancha, num quadro de 400 por 400.
export const RAIO = 187;
export const DOBRA = 207; // onde a linha deixa o raio e segue reta até a etiqueta
const ENTRE_SUBTEMAS = 5; // graus

// Até onde chega cada desenho que passa do disco, girando sozinho (testes/telas/medir-anel.mjs).
const ALCANCE = {
  'mat-probabilidade': 235, 'fis-dinamica': 228, 'qui-eletroquimica': 220, 'mat-funcoes': 214,
  'mat-exponencial': 205, 'qui-cinetica': 204, 'qui-ligacoes': 204, 'fis-termologia': 201,
  'fis-cinematica': 200, 'bio-doencas': 199, 'bio-ecologia': 195, 'qui-termoquimica': 191,
  'qui-organica': 190, 'fis-optica': 188, 'mat-trigonometria': 188, 'fis-hidrostatica': 187,
  'fis-energia': 186, 'bio-fisiologia': 184, 'qui-solucoes': 184, 'bio-genetica': 181,
  'qui-equilibrio': 181, 'fis-ondas': 180, 'fis-eletricidade': 180, 'bio-evolucao': 179,
  'mat-plana': 176, 'mat-analitica': 175,
};
/** Quanto encolher o desenho para ele caber no disco, sem encostar no anel. @param {string} id */
export const escala = (id) => Math.min(1, 174 / (ALCANCE[id] ?? 174));

/** Ponto do quadro de 400 por 400, com o ângulo em graus a partir do alto, no sentido do relógio. */
export const ponto = (graus, r) => { const a = graus * Math.PI / 180; return [200 + r * Math.sin(a), 200 - r * Math.cos(a)].map((v) => +v.toFixed(2)); };
export const arco = (de, ate) => `M${ponto(de, RAIO)}A${RAIO} ${RAIO} 0 0 1 ${ponto(ate, RAIO)}`;

/**
 * Metade dos subtemas de cada lado, descendo pela direita e subindo pela esquerda. Cada lado
 * reparte os seus 180 graus por igual, e assim as etiquetas ficam sempre na mesma altura.
 * @param {number} n
 */
export function repartir(n) {
  const direita = Math.ceil(n / 2);
  return Array.from({ length: n }, (_, i) => {
    const lado = i < direita ? 1 : 0;
    const vao = 180 / (lado ? direita : n - direita);
    const de = lado ? i * vao : 180 + (i - direita) * vao;
    const meio = de + vao / 2;
    return { lado, de: de + ENTRE_SUBTEMAS / 2, ate: de + vao - ENTRE_SUBTEMAS / 2, meio, y: ponto(meio, DOBRA)[1] };
  });
}
