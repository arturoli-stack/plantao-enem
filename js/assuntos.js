export const MATERIAS = {
  bio: 'Biologia', qui: 'Química', fis: 'Física', mat: 'Matemática', hum: 'Humanas', lin: 'Linguagens',
};
export const COM_QUESTOES = ['bio', 'qui', 'fis', 'mat'];

const lista = {
  bio: { citologia: 'Citologia', energia: 'Metabolismo energético', genetica: 'Genética', evolucao: 'Evolução', ecologia: 'Ecologia', fisiologia: 'Fisiologia humana', botanica: 'Botânica', doencas: 'Imunidade e doenças' },
  qui: { solucoes: 'Soluções', estequiometria: 'Estequiometria', equilibrio: 'Equilíbrio e pH', cinetica: 'Cinética', ligacoes: 'Ligações e forças', organica: 'Orgânica', termoquimica: 'Termoquímica', eletroquimica: 'Eletroquímica' },
  fis: { cinematica: 'Cinemática', dinamica: 'Dinâmica', energia: 'Trabalho e energia', hidrostatica: 'Hidrostática', termologia: 'Termologia', optica: 'Óptica', ondas: 'Ondas', eletricidade: 'Eletricidade' },
  mat: { plana: 'Geometria plana', espacial: 'Geometria espacial', analitica: 'Geometria analítica', trigonometria: 'Trigonometria', funcoes: 'Funções', exponencial: 'Exponencial e log', probabilidade: 'Contagem e probabilidade', razao: 'Porcentagem e razão' },
};

export const ASSUNTOS = Object.entries(lista).flatMap(([materia, itens]) =>
  Object.entries(itens).map(([k, nome]) => ({ id: `${materia}-${k}`, nome, materia })));

const porId = (contagem, mais) => Object.fromEntries(Object.entries(contagem).flatMap(([m, l]) => Object.entries(l).map(([k, n]) => [`${m}-${k}`, n + mais])));

// Quantas vezes cada assunto caiu em nove provas paulistas de 1ª fase (Fuvest, Unicamp e
// Unesp, 2025 a 2027; revisao/14-curriculo.md).
const caiu = {
  bio: { evolucao: 15, genetica: 12, ecologia: 12, botanica: 10, doencas: 10, fisiologia: 8, citologia: 6, energia: 1 },
  qui: { estequiometria: 15, ligacoes: 13, equilibrio: 13, termoquimica: 9, eletroquimica: 9, solucoes: 6, organica: 5, cinetica: 4 },
  fis: { ondas: 15, cinematica: 12, eletricidade: 11, dinamica: 10, energia: 8, termologia: 8, optica: 5, hidrostatica: 1 },
  mat: { razao: 19, funcoes: 18, probabilidade: 12, analitica: 10, plana: 8, trigonometria: 8, espacial: 6, exponencial: 4 },
};
// Nove provas são poucas: os 2 a mais não deixam sumir da prova o que caiu pouco nelas.
/** Peso de cada assunto no sorteio da prova. */
export const PESOS = porId(caiu, 2);

// O mesmo no Enem: as 436 questões de Natureza e Matemática das edições de 2022 a 2026 que têm
// um assunto daqui (revisao/2.0-enem.md). Quase metade da Matemática é razão ou estatística.
const noEnem = {
  bio: { ecologia: 20, doencas: 11, genetica: 11, fisiologia: 11, evolucao: 8, energia: 7, citologia: 6, botanica: 4 },
  qui: { solucoes: 12, organica: 12, estequiometria: 10, equilibrio: 9, ligacoes: 9, eletroquimica: 7, termoquimica: 6, cinetica: 4 },
  fis: { eletricidade: 21, ondas: 15, termologia: 10, dinamica: 8, cinematica: 6, energia: 5, optica: 5, hidrostatica: 3 },
  mat: { razao: 77, probabilidade: 53, espacial: 26, funcoes: 22, plana: 18, exponencial: 10, trigonometria: 6, analitica: 4 },
};
/** Quantas questões cada assunto teve nas cinco edições. */
export const NO_ENEM = porId(noEnem, 0);
export const PESOS_ENEM = porId(noEnem, 2);
