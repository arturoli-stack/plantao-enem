// Cruzamento de um gene: o genótipo dos pais define a proporção esperada; o sorteio oscila em torno dela.
import { criarLab, num, sorteador, linha, texto } from "./base.js";

const ordenar = (x, y) => (x <= y ? x + y : y + x); // "A" vem antes de "a"

export function quadro(pai, mae) {
  return pai.map((p) => mae.map((m) => ordenar(p, m)));
}

export function proporcoes(pai, mae, dominancia) {
  const g = { AA: 0, Aa: 0, aa: 0 };
  for (const f of quadro(pai, mae)) for (const c of f) g[c] += 0.25;
  const f = dominancia === "completa"
    ? { cheia: g.AA + g.Aa, meia: 0, branca: g.aa }
    : { cheia: g.AA, meia: g.Aa, branca: g.aa };
  return { genotipos: g, fenotipos: f };
}

export const fenotipo = (g, dominancia) => (g === "aa" ? "branca" : g === "AA" || dominancia === "completa" ? "cheia" : "meia");

export function sortear(pai, mae, n, sorte) {
  return Array.from({ length: n }, () => ordenar(pai[sorte() < 0.5 ? 0 : 1], mae[sorte() < 0.5 ? 0 : 1]));
}

function flor(x, y, r, tipo) {
  let s = `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" class="flor ${tipo}">`;
  for (let i = 0; i < 5; i++) s += `<ellipse cx="0" cy="${(-r * 0.58).toFixed(1)}" rx="${(r * 0.36).toFixed(1)}" ry="${(r * 0.44).toFixed(1)}" transform="rotate(${i * 72})"/>`;
  return s + `<circle r="${(r * 0.17).toFixed(1)}"/></g>`;
}

const N = 40;

export function montar(elemento) {
  const pai = ["A", "a"], mae = ["A", "a"];
  let dominancia = "completa";
  const sorte = sorteador((Date.now() ^ 0x5bd1) >>> 0);
  let filhos = sortear(pai, mae, N, sorte);
  let geo = {};

  const lab = criarLab(elemento, {
    rotulo: "Quadro de Punnett com quatro combinações e quarenta descendentes sorteados",
    altura: (w) => (w < 480 ? Math.min(w, 340) + 112 : 380),
    desenhar(w, h) {
      const lado = w < 480;
      const S = lado ? Math.min(w - 56, 268) : Math.min(290, w * 0.52);
      const x0 = lado ? (w - S - 48) / 2 + 48 : 52, y0 = lado ? 52 : (h - S - 52) / 2 + 52, c = S / 2;
      geo = { x0, y0, c };
      let s = texto(x0 - 28, y0 - 24, "×", "middle", "t-grande");
      s += `<rect class="l-traco" x="${x0}" y="${y0}" width="${S}" height="${S}" rx="4"/>` +
        linha(x0 + c, y0, x0 + c, y0 + S, "l-traco") + linha(x0, y0 + c, x0 + S, y0 + c, "l-traco");
      quadro(pai, mae).forEach((l, i) => l.forEach((g, j) => {
        const x = x0 + c * (j + 0.5), y = y0 + c * (i + 0.5);
        s += flor(x, y - 12, c * 0.3, fenotipo(g, dominancia)) + texto(x, y + c * 0.5 - 12, g, "middle", "t-forte t-gene");
      }));
      // descendentes sorteados
      const ord = { AA: 0, Aa: 1, aa: 2 };
      const lista = [...filhos].sort((a, b) => ord[a] - ord[b]);
      const col = lado ? 10 : 5, lin = N / col;
      const gx = lado ? x0 - 48 : x0 + S + 44, larg = lado ? S + 48 : Math.min(w - gx, 190);
      const px = larg / col, py = lado ? 22 : S / lin;
      const gy = lado ? y0 + S + 26 : y0;
      if (!lado) s += texto(gx, y0 - 20, `${N} descendentes`);
      lista.forEach((g, i) => {
        s += flor(gx + px * ((i % col) + 0.5), gy + py * (Math.floor(i / col) + 0.5), lado ? 10 : 14, fenotipo(g, dominancia));
      });
      return s;
    },
  });

  function alelo(lista, i, onde, quem) {
    lab.botaoFigura({
      estado() {
        const { x0 = 0, y0 = 0, c = 0 } = geo;
        const p = onde === "topo" ? [x0 + c * (i + 0.5), y0 - 28] : [x0 - 28, y0 + c * (i + 0.5)];
        return {
          x: p[0], y: p[1], conteudo: `<text class="t-alelo" y="6.5" text-anchor="middle">${lista[i]}</text>`,
          rotulo: `Alelo ${i + 1} ${quem}: ${lista[i] === "A" ? "A, dominante" : "a, recessivo"}. Tocar para trocar`,
        };
      },
      aoClicar() { lista[i] = lista[i] === "A" ? "a" : "A"; filhos = sortear(pai, mae, N, sorte); mudou(); },
    });
  }
  alelo(mae, 0, "topo", "de um genitor");
  alelo(mae, 1, "topo", "de um genitor");
  alelo(pai, 0, "lado", "do outro genitor");
  alelo(pai, 1, "lado", "do outro genitor");

  lab.legenda("Toque nas letras da borda para trocar o alelo.");
  lab.valores([["geno", "AA : Aa : aa"], ["feno", "Flor colorida"], ["saiu", `Saiu em ${N}`], ["espera", "Esperado"]]);

  function mudou() {
    const { genotipos: g, fenotipos: f } = proporcoes(pai, mae, dominancia);
    const m = Math.min(...Object.values(g).filter(Boolean));
    lab.valor("geno", [g.AA, g.Aa, g.aa].map((x) => x / m).join(" : "));
    const incompleta = dominancia !== "completa";
    const alvo = incompleta ? f.meia : f.cheia;
    lab.valor("feno", num(alvo * 100, 0) + "%", incompleta ? "Flor clara" : "Flor colorida");
    const n = filhos.filter((x) => fenotipo(x, dominancia) === (incompleta ? "meia" : "cheia")).length;
    lab.valor("saiu", n + (n === 1 ? " flor" : " flores"));
    lab.valor("espera", num(alvo * N, 0) + " flores");

    const a = ordenar(...pai), b = ordenar(...mae), par = [a, b].sort().join(" ");
    let t;
    if (par === "AA AA" || par === "aa aa") t = "Pais homozigotos iguais: todos os descendentes repetem o genótipo.";
    else if (par === "AA aa") t = incompleta ? "Todos Aa: sem dominância, nenhum fica com a cor cheia nem branca." : "Todos Aa: o recessivo some da aparência, mas continua no genótipo.";
    else if (par === "AA Aa") t = incompleta ? "Metade AA e metade Aa: meio a meio entre cor cheia e clara." : "Nenhum descendente branco: o alelo a só passa escondido em metade deles.";
    else if (par === "Aa Aa") t = incompleta ? "Sem dominância, a proporção da aparência é a mesma dos genótipos: 1:2:1." : "Dois heterozigotos: 3 coloridas para 1 branca. No sorteio, só perto disso.";
    else t = incompleta ? "Heterozigoto com recessivo: metade clara, metade branca." : "Cruzamento-teste: se aparece descendente branco, o colorido era Aa.";
    lab.frase(t);
    lab.pintar();
  }

  lab.opcoes({
    nome: "Dominância", itens: [["completa", "Completa"], ["incompleta", "Incompleta"]], valor: dominancia,
    aoMudar(d) { dominancia = d; mudou(); },
  });
  lab.botao({ nome: `Sortear outros ${N}`, aoClicar() { filhos = sortear(pai, mae, N, sorte); mudou(); } });

  mudou();
  return () => lab.destruir();
}
