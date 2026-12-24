// Diluição: o soluto é o mesmo, só o volume cresce. C1·V1 = C2·V2.
import { criarLab, num, limitar, passo, linha, texto, pontos, caminho } from "./base.js";

export function diluir(c1, v1, v2) {
  return { c2: (c1 * v1) / v2, mol: (c1 * v1) / 1000, fator: v2 / v1 };
}

const VMAX = 500, CMAX = 2;

export function montar(elemento) {
  let c1 = 2, v1 = 100, v2 = 100;
  let geo = { topo: 0, base: 1, xd: 0 };
  const yDe = (v) => geo.base - (v / VMAX) * (geo.base - geo.topo);

  const lab = criarLab(elemento, {
    rotulo: "Béquer graduado com a solução",
    altura: (w) => (w < 480 ? 300 : 380),
    desenhar(w, h) {
      const largo = w >= 480;
      const L = largo ? 190 : Math.min(180, w * 0.52), xe = largo ? 56 : Math.min((w - L) / 2 + 4, w - L - 76), xd = xe + L;
      const base = h - 14, topo = 46, boca = 18;
      geo = { topo, base, xd, xe };
      const { c2 } = diluir(c1, v1, v2), y = yDe(v2), r = 12;
      const liquido = `M${xe} ${y}V${base - r}Q${xe} ${base} ${xe + r} ${base}H${xd - r}Q${xd} ${base} ${xd} ${base - r}V${y}Z`;
      let s = `<path class="f-cor" style="opacity:${(0.05 + 0.5 * (c2 / CMAX)).toFixed(3)}" d="${liquido}"/>`;
      // graduação
      for (let v = 100; v <= VMAX; v += 100) {
        const yy = yDe(v);
        s += linha(xe, yy, xe + 12, yy, "l-tinta2") + texto(xe - 9, yy + 5, v, "end");
      }
      s += texto(xe - 14, topo - 14, "mL", "end");
      // soluto: 1 ponto a cada 5 mmol, sempre a mesma quantidade enquanto só entra água
      const n = Math.round((c1 * v1) / 5), pts = [];
      for (let i = 0; i < n; i++) {
        const u = (0.5 + (i + 1) * 0.7548776662) % 1, t = (0.5 + (i + 1) * 0.5698402910) % 1;
        pts.push([xe + 9 + u * (L - 18), y + 9 + t * (base - y - 18)]);
      }
      s += pontos(pts, "p-soluto-dentro");
      s += linha(xe, y, xd, y, "l-cor");
      s += `<path class="l-tinta" d="M${xe - 7} ${topo - boca - 6}Q${xe} ${topo - boca - 5} ${xe} ${topo - boca + 3}V${base - r}Q${xe} ${base} ${xe + r} ${base}H${xd - r}Q${xd} ${base} ${xd} ${base - r}V${topo - boca - 6}"/>`;
      if (v2 > v1) {
        const y1 = yDe(v1);
        s += linha(xe + 16, y1, xd, y1, "l-tinta2 tracejada") + texto(xd + 10, y1 + 5, `V₁ = ${num(v1, 0)}`);
      }

      if (largo) {
        // C contra V: hipérbole de produto constante
        const gx = xd + 138, gd = w - 14, gb = base - 22, gt = topo;
        const X = (v) => gx + (v / VMAX) * (gd - gx), Y = (c) => gb - (c / CMAX) * (gb - gt);
        s += `<path class="l-tinta2" d="M${gx} ${gt - 8}V${gb}H${gd + 6}"/>`;
        s += texto(gx + 8, gt - 10, "C (mol/L)") + (v2 > 370 ? texto(gd + 6, gb + 20, v2 + " mL", "end", "t-forte") : texto(gd + 6, gb + 20, "V (mL)", "end") + texto(X(v2), gb + 20, v2, "middle", "t-forte"));
        for (const c of [1, 2]) s += linha(gx - 4, Y(c), gx, Y(c), "l-tinta2") + texto(gx - 8, Y(c) + 5, c, "end");
        const curva = [];
        for (let v = v1; v <= VMAX; v += 5) curva.push([X(v), Y((c1 * v1) / v)]);
        s += `<rect class="f-celula" x="${gx}" y="${Y(c2)}" width="${X(v2) - gx}" height="${gb - Y(c2)}"/>`;
        s += `<path class="l-cor" d="${caminho(curva)}"/>`;
        s += linha(gx, Y(c2), X(v2), Y(c2), "l-tinta2 tracejada") + linha(X(v2), Y(c2), X(v2), gb, "l-tinta2 tracejada");
        s += `<circle class="f-cor" cx="${X(v2)}" cy="${Y(c2)}" r="4.5"/>`;
      }
      return s;
    },
  });

  lab.alca({
    rotulo: "Volume final, em mililitros",
    estado: () => ({ x: geo.xd, y: yDe(v2), agora: v2, min: v1, max: VMAX, texto: num(v2, 0) + " mL" }),
    mover(x, y) { fixar(((geo.base - y) / (geo.base - geo.topo)) * VMAX); },
    tecla(dx, dy) { fixar(v2 + (dx + dy) * 10); },
    extremo(e) { fixar(e < 0 ? v1 : VMAX); },
    dica: [22, -12, "start"],
  });
  function fixar(v) { v2 = limitar(passo(v, 10), v1, VMAX); mudou(); }

  lab.valores([["mol", "Soluto"], ["v2", "Volume final"], ["c2", "Concentração final"], ["conta", "C₁ · V₁ = C₂ · V₂"]]);

  function mudou() {
    const { c2, mol, fator } = diluir(c1, v1, v2);
    const exato = Math.abs(c2 * 100 - Math.round(c2 * 100)) < 1e-6;
    lab.valor("mol", num(mol, 3) + " mol");
    lab.valor("v2", num(v2, 0) + " mL");
    lab.valor("c2", (exato ? "" : "≈ ") + num(c2, 2, true) + " mol/L");
    lab.valor("conta", `${num(c1)} · ${v1} ${exato ? "=" : "≈"} ${num(c2)} · ${v2}`);
    lab.frase(fator === 1
      ? "Ainda sem água nova. Puxe o nível para cima."
      : `Volume ${num(fator)} vezes maior, concentração ${num(fator)} vezes menor. O soluto é o mesmo.`);
    lab.pintar();
  }

  lab.deslizador({
    nome: "Concentração inicial", min: 0.5, max: 2, passo: 0.1, valor: c1, formato: (x) => num(x, 1, true) + " mol/L",
    aoMudar(x) { c1 = x; mudou(); },
  });
  lab.deslizador({
    nome: "Volume inicial", min: 50, max: 200, passo: 10, valor: v1, formato: (x) => num(x, 0) + " mL",
    aoMudar(x) { v1 = x; v2 = Math.max(v2, v1); mudou(); },
  });

  v2 = 250;
  mudou();
  return () => lab.destruir();
}
