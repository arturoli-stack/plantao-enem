// Como funciona: o que é cada coisa do Plantão, uma parte por vez. Regra que mudar no app muda aqui.
import { ASSUNTOS } from '../assuntos.js';
import { base } from '../base.js';
import { meta, LUGAR } from '../progresso.js';
import { esc } from '../util.js';

const ondeFica = () => (base.dep.modo === 'nuvem'
  ? `Tudo o que você responde é salvo ${LUGAR.em}, na hora.`
  : 'Tudo o que você responde é salvo neste navegador, na hora. Não passa para outro aparelho, e some se você apagar os dados do navegador.');

/** Cada parte: nome na aba, frase de abertura, [termo, explicação] e para onde ir dali. */
const PARTES = {
  comeco: {
    nome: 'Começo',
    abre: 'O Plantão escolhe o que revisar e quando, para você gastar o tempo respondendo questões.',
    itens: () => [
      ['Paciente', `É um assunto, como Genética ou Óptica. São ${ASSUNTOS.length}, e cada um tem um desenho só dele. Atender um paciente é responder questões daquele assunto.`],
      ['Vida', 'Vai de 0 a 100% e junta duas coisas: quanto você vem acertando e quanto o assunto ainda está fresco na memória. Acertar aumenta, errar diminui, e os dias sem rever também. O desenho acompanha: com pouca vida, perde cor e forma.'],
      ['Próxima visita', 'É o dia em que a vida deve cair para 70%, a hora boa de rever. Cada assunto tem a sua, e ela fica mais longe conforme você acerta.'],
      ['Um dia de estudo', 'Abra a Ala e atenda quem aparece em cima. Depois faça uma ronda e refaça as pendentes. De vez em quando, faça uma prova com tempo.'],
      ['Questões', 'A maior parte é do Enem, de 2015 a 2026, com o ano escrito em cima. As outras foram feitas para o Plantão. São de Biologia, Química, Física e Matemática.'],
      ['Seus registros', ondeFica()],
    ],
    ir: ['ala', 'Ir para a Ala'],
  },
  ala: {
    nome: 'Ala',
    abre: 'A tela inicial. Mostra quem atender agora e como estão os assuntos que você já começou.',
    itens: () => [
      ['Atender', 'Responder questões de um assunto só. São 5, das mais fáceis às mais difíceis. Abrindo o paciente, você pode pedir 10, 20 ou mais de uma vez, e no fim continuar com questões novas.'],
      ['Fazer a ronda', 'São 10 questões misturadas, de cinco assuntos: primeiro os que pedem visita, depois alguns que você ainda não começou. Treina descobrir sozinho do que a questão trata, como na prova.'],
      ['Refazer pendentes', 'Traz de volta as que você errou, deixou em branco ou acertou no chute. Acertou de novo, ela sai da lista.'],
      ['Responder', 'Toque na alternativa e confirme; antes disso nada conta. A tesoura corta as que você já descartou. Depois vêm a explicação, o erro comum e o essencial daquele ponto da matéria.'],
      ['Foi no chute', 'Aparece quando você acerta. Marque se não sabia de verdade, e a questão volta nas pendentes.'],
      ['Página do paciente', 'Toque num paciente para abrir. Cada pedaço do anel é uma questão: cheio é certa, só o contorno é errada, cinza é não vista. Tocar num subtema pratica só ele. Mais abaixo ficam a curva da vida e o resumo do assunto.'],
      ['Crítico, instável, estável, pleno', 'É a faixa de vida: abaixo de 40%, de 40 a 69%, de 70 a 89%, e 90% ou mais. Toque num deles para ver só quem está assim.'],
      ['Sala de espera', 'Os assuntos que você ainda não começou. Entram na ala na primeira resposta.'],
      ['Novo paciente', 'Cria um assunto que o Plantão não tem, de História, por exemplo. Ele é atendido com os erros que você registrar nele.'],
    ],
    ir: ['ala', 'Ir para a Ala'],
  },
  prova: {
    nome: 'Prova',
    abre: 'Questões de vários assuntos seguidas, com tempo, e o gabarito só no fim.',
    itens: () => [
      ['Modelos', 'Provas prontas, com a quantidade de questões e o tempo de cada vestibular. A Rápida serve para um dia apertado.'],
      ['Montar', 'Você escolhe quantas questões de cada matéria, quais assuntos entram e o tempo. O número ao lado de cada assunto é quantas questões existem dele. Dá para salvar a sua como modelo.'],
      ['Durante a prova', 'Você pode ir e voltar entre as questões, mudar a resposta e cortar alternativas. Quando o tempo acaba, ela é entregue com o que você respondeu.'],
      ['Correção', 'Mostra o acerto por matéria, os assuntos para revisar e a explicação de cada questão. Nas erradas, diga por que errou: isso aparece depois no Mapa.'],
      ['Efeito nos pacientes', 'A prova muda a vida dos assuntos que caíram, mas não conta como visita: quem pedia revisão continua pedindo.'],
      ['Feitas', 'As provas que você já fez. Abra uma para rever a correção.'],
    ],
    ir: ['prova', 'Ir para a Prova'],
  },
  mapa: {
    nome: 'Mapa',
    abre: 'Todos os assuntos e os seus números, para enxergar o conjunto.',
    itens: () => [
      ['Assuntos', 'Uma matéria por vez. Ordene pelos mais cobrados no Enem ou pelos mais esquecidos, e busque pelo nome do assunto ou do subtema.'],
      ['Sem revisar, como fica', 'Mostra como os seus assuntos estariam daqui a 7 ou 30 dias se você não revisasse nenhum. Aparece depois da primeira visita.'],
      ['Desempenho', 'Seu acerto por matéria nas últimas quatro semanas, as questões de cada dia, as próximas visitas e os motivos dos seus erros.'],
      ['Registros', 'Tudo o que você fez, do mais novo ao mais antigo. Excluir um registro desfaz o efeito dele, e dá para voltar atrás logo depois.'],
    ],
    ir: ['mapa', 'Ir para o Mapa'],
  },
  flashcards: {
    nome: 'Flashcards',
    abre: 'Uma questão errada vira um cartão, e o cartão vai para o seu Anki.',
    itens: () => [
      ['Criar flashcard', 'Aparece quando você erra, na visita, na ronda e na correção da prova. A IA lê a questão e a explicação e propõe a frente e o verso. Você muda o que quiser, ou pede outra versão. Onde a IA não está ligada, a proposta vem do essencial da questão.'],
      ['Enviar ao Anki', 'O cartão entra no baralho Plantão, na matéria dele, com o essencial embaixo da resposta. Cartão com a mesma frente não entra duas vezes.'],
      ['Preparar o Anki, uma vez', 'No Anki do computador, abra Ferramentas, Complementos, Obter complementos, digite 2055492159 e reinicie o Anki. É o AnkiConnect, que recebe os cartões. No site aberto a todos, use o Chrome ou o Edge do computador e aceite quando o navegador e o Anki perguntarem; no Safari e no celular, use o arquivo.'],
      ['Anki fechado', 'O cartão espera em Mapa, na aba Registros. Dali você envia tudo de uma vez ou baixa um arquivo para importar no Anki, também no celular.'],
      ['Guardar no Plantão', 'O cartão fica aqui e volta como pergunta nas visitas daquele assunto, até você lembrar dele. Não tira vida: o erro já contou na questão.'],
    ],
    ir: ['mapa-registros', 'Ver os registros'],
  },
  registrar: {
    nome: 'Registrar',
    abre: 'O que você estuda fora daqui também conta.',
    itens: () => [
      ['Um erro', 'Anote uma questão que errou em outra prova ou lista: o que ela cobrou e o que você deveria ter percebido. A anotação volta como pergunta nas visitas daquele assunto, até você lembrar dela.'],
      ['Uma lista', 'Fez exercícios em outro lugar? Diga o assunto, quantas fez e quantas acertou. Entram no seu dia e mudam a vida do paciente.'],
      ['Meta por dia', `Quantas questões você quer fazer por dia. Hoje está em ${meta()}, e se muda na tela de registrar uma lista.`],
    ],
    ir: ['registrar', 'Ir para Registrar'],
  },
};

export function guia(tela, qual) {
  const aberta = qual in PARTES ? qual : 'comeco';
  const p = PARTES[aberta];
  tela.innerHTML = `<section class="faixa guia"><h1>Como funciona</h1>
    <div class="materias" role="group" aria-label="Parte">${Object.entries(PARTES).map(([k, x]) => `<a href="#guia-${k}" ${k === aberta ? 'aria-current="page"' : ''}>${x.nome}</a>`).join('')}</div>
    <p class="guia-abre">${esc(p.abre)}</p>
    <dl>${p.itens().map(([t, x]) => `<div><dt>${esc(t)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>
    <a class="bt pri" href="#${p.ir[0]}">${p.ir[1]}</a></section>`;
  const fila = tela.querySelector('.materias');
  const atual = fila.querySelector('[aria-current]');
  fila.scrollLeft = atual.offsetLeft - fila.offsetLeft - 40;
  return undefined;
}
