// Parábola: a posição do vértice e o sinal de a decidem quantas raízes existem.
import { criarLab, num, limitar, passo, linha, texto, caminho } from "./base.js";

// f(x) = a(x − xv)² + yv
export function coeficientes(a, xv, yv) {
  const b = a === 0 ? 0 : -2 * a * xv, c = a * xv * xv + yv, delta = b * b - 4 * a * c;
  let raizes = [];
  if (a !== 0) {
    const r = -yv / a;
    if (Math.abs(r) < 1e-12) raizes = [xv];
    else if (r > 0) raizes = [xv - Math.sqrt(r), xv + Math.sqrt(r)];
  }
  return { b, c, delta, raizes };
}

export function equacao(a, b, c) {
  const termo = (v, letra, primeiro) => {
    if (Math.abs(v) < 1e-12) return "";
    const m = Math.abs(v), t = letra && m === 1 ? letra : num(m, 4) + letra;
    return primeiro ? (v < 0 ? "−" : "") + t : (v < 0 ? " − " : " + ") + t;
  };
  let s = termo(a, "x²", true);
  s += termo(b, "x", !s);
  s += termo(c, "", !s);
  return s || "0";
}

const LIM = 4;

export function montar(elemento) {
  let a = 1, xv = 1, yv = -3;
  let geo = { cx: 0, cy: 0, u: 1 };

  const lab = criarLab(elemento, {
    rotulo: "Gráfico de uma função quadrática",
    altura: (w) => (w < 480 ? w * 0.96 : 420),
    desenhar(w, h) {
      const u = Math.min(w / 11.5, h / 11), cx = w / 2, cy = h / 2;
      geo = { cx, cy, u };
      const X = (x) => cx + x * u, Y = (y) => cy - y * u, mx = w / 2 / u, my = h / 2 / u;
      const { raizes, c } = coeficientes(a, xv, yv);
      let grade = "";
      for (let i = -Math.floor(mx); i <= mx; i++) grade += `M${X(i).toFixed(1)} 0V${h}`;
      for (let i = -Math.floor(my); i <= my; i++) grade += `M0 ${Y(i).toFixed(1)}H${w}`;
      let s = `<path class="l-grade" d="${grade}"/>` + linha(0, cy, w, cy, "l-tinta2") + linha(cx, 0, cx, h, "l-tinta2");
      const marcas = [-4, -2, 2, 4].map((i) => texto(X(i), cy + 18, num(i, 0), "middle", "t-halo") + texto(cx - 8, Y(i) + 5, num(i, 0), "end", "t-halo")).join("");
      if (a !== 0) s += linha(X(xv), 0, X(xv), h, "l-cor tracejada");
      const pts = [];
      for (let i = 0; i <= 240; i++) {
        const x = -mx + (i / 240) * 2 * mx, y = a * (x - xv) ** 2 + yv;
        if (Math.abs(y) < my + 6) pts.push([X(x), Y(y)]);
      }
      s += `<path class="l-cor forte" d="${caminho(pts)}"/>`;
      s += marcas;
      if (a !== 0) s += `<circle class="f-tinta" cx="${cx}" cy="${Y(c)}" r="4"/>`;
      for (const r of raizes) {
        if (Math.abs(r) > mx) continue;
        s += `<circle class="p-raiz" cx="${X(r)}" cy="${cy}" r="5.5"/>`;
        if (raizes.length === 2 && raizes[1] - raizes[0] > 1.6 && Math.abs(r) < mx - 0.9) {
          s += texto(X(r) + (r === raizes[0] ? -10 : 10), cy - 11, num(r), r === raizes[0] ? "end" : "start", "t-forte t-halo");
        }
      }
      return s;
    },
  });

  lab.alca({
    rotulo: "Vértice da parábola",
    estado: () => ({
      x: geo.cx + xv * geo.u, y: geo.cy - yv * geo.u, agora: xv, min: -LIM, max: LIM,
      texto: `x ${num(xv)}, y ${num(yv)}`,
    }),
    mover(x, y) { fixar((x - geo.cx) / geo.u, (geo.cy - y) / geo.u); },
    tecla(dx, dy) { fixar(xv + Math.sign(dx) * 0.5, yv + Math.sign(dy) * 0.5); },
    dica: [18, 18, "start", "arraste o vértice"],
  });
  function fixar(x, y) { xv = limitar(passo(x, 0.5), -LIM, LIM); yv = limitar(passo(y, 0.5), -LIM, LIM); mudou(); }

  lab.valores([["eq", "f(x)"], ["v", "Vértice"], ["d", "Δ"], ["r", "Raízes"]]);

  function mudou() {
    const { b, c, delta, raizes } = coeficientes(a, xv, yv);
    lab.valor("eq", equacao(a, b, c));
    lab.valor("v", a === 0 ? "não há" : `(${num(xv)}; ${num(yv)})`);
    lab.valor("d", a === 0 ? "não há" : num(delta, 2));
    const exata = raizes.every((r) => Math.abs(r * 100 - Math.round(r * 100)) < 1e-9);
    lab.valor("r", raizes.length ? (exata ? "" : "≈ ") + raizes.map((r) => num(r)).join(" e ") + (raizes.length === 1 ? " (dupla)" : "") : a === 0 && yv === 0 ? "todo x" : "nenhuma real");
    lab.frase(a === 0 ? "Com a = 0 o termo x² some: a função é constante e o gráfico vira uma reta."
      : raizes.length === 1 ? "O vértice encosta no eixo x: Δ = 0, uma raiz dupla."
      : raizes.length === 2 ? `Vértice ${yv < 0 ? "abaixo" : "acima"} do eixo e concavidade para ${a > 0 ? "cima" : "baixo"}: Δ > 0, duas raízes.`
      : `Vértice ${yv < 0 ? "abaixo" : "acima"} do eixo e concavidade para ${a > 0 ? "cima" : "baixo"}: Δ < 0, não cruza o eixo x.`);
    lab.pintar();
  }

  lab.deslizador({
    nome: "Abertura a", min: -2, max: 2, passo: 0.25, valor: a, formato: (x) => num(x, 2),
    aoMudar(x) { a = x; mudou(); },
  });

  mudou();
  return () => lab.destruir();
}
