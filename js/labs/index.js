import { montar as osmose } from "./osmose.js";
import { montar as cruzamento } from "./cruzamento.js";
import { montar as diluicao } from "./diluicao.js";
import { montar as titulacao } from "./titulacao.js";
import { montar as plano } from "./plano.js";
import { montar as lente } from "./lente.js";
import { montar as ciclo } from "./ciclo.js";
import { montar as parabola } from "./parabola.js";

export const LABS = {
  "bio-citologia": { titulo: "Osmose numa célula", montar: osmose },
  "bio-genetica": { titulo: "Cruzamento", montar: cruzamento },
  "qui-solucoes": { titulo: "Diluição", montar: diluicao },
  "qui-equilibrio": { titulo: "Titulação e pH", montar: titulacao },
  "fis-dinamica": { titulo: "Plano inclinado com atrito", montar: plano },
  "fis-optica": { titulo: "Lente convergente", montar: lente },
  "mat-trigonometria": { titulo: "Ciclo trigonométrico", montar: ciclo },
  "mat-funcoes": { titulo: "Parábola", montar: parabola },
};
