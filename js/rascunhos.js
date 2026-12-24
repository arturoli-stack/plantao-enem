// Atendimento e prova em andamento, ligados ao depósito, ao armazenamento e às questões
// deste aparelho. As regras estão em nucleo/andamento.js.
import { base, conteudo } from './base.js';
import { guarda } from './util.js';
import { criarAndamento } from './nucleo/andamento.js';

export { limiteDaProva } from './nucleo/andamento.js';

const aqui = criarAndamento({
  dep: () => base.dep,
  gaveta: guarda,
  questao: (id) => base.questoes.find((q) => q.id === id),
  agora: () => Date.now(),
});

export const {
  lerAtendimento, gravarAtendimento, vigente, encerrarAtendimento,
  provaEntregue, lerProva, gravarProva, sessaoDaProva,
  provaDaqui, emOutroAparelho, continuarAqui,
} = aqui;

/**
 * Ao abrir o app: guarda o que ficou para trás, aqui e, depois de ler a nuvem, nos outros
 * aparelhos. Devolve true se entregou uma prova vencida daqui.
 */
export async function porEmDia() {
  const a = lerAtendimento();
  if (a && !vigente(a)) encerrarAtendimento();
  await conteudo();
  const entregou = aqui.entregarVencida();
  aqui.compartilhar();
  aqui.recolherAbandonados();
  for (const evento of ['modo', 'rascunho']) base.dep.ao(evento, aqui.recolherAbandonados);
  return entregou;
}
